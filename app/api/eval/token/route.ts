import { createHash, randomBytes } from "node:crypto";
import { neon } from "@neondatabase/serverless";

const DIETS = ["veg", "jain", "eggetarian", "nonveg"];
// Used when the caller sends no budget (the sample intents have none).
// Matches the Rs 2000 second-confirmation limit in lib/order.ts.
const DEFAULT_BUDGET = 2000;

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const { diet, allergens = [], city } = body ?? {};
  const budget = body?.budget ?? DEFAULT_BUDGET;

  if (
    !DIETS.includes(diet) ||
    !Array.isArray(allergens) ||
    !allergens.every((a) => typeof a === "string") ||
    typeof city !== "string" ||
    !Number.isInteger(budget) || budget <= 0
  ) {
    return Response.json({ error: "Invalid diet, allergens, city or budget" }, { status: 400 });
  }

  const sql = neon(process.env.DATABASE_URL!);
  const token = randomBytes(32).toString("base64url");
  const hash = createHash("sha256").update(token).digest("hex");
  const list = allergens.map((a: string) => a.trim().toLowerCase());

  // No address yet, so use the centre of the city's restaurants
  const rows = await sql`
    insert into users (token_hash, diet, allergens, city, lat, lng, budget)
    select ${hash}::text, ${diet}::text, ${list}::text[], city,
           avg(lat), avg(lng), ${budget}::int
    from restaurants
    where lower(city) = lower(${city.trim()})
    group by city
    returning id`;

  if (rows.length === 0) {
    const cities = await sql`select distinct city from restaurants`;
    return Response.json(
      { error: "Unknown city", cities: cities.map((c) => c.city) },
      { status: 400 }
    );
  }

  return Response.json({ token });
}
