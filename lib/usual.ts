import { neon } from "@neondatabase/serverless";

// The user's usual: the order they placed most often; ties go to the latest.
export async function usualOrder(user: any) {
  const sql = neon(process.env.DATABASE_URL!);
  const [row] = await sql`SELECT r.name AS restaurant_name, o.items, count(*)::int AS times
    FROM orders o JOIN restaurants r ON r.id = o.restaurant_id
    WHERE o.user_id = ${user.id} AND o.status <> 'CANCELLED'
    GROUP BY r.name, o.items
    ORDER BY count(*) DESC, max(o.placed_at) DESC LIMIT 1`;
  if (!row) return { error: "You have no past orders yet." };
  return {
    restaurant_name: row.restaurant_name,
    times: row.times,
    items: row.items.map((i: any) => ({ dish_id: i.dish_id, name: i.name, quantity: i.quantity })),
  };
}
