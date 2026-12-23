import { createHash } from "node:crypto";
import { neon } from "@neondatabase/serverless";

export async function verifyToken(_req: Request, token?: string) {
  if (!token) return undefined;
  const sql = neon(process.env.DATABASE_URL!);
  const hash = createHash("sha256").update(token).digest("hex");
  const [user] = await sql`SELECT * FROM users WHERE token_hash = ${hash}`;
  if (!user) return undefined;
  const { token_hash, password_hash, ...profile } = user;
  return { token, clientId: String(user.id), scopes: [], extra: { profile } };
}