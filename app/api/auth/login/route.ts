import { neon } from "@neondatabase/serverless";
import { checkPassword, newToken, readBody } from "../../../../lib/account";
import { verifyToken } from "../../../../lib/auth";

export async function POST(req: Request) {
  const body = await readBody(req);
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  const sql = neon(process.env.DATABASE_URL!);
  // 5 wrong tries per email and network address, then a 15 minute wait.
  const key = `${email}|${req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local"}`;
  const [{ count }] = await sql`SELECT count(*)::int AS count FROM auth_fails WHERE key = ${key} AND at > now() - interval '15 minutes'`;
  if (count >= 5) return Response.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });
  const [user] = await sql`SELECT id, password_hash FROM users WHERE email = ${email}`;
  if (!user?.password_hash || !checkPassword(password, user.password_hash)) {
    await sql`INSERT INTO auth_fails (key) VALUES (${key})`;
    return Response.json({ error: "wrong email or password" }, { status: 401 });
  }

  const { token, tokenHash } = newToken();
  await sql`UPDATE users SET token_hash = ${tokenHash} WHERE id = ${user.id}`;
  return Response.json({ token });
}

// Sign out: the token stops working on the server, not just in this tab.
export async function DELETE(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /i, "");
  const auth = await verifyToken(req, token);
  if (auth) await neon(process.env.DATABASE_URL!)`UPDATE users SET token_hash = NULL WHERE id = ${auth.clientId}`;
  return new Response(null, { status: 204 });
}
