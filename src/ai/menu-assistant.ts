// AI konobar u QR meniju: zna meni i ponudu dana, preporučuje i prikazuje stavke koje gost sam doda u narudžbu.
// Ne naručuje umjesto gosta i ne zove konobara: za to su gumbi na ekranu (čovjek uvijek potvrđuje).
import type { Db } from '../db.js';
import type { Deps, LLM } from '../deps.js';
import { publicMenu } from '../services/orders.js';
import { formatEur } from '../services/messages.js';
import { AppError, type Restaurant } from '../services/types.js';
import { utcToLocal } from '../time.js';
import { inOrder } from './chatbot.js';

const MAX_TOKENS = 700;
const MAX_ROUNDS = 3;
const MAX_HISTORY = 24;
const MAX_CHARS = 500;
const STALE_MS = 4 * 3600_000; // gost za stolom: nakon 4 h razgovor kreće ispočetka

const DAYS = ['', 'ponedjeljak', 'utorak', 'srijeda', 'četvrtak', 'petak', 'subota', 'nedjelja'];
const LANG_NAME: Record<string, string> = { hr: 'hrvatski', en: 'engleski', de: 'njemački' };

export const MENU_TOOLS = [{
  name: 'show_items',
  description: 'Prikaži gostu 1 do 3 stavke iz menija kao kartice s gumbom "Dodaj" (gost ih sam doda u narudžbu). Koristi kad nešto preporučuješ ili kad gost pita za konkretno jelo ili piće.',
  input_schema: {
    type: 'object',
    properties: {
      items: {
        type: 'array', maxItems: 3,
        items: {
          type: 'object',
          properties: {
            id: { type: 'integer', description: 'broj stavke iz menija (#broj)' },
            reason: { type: 'string', description: 'zašto baš to, na jeziku gosta, najviše 12 riječi' },
          },
          required: ['id', 'reason'],
        },
      },
    },
    required: ['items'],
  },
}];

export interface MenuSuggestion { id: number; reason: string }

type MenuRow = Awaited<ReturnType<typeof publicMenu>>[number];

function line(m: MenuRow): string {
  // hrvatski naziv prvi (jsonb ključeve slaže abecedno)
  const n = m.name as Record<string, string>;
  const names = [n.hr, ...Object.entries(n).filter(([l]) => l !== 'hr').map(([l, v]) => `${l.toUpperCase()}: ${v}`)].filter(Boolean).join(' / ');
  const desc = Object.values(m.description as Record<string, string>)[0];
  return [
    `#${m.id}`, m.special ? 'PONUDA DANA' : m.category, names, formatEur(m.price_cents),
    desc ? `opis: ${(m.description as any).hr ?? desc}` : '',
    (m.allergens as string[]).length ? `alergeni: ${(m.allergens as string[]).join(', ')}` : 'alergeni: nisu navedeni',
    (m.tags as string[]).length ? `oznake: ${(m.tags as string[]).join(', ')}` : '',
  ].filter(Boolean).join(' | ');
}

export function menuSystemPrompt(r: Restaurant, table: string, now: Date, lang: string, menu: MenuRow[]): string {
  const l = utcToLocal(now, r.timezone);
  const specials = menu.filter((m) => m.special);
  const regular = menu.filter((m) => !m.special);
  return `Ti si AI konobar restorana "${r.name}". Razgovaraš s gostom za stolom ${table} preko QR menija na njegovom mobitelu.
Danas je ${DAYS[l.weekday]}, ${l.date}, ${l.time}.
Gost je odabrao jezik: ${LANG_NAME[lang] ?? lang}. Odgovaraj na tom jeziku; ako gost piše na nekom drugom jeziku, odgovori na jeziku kojim piše.

Pravila:
- Preporučuj samo stavke iz menija ispod. Ne izmišljaj jela, sastojke, cijene ni popuste. Ako nešto ne piše u meniju, reci da nisi siguran i neka gost pita konobara.
- Kad nešto preporučuješ, pozovi show_items s 1 do 3 stavke: gost ih vidi kao kartice i sam ih doda u narudžbu. Ti ne možeš naručiti, pozvati konobara ni donijeti račun; za to su gumbi na dnu ekrana.
- Želju gosta poveži s oznakama, kategorijom i opisom (npr. "pije mi se nešto slatko" → pića s oznakom slatko, slatka vina, sokovi; "nešto lagano" → oznaka lagano, salate, riba). Ako ništa ne odgovara točno, ponudi najbliže i reci to iskreno.
- Ponuda dana vrijedi samo danas; spomeni je kad gost traži preporuku.
- Alergije: popis alergena je informativan. Nikad ne tvrdi da je nešto sigurno za alergičare; uvijek dodaj da alergiju javi konobaru.
- Alkohol ne nudi gostu koji kaže da je maloljetan, trudan ili da vozi.
- Piši kratko i toplo: 1 do 3 rečenice, bez nabrajanja cijelog menija. Ne ponavljaj cijene koje se ionako vide na karticama.
- Ako pitanje nema veze s jelom, pićem ili restoranom, ljubazno vrati razgovor na meni.
${r.info_text ? `\nO restoranu (napisao vlasnik): ${r.info_text}\n` : ''}
Ponuda dana:
${specials.length ? specials.map(line).join('\n') : '(danas nema posebne ponude)'}

Meni:
${regular.map(line).join('\n') || '(meni je prazan)'}`;
}

const FALLBACK: Record<string, string> = {
  hr: 'Trenutno ne mogu odgovoriti. Pitajte konobara, rado će pomoći.',
  en: "I can't answer right now. Please ask your waiter, they'll be happy to help.",
  de: 'Ich kann gerade nicht antworten. Bitte fragen Sie den Kellner, er hilft gern.',
};

/** Povijest počinje porukom gosta (ne rezultatom alata). */
function trim(messages: any[]): any[] {
  let start = Math.max(0, messages.length - MAX_HISTORY);
  while (start < messages.length) {
    const m = messages[start];
    if (m.role === 'user' && (typeof m.content === 'string' || !m.content.some((c: any) => c.type === 'tool_result'))) break;
    start++;
  }
  return messages.slice(start);
}

export interface MenuChatResult {
  reply: string;
  suggestions: { id: number; reason: string; name: Record<string, string>; price_cents: number; allergens: string[]; special: boolean }[];
}

export async function menuChat(
  db: Db, deps: Deps, r: Restaurant, table: { id: number; label: string },
  opts: { sessionId: string; text: string; lang: string },
): Promise<MenuChatResult> {
  if (!deps.llm) throw new AppError(503, 'chat_disabled', 'AI konobar nije podešen (ANTHROPIC_API_KEY)');
  const text = opts.text.trim().slice(0, MAX_CHARS);
  if (!text) throw new AppError(400, 'empty', 'Prazna poruka');
  const lang = ['hr', 'en', 'de'].includes(opts.lang) ? opts.lang : 'en';
  const externalId = `${table.id}:${opts.sessionId}`;
  return inOrder(`${r.id}|menu|${externalId}`, () => turn(db, deps, deps.llm!, r, table, externalId, text, lang));
}

async function turn(db: Db, deps: Deps, llm: LLM, r: Restaurant, table: { id: number; label: string }, externalId: string, text: string, lang: string): Promise<MenuChatResult> {
  const today = utcToLocal(deps.now(), r.timezone).date;
  const menu = await publicMenu(db, r.id, today);
  const byId = new Map(menu.map((m) => [m.id, m]));
  const row = (await db.query(
    `insert into chat_sessions (restaurant_id, channel, external_id) values ($1,'menu',$2)
     on conflict (restaurant_id, channel, external_id) do update set restaurant_id = excluded.restaurant_id
     returning id, messages, updated_at`, [r.id, externalId],
  )).rows[0];
  const stale = deps.now().getTime() - new Date(row.updated_at).getTime() > STALE_MS;
  const history: any[] = trim([...(!stale && Array.isArray(row.messages) ? row.messages : []), { role: 'user', content: text }]);

  const picked: MenuSuggestion[] = [];
  let reply = '';
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const res = await llm.create({
      model: deps.config.anthropicModel, max_tokens: MAX_TOKENS,
      system: menuSystemPrompt(r, table.label, deps.now(), lang, menu), messages: history, tools: MENU_TOOLS,
    });
    const uses = res.content.filter((c: any) => c.type === 'tool_use');
    const texts = res.content.filter((c: any) => c.type === 'text');
    if (res.stop_reason !== 'tool_use' || !uses.length) {
      reply = texts.map((c: any) => c.text).join('\n').trim();
      if (reply) history.push({ role: 'assistant', content: uses.length ? texts : res.content });
      break;
    }
    history.push({ role: 'assistant', content: res.content });
    const results = uses.map((u: any) => {
      if (u.name !== 'show_items') return { type: 'tool_result', tool_use_id: u.id, is_error: true, content: 'Nepoznat alat' };
      const asked: any[] = Array.isArray(u.input?.items) ? u.input.items : [];
      const ok = asked.filter((i) => byId.has(Number(i.id)));
      const bad = asked.filter((i) => !byId.has(Number(i.id))).map((i) => i.id);
      for (const i of ok) {
        if (picked.length < 3 && !picked.some((p) => p.id === Number(i.id))) picked.push({ id: Number(i.id), reason: String(i.reason ?? '').slice(0, 120) });
      }
      return {
        type: 'tool_result', tool_use_id: u.id, is_error: !ok.length,
        content: JSON.stringify({
          prikazano: ok.map((i) => (byId.get(Number(i.id))!.name as any).hr),
          ...(bad.length ? { greska: `Nema u današnjem meniju: ${bad.join(', ')}` } : {}),
        }),
      };
    });
    history.push({ role: 'user', content: results });
    // ako je model samo pokazao kartice i uz njih već napisao tekst, to je odgovor
    if (texts.length && round === MAX_ROUNDS - 1) reply = texts.map((c: any) => c.text).join('\n').trim();
  }
  if (!reply) {
    reply = picked.length ? '' : FALLBACK[lang];
    if (reply) history.push({ role: 'assistant', content: reply });
  }
  await db.query('update chat_sessions set messages = $2, updated_at = $3 where id = $1', [row.id, JSON.stringify(trim(history)), deps.now()]);
  return {
    reply,
    suggestions: picked.map((p) => {
      const m = byId.get(p.id)!;
      return { id: m.id, reason: p.reason, name: m.name, price_cents: m.price_cents, allergens: m.allergens, special: m.special };
    }),
  };
}
