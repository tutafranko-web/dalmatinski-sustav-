-- QR meni: AI konobar, ponuda dana i oznake okusa; kartica vjernosti (web, Google Wallet, Apple Wallet).

-- oznake za preporuke AI konobara, npr. ["slatko", "bezalkoholno", "preporuka kuće"]
alter table menu_items add column if not exists tags jsonb not null default '[]';
-- ponuda dana: jelo vrijedi samo taj dan; null = stalno u meniju
alter table menu_items add column if not exists special_on date;
create index if not exists menu_items_special on menu_items(restaurant_id, special_on) where special_on is not null;

-- program vjernosti: svaki N-ti posjet nagrada (npr. 5 i "desert gratis"); 0 = bez nagrade, kartica gosta i dalje radi
alter table restaurants add column if not exists loyalty_every int not null default 0;
alter table restaurants add column if not exists loyalty_reward text not null default '';

-- kartica gosta: posjeti se broje od dana izdavanja (stari posjeti i ime iz baze se ne otkrivaju onome tko zna nečiji broj)
create table if not exists loyalty_cards (
  id                serial primary key,
  restaurant_id     int not null references restaurants(id) on delete cascade,
  guest_id          int not null references guests(id) on delete cascade,
  code              text unique not null,
  display_name      text not null,
  visits            int not null default 0,
  redeemed          int not null default 0,
  last_manual_visit date,                       -- konobar ručno upisuje najviše jedan posjet dnevno
  created_at        timestamptz not null default now(),
  unique (restaurant_id, guest_id)
);
alter table loyalty_cards enable row level security;

-- narudžba s QR koda može nositi karticu gosta: konobar vidi tko je i upiše posjet
alter table orders add column if not exists loyalty_card_id int references loyalty_cards(id) on delete set null;
