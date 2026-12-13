// Faza 2: QR meni po stolu, narudžbe, poziv konobara, zahtjev za račun; ponuda dana.
import type { Db } from '../db.js';
import { isValidDate } from '../time.js';
import { AppError, type DiningTable } from './types.js';

export const EU_ALLERGENS = [
  'gluten', 'rakovi', 'jaja', 'riba', 'kikiriki', 'soja', 'mlijeko', 'orašasti plodovi',
  'celer', 'gorušica', 'sezam', 'sumpor', 'lupina', 'mekušci',
] as const;

/** Predložene oznake okusa i vrste: po njima AI konobar preporučuje ("pije mi se nešto slatko"). Mogu se upisati i druge. */
export const SUGGESTED_TAGS = [
  'slatko', 'kiselo', 'gorko', 'ljuto', 'osvježavajuće', 'lagano', 'zasitno', 'bezalkoholno', 'alkoholno', 'toplo', 'hladno',
  'vegansko', 'vegetarijansko', 'domaće', 'za djecu', 'preporuka kuće', 'sezonsko',
] as const;

export const SPECIALS_CATEGORY = 'Ponuda dana';
/** stope PDV-a u Hrvatskoj */
export const VAT_RATES = [0, 5, 13, 25];

export interface MenuItemInput {
  category: string;
  name: Record<string, string>;
  description?: Record<string, string>;
  price_cents: number;
  vat_rate?: number;
  allergens?: string[];
  available?: boolean;
  sort?: number;
  tags?: string[];
  /** ponuda dana: jelo vrijedi samo taj dan (GGGG-MM-DD); null = stalno u meniju */
  special_on?: string | null;
}

function cleanTags(tags: unknown): string[] {
  if (tags === undefined || tags === null) return [];
  if (!Array.isArray(tags) || tags.length > 12) throw new AppError(400, 'bad_tags', 'Oznake: popis od najviše 12');
  const out = [...new Set(tags.map((t) => String(t).trim().toLowerCase().slice(0, 30)).filter(Boolean))];
  // oznaka ide u panel i meni: samo slova, brojke, razmak i crtica
  if (out.some((t) => !/^[\p{L}\p{N}][\p{L}\p{N} '’.-]*$/u.test(t))) throw new AppError(400, 'bad_tags', 'Oznake: samo slova, brojke, razmak i crtica');
  return out;
}

export function validateMenuItem(m: MenuItemInput) {
  if (!m.category?.trim()) throw new AppError(400, 'category_required', 'Kategorija je obavezna');
  if (!m.name?.hr && !m.name?.en) throw new AppError(400, 'name_required', 'Naziv (hr ili en) je obavezan');
  if (!Number.isInteger(m.price_cents) || m.price_cents < 0) throw new AppError(400, 'bad_price', 'Cijena mora biti u centima');
  const bad = (m.allergens ?? []).filter((a) => !EU_ALLERGENS.includes(a as any));
  if (bad.length) throw new AppError(400, 'bad_allergen', `Nepoznati alergeni: ${bad.join(', ')}`);
  if (m.special_on != null && !isValidDate(String(m.special_on))) throw new AppError(400, 'bad_date', 'Datum ponude dana: GGGG-MM-DD');
  if (m.vat_rate !== undefined && !VAT_RATES.includes(Number(m.vat_rate))) throw new AppError(400, 'bad_vat', `PDV: ${VAT_RATES.join(', ')} %`);
}

export async function upsertMenuItem(db: Db, restaurantId: number, m: MenuItemInput, id?: number) {
  validateMenuItem(m);
  const vals = [
    restaurantId, m.category.trim(), JSON.stringify(m.name), JSON.stringify(m.description ?? {}), m.price_cents,
    m.vat_rate ?? 13, JSON.stringify(m.allergens ?? []), m.available ?? true, m.sort ?? 0,
    JSON.stringify(cleanTags(m.tags)), m.special_on ?? null,
  ];
  if (id) {
    const { rows } = await db.query(
      `update menu_items set category=$2, name=$3, description=$4, price_cents=$5, vat_rate=$6, allergens=$7, available=$8, sort=$9,
              tags=$10, special_on=$11
        where id = $12 and restaurant_id = $1 and archived_at is null returning *`, [...vals, id]);
    if (!rows[0]) throw new AppError(404, 'item_not_found', 'Stavka ne postoji');
    return rows[0];
  }
  return (
    await db.query(
      `insert into menu_items (restaurant_id, category, name, description, price_cents, vat_rate, allergens, available, sort, tags, special_on)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning *`, vals)
  ).rows[0];
}

/**
 * Briše jelo. Jelo koje je već bilo naručeno ostaje u bazi radi starih narudžbi i računa,
 * ali se arhivira: nestaje iz panela i menija. Vraća 'deleted' ili 'archived'.
 */
export async function deleteMenuItem(db: Db, restaurantId: number, id: number): Promise<'deleted' | 'archived'> {
  const item = (await db.query('select id from menu_items where id = $1 and restaurant_id = $2 and archived_at is null', [id, restaurantId])).rows[0];
  if (!item) throw new AppError(404, 'item_not_found', 'Stavka ne postoji');
  const used = (await db.query('select 1 from order_items where menu_item_id = $1 limit 1', [id])).rows.length > 0;
  if (!used) {
    await db.query('delete from menu_items where id = $1', [id]);
    return 'deleted';
  }
  await db.query('update menu_items set archived_at = now(), available = false where id = $1', [id]);
  return 'archived';
}

/** Stalni meni za panel (ponuda dana ima svoj popis). */
export async function adminMenu(db: Db, restaurantId: number) {
  return (await db.query(
    'select * from menu_items where restaurant_id = $1 and archived_at is null and special_on is null order by sort, category, id', [restaurantId],
  )).rows;
}

/** Ponuda dana od zadanog dana nadalje (danas i unaprijed upisani dani). */
export async function listSpecials(db: Db, restaurantId: number, from: string) {
  return (await db.query(
    'select * from menu_items where restaurant_id = $1 and archived_at is null and special_on >= $2 order by special_on, sort, id', [restaurantId, from],
  )).rows;
}

/** Ista ponuda kao neki drugi dan (npr. "kao jučer"). Vraća broj kopiranih jela. */
export async function copySpecials(db: Db, restaurantId: number, from: string, to: string): Promise<number> {
  if (!isValidDate(from) || !isValidDate(to)) throw new AppError(400, 'bad_date', 'Datum: GGGG-MM-DD');
  const { rows } = await db.query(
    `insert into menu_items (restaurant_id, category, name, description, price_cents, vat_rate, allergens, available, sort, tags, special_on)
     select restaurant_id, category, name, description, price_cents, vat_rate, allergens, true, sort, tags, $3::date
       from menu_items s where restaurant_id = $1 and special_on = $2 and archived_at is null
        and not exists (select 1 from menu_items x where x.restaurant_id = $1 and x.special_on = $3 and x.archived_at is null and x.name = s.name)
     returning id`,
    [restaurantId, from, to],
  );
  return rows.length;
}

/** Meni koji gost vidi danas: stalni meni + ponuda dana za taj dan (ponuda prva). */
export async function publicMenu(db: Db, restaurantId: number, today: string) {
  return (
    await db.query(
      `select id, category, name, description, price_cents, allergens, tags, (special_on is not null) as special from menu_items
        where restaurant_id = $1 and available and archived_at is null and (special_on is null or special_on = $2)
        order by (special_on is null), sort, category, id`, [restaurantId, today])
  ).rows;
}

export async function tableByQr(db: Db, qrToken: string): Promise<DiningTable & { slug: string; restaurant_name: string }> {
  const { rows } = await db.query(
    `select t.*, r.slug, r.name as restaurant_name from dining_tables t join restaurants r on r.id = t.restaurant_id
      where t.qr_token = $1 and t.active`, [qrToken]);
  if (!rows[0]) throw new AppError(404, 'table_not_found', 'Nepoznat QR kod');
  return rows[0];
}

export async function placeOrder(
  db: Db, qrToken: string,
  input: { kind?: 'order' | 'call_waiter' | 'request_bill'; items?: { menu_item_id: number; qty: number }[]; notes?: string; card_code?: string | null },
  today: string,
) {
  const table = await tableByQr(db, qrToken);
  const kind = input.kind ?? 'order';
  if (!['order', 'call_waiter', 'request_bill'].includes(kind)) throw new AppError(400, 'bad_kind', 'Nepoznata vrsta zahtjeva');
  const items = kind === 'order' ? input.items ?? [] : [];
  if (kind === 'order') {
    if (!items.length) throw new AppError(400, 'empty_order', 'Narudžba je prazna');
    if (items.length > 50 || items.some((i) => !Number.isInteger(i.qty) || i.qty < 1 || i.qty > 50))
      throw new AppError(400, 'bad_qty', 'Neispravna količina');
  }
  return db.tx(async (t) => {
    // spam zaštita: najviše 10 zahtjeva po stolu u 10 minuta
    const recent = (await t.query(
      `select count(*)::int as n from orders where table_id = $1 and created_at > now() - interval '10 minutes'`, [table.id],
    )).rows[0].n;
    if (recent >= 10) throw new AppError(429, 'too_many', 'Previše zahtjeva, pozovite konobara');
    const ids = items.map((i) => i.menu_item_id);
    const menu = ids.length
      ? (await t.query(
          `select * from menu_items where restaurant_id = $1 and available and archived_at is null and (special_on is null or special_on = $3) and id = any($2)`,
          [table.restaurant_id, ids, today])).rows
      : [];
    const byId = new Map(menu.map((m: any) => [m.id, m]));
    const missing = ids.filter((id) => !byId.has(id));
    if (missing.length) throw new AppError(409, 'item_unavailable', 'Neka jela više nisu dostupna');
    const total = items.reduce((s, i) => s + (byId.get(i.menu_item_id) as any).price_cents * i.qty, 0);
    // kartica gosta (ako ju je otvorio na ovom mobitelu): konobar vidi tko je
    const card = input.card_code
      ? (await t.query('select id from loyalty_cards where restaurant_id = $1 and code = $2', [table.restaurant_id, String(input.card_code).trim().toUpperCase()])).rows[0]
      : null;
    const order = (await t.query(
      `insert into orders (restaurant_id, table_id, kind, notes, total_cents, loyalty_card_id) values ($1,$2,$3,$4,$5,$6) returning *`,
      [table.restaurant_id, table.id, kind, (input.notes ?? '').slice(0, 500), total, card?.id ?? null],
    )).rows[0];
    for (const i of items) {
      const m: any = byId.get(i.menu_item_id);
      await t.query(
        `insert into order_items (order_id, menu_item_id, name, qty, unit_price_cents, vat_rate) values ($1,$2,$3,$4,$5,$6)`,
        [order.id, m.id, m.name.hr ?? m.name.en, i.qty, m.price_cents, m.vat_rate],
      );
    }
    return { ...order, table_label: table.label };
  });
}

export async function openOrders(db: Db, restaurantId: number) {
  const orders = (await db.query(
    `select o.*, t.label as table_label, lc.code as card_code, lc.display_name as card_name, lc.visits as card_visits, lc.redeemed as card_redeemed, lc.stamps as card_stamps
       from orders o join dining_tables t on t.id = o.table_id left join loyalty_cards lc on lc.id = o.loyalty_card_id
      where o.restaurant_id = $1 and o.status in ('new','accepted') order by o.created_at`, [restaurantId])).rows;
  for (const o of orders) {
    o.items = (await db.query('select name, qty, unit_price_cents from order_items where order_id = $1 order by id', [o.id])).rows;
  }
  return orders;
}

export async function setOrderStatus(db: Db, restaurantId: number, id: number, status: string) {
  if (!['accepted', 'served', 'paid', 'cancelled'].includes(status)) throw new AppError(400, 'bad_status', 'Nedozvoljen status');
  const { rows } = await db.query('update orders set status = $3 where id = $1 and restaurant_id = $2 returning *', [id, restaurantId, status]);
  if (!rows[0]) throw new AppError(404, 'order_not_found', 'Narudžba ne postoji');
  return rows[0];
}
