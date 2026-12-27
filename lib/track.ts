import { neon } from "@neondatabase/serverless";
import { z } from "zod";

export const trackInput = z.object({
  order_id: z.string().uuid().optional().describe("Leave empty for the latest order"),
});

export const cancelInput = z.object({
  order_id: z.string().uuid().describe("Id of the order to cancel"),
});

// Simulator: status advances with minutes since the order was placed
async function advance(userId: string) {
  const sql = neon(process.env.DATABASE_URL!);
  await sql`UPDATE orders SET status = CASE
      WHEN now() - placed_at < interval '1 minute' THEN 'PLACED'
      WHEN now() - placed_at < interval '3 minutes' THEN 'ACCEPTED'
      WHEN now() - placed_at < interval '8 minutes' THEN 'PREPARING'
      WHEN now() - placed_at < interval '15 minutes' THEN 'OUT_FOR_DELIVERY'
      ELSE 'DELIVERED'
    END
    WHERE (user_id = ${userId} OR id IN (SELECT order_id FROM order_viewers WHERE user_id = ${userId})) AND status NOT IN ('CANCELLED', 'DELIVERED')`;
}

export async function trackOrder(args: z.infer<typeof trackInput>, user: any) {
  const sql = neon(process.env.DATABASE_URL!);
  await advance(user.id);
  const [order] = await sql`SELECT id, status, total, items, placed_at FROM orders
    WHERE (user_id = ${user.id} OR id IN (SELECT order_id FROM order_viewers WHERE user_id = ${user.id}))
      AND (${args.order_id ?? null}::uuid IS NULL OR id = ${args.order_id ?? null}::uuid)
    ORDER BY placed_at DESC LIMIT 1`;
  return order ?? { error: "Order not found" };
}

export async function cancelOrder(args: z.infer<typeof cancelInput>, user: any) {
  const sql = neon(process.env.DATABASE_URL!);
  await advance(user.id);
  const [order] = await sql`UPDATE orders SET status = 'CANCELLED'
    WHERE id = ${args.order_id} AND user_id = ${user.id} AND status IN ('PLACED', 'ACCEPTED')
    RETURNING id, status, total`;
  return order ?? { error: "Cannot cancel: order not found, already cancelled, or being prepared" };
}
