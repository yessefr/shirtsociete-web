-- Optional, one-way sync. Review in a disposable database first.
-- No historical updates, order creation, accounting entries or automatic restocking.
-- This file does not enable any owner. Only a trusted DBA can opt an owner in.
-- Before deployment, run the SELECT below separately to inspect the proposed matches.
/*
with codes as (
  select upper(btrim(code)) as code, shirt_id,
         count(*) over (partition by upper(btrim(code))) as links
  from public.shirt_codes
)
select s.title, c.code, i.description, s.size, i.payload->>'size' inventory_size,
       i.status, i.purchase_moneybird, c.links
from public.shirts s
left join codes c on s.id::text = c.shirt_id
left join public.inventory_shirts i on upper(btrim(i.sh_number)) = c.code
where s.available and s.is_draft is false
order by c.code nulls first;
*/

begin;
create schema if not exists shirt_sync_internal;
revoke all on schema shirt_sync_internal from public, anon, authenticated;
create table if not exists shirt_sync_internal.enabled_owner (
  singleton boolean primary key default true check (singleton),
  owner_id uuid not null unique
);
alter table shirt_sync_internal.enabled_owner enable row level security;
revoke all on table shirt_sync_internal.enabled_owner from public, anon, authenticated;

create or replace function shirt_sync_internal.on_inventory_sale()
returns trigger language plpgsql security definer set search_path = ''
as $sync$
declare
  sku text := upper(btrim(new.sh_number));
  inv_size text := upper(btrim(new.payload->>'size'));
  shop_id text;
begin
  if old.status is distinct from 'Op voorraad' or new.status is distinct from 'Verkocht'
    or new.owner_id is distinct from old.owner_id
    or new.owner_id is distinct from auth.uid()
    or new.local_id is distinct from old.local_id
    or old.purchase_moneybird is distinct from 'Ja' or new.purchase_moneybird is distinct from 'Ja'
    or sku is null or sku !~ '^SH[0-9]+$' or sku is distinct from upper(btrim(old.sh_number))
    or nullif(inv_size,'') is null or inv_size is distinct from upper(btrim(old.payload->>'size'))
    or new.payload->>'status' is distinct from 'Verkocht'
    or new.sale is distinct from new.payload->'sale'
    or jsonb_typeof(new.sale->'price') is distinct from 'number'
    or not exists (select 1 from shirt_sync_internal.enabled_owner o where o.owner_id = new.owner_id)
  then return new; end if;
  if (new.sale->>'price')::numeric <= 0 then return new; end if;

  if (select count(*) from public.inventory_shirts i
      where i.owner_id = new.owner_id and upper(btrim(i.sh_number)) = sku) <> 1
  then return new; end if;

  -- Include stale links when counting. Never guess which of two mappings is right.
  select min(c.shirt_id) into shop_id from public.shirt_codes c
    where upper(btrim(c.code)) = sku having count(*) = 1;
  if shop_id is null then return new; end if;

  update public.shirts s
  set available = false, sold_at = statement_timestamp()
  where s.id::text = shop_id and s.available is true and s.is_draft is false
    and s.sold_at is null and upper(btrim(s.size)) = inv_size;
  return new;
exception when others then
  -- Inventory remains the source of the sale even on a shop-side error.
  raise warning 'Inventory sale sync skipped. Check webshop availability. SQLSTATE %', SQLSTATE;
  return new;
end;
$sync$;
revoke all on function shirt_sync_internal.on_inventory_sale() from public, anon, authenticated;
drop trigger if exists ss_inventory_sale_to_shop on public.inventory_shirts;
create trigger ss_inventory_sale_to_shop after update of status on public.inventory_shirts
  for each row when (old.status = 'Op voorraad' and new.status = 'Verkocht')
  execute function shirt_sync_internal.on_inventory_sale();
commit;

-- After review and a test with disposable records only, opt in manually with the
-- verified inventory owner's auth UUID, never a customer's UUID:
-- insert into shirt_sync_internal.enabled_owner(owner_id) values ('<verified uuid>'::uuid);
-- Check exactly one positive business sale changes one available item. Also check
-- private stock, another owner, ambiguous / absent codes, unconfirmed size, a draft,
-- a repeat update and a returned item do not change shop availability.
-- Rollback stops future sync. Confirm previous sales manually before any relisting.
-- drop trigger if exists ss_inventory_sale_to_shop on public.inventory_shirts;
-- drop function if exists shirt_sync_internal.on_inventory_sale();
-- delete from shirt_sync_internal.enabled_owner where singleton is true;
