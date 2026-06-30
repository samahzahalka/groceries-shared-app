# Groceries

A small shared groceries list app. Multiple people can open the same link, add items, choose a store, and mark items as bought.

## Local Run

```bash
npm start
```

Open:

```text
http://localhost:4173
```

The default access code is `1234`. To change it:

```bash
ACCESS_CODE=2468 npm start
```

## Outside-Company Shared Version

This version uses a simple Groceries logo, not a personal photo, so it is safer to share with people outside the company.

Recommended free setup: Render + Supabase.

1. Create a Supabase project.
2. Run the SQL from `supabase-schema.sql`.
3. Create a Render Web Service connected to this project.
4. Add environment variables:
   - `HOST=0.0.0.0`
   - `ACCESS_CODE` with your private code
   - `SUPABASE_URL` from Supabase
   - `SUPABASE_SERVICE_ROLE_KEY` from Supabase

After deployment, open the link on your phone and choose Share > Add to Home Screen.

See `DEPLOY.md` for the step-by-step deployment guide.
