# AI konobar, ponuda dana i kartica gosta (Google Wallet, Apple Wallet)

## Što gost vidi kad skenira QR kod na stolu

- **AI konobar.** Na vrhu menija je okvir „Ne znate što biste?” s brzim pitanjima, a u kutu gumb „Pitaj”. Gost napiše npr. „pije mi se nešto slatko” i dobije kratak odgovor i do tri kartice jela ili pića s gumbom „+”. Jelo dodaje sam: AI ne naručuje, ne zove konobara i ne tvrdi da je nešto sigurno za alergičare.
- **Ponuda dana.** Na vrhu menija, označena „Danas”. Vrijedi samo taj dan.
- **Kartica gosta.** Gumb „★ Kartica” u zaglavlju. Gost upiše ime i mobitel ili email i dobije karticu: web stranicu `/k/KOD` koja radi na svakom mobitelu. Uz nju idu gumbi za Google Wallet i Apple Wallet, kad su podešeni (dolje).

## Za restoran (panel)

- **Ponuda dana** je posebna kartica u panelu i vidi je i konobar.
  - **Brzo:** napišete jednu poruku, npr. „brudet od škarpine 22 €, tiramisu 6 €”. AI je pretvori u stavke s engleskim i njemačkim nazivom. Prije spremanja sve pregledate. Alergene AI samo predlaže, a cijenu nikad ne izmišlja.
  - **Ručno:** naziv, cijena, alergeni i oznake.
  - **„Ista kao jučer”** prenese jučerašnju ponudu.
  - **„Rasprodano”** sakrije jelo gostima bez brisanja.
- **Oznake okusa** (slatko, osvježavajuće, bezalkoholno, lagano…) upisuju se uz svako jelo u Meniju. Po njima AI konobar preporučuje.
- **Kartica i nagrade:** Postavke → „Kartica gosta i nagrade”, npr. svaki 5. posjet desert gratis. Kad upišete 0, kartica i dalje radi, samo bez nagrade.
  - **Kad se posjet broji:** samo kad ga konobar upiše, kao pečat na papirnatoj kartici. Rezervacije se kartici ne pripisuju same: kontakt na kartici nije potvrđen, pa bi netko s tuđim brojem inače skupljao tuđe posjete.
  - **Gdje konobar upisuje posjet:**
    - na narudžbi stola (gumb „Zapiši posjet”);
    - u Gostima (pretraga po kodu kartice);
    - skeniranjem gostove kartice mobitelom na kojem je prijavljen u panel.
  - **Ograničenje:** najviše jedan posjet po radnom danu. Radni dan traje do 4 ujutro, pa u 1 h iza ponoći to je još ista večer. Isto vrijedi za ponudu dana: ne nestaje u ponoć dok kuhinja radi.
  - **Nagrada:** broje se pečati od zadnje iskorištene nagrade. Kad vlasnik promijeni pravilo (npr. s 5 na 10), gostu se ništa ne zaključa. Dvostruki klik na „Iskoristi nagradu” skida samo jednu.
  - **Privatnost:** kartica pokazuje samo ime koje je gost upisao i posjete na toj kartici. Tko zna tuđi broj ne vidi tuđe ime iz baze ni tuđe posjete. Gost s istim kontaktom može imati više kartica, a sustav nikome ne odgovara „za ovaj broj kartica već postoji”.

## Uključivanje (upisuje se u `.env` na serveru, nikad u git)

### AI konobar i brzi unos ponude

Treba samo `ANTHROPIC_API_KEY`, isti kao za chat na webu. Bez njega se AI dijelovi ne prikazuju gostima. Ponuda dana se tada unosi ručno.

Trošak je pod kontrolom:
- **Po stolu:** najviše 60 poruka na sat.
- **Po uređaju:** najviše 20 poruka u minuti.
- **Duljina razgovora:** pamti se kratka povijest, a razgovor kreće ispočetka nakon 4 sata.

Model je isti kao za chat (`ANTHROPIC_MODEL`). Prije prave upotrebe usporedi `claude-haiku-4-5` i `claude-haiku-5-5`.

### Google Wallet

1. **Issuer račun:** na https://pay.google.com/business/console otvori račun izdavatelja za Google Wallet API. Zapiši **Issuer ID**.
2. **Servisni račun:**
   - U Google Cloudu (projekt po izboru) uključi **Google Wallet API**.
   - Napravi **servisni račun** i preuzmi njegov **JSON ključ**.
3. **Pristup:** u Pay & Wallet Console → Users pozovi email servisnog računa s ulogom **Developer**.
4. **Upis u `.env`:**
   ```
   GOOGLE_WALLET_ISSUER_ID=3388000000012345678
   GOOGLE_WALLET_SERVICE_ACCOUNT_JSON=<base64 JSON ključa: base64 -w0 kljuc.json>
   ```
5. **Prva kartica u demo načinu:** dok je račun u demo načinu, karticu mogu spremiti samo testni korisnici dodani u konzoli. Klasa (po jedna za restoran, `ISSUER.opsis-SLUG`) nastaje kad netko prvi put spremi karticu.
6. **Javni pristup:** u konzoli zatraži objavu (publishing access). Tek nakon Googleovog odobrenja karticu mogu spremiti svi gosti.

Kartica se prvo spremi preko Googleovog API-ja, a u link ide samo njen ID: tako Google preporučuje i link ostaje kratak. Ako API ne odgovori, link nosi cijelu karticu. Spremljena Google kartica sama se osvježi kad se broj posjeta promijeni. Rezervacija u Google Walletu dobije novi termin nakon izmjene, a nakon otkaza postaje neaktivna. Gumb „Dodaj u Google Wallet” je Googleov službeni gumb (`public/wallet/google-*.svg`) i ne smije se mijenjati.

### Apple Wallet

Treba **Apple Developer Program** (plaćena godišnja članarina): samo član smije izdavati Apple Wallet kartice.

1. **Pass Type ID:** u developer.apple.com → Certificates, Identifiers & Profiles → Identifiers → **Pass Type IDs** napravi npr. `pass.com.opsisdalmatia.restoran`.
2. **Zahtjev za certifikat:** u Git Bashu na Windowsima:
   ```bash
   openssl genrsa -out pass.key 2048
   openssl req -new -key pass.key -out pass.csr -subj "/CN=Opsis Restoran"
   ```
3. **Certifikat:** uz Pass Type ID klikni Create Certificate, pošalji `pass.csr` i preuzmi `pass.cer`. Zatim:
   ```bash
   openssl x509 -inform der -in pass.cer -out pass.pem
   ```
4. **WWDR certifikat:** s https://www.apple.com/certificateauthority/ preuzmi Appleov posrednički certifikat (Worldwide Developer Relations, G4) i pretvori ga isto u PEM.
5. **Team ID:** piše na developer.apple.com → Membership.
6. **Upis u `.env`:** PEM ide u jedan redak, a prijelomi se pišu kao `\n`. Jedan redak dobiješ ovako:
   ```bash
   awk 'NF {sub(/\r/, ""); printf "%s\\n",$0;}' pass.pem
   ```
   ```
   APPLE_PASS_TYPE_ID=pass.com.opsisdalmatia.restoran
   APPLE_TEAM_ID=ABCDE12345
   APPLE_PASS_CERT_PEM=-----BEGIN CERTIFICATE-----\nMII...\n-----END CERTIFICATE-----\n
   APPLE_PASS_KEY_PEM=-----BEGIN PRIVATE KEY-----\n...\n
   APPLE_PASS_KEY_PASSWORD=            # samo ako je ključ zaključan lozinkom
   APPLE_WWDR_PEM=-----BEGIN CERTIFICATE-----\n...\n
   ```
7. **Službeni znak:** Appleov znak „Add to Apple Wallet” smije preuzeti samo član programa, uz prihvaćanje Appleove licence (developer.apple.com/wallet/add-to-apple-wallet-guidelines). SVG datoteke spremi kao `public/wallet/apple-hr.svg`, `apple-de.svg` i `apple-en.svg`. Dok ih nema, prikazuje se običan gumb s tekstom.

Apple kartica se ne osvježava sama. Za to Apple traži poseban web servis i push obavijesti, a to još nije napravljeno. Gost novi broj posjeta uvijek vidi na web kartici. Kad želi, karticu može ponovno dodati u Wallet.

Server se ne pokrene ako su Wallet ključevi upisani napola. U logu tada piše što nedostaje.

### „I drugi”

- **Web kartica** `/k/KOD` radi u svakom pregledniku i može se dodati na početni zaslon. Za to ne treba ništa podešavati.
- **Apple kartica na Androidu:** datoteku `.pkpass` otvaraju i Android aplikacije drugih proizvođača (npr. WalletPasses, Pass2U). To nisu Googleove ni Appleove aplikacije.
- **Samsung Wallet:** traži poseban partnerski program i nije napravljen.
