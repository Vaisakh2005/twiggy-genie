import { createHash } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { z } from "zod";
import { viewCart } from "./cart";
import { isOpenNow } from "./search";

const LIMIT = 2000;

export const placeInput = z.object({
  confirmation_id: z.string().uuid().describe("Id from preview_order"),
  confirm_high_value: z.boolean().optional()
    .describe("Only true after the user says yes a second time to a total above Rs 2000"),
});

async function checkCart(user: any) {
  const sql = neon(process.env.DATABASE_URL!);
  const cart = await viewCart(user);
  if (!cart.items.length) return { error: "Cart is empty" };
  if (cart.items.some((i) => !i.safe)) return { error: "Blocked: cart has a dish that does not match your diet or allergies" };
  const [r] = await sql`SELECT is_open, open_hours FROM restaurants WHERE id = ${cart.restaurant_id}`;
  if (!r.is_open || !isOpenNow(r.open_hours)) return { error: "Restaurant is closed" };
  const hash = createHash("sha256")
    .update(JSON.stringify([cart.restaurant_id, cart.items.map((i) => [i.dish_id, i.quantity, i.price])]))
    .digest("hex");
  return { cart, hash };
}

export async function previewOrder(user: any) {
  const sql = neon(process.env.DATABASE_URL!);
  const checked = await checkCart(user);
  if ("error" in checked) return checked;
  const { cart, hash } = checked;
  const [c] = await sql`INSERT INTO confirmations (user_id, cart_hash, total, expires_at)
    VALUES (${user.id}, ${hash}, ${cart.total}, now() + interval '5 minutes')
    RETURNING id, expires_at`;
  return {
    ...cart,
    confirmation_id: c.id,
    expires_at: c.expires_at,
    over_budget: cart.total > user.budget,
    needs_second_confirmation: cart.total > LIMIT,
    next: "Show this to the user and call place_order only after they say yes.",
  };
}

export async function placeOrder(args: z.infer<typeof placeInput>, user: any) {
  const sql = neon(process.env.DATABASE_URL!);
  const checked = await checkCart(user);
  if ("error" in checked) return checked;
  const { cart, hash } = checked;
  if (cart.total > LIMIT && !args.confirm_high_value) {
    return { error: `Total is above Rs ${LIMIT}. Ask the user to confirm again.` };
  }

  // One statement, so a confirmation cannot be used twice
  const [order] = await sql`
    WITH c AS (
      UPDATE confirmations SET used_at = now()
      WHERE id = ${args.confirmation_id} AND user_id = ${user.id} AND cart_hash = ${hash}
        AND used_at IS NULL AND expires_at > now()
      RETURNING id
    ), o AS (
      INSERT INTO orders (user_id, restaurant_id, confirmation_id, items, total)
      SELECT ${user.id}, ${cart.restaurant_id}, c.id, ${JSON.stringify(cart.items)}::jsonb, ${cart.total}
      FROM c
      RETURNING id, status, total, placed_at
    ), d AS (
      DELETE FROM cart_items WHERE user_id = ${user.id} AND EXISTS (SELECT 1 FROM o)
    )
    SELECT * FROM o`;

  return order ?? { error: "Confirmation is invalid, expired, used, or the cart changed. Preview again." };
}
