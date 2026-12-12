/* Opsis Restoran: QR meni na stolu. Gost naruči, pita AI konobara za preporuku, pozove konobara, traži račun ili otvori karticu gosta. */
'use strict';

const I = {
  hr: { table: 'Stol', waiter: 'Konobar', bill: 'Račun', cart: 'Narudžba', cartEmpty: 'Odaberite jela', send: 'Pošalji narudžbu', yourOrder: 'Vaša narudžba',
    notes: 'Napomena za kuhinju (bez luka, alergija…)', total: 'Ukupno', sentTitle: 'Narudžba je poslana', sentText: 'Konobar je vidi i stiže potvrditi.',
    waiterSent: 'Konobar stiže.', billSent: 'Konobar donosi račun.', sentBtn: 'Poslano ✓', allergens: 'Alergeni', hideWith: 'Sakrij jela s alergenima',
    filterBtn: 'Alergeni', hidden: 'Skriveno {n} jela zbog alergena.', none: 'ništa skriveno', apply: 'Primijeni', clear: 'Poništi sve',
    allergyNote: 'Popis alergena je informativan. Ako imate alergiju, recite konobaru prije narudžbe.', history: 'Danas naručeno za ovaj stol', close: 'Zatvori',
    today: 'Danas', ai: 'AI konobar', ask: 'Pitaj', aiTitle: 'Ne znate što biste?', aiSub: 'Recite na što ste raspoloženi i preporučit ću iz menija.',
    aiChips: ['Pije mi se nešto slatko', 'Što preporučujete danas?', 'Nešto lagano', 'Bez glutena', 'Vino uz ribu'],
    aiHello: 'Bok! Ja sam AI konobar. Recite mi na što ste raspoloženi ili što ne jedete, pa ću preporučiti iz menija.',
    aiPh: 'Npr. nešto osvježavajuće bez alkohola', aiNote: 'AI može pogriješiti. Za alergije uvijek pitajte konobara.', aiErr: 'Trenutno ne mogu odgovoriti. Pitajte konobara, rado će pomoći.',
    added: 'Dodano u narudžbu.', cardBtn: 'Kartica', cardTitle: 'Kartica gosta', cardProgram: 'Svaki {n}. posjet: {reward}.',
    cardIntro: 'Kartica pamti vaše posjete i vodi vas do rezervacije, a možete je spremiti u Google ili Apple Wallet.',
    cardName: 'Ime', cardContact: 'Mobitel ili email', cardConsent: 'Ime i kontakt koristimo samo za karticu i brojanje posjeta.', cardMake: 'Napravi karticu',
    cardOpen: 'Otvori karticu', cardVisits: 'Posjeta', cardReady: 'Nagrada vas čeka', joinCard: 'Skupljate posjete? Napravite karticu gosta.',
    tags: { vegansko: 'vegansko', vegetarijansko: 'vegetarijansko', ljuto: 'ljuto', 'preporuka kuće': 'preporuka kuće', bezalkoholno: 'bezalkoholno', domaće: 'domaće', 'za djecu': 'za djecu', sezonsko: 'sezonsko' },
    err: {} },
  en: { table: 'Table', waiter: 'Waiter', bill: 'Bill', cart: 'Order', cartEmpty: 'Choose dishes', send: 'Send order', yourOrder: 'Your order',
    notes: 'Note for the kitchen (no onion, allergy…)', total: 'Total', sentTitle: 'Order sent', sentText: 'Your waiter can see it and will confirm.',
    waiterSent: 'A waiter is on the way.', billSent: 'Your waiter is bringing the bill.', sentBtn: 'Sent ✓', allergens: 'Allergens', hideWith: 'Hide dishes containing',
    filterBtn: 'Allergens', hidden: '{n} dishes hidden because of allergens.', none: 'nothing hidden', apply: 'Apply', clear: 'Clear all',
    allergyNote: 'Allergen information is a guide. If you have an allergy, please tell your waiter before ordering.', history: 'Ordered at this table today', close: 'Close',
    today: 'Today', ai: 'AI waiter', ask: 'Ask', aiTitle: 'Not sure what to have?', aiSub: "Tell me what you're in the mood for and I'll suggest something from the menu.",
    aiChips: ['I feel like something sweet to drink', 'What do you recommend today?', 'Something light', 'Gluten-free', 'Wine with fish'],
    aiHello: "Hi! I'm the AI waiter. Tell me what you're in the mood for or what you don't eat, and I'll suggest something from the menu.",
    aiPh: 'E.g. something refreshing without alcohol', aiNote: 'AI can make mistakes. For allergies, always ask your waiter.', aiErr: "I can't answer right now. Please ask your waiter, they'll be happy to help.",
    added: 'Added to your order.', cardBtn: 'Card', cardTitle: 'Guest card', cardProgram: 'Every {n}th visit: {reward}.',
    cardIntro: 'The card keeps your visits and gets you to booking fast, and you can save it to Google or Apple Wallet.',
    cardName: 'Name', cardContact: 'Mobile or email', cardConsent: 'We use your name and contact only for the card and counting visits.', cardMake: 'Create card',
    cardOpen: 'Open card', cardVisits: 'Visits', cardReady: 'Your reward is waiting', joinCard: 'Coming back? Create a guest card.',
    tags: { vegansko: 'vegan', vegetarijansko: 'vegetarian', ljuto: 'spicy', 'preporuka kuće': 'house favourite', bezalkoholno: 'non-alcoholic', domaće: 'homemade', 'za djecu': 'for kids', sezonsko: 'seasonal' },
    err: { item_unavailable: 'Some dishes are no longer available. Please check your order.', too_many: 'Too many requests from this table. Please call your waiter.', empty_order: 'Your order is empty.', table_not_found: 'This QR code is not active. Please ask your waiter.', rate_limited: 'Too many requests. Please try again in a minute.',
      name_required: 'Please enter your name.', contact_required: 'Please enter a mobile number or email.', bad_phone: 'This phone number is not valid.', bad_email: 'This email address is not valid.',
      card_exists: 'A card already exists for this contact. Your waiter can show it to you.', chat_disabled: 'The AI waiter is not available right now.' } },
  de: { table: 'Tisch', waiter: 'Kellner', bill: 'Rechnung', cart: 'Bestellung', cartEmpty: 'Gerichte wählen', send: 'Bestellung senden', yourOrder: 'Ihre Bestellung',
    notes: 'Hinweis für die Küche (ohne Zwiebel, Allergie…)', total: 'Gesamt', sentTitle: 'Bestellung gesendet', sentText: 'Ihr Kellner sieht sie und bestätigt gleich.',
    waiterSent: 'Der Kellner kommt.', billSent: 'Der Kellner bringt die Rechnung.', sentBtn: 'Gesendet ✓', allergens: 'Allergene', hideWith: 'Gerichte ausblenden mit',
    filterBtn: 'Allergene', hidden: '{n} Gerichte wegen Allergenen ausgeblendet.', none: 'nichts ausgeblendet', apply: 'Übernehmen', clear: 'Alle zurücksetzen',
    allergyNote: 'Die Allergenangaben dienen zur Orientierung. Bei Allergien bitte vor der Bestellung den Kellner informieren.', history: 'Heute an diesem Tisch bestellt', close: 'Schließen',
    today: 'Heute', ai: 'KI-Kellner', ask: 'Fragen', aiTitle: 'Noch unentschlossen?', aiSub: 'Sagen Sie mir, worauf Sie Lust haben, und ich empfehle etwas von der Karte.',
    aiChips: ['Ich möchte etwas Süßes trinken', 'Was empfehlen Sie heute?', 'Etwas Leichtes', 'Glutenfrei', 'Wein zum Fisch'],
    aiHello: 'Hallo! Ich bin der KI-Kellner. Sagen Sie mir, worauf Sie Lust haben oder was Sie nicht essen, und ich empfehle etwas von der Karte.',
    aiPh: 'Z. B. etwas Erfrischendes ohne Alkohol', aiNote: 'Die KI kann sich irren. Bei Allergien immer den Kellner fragen.', aiErr: 'Ich kann gerade nicht antworten. Bitte fragen Sie den Kellner, er hilft gern.',
    added: 'Zur Bestellung hinzugefügt.', cardBtn: 'Karte', cardTitle: 'Gästekarte', cardProgram: 'Jeder {n}. Besuch: {reward}.',
    cardIntro: 'Die Karte merkt sich Ihre Besuche und führt schnell zur Reservierung. Sie können sie in Google Wallet oder Apple Wallet speichern.',
    cardName: 'Name', cardContact: 'Handy oder E-Mail', cardConsent: 'Name und Kontakt verwenden wir nur für die Karte und das Zählen der Besuche.', cardMake: 'Karte erstellen',
    cardOpen: 'Karte öffnen', cardVisits: 'Besuche', cardReady: 'Ihre Prämie wartet', joinCard: 'Kommen Sie wieder? Erstellen Sie eine Gästekarte.',
    tags: { vegansko: 'vegan', vegetarijansko: 'vegetarisch', ljuto: 'scharf', 'preporuka kuće': 'Empfehlung des Hauses', bezalkoholno: 'alkoholfrei', domaće: 'hausgemacht', 'za djecu': 'für Kinder', sezonsko: 'saisonal' },
    err: { item_unavailable: 'Einige Gerichte sind nicht mehr verfügbar. Bitte prüfen Sie Ihre Bestellung.', too_many: 'Zu viele Anfragen von diesem Tisch. Bitte rufen Sie den Kellner.', empty_order: 'Ihre Bestellung ist leer.', table_not_found: 'Dieser QR-Code ist nicht aktiv. Bitte fragen Sie den Kellner.', rate_limited: 'Zu viele Anfragen. Bitte versuchen Sie es in einer Minute erneut.',
      name_required: 'Bitte geben Sie Ihren Namen ein.', contact_required: 'Bitte Handy oder E-Mail angeben.', bad_phone: 'Diese Telefonnummer ist ungültig.', bad_email: 'Diese E-Mail-Adresse ist ungültig.',
      card_exists: 'Für diesen Kontakt gibt es schon eine Karte. Der Kellner kann sie Ihnen zeigen.', chat_disabled: 'Der KI-Kellner ist gerade nicht verfügbar.' } },
};
const ALG = {
  gluten: ['gluten', 'Gluten'], rakovi: ['crustaceans', 'Krebstiere'], jaja: ['eggs', 'Eier'], riba: ['fish', 'Fisch'], kikiriki: ['peanuts', 'Erdnüsse'],
  soja: ['soy', 'Soja'], mlijeko: ['milk', 'Milch'], 'orašasti plodovi': ['tree nuts', 'Schalenfrüchte'], celer: ['celery', 'Sellerie'], gorušica: ['mustard', 'Senf'],
  sezam: ['sesame', 'Sesam'], sumpor: ['sulphites', 'Sulfite'], lupina: ['lupin', 'Lupinen'], mekušci: ['molluscs', 'Weichtiere'],
};
const LOCALE = { hr: 'hr-HR', en: 'en-GB', de: 'de-DE' };
const CATS = {
  'ponuda dana': ["Today's specials", 'Tagesangebot'],
  predjela: ['Starters', 'Vorspeisen'], 'hladna predjela': ['Cold starters', 'Kalte Vorspeisen'], 'topla predjela': ['Warm starters', 'Warme Vorspeisen'],
  juhe: ['Soups', 'Suppen'], salate: ['Salads', 'Salate'], 'glavna jela': ['Main courses', 'Hauptgerichte'], tjestenine: ['Pasta', 'Pasta'],
  rižoti: ['Risottos', 'Risottos'], riba: ['Fish', 'Fisch'], 'riba i plodovi mora': ['Fish and seafood', 'Fisch und Meeresfrüchte'], 'plodovi mora': ['Seafood', 'Meeresfrüchte'],
  meso: ['Meat', 'Fleisch'], 'jela s roštilja': ['From the grill', 'Vom Grill'], pizze: ['Pizza', 'Pizza'], prilozi: ['Sides', 'Beilagen'],
  'za djecu': ['For children', 'Für Kinder'], 'dječji meni': ["Children's menu", 'Kindermenü'], deserti: ['Desserts', 'Desserts'], slastice: ['Desserts', 'Nachspeisen'],
  doručak: ['Breakfast', 'Frühstück'], pića: ['Drinks', 'Getränke'], 'bezalkoholna pića': ['Soft drinks', 'Alkoholfreie Getränke'], vina: ['Wines', 'Weine'],
  'bijela vina': ['White wines', 'Weißweine'], 'crna vina': ['Red wines', 'Rotweine'], pivo: ['Beer', 'Bier'], piva: ['Beers', 'Biere'], kava: ['Coffee', 'Kaffee'],
  'topli napitci': ['Hot drinks', 'Heißgetränke'], 'žestoka pića': ['Spirits', 'Spirituosen'], kokteli: ['Cocktails', 'Cocktails'],
};

const $ = (id) => document.getElementById(id);
const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const token = decodeURIComponent(location.pathname.split('/').filter(Boolean)[1] || '');
let L = (new URLSearchParams(location.search).get('lang') || localStorage.getItem('opsis-lang') || navigator.language || 'hr').slice(0, 2).toLowerCase(); if (!I[L]) L = 'en';
const t = (k) => I[L][k] ?? I.en[k] ?? k;
const eur = (c) => (c / 100).toLocaleString(LOCALE[L], { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
const nm = (o) => (o && (o[L] || o.hr || o.en || Object.values(o)[0])) || '';
const alg = (a) => L === 'hr' ? a : (ALG[a]?.[L === 'en' ? 0 : 1] || a);
const errText = (e) => (I[L].err && I[L].err[e.error]) || e.message;
/** uobičajene hrvatske kategorije menija na jeziku gosta; nepoznate ostaju kako ih je restoran upisao */
const cat = (c) => L === 'hr' ? c : (CATS[String(c).trim().toLowerCase()]?.[L === 'en' ? 0 : 1] || c);
const store = (() => { try { localStorage.setItem('opsis-t', '1'); return localStorage; } catch { return null; } })();
const sget = (k) => { try { return store?.getItem(k) ?? null; } catch { return null; } };
const sset = (k, v) => { try { store?.setItem(k, v); } catch {} };

let D = null;                                   // { restaurant, slug, table, menu, chat_enabled, loyalty, wallet }
const cart = new Map();                         // id → količina
let avoid = new Set(JSON.parse(sget('opsis-avoid') || '[]'));
const HKEY = 'opsis-hist-' + token;
const today = () => new Date().toISOString().slice(0, 10);

let toastT;
function toast(text) { const el = $('toast'); el.textContent = text; el.className = 'toast on'; clearTimeout(toastT); toastT = setTimeout(() => { el.className = 'toast'; }, 3000); }

async function post(path, body) {
  const r = await fetch(`/api/qr/${encodeURIComponent(token)}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.message || 'Error'), d);
  return d;
}
const cardCode = () => (D ? sget('opsis-card-' + D.slug) : null);
const send = (body) => post('/orders', { ...body, card_code: cardCode() });

const visible = () => D.menu.filter((m) => !m.allergens.some((a) => avoid.has(a)));
const byId = (id) => D.menu.find((m) => m.id === id);

function render() {
  document.documentElement.lang = L;
  document.querySelectorAll('.langs button').forEach((b) => { b.classList.toggle('on', b.dataset.l === L); b.setAttribute('aria-pressed', String(b.dataset.l === L)); });
  document.title = `${D.restaurant} · ${t('table')} ${D.table}`;
  $('rname').textContent = D.restaurant;
  $('tno').textContent = D.table; $('tlab').textContent = t('table');
  $('waiter').textContent = t('waiter'); $('bill').textContent = t('bill');
  $('cardBtn').textContent = '★ ' + t('cardBtn');
  $('algBtn').textContent = t('filterBtn') + (avoid.size ? ` (${avoid.size})` : '');
  $('allergyNote').textContent = t('allergyNote');
  $('aiFab').classList.toggle('hidden', !D.chat_enabled);
  $('aiFab').querySelector('span').textContent = t('ask');
  const list = visible();
  const hiddenN = D.menu.length - list.length;
  $('algNow').textContent = avoid.size ? t('hidden').replace('{n}', hiddenN) : t('none');
  const cats = [...new Set(list.map((m) => m.category))];
  $('cats').innerHTML = cats.map((c, i) => `<button type="button" data-c="${i}">${esc(cat(c))}</button>`).join('');
  const ai = D.chat_enabled ? `<section class="aicard"><div class="aihead"><span class="aiico" aria-hidden="true">✦</span><div><b>${esc(t('aiTitle'))}</b><div class="small">${esc(t('aiSub'))}</div></div></div>
    <div class="chips">${t('aiChips').map((c) => `<button type="button" data-ask="${esc(c)}">${esc(c)}</button>`).join('')}</div></section>` : '';
  $('menu').innerHTML = ai + cats.map((c, i) => `<section class="cat" id="cat-${i}"><h2>${esc(cat(c))}</h2>${list.filter((m) => m.category === c).map(itemHtml).join('')}</section>`).join('');
  $('cats').querySelectorAll('button').forEach((b) => b.onclick = () => $('cat-' + b.dataset.c).scrollIntoView({ behavior: 'smooth', block: 'start' }));
  $('menu').querySelectorAll('[data-ask]').forEach((b) => b.onclick = () => { openChat(); ask(b.dataset.ask); });
  bindQty($('menu'));
  renderBar();
  spy();
}
function tagBadges(m) {
  const map = t('tags');
  return (m.tags || []).filter((x) => map[x]).map((x) => `<span class="tag">${esc(map[x])}</span>`).join('');
}
function itemHtml(m) {
  const n = cart.get(m.id) || 0;
  return `<div class="item ${n ? 'in' : ''} ${m.special ? 'sp' : ''}" data-id="${m.id}"><div class="info"><div class="nm">${m.special ? `<span class="today">${esc(t('today'))}</span> ` : ''}${esc(nm(m.name))}</div>
    ${nm(m.description) ? `<div class="ds">${esc(nm(m.description))}</div>` : ''}
    ${(m.tags || []).length ? `<div class="tags">${tagBadges(m)}</div>` : ''}
    ${m.allergens.length ? `<div class="al">${t('allergens')}: ${esc(m.allergens.map(alg).join(', '))}</div>` : ''}
    <div class="pr">${eur(m.price_cents)}</div></div>${qtyHtml(m, n)}</div>`;
}
const qtyHtml = (m, n) => `<div class="qty">${n ? `<button type="button" data-id="${m.id}" data-d="-1" aria-label="− ${esc(nm(m.name))}">−</button><output>${n}</output>` : ''}
  <button type="button" class="${n ? '' : 'add'}" data-id="${m.id}" data-d="1" aria-label="+ ${esc(nm(m.name))}">+</button></div>`;
function bindQty(root) {
  root.querySelectorAll('.qty button').forEach((b) => b.onclick = () => {
    const id = Number(b.dataset.id), before = cart.get(id) || 0, q = Math.max(0, Math.min(50, before + Number(b.dataset.d)));
    q ? cart.set(id, q) : cart.delete(id);
    // osvježi samo taj red (i košaricu), da se stranica ne pomiče
    document.querySelectorAll(`#menu .item[data-id="${id}"]`).forEach((el) => { el.outerHTML = itemHtml(byId(id)); });
    bindQty($('menu'));
    renderBar();
    const kind = $('sheet').dataset.kind;
    if (kind === 'cart') openCart();
    if (kind === 'chat') { renderChat(); if (!before && q) toast(t('added')); }
  });
}
function totals() {
  let n = 0, sum = 0;
  for (const [id, q] of cart) { const m = byId(id); if (!m) continue; n += q; sum += q * m.price_cents; }
  return { n, sum };
}
function renderBar() {
  const { n, sum } = totals();
  $('cartN').textContent = n;
  $('cartTxt').textContent = n ? `${t('cart')} · ${eur(sum)}` : t('cartEmpty');
}

// kategorija koja je trenutno na ekranu
let spyObs = null;
function spy() {
  spyObs?.disconnect();
  spyObs = new IntersectionObserver((ents) => {
    const vis = ents.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
    if (!vis) return;
    const i = vis.target.id.slice(4);
    $('cats').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.c === i));
    $('cats').querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, { rootMargin: '-120px 0px -60% 0px' });
  document.querySelectorAll('.cat').forEach((s) => spyObs.observe(s));
}

// ---------- donja ploča ----------
function sheet(kind, title, body, foot = '') {
  $('sheet').dataset.kind = kind;
  $('sheet').classList.toggle('tall', kind === 'chat');
  $('sheetTitle').textContent = title; $('sheetBody').innerHTML = body; $('sheetFoot').innerHTML = foot;
  $('sheetFoot').classList.toggle('hidden', !foot);
  $('sheet').classList.add('on'); $('sheetBg').classList.add('on');
}
function closeSheet() { $('sheet').classList.remove('on'); $('sheetBg').classList.remove('on'); $('sheet').dataset.kind = ''; }
$('sheetClose').onclick = closeSheet; $('sheetBg').onclick = closeSheet;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

function history() {
  try { const h = JSON.parse(sget(HKEY) || '[]'); return h.filter((x) => x.day === today()); } catch { return []; }
}
function openCart() {
  const { n, sum } = totals();
  const hist = history();
  const histHtml = hist.length ? `<div class="hist"><b>${t('history')}</b>${hist.map((h) => `<div><span class="tm">${h.time}</span>${esc(h.items)}</div>`).join('')}</div>` : '';
  if (!n) { sheet('cart', t('yourOrder'), `<p class="muted" style="margin:0">${t('cartEmpty')}.</p>${histHtml}`); return; }
  const lines = [...cart].map(([id, q]) => { const m = byId(id); return `<div class="line"><span class="nm">${esc(nm(m.name))}</span>${qtyHtml(m, q)}<span class="p">${eur(q * m.price_cents)}</span></div>`; }).join('');
  const prevNote = $('cNote')?.value || '';
  sheet('cart', t('yourOrder'), `<div>${lines}</div><label class="field"><span>${t('notes')}</span><textarea id="cNote" rows="2" maxlength="500">${esc(prevNote)}</textarea></label>${histHtml}`,
    `<div class="total"><span>${t('total')}</span><b>${eur(sum)}</b></div><button class="btn btn-p btn-lg btn-block" id="sendBtn">${t('send')}</button>`);
  bindQty($('sheetBody'));
  $('sendBtn').onclick = async () => {
    $('sendBtn').disabled = true;
    try {
      const items = [...cart].map(([menu_item_id, qty]) => ({ menu_item_id, qty }));
      await send({ items, notes: $('cNote').value });
      const text = items.map((i) => `${i.qty}× ${nm(byId(i.menu_item_id).name)}`).join(', ');
      const h = history(); h.push({ day: today(), time: new Date().toLocaleTimeString(LOCALE[L], { hour: '2-digit', minute: '2-digit' }), items: text });
      sset(HKEY, JSON.stringify(h.slice(-20)));
      cart.clear(); render();
      const join = !cardCode() && D.loyalty ? `<button class="btn btn-block" id="joinCard">★ ${esc(t('joinCard'))}</button>` : '';
      sheet('done', t('yourOrder'), `<div class="ok-big"><div class="tick" aria-hidden="true">✓</div><h3>${t('sentTitle')}</h3><p>${t('sentText')}</p></div><div class="hist"><div>${esc(text)}</div></div>${join}`,
        `<button class="btn btn-lg btn-block" id="okClose">${t('close')}</button>`);
      $('okClose').onclick = closeSheet;
      if ($('joinCard')) $('joinCard').onclick = openCard;
    } catch (e) {
      toast(errText(e)); $('sendBtn').disabled = false;
      if (e.error === 'item_unavailable') reload();
    }
  };
}
$('cartBtn').onclick = openCart;

function quick(btn, kind, okText) {
  btn.onclick = async () => {
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      await send({ kind });
      toast(okText()); btn.classList.add('sent'); btn.textContent = t('sentBtn');
      setTimeout(() => { btn.disabled = false; btn.classList.remove('sent'); btn.textContent = t(kind === 'call_waiter' ? 'waiter' : 'bill'); }, 60_000);
    } catch (e) { toast(errText(e)); btn.disabled = false; }
  };
}
quick($('waiter'), 'call_waiter', () => t('waiterSent'));
quick($('bill'), 'request_bill', () => t('billSent'));

$('algBtn').onclick = () => {
  const all = [...new Set(D.menu.flatMap((m) => m.allergens))].sort((a, b) => alg(a).localeCompare(alg(b), LOCALE[L]));
  sheet('alg', t('hideWith'), `<div class="algs">${all.map((a) => `<label><input type="checkbox" value="${esc(a)}" ${avoid.has(a) ? 'checked' : ''}><span>${esc(alg(a))}</span></label>`).join('')}</div>
    <p class="small muted" style="margin:0">${t('allergyNote')}</p>`,
    `<button class="btn btn-p btn-lg btn-block" id="algOk">${t('apply')}</button><button class="btn btn-ghost btn-block" id="algClear">${t('clear')}</button>`);
  $('algOk').onclick = () => {
    avoid = new Set([...$('sheetBody').querySelectorAll('input:checked')].map((i) => i.value));
    sset('opsis-avoid', JSON.stringify([...avoid]));
    for (const id of [...cart.keys()]) if (!visible().some((m) => m.id === id)) cart.delete(id);
    closeSheet(); render();
  };
  $('algClear').onclick = () => { avoid = new Set(); sset('opsis-avoid', '[]'); closeSheet(); render(); };
};

// ---------- AI konobar ----------
const CKEY = 'opsis-chat-' + token;
let CHAT = (() => { try { return JSON.parse(sessionStorage.getItem(CKEY) || '[]'); } catch { return []; } })();
let busy = false;
let sid = sget('opsis-menu-sid');
if (!sid) { sid = 'm' + Math.random().toString(36).slice(2) + Date.now().toString(36); sset('opsis-menu-sid', sid); }
const saveChat = () => { try { sessionStorage.setItem(CKEY, JSON.stringify(CHAT.slice(-30))); } catch {} };

function sugHtml(s) {
  const m = byId(s.id) || { ...s, tags: [] };
  const n = cart.get(s.id) || 0;
  return `<div class="sug ${n ? 'in' : ''}"><div class="info"><div class="nm">${m.special ? `<span class="today">${esc(t('today'))}</span> ` : ''}${esc(nm(m.name))}</div>
    ${s.reason ? `<div class="ds">${esc(s.reason)}</div>` : ''}${m.allergens?.length ? `<div class="al">${t('allergens')}: ${esc(m.allergens.map(alg).join(', '))}</div>` : ''}
    <div class="pr">${eur(m.price_cents)}</div></div>${byId(s.id) ? qtyHtml(m, n) : ''}</div>`;
}
function renderChat() {
  const box = $('sheetBody');
  const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  box.innerHTML = `<div class="msgs"><div class="bub bot">${esc(t('aiHello'))}</div>${CHAT.map((m) => m.me
    ? `<div class="bub me">${esc(m.text)}</div>`
    : `${m.text ? `<div class="bub bot">${esc(m.text)}</div>` : ''}${(m.sugg || []).map(sugHtml).join('')}`).join('')}
    ${busy ? '<div class="bub bot"><span class="dots" aria-label="…"><i></i><i></i><i></i></span></div>' : ''}</div>`;
  bindQty(box);
  if (atBottom || busy) box.scrollTop = box.scrollHeight;
  $('chatChips')?.classList.toggle('hidden', CHAT.length > 0);
}
function openChat() {
  sheet('chat', t('ai'), '', `<div class="chips" id="chatChips">${t('aiChips').map((c) => `<button type="button" data-ask="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    <form class="ask" id="askForm"><input id="askIn" maxlength="500" autocomplete="off" placeholder="${esc(t('aiPh'))}" aria-label="${esc(t('ai'))}">
    <button class="btn btn-p" aria-label="${esc(t('ask'))}">➤</button></form><p class="small muted" style="margin:0">${esc(t('aiNote'))}</p>`);
  $('sheetFoot').querySelectorAll('[data-ask]').forEach((b) => b.onclick = () => ask(b.dataset.ask));
  $('askForm').onsubmit = (e) => { e.preventDefault(); const v = $('askIn').value.trim(); $('askIn').value = ''; ask(v); };
  renderChat();
  $('sheetBody').scrollTop = $('sheetBody').scrollHeight;
}
async function ask(text) {
  if (!text || busy) return;
  busy = true;
  CHAT.push({ me: true, text });
  renderChat();
  try {
    const d = await post('/chat', { sessionId: sid, message: text, lang: L });
    CHAT.push({ me: false, text: d.reply || '', sugg: d.suggestions || [] });
  } catch (e) {
    CHAT.push({ me: false, text: e.error === 'rate_limited' ? errText(e) : t('aiErr') });
  } finally {
    busy = false; saveChat();
    if ($('sheet').dataset.kind === 'chat') renderChat();
  }
}
$('aiFab').onclick = openChat;

// ---------- kartica gosta ----------
async function openCard() {
  const code = cardCode();
  const prog = D.loyalty?.every > 0 ? `<p style="margin:0"><b>${esc(t('cardProgram').replace('{n}', D.loyalty.every).replace('{reward}', D.loyalty.reward))}</b></p>` : '';
  if (code) {
    try {
      const r = await fetch(`/api/k/${encodeURIComponent(code)}`);
      if (!r.ok) throw new Error();
      const c = await r.json();
      const p = c.program;
      const line = p ? (p.rewards_available > 0 ? `★ ${t('cardReady')}: ${p.reward}` : `${t('cardVisits')}: ${p.progress} / ${p.every}`) : `${t('cardVisits')}: ${c.visits}`;
      sheet('card', t('cardTitle'), `<div class="minicard"><div class="rn">${esc(c.restaurant.name)}</div><div class="who">${esc(c.name)}</div><div>${esc(line)}</div></div>${prog}
        <div class="wallets" id="cardWallets">${OpsisWallet.html(L, c.wallet, { google: `/k/${code}/google?lang=${L}`, apple: `/k/${code}/apple?lang=${L}` })}</div>`,
        `<a class="btn btn-p btn-lg btn-block" href="/k/${encodeURIComponent(code)}?lang=${L}">${esc(t('cardOpen'))}</a>`);
      OpsisWallet.bind($('cardWallets'));
      return;
    } catch { /* kartica obrisana: pokaži obrazac */ }
  }
  sheet('card', t('cardTitle'), `${prog}<p class="muted" style="margin:0">${esc(t('cardIntro'))}</p>
    <form class="details" id="cardForm" style="display:grid;gap:10px">
      <label class="field"><span>${esc(t('cardName'))}</span><input id="cName" autocomplete="given-name" maxlength="40" required></label>
      <label class="field"><span>${esc(t('cardContact'))}</span><input id="cContact" autocomplete="tel" inputmode="email" required></label>
      <p class="small muted" style="margin:0">${esc(t('cardConsent'))}</p>
      <div id="cardErr" role="alert"></div></form>`,
    `<button class="btn btn-p btn-lg btn-block" id="cardMake">${esc(t('cardMake'))}</button>`);
  $('cardMake').onclick = async () => {
    const contact = $('cContact').value.trim();
    $('cardMake').disabled = true;
    try {
      const c = await post('/card', { name: $('cName').value, ...(contact.includes('@') ? { email: contact } : { phone: contact }), language: L });
      sset('opsis-card-' + D.slug, c.code);
      openCard();
    } catch (e) {
      $('cardErr').innerHTML = `<div class="cerr">${esc(errText(e))}</div>`;
      $('cardMake').disabled = false;
    }
  };
}
$('cardBtn').onclick = openCard;

document.querySelectorAll('.langs button').forEach((b) => b.onclick = () => { L = b.dataset.l; sset('opsis-lang', L); closeSheet(); render(); });

async function reload() {
  const r = await fetch(`/api/qr/${encodeURIComponent(token)}`);
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.message || 'Error'), d);
  D = d;
  for (const id of [...cart.keys()]) if (!D.menu.some((m) => m.id === id)) cart.delete(id);
  render();
}
reload().catch((e) => { document.querySelector('.wrap').innerHTML = `<div class="msg" style="margin:24px 16px;padding:16px;border-radius:12px;background:var(--crveno-svj);color:var(--crveno);font-weight:600">${esc(errText(e))}</div>`; document.querySelector('.bar').remove(); });
