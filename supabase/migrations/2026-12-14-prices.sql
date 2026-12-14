-- UrbanNest CoreSync ERP — 2026-12-14
-- Prices so F-007 can post revenue, payables and inventory valuation from real
-- transactions instead of simulated figures.
--
-- Additive only.

alter table materials add column if not exists unit_price double precision not null default 0;
alter table order_items add column if not exists unit_price double precision not null default 0;

-- Backfill order lines from the product price at the time this runs.
update order_items oi
set unit_price = m.unit_price
from materials m
where m.material_id = oi.material_id and oi.unit_price = 0;
