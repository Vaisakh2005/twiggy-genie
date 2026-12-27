import { neon } from "@neondatabase/serverless";
import { parseProfile, readBody } from "../../../lib/account";
import { verifyToken } from "../../../lib/auth";

async function currentUser(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  return verifyToken(req, token);
}

const unauthorized = () => Response.json({ error: "unauthorized" }, { status: 401 });

export async function GET(req: Request) {
  const auth = await currentUser(req);
  return auth ? Response.json(auth.extra.profile) : unauthorized();
}

export async function PUT(req: Request) {
  const auth = await currentUser(req);
  if (!auth) return unauthorized();

  const parsed = parseProfile({ ...auth.extra.profile, ...(await readBody(req)) });
  if ("error" in parsed) return Response.json({ error: parsed.error }, { status: 400 });
  const p = parsed.profile;

  const sql = neon(process.env.DATABASE_URL!);
  await sql`
    UPDATE users SET diet = ${p.diet}, allergens = ${p.allergens}, city = ${p.city},
      address = ${p.address}, budget = ${p.budget}
    WHERE id = ${auth.clientId}`;
  // A new city means new coordinates and an empty cart.
  if (p.city.toLowerCase() !== String(auth.extra.profile.city).toLowerCase()) {
    await sql`UPDATE users SET lat = NULL, lng = NULL WHERE id = ${auth.clientId}`;
    await sql`DELETE FROM cart_items WHERE user_id = ${auth.clientId}`;
  }
  return Response.json(p);
}
