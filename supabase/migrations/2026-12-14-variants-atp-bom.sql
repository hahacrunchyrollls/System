-- UrbanNest CoreSync ERP — 2026-12-14
-- Adds the omnichannel order fields, customer profiles, furniture variants,
-- live ATP reservations and the multi-level BOM used by F-001/F-002/F-003.
--
-- Additive only: safe to run on a database that already has demo data.

alter table customers add column if not exists email   text not null default '';
alter table customers add column if not exists address text not null default '';
alter table customers add column if not exists status  text not null default 'active';

alter table orders add column if not exists channel text not null default 'showroom';

alter table materials add column if not exists kind   text not null default 'component';
alter table materials add column if not exists design text not null default '';
alter table materials add column if not exists color  text not null default '';
alter table materials add column if not exists size   text not null default '';
alter table materials add column if not exists finish text not null default '';
-- units committed to confirmed orders; available to promise = quantity - reserved_quantity
alter table materials add column if not exists reserved_quantity double precision not null default 0;

create index if not exists idx_materials_kind on materials(kind);

create table if not exists bom_items (
  bom_item_id  serial primary key,
  product_id   integer not null references materials(material_id) on delete cascade,
  component_id integer not null references materials(material_id),
  quantity     double precision not null check (quantity > 0),
  unique (product_id, component_id)
);

create index if not exists idx_bom_product on bom_items(product_id);
