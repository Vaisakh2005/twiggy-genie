import { neon } from "@neondatabase/serverless";
import { groupShares } from "./shares";

type Line = { dish_id: string; name: string; quantity: number };

// The latest group order this member was part of, from the last 24 hours.
export async function hostOrder(userId: string, orderId?: string) {
  const sql = neon(process.env.DATABASE_URL!);
  const [order] = await sql`select o.items, o.total, v.code, r.name as restaurant
    from order_viewers v join orders o on o.id = v.order_id join restaurants r on r.id = o.restaurant_id
    where v.user_id = ${userId} and (${orderId ?? null}::uuid is null or o.id = ${orderId ?? null}::uuid)
      and o.placed_at > now() - interval '24 hours'
    order by o.placed_at desc limit 1`;
  if (!order) return undefined;
  const owed = await groupShares({ code: String(order.code) }, order.items as any[]);
  const due = owed.find((p) => p.userId === String(userId))?.amount ?? 0;
  return { restaurant: String(order.restaurant), total: Number(order.total), items: order.items as Line[], due };
}

const list = (items: any[]) =>
  items.map((i, n) => `${n + 1}. ${i.name} x ${i.quantity}${i.you ? " (You)" : ""}`).join("\n");

// The restaurant of the host's cart, for a member of an open group.
export async function groupRestaurant(userId: string) {
  const sql = neon(process.env.DATABASE_URL!);
  const [r] = await sql`select r.id, r.name from group_members m join group_carts g on g.code = m.code
    join cart_items c on c.user_id = g.host_id join dishes d on d.id = c.dish_id
    join restaurants r on r.id = d.restaurant_id
    where m.user_id = ${userId} and g.host_id <> ${userId} and g.expires_at > now() limit 1`;
  return r ? { id: String(r.id), name: String(r.name) } : undefined;
}

// The chat answer for a group member, or undefined if this user is not one.
export async function hostReply(userId: string) {
  const sql = neon(process.env.DATABASE_URL!);
  const [group] = await sql`select g.code, g.host_id from group_members m join group_carts g on g.code = m.code
    where m.user_id = ${userId} and g.host_id <> ${userId} and g.expires_at > now() limit 1`;
  if (group) {
    const items = await sql`select d.name, c.quantity, false as you from cart_items c join dishes d on d.id = c.dish_id
      where c.user_id = ${group.host_id}
      union all select d.name, i.quantity, i.user_id = ${userId} from group_items i join dishes d on d.id = i.dish_id
      where i.code = ${group.code}`;
    const place = await groupRestaurant(userId);
    return (place ? `The host is ordering from ${place.name} and has not placed the order yet. ` : "The host has not picked a restaurant yet. ") + (items.length ? `In the group so far:\n${list(items)}` : "The group cart is empty.");
  }
  const order = await hostOrder(userId);
  return order && `The host ordered from ${order.restaurant}:\n${list(order.items)}\nTotal: Rs ${order.total}` + (order.due ? `\nPlease send Rs ${order.due} to the host.` : "");
}
