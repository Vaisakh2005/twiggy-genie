create table if not exists restaurants (
  id text primary key, name text not null, city text not null, cuisine text not null,
  description text not null, lat double precision not null, lng double precision not null,
  rating real not null, open_hours text not null, is_open boolean not null, price_band int not null
);
create table if not exists dishes (
  id text primary key, restaurant_id text not null references restaurants(id), name text not null,
  veg_type text not null check (veg_type in ('veg','egg','nonveg')), jain_friendly boolean not null,
  spice_level int not null check (spice_level between 0 and 5), allergens text[] not null,
  price int not null, prep_minutes int not null, rating real not null
);
create index if not exists dishes_restaurant on dishes (restaurant_id);
create table if not exists users (
  id uuid primary key default gen_random_uuid(), email text unique, password_hash text,
  token_hash text unique, diet text not null check (diet in ('veg','jain','eggetarian','nonveg')),
  allergens text[] not null default '{}', city text not null, address text,
  lat double precision, lng double precision, budget int not null,
  created_at timestamptz not null default now()
);
create table if not exists cart_items (
  user_id uuid not null references users(id), dish_id text not null references dishes(id),
  quantity int not null check (quantity > 0), primary key (user_id, dish_id)
);
create table if not exists confirmations (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id),
  cart_hash text not null, total int not null,
  expires_at timestamptz not null, used_at timestamptz
);
create table if not exists orders (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id),
  restaurant_id text not null references restaurants(id),
  confirmation_id uuid not null unique references confirmations(id),
  items jsonb not null, total int not null,
  status text not null default 'PLACED' check (status in
    ('PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED','CANCELLED')),
  placed_at timestamptz not null default now()
);
