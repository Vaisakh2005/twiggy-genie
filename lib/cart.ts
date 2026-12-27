import { neon } from "@neondatabase/serverless";
import { z } from "zod";
import { isDishAllowed } from "./diet";
import { isOpenNow } from "./search";

export const addInput = z.object({
  dish_id: z.string().describe("Dish id from get_menu, e.g. D2106"),
  quantity: z.number().int().min(0).max(20).describe("Total wanted for this dish; 0 removes it"),
  allow_allergen: z.boolean().optional().describe("Only true after the user accepts an allergy warning"),
  replace_cart: z.boolean().optional().describe("Only true after the user agrees to empty a cart from another restaurant"),
});

export async function viewCart(user: any) {
  const sql = neon(process.env.DATABASE_URL!);
  const rows = await sql`SELECT c.dish_id, c.quantity, d.name, d.price, d.veg_type, d.jain_friendly,
      d.allergens, c.accepted, r.id AS restaurant_id, r.name AS restaurant_name
    FROM cart_items c JOIN dishes d ON d.id = c.dish_id JOIN restaurants r ON r.id = d.restaurant_id
    WHERE c.user_id = ${user.id} ORDER BY c.dish_id`;
  const items = rows.map((x) => ({
    dish_id: x.dish_id, name: x.name, quantity: x.quantity, price: x.price,
    line_total: x.price * x.quantity, safe: x.accepted || isDishAllowed(x as any, user),
  }));
  return {
    restaurant_id: rows[0]?.restaurant_id ?? null,
    restaurant_name: rows[0]?.restaurant_name ?? null,
    items,
    total: items.reduce((s, i) => s + i.line_total, 0),
  };
}

export async function addToCart(args: z.infer<typeof addInput>, user: any, groupItem = false) {
  const sql = neon(process.env.DATABASE_URL!);

  if (args.quantity === 0) {
    await sql`DELETE FROM cart_items WHERE user_id = ${user.id} AND dish_id = ${args.dish_id}`;
    return viewCart(user);
  }

  const [d] = await sql`SELECT d.*, r.is_open, r.open_hours FROM dishes d
    JOIN restaurants r ON r.id = d.restaurant_id
    WHERE d.id = ${args.dish_id} AND lower(r.city) = lower(${user.city})`;
  if (!d) return { error: "Dish not found in your city" };
  // groupItem: another member already passed their own diet and allergy checks.
  let accepted = groupItem;
  if (!groupItem && !isDishAllowed(d as any, user)) {
    const hit = d.allergens.filter((a: string) => user.allergens.includes(a.toLowerCase()));
    // Only our chat can collect a "yes". Other MCP clients stay blocked.
    if (!user.fromApp || !hit.length || !isDishAllowed(d as any, { ...user, allergens: [] }))
      return { error: "Blocked: dish does not match your diet or allergies" };
    if (!args.allow_allergen)
      return { needs_allergy_ok: true, error: `Allergy warning: ${d.name} contains ${hit.join(", ").replaceAll("_", " ")}.` };
    accepted = true;
  }
  if (!d.is_open || !isOpenNow(d.open_hours)) return { error: "Restaurant is closed" };

  // In a group, members can only add what the host's order can take: same restaurant, each person's own diet and allergies.
  const [host] = await sql`SELECT u.* FROM group_members m JOIN group_carts g ON g.code = m.code
    JOIN users u ON u.id = g.host_id
    WHERE m.user_id = ${user.id} AND g.host_id <> ${user.id} AND g.expires_at > now()`;
  if (host) {
    const picked = await viewCart(host);
    if (!picked.restaurant_id) return { error: "The host has not picked a restaurant yet. Wait for their first dish." };
    if (picked.restaurant_id !== d.restaurant_id)
      return { error: `This group is ordering from ${picked.restaurant_name}. Choose a dish from there, or leave the group.` };
  }

  const cart = await viewCart(user);
  const otherRestaurant = cart.restaurant_id && cart.restaurant_id !== d.restaurant_id;
  if (otherRestaurant && !args.replace_cart) {
    return { error: `Cart has items from ${cart.restaurant_name}. Ask the user before replacing it.` };
  }
  if (otherRestaurant) await sql`DELETE FROM cart_items WHERE user_id = ${user.id}`;

  await sql`INSERT INTO cart_items (user_id, dish_id, quantity, accepted)
    VALUES (${user.id}, ${args.dish_id}, ${args.quantity}, ${accepted})
    ON CONFLICT (user_id, dish_id) DO UPDATE SET quantity = EXCLUDED.quantity, accepted = EXCLUDED.accepted`;
  return viewCart(user);
}
