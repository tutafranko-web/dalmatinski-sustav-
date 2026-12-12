/* Gumbi "Dodaj u Google Wallet" i "Dodaj u Apple Wallet".
   Google: službeni gumb (public/wallet/google-hr|de|en.svg, iz Googleovog paketa, ne mijenja se).
   Apple: službeni znak smije preuzeti samo član Apple Developer Programa uz Appleovu licencu; dok datoteka
   public/wallet/apple-hr|de|en.svg ne postoji, prikazuje se običan gumb s tekstom (ne kopija Appleovog znaka). */
(function () {
  var ALT = {
    google: { hr: 'Dodaj u Google Wallet', en: 'Add to Google Wallet', de: 'Zu Google Wallet hinzufügen' },
    apple: { hr: 'Dodaj u Apple Wallet', en: 'Add to Apple Wallet', de: 'Zu Apple Wallet hinzufügen' },
  };
  function esc(x) { return String(x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  window.OpsisWallet = {
    /** flags = { google: bool, apple: bool }, links = { google: url, apple: url } */
    html: function (lang, flags, links) {
      var l = ALT.google[lang] ? lang : 'en';
      var out = '';
      if (flags.google) out += '<a class="wbtn" href="' + esc(links.google) + '" target="_top" rel="noopener"><img src="/static/wallet/google-' + l + '.svg" alt="' + esc(ALT.google[l]) + '" height="48"></a>';
      if (flags.apple) out += '<a class="wbtn" href="' + esc(links.apple) + '" target="_top" data-apple="1"><img src="/static/wallet/apple-' + l + '.svg" alt="' + esc(ALT.apple[l]) + '" height="48"></a>';
      return out;
    },
    /** zamijeni Apple znak tekstom ako službena datoteka nije postavljena */
    bind: function (root) {
      root.querySelectorAll('a[data-apple] img').forEach(function (img) {
        img.onerror = function () { var s = document.createElement('span'); s.className = 'wtxt'; s.textContent = img.alt; img.replaceWith(s); };
        if (img.complete && !img.naturalWidth) img.onerror();
      });
    },
  };
})();
