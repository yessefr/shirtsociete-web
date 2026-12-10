-- Eenmalige herinneringsmail na een verlopen of mislukte betaling
-- (voorbereid door Claude, NIET zelf uitgevoerd). Draai dit in Supabase > SQL Editor.
-- Er wordt niets gewist. De kolom onthoudt wanneer de herinnering is verstuurd, zodat iemand er maar één krijgt.

alter table public.orders
  add column if not exists reminder_sent_at timestamptz;

-- Controle (mag je draaien):
select count(*) filter (where reminder_sent_at is not null) as herinneringen_verstuurd,
       count(*) filter (where status = 'cancelled') as geannuleerde_orders
from public.orders;
