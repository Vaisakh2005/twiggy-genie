import { randomBytes } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { verifyToken } from "../../../lib/auth";
import { addToCart, viewCart } from "../../../lib/cart";
import { hostOrder } from "../../../lib/hostOrder";
import { groupShares } from "../../../lib/shares";

const no = (error: string, status = 400) => Response.json({ error }, { status });

export async function POST(req: Request) {
  const auth = await verifyToken(req, req.headers.get("authorization")?.replace(/^Bearer /i, ""));
  if (!auth) return no("Sign in first.", 401);
  const user: any = auth.extra.profile;
  const body = await req.json().catch(() => null);
  const sql = neon(process.env.DATABASE_URL!);
  let code = String(body?.code ?? "").trim().toUpperCase();
  const key = `group|${user.id}`;
  const [{ count }] = await sql`select count(*)::int as count from auth_fails where key = ${key} and at > now() - interval '15 minutes'`;
  if (count >= 10) return no("Too many wrong codes. Try again in 15 minutes.", 429);

  if (body?.action === "create") {
    // 8 characters, without the look-alikes 0, O, 1 and I.
    code = Array.from(randomBytes(8), (b) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32]).join("");
    await sql`delete from group_members where user_id = ${user.id}`;
    await sql`insert into group_carts values (${code}, ${user.id}, ${user.city}, now() + interval '2 hours')`;
  }
  const [group] = await sql`select * from group_carts where code = ${code} and expires_at > now()`;
  if (!group) {
    const [seen] = await sql`select order_id from order_viewers where code = ${code} and user_id = ${user.id}`;
    if (seen) return Response.json({ ordered: seen.order_id, order: await hostOrder(user.id, seen.order_id) });
    await sql`insert into auth_fails (key) values (${key})`;
    return no("This group code is invalid, expired or already ordered.", 404);
  }
  if (String(group.city).toLowerCase() !== String(user.city).toLowerCase()) return no(`This group is in ${group.city}. Change your location to join.`);
  const host = String(group.host_id) === String(user.id);
  let skipped: string[] = [];

  if (body?.action === "leave") {
    await sql.transaction([
      sql`delete from group_items where code = ${code} and user_id = ${user.id}`,
      sql`delete from group_members where code = ${code} and user_id = ${user.id}`,
    ]);
    return Response.json({ left: true });
  }
  if (body?.action === "join" && !host) {
    await sql.transaction([
      sql`delete from group_members where user_id = ${user.id}`,
      sql`insert into group_members values (${code}, ${user.id})`,
    ]);
  }
  const [member] = await sql`select 1 from group_members where code = ${code} and user_id = ${user.id}`;
  if (!host && !member) return no("Join the group first.", 403);

  if (["join", "sync"].includes(body?.action) && !host) {
    // Nothing is sent unless the whole cart is from the host's restaurant.
    const [other] = await sql`select 1 from cart_items c join dishes d on d.id = c.dish_id
      where c.user_id = ${user.id} and not exists (select 1 from cart_items h join dishes x on x.id = h.dish_id
      where h.user_id = ${group.host_id} and x.restaurant_id = d.restaurant_id)`;
    if (other) skipped = ["Your cart is not from the host's restaurant, so it was not sent."];
    // Only the caller's own rows are ever replaced.
    await sql.transaction([
      sql`delete from group_items where code = ${code} and user_id = ${user.id}`,
      sql`insert into group_items select ${code}, user_id, dish_id, quantity from cart_items where user_id = ${user.id} and ${!other}::boolean`,
    ]);
  }
  const items = await sql`select g.dish_id, d.name, sum(g.quantity)::int as quantity
    from group_items g join dishes d on d.id = g.dish_id where g.code = ${code} group by g.dish_id, d.name order by d.name`;
  if (body?.action === "take") {
    if (!host) return no("Only the person who started the group can do this.", 403);
    // Restaurant and opening checks apply. Ordering still needs the usual "yes".
    const mine = (await viewCart(user)).items;
    for (const i of [...items]) {
      const had = mine.find((m) => m.dish_id === i.dish_id)?.quantity ?? 0;
      const added: any = await addToCart({ dish_id: i.dish_id, quantity: Math.min(had + i.quantity, 20) } as any, user, true);
      if (added.error) { skipped.push(`${i.name}: ${added.error}`); continue; }
      // Moved, not copied: clear it from the members so a sync cannot send it again.
      await sql.transaction([
        sql`insert into group_shares (code, user_id, dish_id, quantity)
          select code, user_id, dish_id, quantity from group_items where code = ${code} and dish_id = ${i.dish_id}
          on conflict (code, user_id, dish_id) do update set quantity = group_shares.quantity + excluded.quantity`,
        sql`delete from cart_items where dish_id = ${i.dish_id} and user_id in (select user_id from group_items where code = ${code} and dish_id = ${i.dish_id})`,
        sql`delete from group_items where code = ${code} and dish_id = ${i.dish_id}`,
      ]);
      items.splice(items.indexOf(i), 1);
    }
  }
  // Who owes the host what: dishes already taken, plus dishes still waiting.
  const hostCart = (await viewCart({ ...user, id: group.host_id })).items;
  const owed = await groupShares({ code }, hostCart);
  const waiting = await sql`select g.user_id, u.email, sum(g.quantity * d.price)::int as amount from group_items g
    join dishes d on d.id = g.dish_id join users u on u.id = g.user_id where g.code = ${code} group by g.user_id, u.email`;
  for (const w of waiting) {
    const person = owed.find((p) => p.userId === String(w.user_id));
    if (person) person.amount += w.amount;
    else owed.push({ userId: String(w.user_id), name: String(w.email ?? "Guest").split("@")[0], amount: w.amount });
  }
  const members = owed.filter((p) => p.userId !== String(group.host_id));
  const due = members.find((p) => p.userId === String(user.id))?.amount ?? 0;
  return Response.json({
    code, host, items, skipped,
    ...(host ? { owed: members.map(({ name, amount }) => ({ name, amount })) } : { due, overBudget: due > user.budget }),
  });
}
