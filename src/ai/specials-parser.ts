// Brzi unos ponude dana: kuhar ili konobar napiše jednu poruku ("danas brudet od škarpine 22 €, tiramisu 6 €"),
// AI je pretvori u stavke s prijevodima. Ništa se ne sprema dok osoblje ne pregleda i potvrdi (alergeni su samo prijedlog).
import type { Deps } from '../deps.js';
import { EU_ALLERGENS, SUGGESTED_TAGS } from '../services/orders.js';
import { AppError } from '../services/types.js';

export interface ParsedSpecial {
  name: { hr: string; en?: string; de?: string };
  description: { hr?: string; en?: string; de?: string };
  price_cents: number | null;
  allergens: string[];
  tags: string[];
}

const TOOL = {
  name: 'ponuda_dana',
  description: 'Vrati stavke ponude dana izvučene iz teksta.',
  input_schema: {
    type: 'object',
    properties: {
      items: {
        type: 'array', maxItems: 12,
        items: {
          type: 'object',
          properties: {
            name_hr: { type: 'string' }, name_en: { type: 'string' }, name_de: { type: 'string' },
            description_hr: { type: 'string' }, description_en: { type: 'string' }, description_de: { type: 'string' },
            price_eur: { type: ['number', 'null'], description: 'cijena u eurima kako piše u tekstu; null ako cijena nije napisana' },
            allergens: { type: 'array', items: { type: 'string', enum: [...EU_ALLERGENS] } },
            tags: { type: 'array', items: { type: 'string' } },
          },
          required: ['name_hr', 'price_eur', 'allergens', 'tags'],
        },
      },
    },
    required: ['items'],
  },
};

const SYSTEM = `Iz poruke osoblja restorana izvuci jela i pića ponude dana i pozovi alat ponuda_dana.
- name_hr: naziv kako ga je osoblje napisalo, s velikim početnim slovom i ispravljenim tipfelerima. name_en i name_de: prirodan prijevod za goste; dalmatinska imena jela (pašticada, brudet, peka, soparnik) ostavi i dodaj kratko objašnjenje u opisu.
- Opis samo ako ga je osoblje napisalo ili ako je potrebno objašnjenje imena; ne izmišljaj sastojke.
- price_eur: samo cijena koja piše u poruci; ako je nema, null. Ne pogađaj cijene.
- allergens: samo alergeni koji su gotovo sigurno u jelu po uobičajenom receptu (npr. riba u brudetu, gluten u tjestenini). Osoblje ih provjerava prije spremanja.
- tags: odaberi iz popisa ${SUGGESTED_TAGS.join(', ')} kad očito odgovara.`;

export async function parseSpecials(deps: Deps, text: string): Promise<ParsedSpecial[]> {
  if (!deps.llm) throw new AppError(503, 'ai_disabled', 'AI nije podešen (ANTHROPIC_API_KEY): ponudu upišite ručno');
  const msg = String(text ?? '').trim().slice(0, 1500);
  if (!msg) throw new AppError(400, 'empty', 'Napišite ponudu dana');
  const res = await deps.llm.create({
    model: deps.config.anthropicModel, max_tokens: 1500, system: SYSTEM,
    messages: [{ role: 'user', content: msg }], tools: [TOOL], tool_choice: { type: 'tool', name: TOOL.name },
  });
  const use = res.content.find((c: any) => c.type === 'tool_use' && c.name === TOOL.name);
  const items: any[] = Array.isArray(use?.input?.items) ? use.input.items : [];
  const s = (x: unknown) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, 200) : undefined);
  return items.filter((i) => s(i.name_hr)).map((i) => ({
    name: { hr: s(i.name_hr)!, ...(s(i.name_en) ? { en: s(i.name_en) } : {}), ...(s(i.name_de) ? { de: s(i.name_de) } : {}) },
    description: Object.fromEntries(['hr', 'en', 'de'].map((l) => [l, s(i[`description_${l}`])]).filter(([, v]) => v)),
    price_cents: typeof i.price_eur === 'number' && i.price_eur >= 0 && i.price_eur < 10000 ? Math.round(i.price_eur * 100) : null,
    allergens: (Array.isArray(i.allergens) ? i.allergens : []).filter((a: string) => EU_ALLERGENS.includes(a as any)),
    tags: (Array.isArray(i.tags) ? i.tags : []).map((t: unknown) => String(t).toLowerCase().slice(0, 30)).slice(0, 8),
  }));
}
