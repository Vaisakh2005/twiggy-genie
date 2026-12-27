import { neon } from "@neondatabase/serverless";
const sql = neon(process.env.DATABASE_URL);
// Remembers who added each dish after the host takes it, so each person's share is known.
await sql`create table if not exists group_shares (like group_items)`;
await sql`create unique index if not exists group_shares_key on group_shares (code, user_id, dish_id)`;
console.log("group shares ready");
