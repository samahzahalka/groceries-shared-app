# Deploy Groceries Outside The Company

Use this for the shareable version that works for people outside your company.

## What You Need

- A free Supabase account
- A free Render account
- A private access code you choose

## Supabase

1. Create a new Supabase project.
2. Open SQL Editor.
3. Paste and run the contents of `supabase-schema.sql`.
4. Copy these values from Project Settings > API:
   - Project URL
   - service_role key

## Render

1. Create a new Web Service.
2. Connect the Groceries project repository.
3. Use these settings:
   - Runtime: Node
   - Build command: leave empty
   - Start command: `npm start`
4. Add environment variables:
   - `HOST=0.0.0.0`
   - `ACCESS_CODE=your private code`
   - `SUPABASE_URL=your Supabase Project URL`
   - `SUPABASE_SERVICE_ROLE_KEY=your Supabase service_role key`

## Phone

Open the Render website link on the phone.

On iPhone:

1. Open the link in Safari.
2. Tap Share.
3. Tap Add to Home Screen.

The app will appear on the home screen with the Groceries icon.
