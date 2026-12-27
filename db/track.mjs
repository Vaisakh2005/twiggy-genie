import { neon } from "@neondatabase/serverless";
const sql = neon(process.env.DATABASE_URL);
await sql`create table if not exists order_viewers (order_id uuid not null references orders(id), user_id uuid not null references users(id), code text not null, primary key (order_id, user_id))`;
console.log("group tracking ready");
