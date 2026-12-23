import { neon } from "@neondatabase/serverless";
import { hashPassword, newToken, parseProfile, readBody } from "../../../../lib/account";

export async function POST(req: Request) {
  const body = await readBody(req);
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email.includes("@") || password.length < 8)
    return Response.json({ error: "valid email and password of 8+ characters required" }, { status: 400 });

  const parsed = parseProfile(body);
  if ("error" in parsed) return Response.json({ error: parsed.error }, { status: 400 });
  const p = parsed.profile;

  const sql = neon(process.env.DATABASE_URL!);
  const { token, tokenHash } = newToken();
  const [user] = await sql`
    INSERT INTO users (email, password_hash, token_hash, diet, allergens, city, address, budget)
    VALUES (${email}, ${hashPassword(password)}, ${tokenHash}, ${p.diet}, ${p.allergens},
            ${p.city}, ${p.address}, ${p.budget})
    ON CONFLICT (email) DO NOTHING
    RETURNING id`;
  if (!user) return Response.json({ error: "email already registered" }, { status: 409 });
  return Response.json({ token }, { status: 201 });
}
