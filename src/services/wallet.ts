// Kartice za mobitel: Google Wallet (link sa potpisanim JWT-om) i Apple Wallet (.pkpass potpisan certifikatom).
// Oba rade samo kad su na serveru upisani ključevi; bez njih gost i dalje ima web karticu (/k/KOD).
import { createHash, createSign } from 'node:crypto';
import forge from 'node-forge';
import { zipStore } from './zip.js';

export interface GoogleWalletCfg {
  issuerId: string;
  /** servisni račun iz Google Clouda, pozvan u Google Pay & Wallet Console kao Developer */
  clientEmail: string;
  privateKeyPem: string;
  /** web adrese s kojih se otvara link (PUBLIC_BASE_URL) */
  origins: string[];
}

export interface AppleWalletCfg {
  passTypeId: string;       // npr. pass.com.opsisdalmatia.restoran
  teamId: string;
  certPem: string;          // Pass Type ID certifikat
  keyPem: string;           // njegov privatni ključ
  keyPassword?: string;
  wwdrPem: string;          // Appleov posrednički certifikat (WWDR)
  images: Record<string, Buffer>; // icon.png, icon@2x.png, …
}

export interface WalletCfg { google?: GoogleWalletCfg | null; apple?: AppleWalletCfg | null }

export interface PassField { key: string; label: string; value: string }
export interface PassData {
  kind: 'card' | 'reservation';
  serial: string;                       // kod kartice ili šifra rezervacije
  restaurantName: string;
  slug: string;
  lang: 'hr' | 'en' | 'de';
  title: string;                        // ime gosta ili "Rezervacija"
  subtitle: string;                     // "Kartica gosta" / datum rezervacije
  fields: PassField[];                  // prednja strana, najviše 4
  back: PassField[];                    // stražnja strana (adresa, telefon, uvjeti)
  qr: string;                           // adresa u QR kodu
  altText: string;                      // tekst ispod QR koda
  links: { uri: string; label: string }[];
  relevantDate?: string;                // ISO, za rezervaciju
  logoUrl: string;                      // javna https adresa (Google)
}

export const PASS_TEXT = {
  hr: { card: 'Kartica gosta', visits: 'Posjeta', reward: 'Nagrada', guest: 'Gost', reservation: 'Rezervacija', date: 'Datum', time: 'Vrijeme', guests: 'Osoba',
    code: 'Šifra', address: 'Adresa', phone: 'Telefon', book: 'Rezerviraj stol', manage: 'Izmijeni ili otkaži', program: 'Svaki {n}. posjet: {reward}', ready: 'Nagrada vas čeka',
    cardInfo: 'Pokažite karticu konobaru: posjet se zapisuje, a nagradu dobivate na licu mjesta.' },
  en: { card: 'Guest card', visits: 'Visits', reward: 'Reward', guest: 'Guest', reservation: 'Reservation', date: 'Date', time: 'Time', guests: 'Guests',
    code: 'Code', address: 'Address', phone: 'Phone', book: 'Book a table', manage: 'Change or cancel', program: 'Every {n}th visit: {reward}', ready: 'Your reward is waiting',
    cardInfo: 'Show the card to your waiter: the visit is recorded and you get your reward on the spot.' },
  de: { card: 'Gästekarte', visits: 'Besuche', reward: 'Prämie', guest: 'Gast', reservation: 'Reservierung', date: 'Datum', time: 'Uhrzeit', guests: 'Personen',
    code: 'Code', address: 'Adresse', phone: 'Telefon', book: 'Tisch reservieren', manage: 'Ändern oder stornieren', program: 'Jeder {n}. Besuch: {reward}', ready: 'Ihre Prämie wartet',
    cardInfo: 'Zeigen Sie die Karte dem Kellner: Der Besuch wird erfasst und die Prämie gibt es vor Ort.' },
} as const;

const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64url');
const idPart = (s: string) => s.replace(/[^A-Za-z0-9._-]/g, '-');

function signRs256(claims: object, privateKeyPem: string): string {
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify(claims));
  const sig = createSign('RSA-SHA256').update(`${head}.${body}`).sign(privateKeyPem);
  return `${head}.${body}.${b64url(sig)}`;
}

export const googleClassId = (cfg: GoogleWalletCfg, slug: string) => `${cfg.issuerId}.opsis-${idPart(slug)}`;
export const googleObjectId = (cfg: GoogleWalletCfg, p: Pick<PassData, 'kind' | 'slug' | 'serial'>) =>
  `${cfg.issuerId}.${p.kind}-${idPart(p.slug)}-${idPart(p.serial)}`;

const loc = (lang: string, value: string) => ({ defaultValue: { language: lang, value } });

/** Objekt kartice za Google Wallet (generic pass). */
export function googleObject(cfg: GoogleWalletCfg, p: PassData) {
  return {
    id: googleObjectId(cfg, p),
    classId: googleClassId(cfg, p.slug),
    state: 'ACTIVE',
    cardTitle: loc(p.lang, p.restaurantName),
    subheader: loc(p.lang, p.subtitle),
    header: loc(p.lang, p.title),
    hexBackgroundColor: '#1e4d43',
    logo: { sourceUri: { uri: p.logoUrl }, contentDescription: loc(p.lang, p.restaurantName) },
    barcode: { type: 'QR_CODE', value: p.qr, alternateText: p.altText },
    // Google prikazuje najviše dva tekstualna retka
    textModulesData: p.fields.slice(0, 2).map((f) => ({ id: f.key, header: f.label, body: f.value })),
    linksModuleData: { uris: p.links.slice(0, 4).map((l, i) => ({ id: `l${i}`, uri: l.uri, description: l.label })) },
  };
}

/** Link "Dodaj u Google Wallet": klasa i kartica se stvore kad ih gost spremi. */
export function googleSaveUrl(cfg: GoogleWalletCfg, p: PassData, now = new Date()): string {
  const jwt = signRs256({
    iss: cfg.clientEmail, aud: 'google', typ: 'savetowallet', iat: Math.floor(now.getTime() / 1000), origins: cfg.origins,
    payload: { genericClasses: [{ id: googleClassId(cfg, p.slug) }], genericObjects: [googleObject(cfg, p)] },
  }, cfg.privateKeyPem);
  return `https://pay.google.com/gp/v/save/${jwt}`;
}

let token: { value: string; until: number; email: string } | null = null;
async function googleToken(cfg: GoogleWalletCfg, fetchFn: typeof fetch): Promise<string> {
  if (token && token.email === cfg.clientEmail && token.until > Date.now() + 60_000) return token.value;
  const iat = Math.floor(Date.now() / 1000);
  const assertion = signRs256({ iss: cfg.clientEmail, scope: 'https://www.googleapis.com/auth/wallet_object.issuer',
    aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 }, cfg.privateKeyPem);
  const res = await fetchFn('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(),
  });
  const d: any = await res.json().catch(() => ({}));
  if (!res.ok || !d.access_token) throw new Error(`Google token: ${res.status} ${d.error ?? ''}`);
  token = { value: d.access_token, until: Date.now() + (Number(d.expires_in) || 3600) * 1000, email: cfg.clientEmail };
  return token.value;
}

const API = 'https://walletobjects.googleapis.com/walletobjects/v1';
async function googleCall(cfg: GoogleWalletCfg, fetchFn: typeof fetch, method: string, path: string, body?: unknown) {
  return fetchFn(`${API}${path}`, {
    method, headers: { authorization: `Bearer ${await googleToken(cfg, fetchFn)}`, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

/** Djelomična izmjena spremljene kartice. Vraća false ako je gost karticu nije spremio (Google vrati 404). */
export async function googlePatch(cfg: GoogleWalletCfg, objectId: string, body: unknown, fetchFn: typeof fetch = fetch): Promise<boolean> {
  const res = await googleCall(cfg, fetchFn, 'PATCH', `/genericObject/${encodeURIComponent(objectId)}`, body);
  if (res.status === 404) return false;
  if (!res.ok) throw new Error(`Google Wallet ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return true;
}

/** Osvježi već spremljenu Google karticu (novi broj posjeta, novi termin rezervacije). */
export async function googleRefresh(cfg: GoogleWalletCfg, p: PassData, fetchFn: typeof fetch = fetch): Promise<boolean> {
  const obj = googleObject(cfg, p);
  return googlePatch(cfg, obj.id, { header: obj.header, subheader: obj.subheader, textModulesData: obj.textModulesData, barcode: obj.barcode }, fetchFn);
}

const classesDone = new Set<string>();
/**
 * Link "Dodaj u Google Wallet" kako ga Google preporučuje: klasa i kartica se prvo spreme preko API-ja,
 * a u link ide samo ID kartice (kratak link, i postojeća kartica dobije svježe podatke).
 * Ako API ne uspije, link nosi cijelu karticu (dulji, ali radi).
 */
export async function googleSaveLink(cfg: GoogleWalletCfg, p: PassData, now = new Date(), fetchFn: typeof fetch = fetch): Promise<string> {
  try {
    const classId = googleClassId(cfg, p.slug);
    if (!classesDone.has(`${cfg.clientEmail}|${classId}`)) {
      const c = await googleCall(cfg, fetchFn, 'POST', '/genericClass', { id: classId });
      if (!c.ok && c.status !== 409) throw new Error(`klasa: ${c.status}`);
      classesDone.add(`${cfg.clientEmail}|${classId}`);
    }
    const obj = googleObject(cfg, p);
    const o = await googleCall(cfg, fetchFn, 'POST', '/genericObject', obj);
    if (o.status === 409) await googlePatch(cfg, obj.id, obj, fetchFn);
    else if (!o.ok) throw new Error(`kartica: ${o.status}`);
    const jwt = signRs256({
      iss: cfg.clientEmail, aud: 'google', typ: 'savetowallet', iat: Math.floor(now.getTime() / 1000), origins: cfg.origins,
      payload: { genericObjects: [{ id: obj.id }] },
    }, cfg.privateKeyPem);
    return `https://pay.google.com/gp/v/save/${jwt}`;
  } catch (e: any) {
    console.error('[wallet] Google API nije uspio, link nosi cijelu karticu:', String(e?.message ?? e).slice(0, 200));
    return googleSaveUrl(cfg, p, now);
  }
}

const rgb = (hex: string) => `rgb(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)})`;

/** pass.json za Apple Wallet: kartica gosta = storeCard, rezervacija = eventTicket. */
export function applePassJson(cfg: AppleWalletCfg, p: PassData) {
  const [primary, ...more] = p.fields;
  const style = {
    headerFields: p.kind === 'reservation' && more.length ? [more[more.length - 1]] : [],
    primaryFields: [primary],
    secondaryFields: (p.kind === 'reservation' ? more.slice(0, -1) : more).slice(0, 3),
    auxiliaryFields: p.kind === 'card' ? [{ key: 'name', label: PASS_TEXT[p.lang].guest, value: p.title }] : [],
    backFields: [...p.back, ...p.links.map((l, i) => ({ key: `link${i}`, label: l.label, value: l.uri }))],
  };
  return {
    formatVersion: 1,
    passTypeIdentifier: cfg.passTypeId,
    teamIdentifier: cfg.teamId,
    serialNumber: `${p.kind}-${p.slug}-${p.serial}`,
    organizationName: p.restaurantName,
    description: `${p.restaurantName}: ${p.subtitle}`,
    logoText: p.restaurantName,
    backgroundColor: rgb('#1e4d43'),
    foregroundColor: rgb('#ffffff'),
    labelColor: rgb('#e9c46a'),
    barcodes: [{ format: 'PKBarcodeFormatQR', message: p.qr, messageEncoding: 'iso-8859-1', altText: p.altText }],
    barcode: { format: 'PKBarcodeFormatQR', message: p.qr, messageEncoding: 'iso-8859-1', altText: p.altText },
    ...(p.relevantDate ? { relevantDate: p.relevantDate } : {}),
    [p.kind === 'card' ? 'storeCard' : 'eventTicket']: style,
  };
}

/** Potpisani .pkpass: ZIP s pass.json, slikama, manifest.json (SHA-1 svake datoteke) i odvojenim PKCS #7 potpisom manifesta. */
export function applePkpass(cfg: AppleWalletCfg, p: PassData, now = new Date()): Buffer {
  const files: Record<string, Buffer> = { 'pass.json': Buffer.from(JSON.stringify(applePassJson(cfg, p))), ...cfg.images };
  const manifest: Record<string, string> = {};
  for (const [name, data] of Object.entries(files)) manifest[name] = createHash('sha1').update(data).digest('hex');
  const manifestBuf = Buffer.from(JSON.stringify(manifest));

  const cert = forge.pki.certificateFromPem(cfg.certPem);
  const wwdr = forge.pki.certificateFromPem(cfg.wwdrPem);
  const key = cfg.keyPassword ? forge.pki.decryptRsaPrivateKey(cfg.keyPem, cfg.keyPassword) : forge.pki.privateKeyFromPem(cfg.keyPem);
  if (!key) throw new Error('Apple Wallet: privatni ključ se ne može otvoriti (kriva lozinka?)');
  const p7 = forge.pkcs7.createSignedData();
  p7.content = forge.util.createBuffer(manifestBuf.toString('binary'));
  p7.addCertificate(cert);
  p7.addCertificate(wwdr);
  p7.addSigner({
    key, certificate: cert, digestAlgorithm: forge.pki.oids.sha256,
    authenticatedAttributes: [
      { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
      { type: forge.pki.oids.messageDigest },
      { type: forge.pki.oids.signingTime, value: now as any },
    ],
  });
  p7.sign({ detached: true });
  const signature = Buffer.from(forge.asn1.toDer(p7.toAsn1()).getBytes(), 'binary');
  return zipStore([
    ...Object.entries(files).map(([name, data]) => ({ name, data })),
    { name: 'manifest.json', data: manifestBuf },
    { name: 'signature', data: signature },
  ]);
}
