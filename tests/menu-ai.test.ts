import { createHash, generateKeyPairSync, verify } from 'node:crypto';
import forge from 'node-forge';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';
import { buildApp } from '../src/server.js';
import type { LLM } from '../src/deps.js';
import { unzipStore } from '../src/services/zip.js';
import { walletFromEnv, checkProductionEnv } from '../src/config.js';

const H = { authorization: 'Bearer admin-key' };

function scriptedLLM(steps: any[]): LLM & { calls: any[]; steps: any[] } {
  const calls: any[] = [];
  return {
    calls, steps,
    async create(params) {
      calls.push(JSON.parse(JSON.stringify(params)));
      return steps.shift() ?? { content: [{ type: 'text', text: 'kraj' }], stop_reason: 'end_turn' };
    },
  };
}
const toolUse = (name: string, input: any) => ({ content: [{ type: 'tool_use', id: 'tu1', name, input }], stop_reason: 'tool_use' });
const text = (t: string) => ({ content: [{ type: 'text', text: t }], stop_reason: 'end_turn' });

async function app0(llm: LLM | null = null) {
  const s = await setup({ llm });
  const app = await buildApp(s.db, s.deps);
  const staffKey = (await app.inject({ method: 'POST', url: '/api/admin/konoba-test/staff', headers: H, payload: { name: 'Kuhar' } })).json().key;
  const add = (p: any) => app.inject({ method: 'POST', url: '/api/admin/konoba-test/menu', headers: H, payload: { price_cents: 500, ...p } }).then((r: any) => r.json());
  const rozata = await add({ category: 'Deserti', name: { hr: 'Rožata', en: 'Custard pudding' }, price_cents: 600, allergens: ['jaja', 'mlijeko'], tags: ['slatko'] });
  const prosek = await add({ category: 'Pića', name: { hr: 'Prošek 0,1 l' }, price_cents: 450, allergens: ['sumpor'], tags: ['slatko', 'alkoholno'], description: { hr: 'desertno vino' } });
  const voda = await add({ category: 'Pića', name: { hr: 'Voda' }, price_cents: 300, tags: ['bezalkoholno'] });
  return { ...s, app, staff: { authorization: `Bearer ${staffKey}` }, rozata, prosek, voda };
}

describe('ponuda dana', () => {
  it('konobar je dodaje za danas; vidi se samo taj dan i prva je u meniju; stalni meni je ne miješa', async () => {
    const { app, staff, setNow } = await app0();
    const today = await app.inject({ method: 'POST', url: '/api/admin/konoba-test/specials', headers: staff,
      payload: { name: { hr: 'Brudet od škarpine' }, price_cents: 2200, allergens: ['riba'] } });
    expect(today.statusCode).toBe(201);
    expect(today.json()).toMatchObject({ category: 'Ponuda dana', special_on: '2026-07-10' });
    const tomorrow = (await app.inject({ method: 'POST', url: '/api/admin/konoba-test/specials', headers: staff,
      payload: { name: { hr: 'Peka' }, price_cents: 2500, special_on: '2026-07-11' } })).json();
    expect((await app.inject({ method: 'POST', url: '/api/admin/konoba-test/specials', headers: staff,
      payload: { name: { hr: 'Staro' }, price_cents: 100, special_on: '2026-07-09' } })).json().error).toBe('bad_date');

    const menu = (await app.inject({ url: '/api/qr/qr1' })).json();
    expect(menu.menu[0]).toMatchObject({ name: { hr: 'Brudet od škarpine' }, special: true });
    expect(menu.menu.map((m: any) => m.name.hr)).not.toContain('Peka');
    expect(menu).toMatchObject({ chat_enabled: false, loyalty: { every: 0 }, wallet: { google: false, apple: false } });
    expect((await app.inject({ url: '/api/admin/konoba-test/menu', headers: H })).json().map((m: any) => m.name.hr)).toEqual(['Rožata', 'Prošek 0,1 l', 'Voda']);
    const list = (await app.inject({ url: '/api/admin/konoba-test/specials', headers: staff })).json();
    expect(list).toMatchObject({ today: '2026-07-10', ai: false });
    expect(list.items.map((m: any) => m.name.hr)).toEqual(['Brudet od škarpine', 'Peka']);

    // narudžba: današnja ponuda da, sutrašnja ne
    const ok = await app.inject({ method: 'POST', url: '/api/qr/qr1/orders', payload: { items: [{ menu_item_id: today.json().id, qty: 1 }] } });
    expect(ok.statusCode).toBe(201);
    const no = await app.inject({ method: 'POST', url: '/api/qr/qr1/orders', payload: { items: [{ menu_item_id: tomorrow.id, qty: 1 }] } });
    expect(no.json().error).toBe('item_unavailable');

    // sutra: ponuda se kopira "kao jučer", a jučerašnja nestaje
    setNow(new Date('2026-07-11T08:00:00Z'));
    const copied = (await app.inject({ method: 'POST', url: '/api/admin/konoba-test/specials/copy', headers: staff, payload: { from: '2026-07-10' } })).json();
    expect(copied.copied).toBe(1);
    const names = (await app.inject({ url: '/api/qr/qr1' })).json().menu.filter((m: any) => m.special).map((m: any) => m.name.hr).sort();
    expect(names).toEqual(['Brudet od škarpine', 'Peka']);
  });

  it('konobar ne može kroz ponudu dana mijenjati stalni meni; brisanje ponude radi', async () => {
    const { app, staff, rozata } = await app0();
    expect((await app.inject({ method: 'PUT', url: `/api/admin/konoba-test/specials/${rozata.id}`, headers: staff, payload: { price_cents: 1 } })).statusCode).toBe(404);
    expect((await app.inject({ method: 'DELETE', url: `/api/admin/konoba-test/specials/${rozata.id}`, headers: staff })).statusCode).toBe(404);
    const sp = (await app.inject({ method: 'POST', url: '/api/admin/konoba-test/specials', headers: staff, payload: { name: { hr: 'Tiramisu' }, price_cents: 600 } })).json();
    const up = await app.inject({ method: 'PUT', url: `/api/admin/konoba-test/specials/${sp.id}`, headers: staff, payload: { price_cents: 650, tags: ['Slatko'] } });
    expect(up.json()).toMatchObject({ price_cents: 650, tags: ['slatko'], special_on: '2026-07-10', category: 'Ponuda dana' });
    expect((await app.inject({ method: 'DELETE', url: `/api/admin/konoba-test/specials/${sp.id}`, headers: staff })).json().result).toBe('deleted');
  });

  it('PDV samo hrvatske stope, oznake bez HTML-a, ponuda vrijedi i iza ponoći, "ista kao jučer" ne udvostručuje', async () => {
    const { app, staff, setNow } = await app0();
    const sp = (p: any) => app.inject({ method: 'POST', url: '/api/admin/konoba-test/specials', headers: staff, payload: { name: { hr: 'Fritule' }, price_cents: 500, ...p } });
    expect((await sp({ vat_rate: 'abc' })).json().error).toBe('bad_vat');
    expect((await sp({ vat_rate: 7 })).json().error).toBe('bad_vat');
    expect((await sp({ tags: ['<img src=x onerror=alert(1)>'] })).json().error).toBe('bad_tags');
    expect((await app.inject({ method: 'POST', url: '/api/admin/konoba-test/menu', headers: H,
      payload: { category: 'Deserti', name: { hr: 'X' }, price_cents: 1, tags: ['<svg onload=x>'] } })).json().error).toBe('bad_tags');
    const ok = (await sp({ tags: ['slatko', 'preporuka kuće'], vat_rate: 13 })).json();
    expect(ok.tags).toEqual(['slatko', 'preporuka kuće']);

    // 01:30 lokalno: kuhinja još radi jučerašnju večer, ponuda vrijedi i naručuje se
    setNow(new Date('2026-07-10T23:30:00Z'));
    expect((await app.inject({ url: '/api/qr/qr1' })).json().menu[0]).toMatchObject({ name: { hr: 'Fritule' }, special: true });
    expect((await app.inject({ method: 'POST', url: '/api/qr/qr1/orders', payload: { items: [{ menu_item_id: ok.id, qty: 1 }] } })).statusCode).toBe(201);

    setNow(new Date('2026-07-11T08:00:00Z'));
    expect((await app.inject({ url: '/api/qr/qr1' })).json().menu.some((m: any) => m.special)).toBe(false);
    const copy = () => app.inject({ method: 'POST', url: '/api/admin/konoba-test/specials/copy', headers: staff, payload: { from: '2026-07-10' } }).then((r: any) => r.json().copied);
    expect(await copy()).toBe(1);
    expect(await copy()).toBe(0);
  });

  it('brzi unos: AI pretvori poruku u stavke, cijenu ne izmišlja, nepoznate alergene odbaci', async () => {
    const llm = scriptedLLM([toolUse('ponuda_dana', { items: [
      { name_hr: 'Brudet od škarpine', name_en: 'Scorpion fish stew', name_de: 'Drachenkopf-Eintopf', price_eur: 22, allergens: ['riba', 'izmišljeno'], tags: ['Domaće'] },
      { name_hr: 'Tiramisu', price_eur: null, allergens: ['jaja', 'mlijeko', 'gluten'], tags: ['slatko'] },
    ] })]);
    const { app, staff } = await app0(llm);
    const r = (await app.inject({ method: 'POST', url: '/api/admin/konoba-test/specials/parse', headers: staff, payload: { text: 'danas brudet od skarpine 22e i tiramisu' } })).json();
    expect(r.items).toEqual([
      { name: { hr: 'Brudet od škarpine', en: 'Scorpion fish stew', de: 'Drachenkopf-Eintopf' }, description: {}, price_cents: 2200, allergens: ['riba'], tags: ['domaće'] },
      { name: { hr: 'Tiramisu' }, description: {}, price_cents: null, allergens: ['jaja', 'mlijeko', 'gluten'], tags: ['slatko'] },
    ]);
    expect(llm.calls[0].tool_choice).toEqual({ type: 'tool', name: 'ponuda_dana' });
    expect(llm.calls[0].messages[0].content).toBe('danas brudet od skarpine 22e i tiramisu');
  });
});

describe('AI konobar u QR meniju', () => {
  it('zna meni i današnju ponudu, preporuči slatko piće kao karticu, nepostojeće stavke odbaci', async () => {
    const llm = scriptedLLM([]);
    const { app, staff, prosek, rozata } = await app0(llm);
    await app.inject({ method: 'POST', url: '/api/admin/konoba-test/specials', headers: staff, payload: { name: { hr: 'Fritule' }, price_cents: 500, tags: ['slatko'] } });
    await app.inject({ method: 'POST', url: '/api/admin/konoba-test/specials', headers: staff, payload: { name: { hr: 'Sutrašnja peka' }, price_cents: 500, special_on: '2026-07-11' } });
    llm.steps.push(
      { content: [{ type: 'text', text: 'Za nešto slatko preporučujem:' }, { type: 'tool_use', id: 'a', name: 'show_items', input: { items: [{ id: prosek.id, reason: 'slatko desertno vino' }, { id: 99999, reason: 'ne postoji' }] } }], stop_reason: 'tool_use' },
      text('Prošek je naš domaći desertni liker, a uz njega ide rožata.'),
    );

    expect((await app.inject({ url: '/api/qr/qr1' })).json().chat_enabled).toBe(true);
    const res = await app.inject({ method: 'POST', url: '/api/qr/qr1/chat', payload: { sessionId: 'sesija-stol-1', message: 'Pije mi se nešto slatko', lang: 'en' } });
    expect(res.statusCode).toBe(200);
    const d = res.json();
    expect(d.reply).toBe('Prošek je naš domaći desertni liker, a uz njega ide rožata.');
    expect(d.suggestions).toEqual([{ id: prosek.id, reason: 'slatko desertno vino', name: { hr: 'Prošek 0,1 l' }, price_cents: 450, allergens: ['sumpor'], special: false }]);

    const sys = llm.calls[0].system as string;
    expect(sys).toContain('stolom 1');
    expect(sys).toContain('engleski');
    expect(sys).toContain(`#${prosek.id} | Pića | Prošek 0,1 l | 4,50 € | opis: desertno vino | alergeni: sumpor | oznake: slatko, alkoholno`);
    expect(sys).toContain(`#${rozata.id} | Deserti | Rožata / EN: Custard pudding`);
    expect(sys).toMatch(/Ponuda dana:\n#\d+ \| PONUDA DANA \| Fritule/);
    expect(sys).not.toContain('Sutrašnja peka');
    expect(sys).toContain('Nikad ne tvrdi da je nešto sigurno za alergičare');
    expect(llm.calls[0].tools[0].name).toBe('show_items');
    // drugi krug vidi rezultat alata, i grešku za nepostojeću stavku
    const result = llm.calls[1].messages.at(-1).content[0];
    expect(JSON.parse(result.content)).toEqual({ prikazano: ['Prošek 0,1 l'], greska: 'Nema u današnjem meniju: 99999' });
  });

  it('bez AI ključa javlja da nije podešen; loš sessionId se odbija', async () => {
    const { app } = await app0(null);
    expect((await app.inject({ method: 'POST', url: '/api/qr/qr1/chat', payload: { sessionId: 'sesija-stol-1', message: 'bok' } })).json().error).toBe('chat_disabled');
    const llmApp = await app0(scriptedLLM([text('Bok!')]));
    expect((await llmApp.app.inject({ method: 'POST', url: '/api/qr/qr1/chat', payload: { sessionId: 'x', message: 'bok' } })).json().error).toBe('bad_session');
    expect((await llmApp.app.inject({ method: 'POST', url: '/api/qr/nema/chat', payload: { sessionId: 'sesija-stol-1', message: 'bok' } })).statusCode).toBe(404);
  });
});

describe('kartica gosta', () => {
  it('gost je otvori sa stola; posjet upisuje konobar jednom po radnom danu; nagrada svaki treći', async () => {
    const { app, staff, db, setNow } = await app0();
    const visit = (code: string) => app.inject({ method: 'POST', url: `/api/admin/konoba-test/loyalty/${code}/visit`, headers: staff });
    const redeem = (code: string) => app.inject({ method: 'POST', url: `/api/admin/konoba-test/loyalty/${code}/redeem`, headers: staff });
    const c = await app.inject({ method: 'POST', url: '/api/qr/qr1/card', payload: { name: 'Ana', phone: '098 123 4567', language: 'hr' } });
    expect(c.statusCode).toBe(201);
    const card = c.json();
    expect(card).toMatchObject({ name: 'Ana', visits: 0, program: null, restaurant: { name: 'Konoba Test' } });
    expect(card.code).toMatch(/^[A-Z2-9]{10}$/);
    // isti kontakt: nova kartica, bez odgovora koji bi otkrio da gost već postoji
    const other = await app.inject({ method: 'POST', url: '/api/qr/qr1/card', payload: { name: 'Netko', phone: '+385981234567' } });
    expect(other.statusCode).toBe(201);
    expect(other.json()).toMatchObject({ name: 'Netko', visits: 0 });
    expect(other.json().code).not.toBe(card.code);
    expect((await app.inject({ method: 'POST', url: '/api/qr/qr1/card', payload: { name: 'Bez kontakta' } })).json().error).toBe('contact_required');

    await app.inject({ method: 'PUT', url: '/api/admin/konoba-test/settings', headers: H, payload: { loyalty_every: 3, loyalty_reward: 'desert gratis' } });
    expect((await app.inject({ method: 'PUT', url: '/api/admin/konoba-test/settings', headers: H, payload: { loyalty_every: -1 } })).statusCode).toBe(400);

    // završena rezervacija s istim brojem NE puni karticu: kontakt na kartici nije potvrđen
    const res = (await app.inject({ method: 'POST', url: '/api/admin/konoba-test/reservations', headers: H,
      payload: { name: 'Ana', phone: '0981234567', partySize: 2, date: '2026-07-10', time: '13:00' } })).json();
    await app.inject({ method: 'POST', url: `/api/admin/konoba-test/reservations/${res.id}/status`, headers: H, payload: { status: 'completed' } });
    expect((await app.inject({ url: `/api/k/${card.code}` })).json().visits).toBe(0);

    // 1. posjet; drugi isti radni dan ne može, ni iza ponoći (01:30 je još jučerašnja večer)
    expect((await visit(card.code)).json()).toMatchObject({ visits: 1, program: { every: 3, progress: 1, rewards_available: 0 } });
    expect((await visit(card.code)).json().error).toBe('already_today');
    setNow(new Date('2026-07-10T23:30:00Z'));
    expect((await visit(card.code)).json().error).toBe('already_today');
    setNow(new Date('2026-07-11T10:00:00Z'));
    expect((await visit(card.code)).json().visits).toBe(2);
    expect((await redeem(card.code)).json().error).toBe('no_reward');
    setNow(new Date('2026-07-12T10:00:00Z'));
    expect((await visit(card.code)).json().program).toMatchObject({ progress: 0, rewards_available: 1 });

    // dvostruki klik na "Iskoristi nagradu" skine samo jednu
    const both = await Promise.all([redeem(card.code), redeem(card.code)]);
    expect(both.map((r: any) => r.statusCode).sort()).toEqual([200, 409]);
    const pub = (await app.inject({ url: `/api/k/${card.code.toLowerCase()}` })).json();
    expect(pub).toMatchObject({ visits: 3, redeemed: 1, program: { reward: 'desert gratis', progress: 0, rewards_available: 0 }, wallet: { google: false, apple: false } });
    expect(JSON.stringify(pub)).not.toContain('098');

    // vlasnik promijeni pravilo: pečati od zadnje nagrade vrijede, nagrada ne zapne
    setNow(new Date('2026-07-13T10:00:00Z'));
    await visit(card.code);
    await app.inject({ method: 'PUT', url: '/api/admin/konoba-test/settings', headers: H, payload: { loyalty_every: 2 } });
    setNow(new Date('2026-07-14T10:00:00Z'));
    expect((await visit(card.code)).json()).toMatchObject({ visits: 5, program: { every: 2, rewards_available: 1 } });

    // narudžba s karticom: konobar vidi tko je; kartica se nalazi i pretragom gostiju po kodu
    await app.inject({ method: 'POST', url: '/api/qr/qr1/orders', payload: { kind: 'call_waiter', card_code: card.code } });
    expect((await app.inject({ url: '/api/admin/konoba-test/orders', headers: staff })).json()[0]).toMatchObject({ card_name: 'Ana', card_stamps: 2, card_code: card.code });
    const found = (await app.inject({ url: `/api/admin/konoba-test/guests?q=${card.code}`, headers: staff })).json();
    expect(found).toHaveLength(1);

    // GDPR brisanje briše i kartice tog kontakta
    expect((await app.inject({ url: '/k/' + card.code })).statusCode).toBe(200);
    await app.inject({ method: 'POST', url: '/api/admin/konoba-test/guests/anonymize', headers: H, payload: { phone: '0981234567' } });
    expect((await app.inject({ url: `/api/k/${card.code}` })).statusCode).toBe(404);
    expect((await db.query('select count(*)::int as n from loyalty_cards')).rows[0].n).toBe(0);
  });
});

/** Lažni Google: token, klasa, kartica; bilježi pozive. */
function fakeGoogle(opts: { objectStatus?: number; fail?: boolean } = {}) {
  const calls: { method: string; url: string; body: any }[] = [];
  const fn = (async (url: any, init: any = {}) => {
    const u = String(url), method = init.method ?? 'GET';
    let body: any = init.body;
    try { body = JSON.parse(init.body); } catch { /* form */ }
    calls.push({ method, url: u, body });
    if (opts.fail) throw new Error('mreža ne radi');
    if (u.startsWith('https://oauth2.googleapis.com/token')) return new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 }), { status: 200 });
    if (method === 'POST' && u.endsWith('/genericClass')) return new Response('{}', { status: 200 });
    if (method === 'POST' && u.endsWith('/genericObject')) return new Response('{}', { status: opts.objectStatus ?? 200 });
    if (method === 'PATCH') return new Response('{}', { status: 200 });
    return new Response('{}', { status: 404 });
  }) as typeof fetch;
  return { fn, calls };
}
const until = async (cond: () => boolean) => { for (let i = 0; i < 100 && !cond(); i++) await new Promise((r) => setTimeout(r, 10)); };

function testCert(cn: string) {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
  const cert = forge.pki.createCertificate();
  cert.publicKey = forge.pki.publicKeyFromPem(publicKey);
  cert.serialNumber = '01';
  cert.validity.notBefore = new Date('2026-01-01');
  cert.validity.notAfter = new Date('2028-01-01');
  cert.setSubject([{ name: 'commonName', value: cn }]);
  cert.setIssuer([{ name: 'commonName', value: cn }]);
  cert.sign(forge.pki.privateKeyFromPem(privateKey), forge.md.sha256.create());
  return { certPem: forge.pki.certificateToPem(cert), keyPem: privateKey, publicKey };
}

describe('Wallet', () => {
  it('Google: kartica se spremi preko API-ja, a link nosi samo njen ID; bez ključeva 404', async () => {
    const { app, deps } = await app0();
    const code = (await app.inject({ method: 'POST', url: '/api/qr/qr1/card', payload: { name: 'Ana', email: 'ana@example.com', language: 'de' } })).json().code;
    expect((await app.inject({ url: `/k/${code}/google` })).json().error).toBe('wallet_disabled');

    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
    deps.wallet = { google: { issuerId: '3388000000012345678', clientEmail: 'wallet@projekt.iam.gserviceaccount.com', privateKeyPem: privateKey, origins: ['https://app.test'] } };
    const g = fakeGoogle();
    deps.fetch = g.fn;
    const objId = `3388000000012345678.card-konoba-test-${code}`;
    const r = await app.inject({ url: `/k/${code}/google?lang=de` });
    expect(r.statusCode).toBe(302);
    const jwt = String(r.headers.location).replace('https://pay.google.com/gp/v/save/', '');
    expect(jwt.length).toBeLessThan(800);
    const [h, p, s] = jwt.split('.');
    expect(verify('RSA-SHA256', Buffer.from(`${h}.${p}`), publicKey, Buffer.from(s, 'base64url'))).toBe(true);
    const claims = JSON.parse(Buffer.from(p, 'base64url').toString());
    expect(claims).toMatchObject({ iss: 'wallet@projekt.iam.gserviceaccount.com', aud: 'google', typ: 'savetowallet', origins: ['https://app.test'] });
    expect(claims.payload).toEqual({ genericObjects: [{ id: objId }] });
    const posted = g.calls.find((c) => c.method === 'POST' && c.url.endsWith('/genericObject'))!.body;
    expect(posted).toMatchObject({
      id: objId, classId: '3388000000012345678.opsis-konoba-test', state: 'ACTIVE',
      header: { defaultValue: { language: 'de', value: 'Ana' } }, subheader: { defaultValue: { language: 'de', value: 'Gästekarte' } },
      barcode: { type: 'QR_CODE', value: `https://app.test/k/${code}`, alternateText: code },
      logo: { sourceUri: { uri: 'https://app.test/static/wallet/logo-660.png' } },
    });
    expect(posted.textModulesData[0]).toEqual({ id: 'visits', header: 'Besuche', body: '0' });
    expect(g.calls.find((c) => c.url.startsWith('https://oauth2.googleapis.com/token'))?.body).toBeTypeOf('string');

    // kartica već postoji: podaci se osvježe, link opet nosi samo ID
    const g2 = fakeGoogle({ objectStatus: 409 });
    deps.fetch = g2.fn;
    expect((await app.inject({ url: `/k/${code}/google` })).statusCode).toBe(302);
    expect(g2.calls.some((c) => c.method === 'PATCH' && c.url.endsWith(`/genericObject/${encodeURIComponent(objId)}`))).toBe(true);

    // novi posjet: spremljena kartica se osvježi na jeziku na kojem je spremljena
    const g3 = fakeGoogle();
    deps.fetch = g3.fn;
    await app.inject({ method: 'POST', url: `/api/admin/konoba-test/loyalty/${code}/visit`, headers: H });
    await until(() => g3.calls.some((c) => c.method === 'PATCH'));
    const upd = g3.calls.find((c) => c.method === 'PATCH')!.body;
    expect(upd.textModulesData[0]).toEqual({ id: 'visits', header: 'Besuche', body: '1' });

    // Google API ne radi: link nosi cijelu karticu
    deps.fetch = fakeGoogle({ fail: true }).fn;
    const loc = String((await app.inject({ url: `/k/${code}/google` })).headers.location).replace('https://pay.google.com/gp/v/save/', '');
    const full = JSON.parse(Buffer.from(loc.split('.')[1], 'base64url').toString());
    expect(full.payload.genericClasses).toEqual([{ id: '3388000000012345678.opsis-konoba-test' }]);
    expect(full.payload.genericObjects[0].id).toBe(objId);
  });

  it('Google: rezervacija se osvježi nakon izmjene, a nakon otkaza postaje neaktivna', async () => {
    const { app, deps } = await app0();
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
    deps.wallet = { google: { issuerId: '3388000000012345678', clientEmail: 'wallet@projekt.iam.gserviceaccount.com', privateKeyPem: privateKey, origins: ['https://app.test'] } };
    const g = fakeGoogle();
    deps.fetch = g.fn;
    const b = (await app.inject({ method: 'POST', url: '/api/r/konoba-test/reservations', payload: { name: 'Marko', phone: '0911111111', partySize: 2, date: '2026-07-11', time: '20:00', language: 'en' } })).json();
    const objUrl = `/genericObject/${encodeURIComponent(`3388000000012345678.reservation-konoba-test-${b.code}`)}`;
    await app.inject({ method: 'POST', url: `/api/r/konoba-test/reservations/${b.code}/modify`, payload: { contact: '0911111111', time: '21:00' } });
    await until(() => g.calls.some((c) => c.method === 'PATCH' && c.url.endsWith(objUrl)));
    expect(g.calls.find((c) => c.method === 'PATCH' && c.url.endsWith(objUrl))!.body.textModulesData[0].body).toContain('21:00');
    await app.inject({ method: 'POST', url: `/api/r/konoba-test/reservations/${b.code}/cancel`, payload: { contact: '0911111111' } });
    await until(() => g.calls.some((c) => c.body?.state === 'INACTIVE'));
    expect(g.calls.find((c) => c.body?.state === 'INACTIVE')!.url.endsWith(objUrl)).toBe(true);
  });

  it('Apple: .pkpass s manifestom i ispravnim potpisom; rezervacija samo uz kontakt', async () => {
    const { app, deps } = await app0();
    const pass = testCert('Pass Type ID: pass.test.opsis');
    const wwdr = testCert('Apple WWDR test');
    deps.wallet = { apple: { passTypeId: 'pass.test.opsis', teamId: 'TEAM123456', certPem: pass.certPem, keyPem: pass.keyPem, wwdrPem: wwdr.certPem,
      images: { 'icon.png': Buffer.from('ikona'), 'logo.png': Buffer.from('logo') } } };
    const code = (await app.inject({ method: 'POST', url: '/api/qr/qr1/card', payload: { name: 'Marko', phone: '0911111111' } })).json().code;
    const r = await app.inject({ url: `/k/${code}/apple` });
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-type']).toContain('application/vnd.apple.pkpass');
    const files = unzipStore(r.rawPayload);
    expect([...files.keys()].sort()).toEqual(['icon.png', 'logo.png', 'manifest.json', 'pass.json', 'signature']);
    const pj = JSON.parse(files.get('pass.json')!.toString());
    expect(pj).toMatchObject({ formatVersion: 1, passTypeIdentifier: 'pass.test.opsis', teamIdentifier: 'TEAM123456', serialNumber: `card-konoba-test-${code}`,
      organizationName: 'Konoba Test', barcodes: [{ format: 'PKBarcodeFormatQR', message: `https://app.test/k/${code}` }] });
    expect(pj.storeCard.primaryFields[0]).toEqual({ key: 'visits', label: 'Posjeta', value: '0' });
    const manifest = JSON.parse(files.get('manifest.json')!.toString());
    for (const n of ['pass.json', 'icon.png', 'logo.png']) expect(manifest[n]).toBe(createHash('sha1').update(files.get(n)!).digest('hex'));

    // potpis: dva certifikata (pass + WWDR), sažetak manifesta u potpisanim atributima, RSA potpis vrijedi
    const msg: any = forge.pkcs7.messageFromAsn1(forge.asn1.fromDer(files.get('signature')!.toString('binary')));
    expect(msg.certificates).toHaveLength(2);
    const si = msg.rawCapture.signerInfos[0];
    const attrs = si.value.find((n: any) => n.tagClass === forge.asn1.Class.CONTEXT_SPECIFIC && n.type === 0);
    const digestAttr = attrs.value.find((a: any) => forge.asn1.derToOid(a.value[0].value) === forge.pki.oids.messageDigest);
    expect(Buffer.from(digestAttr.value[1].value[0].value, 'binary').toString('hex')).toBe(createHash('sha256').update(files.get('manifest.json')!).digest('hex'));
    const signedAttrs = Buffer.from(forge.asn1.toDer(forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SET, true, attrs.value)).getBytes(), 'binary');
    const sigNode = si.value[si.value.indexOf(attrs) + 2];
    expect(verify('sha256', signedAttrs, pass.publicKey, Buffer.from(sigNode.value, 'binary'))).toBe(true);

    // rezervacija u Apple Wallet: samo uz mobitel ili email s rezervacije
    const b = (await app.inject({ method: 'POST', url: '/api/r/konoba-test/reservations', payload: { name: 'Marko', phone: '0911111111', partySize: 2, date: '2026-07-11', time: '20:00', language: 'en' } })).json();
    expect((await app.inject({ url: `/b/konoba-test/wallet/${b.code}/apple?contact=0999999999` })).statusCode).toBe(403);
    const rp = await app.inject({ url: `/b/konoba-test/wallet/${b.code}/apple?contact=0911111111` });
    const rj = JSON.parse(unzipStore(rp.rawPayload).get('pass.json')!.toString());
    expect(rj).toMatchObject({ relevantDate: '2026-07-11T18:00:00.000Z', eventTicket: { headerFields: [{ key: 'code', label: 'Code', value: b.code }] } });
    expect(rj.eventTicket.primaryFields[0].value).toContain('20:00');
  });

  it('ključevi iz .env: Google JSON kao base64, napola upisani ključevi zaustavljaju server', () => {
    const json = JSON.stringify({ client_email: 'a@b.iam.gserviceaccount.com', private_key: '-----BEGIN PRIVATE KEY-----\nx\n-----END PRIVATE KEY-----\n' });
    const w = walletFromEnv({ GOOGLE_WALLET_ISSUER_ID: ' 123 ', GOOGLE_WALLET_SERVICE_ACCOUNT_JSON: Buffer.from(json).toString('base64') }, 'https://r.test', {});
    expect(w.google).toMatchObject({ issuerId: '123', clientEmail: 'a@b.iam.gserviceaccount.com', origins: ['https://r.test'] });
    expect(w.apple).toBeNull();
    const base = { DATABASE_URL: 'postgres://x', SUPER_ADMIN_KEY: 'x'.repeat(30), PUBLIC_BASE_URL: 'https://r.test' };
    expect(checkProductionEnv({ ...base, GOOGLE_WALLET_ISSUER_ID: '1' }).errors.join()).toContain('Google Wallet');
    expect(checkProductionEnv({ ...base, GOOGLE_WALLET_ISSUER_ID: '1', GOOGLE_WALLET_SERVICE_ACCOUNT_JSON: 'nije-json' }).errors.join()).toContain('GOOGLE_WALLET_SERVICE_ACCOUNT_JSON');
    expect(checkProductionEnv({ ...base, APPLE_PASS_TYPE_ID: 'pass.x' }).errors.join()).toContain('APPLE_TEAM_ID');
    expect(checkProductionEnv(base).warnings.join()).toContain('Apple Wallet nije podešen');
  });
});

describe('chat na webu restorana', () => {
  it('zna današnju ponudu i oznake okusa, sutrašnju ne', async () => {
    const { app, staff, db, deps, r } = await app0();
    await app.inject({ method: 'POST', url: '/api/admin/konoba-test/specials', headers: staff, payload: { name: { hr: 'Fritule' }, price_cents: 500, tags: ['slatko'] } });
    await app.inject({ method: 'POST', url: '/api/admin/konoba-test/specials', headers: staff, payload: { name: { hr: 'Peka' }, price_cents: 2500, special_on: '2026-07-11' } });
    const { executeTool } = await import('../src/ai/tools.js');
    const info: any = await executeTool(db, deps, r, 'get_restaurant_info', {}, { source: 'chat' });
    expect(info.menu[0]).toMatchObject({ category: 'Ponuda dana (samo danas)', name: 'Fritule', tags: ['slatko'] });
    expect(info.menu.map((m: any) => m.name)).not.toContain('Peka');
    expect(info.menu.find((m: any) => m.name === 'Prošek 0,1 l').tags).toEqual(['slatko', 'alkoholno']);
  });
});
