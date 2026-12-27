import { neon } from "@neondatabase/serverless";
const sql = neon(process.env.DATABASE_URL);
await sql`create table if not exists auth_fails (key text not null, at timestamptz not null default now())`;
await sql`create table if not exists group_carts (code text primary key, host_id uuid not null references users(id), city text not null, expires_at timestamptz not null)`;
await sql`create table if not exists group_items (code text not null references group_carts(code), user_id uuid not null references users(id), dish_id text not null references dishes(id), quantity int not null, primary key (code, user_id, dish_id))`;
await sql`create table if not exists group_members (code text not null references group_carts(code), user_id uuid not null references users(id), primary key (code, user_id))`;
console.log("tables ready");
