-- Storage-opruimen in de admin: laat de ingelogde admin bestanden in de bucket
-- "shirt-photos" zien en verwijderen. Eenmalig uitvoeren in Supabase (SQL Editor).
-- Alleen ingelogde gebruikers (authenticated); bezoekers van de site (anon) krijgen niets extra.
-- Opmerking: de site heeft maar één admin-account. Voeg anders een controle op e-mailadres toe.

drop policy if exists "admin mag lijst zien shirt-photos" on storage.objects;
create policy "admin mag lijst zien shirt-photos"
on storage.objects for select to authenticated
using (bucket_id = 'shirt-photos');

drop policy if exists "admin mag verwijderen shirt-photos" on storage.objects;
create policy "admin mag verwijderen shirt-photos"
on storage.objects for delete to authenticated
using (bucket_id = 'shirt-photos');
