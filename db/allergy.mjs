import { neon } from "@neondatabase/serverless";
const sql = neon(process.env.DATABASE_URL);
await sql`alter table users drop constraint if exists users_diet_check`;
await sql`alter table users add constraint users_diet_check check (diet in ('all','veg','jain','eggetarian','nonveg'))`;
await sql`alter table cart_items add column if not exists accepted boolean not null default false`;
console.log("allergy and diet update ready");
