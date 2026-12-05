-- Raven server settings. Run in Supabase > SQL Editor AFTER both migrations.
-- Replace the three <...> values first (see SETUP.md, Step 3 and Step 7).

insert into public.raven_config (key, value) values
  ('vapid_public_key',  'BNIbry1--Y-vJ95ypcgpzQ8rV5WyWOSZpQ3X2qKFiaeoPJlcydBNtWDn4nwG2CzB4DjAOKLz2Sknn38py8tDnJM'),
  ('vapid_private_key', 'LIk_TrNp2U7uqQhFipIc1igbltgFRfBQngNM4NuefbE'),
  ('vapid_subject',     'mailto:sajdamaryam6@gmail.com'),
  ('functions_url',     'https://mmiznroogdbceuvccwam.supabase.co/functions/v1'),
  ('app_url',           'http://localhost:5173')
on conflict (key) do update set value = excluded.value;

-- After you deploy (Step 7), point notification links at your live site:
-- update public.raven_config set value = 'https://<your-domain>' where key = 'app_url';
