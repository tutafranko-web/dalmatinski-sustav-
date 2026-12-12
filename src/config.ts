// Provjera varijabli okoline prije pokretanja u produkciji: bolje da se server ne digne nego da tiho radi krivo.
import type { WalletCfg } from './services/wallet.js';

type Env = Record<string, string | undefined>;

export interface ConfigReport { errors: string[]; warnings: string[] }

/** Greške zaustavljaju pokretanje kad je NODE_ENV=production; upozorenja se samo ispišu. */
export function checkProductionEnv(env: Env): ConfigReport {
  const errors: string[] = [], warnings: string[] = [];

  if (!env.DATABASE_URL) errors.push('DATABASE_URL nije postavljen: sve rezervacije bi se izgubile kod restarta.');
  if ((env.SUPER_ADMIN_KEY ?? '').length < 24) errors.push('SUPER_ADMIN_KEY mora imati barem 24 znaka (npr. openssl rand -base64 36).');
  if (!/^https:\/\/[^/]+/.test(env.PUBLIC_BASE_URL ?? '')) errors.push('PUBLIC_BASE_URL mora biti puna https adresa: ide u poruke gostima i u Stripe.');
  if (env.META_ACCESS_TOKEN && !env.META_APP_SECRET) errors.push('META_APP_SECRET nedostaje: bez njega bi bilo tko mogao slati lažne WhatsApp poruke u sustav.');
  if (env.META_ACCESS_TOKEN && !env.META_VERIFY_TOKEN) errors.push('META_VERIFY_TOKEN nedostaje: Meta ne može potvrditi webhook.');
  if (env.STRIPE_SECRET_KEY && !env.STRIPE_WEBHOOK_SECRET) errors.push('STRIPE_WEBHOOK_SECRET nedostaje: garancije karticom se nikad ne bi potvrdile.');
  if (env.VOICE_SHARED_SECRET && env.VOICE_SHARED_SECRET.length < 16) errors.push('VOICE_SHARED_SECRET je prekratak (barem 16 znakova).');
  if (env.SMTP_URL && !env.MAIL_FROM) errors.push('MAIL_FROM nedostaje uz SMTP_URL.');

  if (!env.SMTP_URL && !env.META_ACCESS_TOKEN) warnings.push('Nema ni SMTP-a ni WhatsAppa: gosti neće dobivati potvrde.');
  if (!env.ANTHROPIC_API_KEY) warnings.push('ANTHROPIC_API_KEY nije postavljen: chatbot je isključen.');
  if (!env.VOICE_SHARED_SECRET && !env.RETELL_API_KEY) warnings.push('Nema VOICE_SHARED_SECRET ni RETELL_API_KEY: voice agent je isključen.');
  if (!env.INFOBIP_API_KEY) warnings.push('INFOBIP_API_KEY nije postavljen: SMS je isključen.');
  if (env.INFOBIP_API_KEY && !/^https:\/\//.test(env.INFOBIP_BASE_URL ?? 'https://')) errors.push('INFOBIP_BASE_URL mora biti https adresa (Infobip → API keys).');
  if (!env.STRIPE_SECRET_KEY) warnings.push('STRIPE_SECRET_KEY nije postavljen: garancija karticom je isključena.');
  if (env.SEED_DEMO === 'true') warnings.push('SEED_DEMO=true: demo restoran ima javno poznat ključ (demo-key).');
  if (env.FISCAL_ENABLED === 'true') warnings.push('FISCAL_ENABLED=true: fiskalizacija je uključena na serveru.');

  const google = ['GOOGLE_WALLET_ISSUER_ID', 'GOOGLE_WALLET_SERVICE_ACCOUNT_JSON'].filter((k) => env[k]);
  if (google.length === 1) errors.push('Google Wallet: trebaju i GOOGLE_WALLET_ISSUER_ID i GOOGLE_WALLET_SERVICE_ACCOUNT_JSON.');
  if (google.length === 2) { try { googleAccount(env.GOOGLE_WALLET_SERVICE_ACCOUNT_JSON!); } catch (e: any) { errors.push(`GOOGLE_WALLET_SERVICE_ACCOUNT_JSON: ${e.message}`); } }
  if (!google.length) warnings.push('Google Wallet nije podešen: gost ima web karticu, bez gumba za Google Wallet.');
  const apple = APPLE_KEYS.filter((k) => env[k]);
  if (apple.length && apple.length < APPLE_KEYS.length) errors.push(`Apple Wallet: nedostaje ${APPLE_KEYS.filter((k) => !env[k]).join(', ')}.`);
  if (!apple.length) warnings.push('Apple Wallet nije podešen: gost ima web karticu, bez gumba za Apple Wallet.');

  return { errors, warnings };
}

const APPLE_KEYS = ['APPLE_PASS_TYPE_ID', 'APPLE_TEAM_ID', 'APPLE_PASS_CERT_PEM', 'APPLE_PASS_KEY_PEM', 'APPLE_WWDR_PEM'];

/** JSON ključ servisnog računa: zalijepljen kao JSON ili kao base64 (jedan redak u .env). */
function googleAccount(raw: string): { client_email: string; private_key: string } {
  const text = raw.trim().startsWith('{') ? raw.trim() : Buffer.from(raw.trim(), 'base64').toString('utf8');
  let j: any;
  try { j = JSON.parse(text); } catch { throw new Error('nije ispravan JSON (zalijepite cijelu datoteku ključa ili njen base64)'); }
  if (!j.client_email || !j.private_key) throw new Error('u JSON-u nema client_email ili private_key');
  return j;
}

/** Wallet iz .env; slike (icon.png, logo.png…) daje pozivatelj. Bez ključeva vraća prazno i gost ima samo web karticu. */
export function walletFromEnv(env: Env, publicBaseUrl: string, images: Record<string, Buffer>): WalletCfg {
  const out: WalletCfg = { google: null, apple: null };
  if (env.GOOGLE_WALLET_ISSUER_ID && env.GOOGLE_WALLET_SERVICE_ACCOUNT_JSON) {
    const a = googleAccount(env.GOOGLE_WALLET_SERVICE_ACCOUNT_JSON);
    out.google = { issuerId: env.GOOGLE_WALLET_ISSUER_ID.trim(), clientEmail: a.client_email, privateKeyPem: a.private_key, origins: [publicBaseUrl] };
  }
  if (APPLE_KEYS.every((k) => env[k])) {
    out.apple = {
      passTypeId: env.APPLE_PASS_TYPE_ID!.trim(), teamId: env.APPLE_TEAM_ID!.trim(),
      certPem: pemFromEnv(env.APPLE_PASS_CERT_PEM)!, keyPem: pemFromEnv(env.APPLE_PASS_KEY_PEM)!, wwdrPem: pemFromEnv(env.APPLE_WWDR_PEM)!,
      keyPassword: env.APPLE_PASS_KEY_PASSWORD || undefined, images,
    };
  }
  return out;
}

/** docker env_file ne podržava više redaka, pa se PEM upisuje u jednom retku s \n. */
export function pemFromEnv(value?: string): string | undefined {
  return value ? value.replace(/\\n/g, '\n') : undefined;
}
