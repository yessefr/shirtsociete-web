-- Kleur per shirt voor de Google Merchant-feed (g:color).
-- Voorbereid, niet uitgevoerd. Plak in de Supabase SQL Editor.
-- Bestaande rijen blijven ongewijzigd (kolom is leeg); de feed valt dan terug op de kleur in titel/omschrijving.
alter table public.shirts add column if not exists color text;
comment on column public.shirts.color is 'Feedkleur, bijv. red of red/white (max 3, gescheiden door /)';
