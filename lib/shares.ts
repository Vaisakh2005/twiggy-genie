import { neon } from "@neondatabase/serverless";

type Item = { dish_id: string; quantity: number; price: number };

// What each member owes for the dishes of theirs that are in the host's cart or order.
export async function groupShares(by: { hostId: string } | { code: string }, items: Item[]) {
  const sql = neon(process.env.DATABASE_URL!);
  const rows = "code" in by
    ? await sql`select s.user_id, s.dish_id, s.quantity, u.email from group_shares s
        join users u on u.id = s.user_id where s.code = ${by.code}`
    : await sql`select s.user_id, s.dish_id, s.quantity, u.email from group_shares s
        join group_carts g on g.code = s.code join users u on u.id = s.user_id
        where g.host_id = ${by.hostId} and g.expires_at > now()`;
  const left = new Map(items.map((i) => [i.dish_id, { quantity: i.quantity, price: i.price }]));
  const owed = new Map<string, { userId: string; name: string; amount: number }>();
  for (const row of rows) {
    const dish = left.get(row.dish_id);
    const quantity = Math.min(Number(row.quantity), dish?.quantity ?? 0);
    if (!dish || !quantity) continue;
    dish.quantity -= quantity;
    const userId = String(row.user_id);
    const person = owed.get(userId) ?? { userId, name: String(row.email ?? "Guest").split("@")[0], amount: 0 };
    person.amount += quantity * dish.price;
    owed.set(userId, person);
  }
  return [...owed.values()];
}
