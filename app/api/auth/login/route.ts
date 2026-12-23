import { neon } from "@neondatabase/serverless";
import { checkPassword, newToken, readBody } from "../../../../lib/account";

export async function POST(req: Request) {
  const body = await readBody(req);
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  const sql = neon(process.env.DATABASE_URL!);
  const [user] = await sql`SELECT id, password_hash FROM users WHERE email = ${email}`;
  if (!user?.password_hash || !checkPassword(password, user.password_hash))
    return Response.json({ error: "wrong email or password" }, { status: 401 });

  const { token, tokenHash } = newToken();
  await sql`UPDATE users SET token_hash = ${tokenHash} WHERE id = ${user.id}`;
  return Response.json({ token });
}
