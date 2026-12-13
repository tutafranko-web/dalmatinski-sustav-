// Kartica gosta i program vjernosti: gost je otvori sa stola (QR meni), sprema je u Google Wallet, Apple Wallet ili kao web stranicu.
// Posjet upisuje konobar kad mu gost pokaže karticu (ili je kartica na narudžbi sa stola), najviše jedan dnevno.
// Rezervacije se namjerno ne pripisuju kartici: kontakt na kartici nije potvrđen, pa bi netko s tuđim brojem skupljao tuđe posjete.
import { randomInt } from 'node:crypto';
import type { Db } from '../db.js';
import { normalizePhone } from './reservations.js';
import { AppError, type Restaurant } from './types.js';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** 10 znakova (~50 bita): kod je ujedno ključ web kartice, pa se ne smije moći pogoditi. */
export function newCardCode(): string {
  let s = '';
  for (let i = 0; i < 10; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}

export interface CardRow {
  id: number; restaurant_id: number; guest_id: number; code: string; display_name: string;
  /** svi upisani posjeti */
  visits: number;
  /** pečati od zadnje iskorištene nagrade */
  stamps: number;
  redeemed: number; last_manual_visit: string | null; lang: string; created_at: Date;
}

/** Koliko nagrada gost može iskoristiti sada. */
export function rewardsAvailable(r: Pick<Restaurant, 'loyalty_every'>, c: Pick<CardRow, 'stamps'>): number {
  return r.loyalty_every > 0 ? Math.floor(c.stamps / r.loyalty_every) : 0;
}

/** Što piše na kartici (web, Wallet): bez kontakta gosta. */
export function cardView(r: Restaurant, c: CardRow) {
  const every = r.loyalty_every;
  return {
    code: c.code, name: c.display_name, visits: c.visits, redeemed: c.redeemed,
    restaurant: { name: r.name, slug: r.slug, address: r.address, phone: r.phone },
    program: every > 0 ? { every, reward: r.loyalty_reward, progress: c.stamps % every, rewards_available: rewardsAvailable(r, c) } : null,
  };
}

const LANGS = ['hr', 'en', 'de'];

export async function createCard(
  db: Db, r: Restaurant, input: { name?: unknown; phone?: unknown; email?: unknown; language?: unknown },
): Promise<CardRow> {
  const name = String(input.name ?? '').trim().slice(0, 40);
  if (!name) throw new AppError(400, 'name_required', 'Upišite ime');
  const phone = normalizePhone(input.phone ? String(input.phone) : null);
  if (input.phone && !phone) throw new AppError(400, 'bad_phone', 'Neispravan broj telefona');
  const email = String(input.email ?? '').trim().toLowerCase() || null;
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new AppError(400, 'bad_email', 'Neispravan email');
  if (!phone && !email) throw new AppError(400, 'contact_required', 'Potreban je broj mobitela ili email');
  const language = LANGS.includes(String(input.language)) ? String(input.language) : r.default_language;

  return db.tx(async (t) => {
    // kontakt veže karticu uz gosta (pretraga u panelu, GDPR brisanje); ime gosta u bazi se ne mijenja i ne otkriva
    let guest = phone
      ? (await t.query('select id from guests where restaurant_id = $1 and phone = $2', [r.id, phone])).rows[0]
      : (await t.query('select id from guests where restaurant_id = $1 and lower(email) = $2 and anonymized_at is null order by id limit 1', [r.id, email])).rows[0];
    if (!guest) {
      guest = (await t.query(
        'insert into guests (restaurant_id, name, phone, email, language) values ($1,$2,$3,$4,$5) returning id', [r.id, name, phone, email, language],
      )).rows[0];
    }
    for (let i = 0; i < 5; i++) {
      try {
        return (await t.query<CardRow>(
          'insert into loyalty_cards (restaurant_id, guest_id, code, display_name, lang) values ($1,$2,$3,$4,$5) returning *',
          [r.id, guest.id, newCardCode(), name, LANGS.includes(language) ? language : 'hr'],
        )).rows[0];
      } catch (e: any) {
        if (!String(e?.message).includes('loyalty_cards_code_key')) throw e;
      }
    }
    throw new AppError(500, 'internal', 'Kartica nije napravljena');
  });
}

export async function cardByCode(db: Db, code: string): Promise<{ card: CardRow; r: Restaurant }> {
  const c = (await db.query<CardRow>('select * from loyalty_cards where code = $1', [String(code ?? '').trim().toUpperCase()])).rows[0];
  if (!c) throw new AppError(404, 'card_not_found', 'Kartica ne postoji');
  const r = (await db.query<Restaurant>('select * from restaurants where id = $1', [c.restaurant_id])).rows[0];
  return { card: c, r };
}

/** Jezik na kojem je gost spremio karticu u Wallet: na njemu se kartica i osvježava. */
export async function setCardLang(db: Db, card: CardRow, lang: string): Promise<void> {
  if (LANGS.includes(lang) && lang !== card.lang) await db.query('update loyalty_cards set lang = $2 where id = $1', [card.id, lang]);
}

async function cardOf(db: Db, r: Restaurant, code: string): Promise<CardRow> {
  const c = (await db.query<CardRow>('select * from loyalty_cards where restaurant_id = $1 and code = $2', [r.id, String(code ?? '').trim().toUpperCase()])).rows[0];
  if (!c) throw new AppError(404, 'card_not_found', 'Kartica ne postoji');
  return c;
}

/** Konobar upisuje posjet (najviše jedan dnevno po kartici; dan je radni dan restorana, ne kalendarski). */
export async function recordVisit(db: Db, r: Restaurant, code: string, today: string): Promise<CardRow> {
  const c = await cardOf(db, r, code);
  const row = (await db.query<CardRow>(
    `update loyalty_cards set visits = visits + 1, stamps = stamps + 1, last_manual_visit = $2
      where id = $1 and (last_manual_visit is null or last_manual_visit <> $2) returning *`, [c.id, today],
  )).rows[0];
  if (!row) throw new AppError(409, 'already_today', 'Posjet je danas već upisan');
  return row;
}

/** Gost iskoristi nagradu (npr. desert gratis). Jedan upit: ni dvostruki klik ne skida dvije nagrade. */
export async function redeemReward(db: Db, r: Restaurant, code: string): Promise<CardRow> {
  const c = await cardOf(db, r, code);
  const row = (await db.query<CardRow>(
    'update loyalty_cards set redeemed = redeemed + 1, stamps = stamps - $2 where id = $1 and $2 > 0 and stamps >= $2 returning *',
    [c.id, r.loyalty_every],
  )).rows[0];
  if (!row) throw new AppError(409, 'no_reward', 'Gost još nema nagradu');
  return row;
}

export async function adminCard(db: Db, r: Restaurant, code: string) {
  const c = await cardOf(db, r, code);
  const g = (await db.query('select id, name, phone, email from guests where id = $1', [c.guest_id])).rows[0];
  return { ...cardView(r, c), guest: g, last_manual_visit: c.last_manual_visit };
}
