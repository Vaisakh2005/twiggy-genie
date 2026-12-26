import { neon } from "@neondatabase/serverless";

// "Meghana's" and "meghanas" compare as the same words.
const words = (s: string) => s.toLowerCase().replace(/['’]s\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const FILLER = /\b(my|the|same|place|restaurant|usual|order|reorder|repeat|please|again|last|time|wala|wahi|hamesha|roz|pichla|mera|meri|mujhe|karo|kar|do|mangao|mangwao|chahiye)\b/g;

// The restaurant named in "... from X" or Hinglish "X se ...", or "" if none.
export function namedPlace(message: string) {
  const found =
    message.match(/\bfrom\s+(.+?)\s*(?:[.?!,]|$)/i) ?? message.match(/^(.*?)\s+se\b/i);
  return found ? words(found[1]).replace(FILLER, " ").replace(/\s+/g, " ").trim() : "";
}

// The user's usual: the order they placed most often; ties go to the latest.
export async function usualOrder(user: any, restaurant = "") {
  const sql = neon(process.env.DATABASE_URL!);
  const rows = await sql`SELECT r.name AS restaurant_name, o.items, count(*)::int AS times
    FROM orders o JOIN restaurants r ON r.id = o.restaurant_id
    WHERE o.user_id = ${user.id} AND o.status <> 'CANCELLED'
    GROUP BY r.name, o.items
    ORDER BY count(*) DESC, max(o.placed_at) DESC`;
  const wanted = words(restaurant);
  const row = rows.find((r) => !wanted || ` ${words(r.restaurant_name)} `.includes(` ${wanted} `));
  if (!row) {
    return { error: wanted ? `You have no past orders from "${restaurant}".` : "You have no past orders yet." };
  }
  return {
    restaurant_name: row.restaurant_name,
    times: row.times,
    items: row.items.map((i: any) => ({ dish_id: i.dish_id, name: i.name, quantity: i.quantity })),
  };
}
