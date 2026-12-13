// Sadržaj kartice gosta i rezervacije za Google Wallet i Apple Wallet (isti podaci, dva formata).
import type { Db } from '../db.js';
import type { Deps } from '../deps.js';
import type { CardRow } from './loyalty.js';
import { cardView } from './loyalty.js';
import type { Reservation, Restaurant } from './types.js';
import { googleObjectId, googlePatch, googleRefresh, PASS_TEXT, type PassData } from './wallet.js';

const LOCALE = { hr: 'hr-HR', en: 'en-GB', de: 'de-DE' } as const;
export type Lang = keyof typeof LOCALE;
export const passLang = (x: unknown): Lang => (['hr', 'en', 'de'].includes(String(x)) ? String(x) as Lang : 'hr');

function contactBack(r: Restaurant, T: (typeof PASS_TEXT)[Lang]) {
  return [
    ...(r.address ? [{ key: 'address', label: T.address, value: r.address }] : []),
    ...(r.phone ? [{ key: 'phone', label: T.phone, value: r.phone }] : []),
  ];
}

export function cardPass(deps: Deps, r: Restaurant, card: CardRow, lang: Lang): PassData {
  const T = PASS_TEXT[lang];
  const base = deps.config.publicBaseUrl;
  const v = cardView(r, card);
  const program = v.program ? T.program.replace('{n}', String(v.program.every)).replace('{reward}', v.program.reward) : '';
  const fields = v.program
    ? [
        v.program.rewards_available > 0
          ? { key: 'visits', label: T.ready, value: v.program.reward }
          : { key: 'visits', label: T.visits, value: `${v.program.progress} / ${v.program.every}` },
        { key: 'reward', label: T.reward, value: program },
      ]
    : [{ key: 'visits', label: T.visits, value: String(card.visits) }];
  return {
    kind: 'card', serial: card.code, restaurantName: r.name, slug: r.slug, lang,
    title: card.display_name, subtitle: T.card, fields,
    back: [{ key: 'info', label: T.card, value: [program, T.cardInfo].filter(Boolean).join('\n') }, ...contactBack(r, T)],
    qr: `${base}/k/${card.code}`, altText: card.code,
    links: [{ uri: `${base}/b/${r.slug}?lang=${lang}`, label: T.book }],
    logoUrl: `${base}/static/wallet/logo-660.png`,
  };
}

/**
 * Novi broj posjeta na već spremljenoj Google kartici. Ide u pozadini i nikad ne ruši posao koji ga je pokrenuo.
 * Apple karticu gost preuzme ponovno s web kartice (Apple za osvježavanje traži poseban web servis).
 */
export function syncWalletCards(db: Db, deps: Deps, cards: CardRow[]): void {
  const g = deps.wallet?.google;
  if (!g || !cards.length) return;
  void (async () => {
    for (const c of cards) {
      try {
        const r = (await db.query<Restaurant>('select * from restaurants where id = $1', [c.restaurant_id])).rows[0];
        await googleRefresh(g, cardPass(deps, r, c, passLang(c.lang)), deps.fetch ?? fetch);
      } catch (e: any) {
        console.error('[wallet] Google kartica nije osvježena:', String(e?.message ?? e).slice(0, 200));
      }
    }
  })();
}

/** Rezervacija spremljena u Google Wallet: novi termin nakon izmjene, neaktivna nakon otkaza. Apple karticu gost preuzme ponovno. */
export function syncReservationPass(db: Db, deps: Deps, r: Restaurant, res: Reservation): void {
  const g = deps.wallet?.google;
  if (!g) return;
  void (async () => {
    try {
      const guest = (await db.query('select name, language from guests where id = $1', [res.guest_id])).rows[0];
      const pass = reservationPass(deps, r, res, guest?.name ?? '', passLang(guest?.language));
      if (['cancelled', 'expired', 'no_show'].includes(res.status)) await googlePatch(g, googleObjectId(g, pass), { state: 'INACTIVE' }, deps.fetch ?? fetch);
      else await googleRefresh(g, pass, deps.fetch ?? fetch);
    } catch (e: any) {
      console.error('[wallet] Google rezervacija nije osvježena:', String(e?.message ?? e).slice(0, 200));
    }
  })();
}

export function reservationPass(deps: Deps, r: Restaurant, res: Reservation, guestName: string, lang: Lang): PassData {
  const T = PASS_TEXT[lang];
  const base = deps.config.publicBaseUrl;
  const when = new Date(res.start_at).toLocaleString(LOCALE[lang], {
    timeZone: r.timezone, weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit',
  });
  const manage = `${base}/b/${r.slug}?code=${res.code}&lang=${lang}`;
  return {
    kind: 'reservation', serial: res.code, restaurantName: r.name, slug: r.slug, lang,
    title: guestName, subtitle: T.reservation,
    fields: [
      { key: 'when', label: `${T.date} · ${T.time}`, value: when },
      { key: 'guests', label: T.guests, value: String(res.party_size) },
      { key: 'code', label: T.code, value: res.code },
    ],
    back: contactBack(r, T),
    qr: manage, altText: res.code,
    links: [{ uri: manage, label: T.manage }],
    relevantDate: new Date(res.start_at).toISOString(),
    logoUrl: `${base}/static/wallet/logo-660.png`,
  };
}
