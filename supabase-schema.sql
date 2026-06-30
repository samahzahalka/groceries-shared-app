create table if not exists public.shopping_items (
  id text primary key,
  name text not null,
  store text not null,
  quantity text not null,
  "addedBy" text not null,
  "createdAt" timestamptz not null
);
