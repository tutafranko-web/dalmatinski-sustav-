-- Kartica gosta, nakon pregleda koda:
-- * posjete upisuje samo konobar (gost mu pokaže karticu), pa kartica napravljena s tuđim brojem ne skuplja tuđe posjete;
--   zato više kartica smije imati isti kontakt i nema odgovora "za ovaj broj kartica već postoji" (to bi otkrivalo tko je gost)
-- * pečati od zadnje nagrade: promjena pravila ("svaki N-ti posjet") ne zaključa nagradu
-- * jezik kartice: Google kartica se osvježava na jeziku na kojem je spremljena
alter table loyalty_cards drop constraint if exists loyalty_cards_restaurant_id_guest_id_key;
alter table loyalty_cards add column if not exists stamps int not null default 0;
alter table loyalty_cards add column if not exists lang text not null default 'hr';
update loyalty_cards c set stamps = greatest(0, c.visits - c.redeemed * r.loyalty_every)
  from restaurants r where r.id = c.restaurant_id and c.stamps = 0;
