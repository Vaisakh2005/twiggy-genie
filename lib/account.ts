import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const DIETS = ["all", "veg", "jain", "eggetarian", "nonveg"];
const ALLERGENS = ["peanut", "shellfish", "dairy", "gluten", "soy", "tree_nut", "egg"];

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

export function checkPassword(password: string, stored: string) {
  const [salt, key] = stored.split(":");
  return timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(key, "hex"));
}

export function newToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: createHash("sha256").update(token).digest("hex") };
}

export async function readBody(req: Request): Promise<Record<string, unknown>> {
  const body = await req.json().catch(() => null);
  return body && typeof body === "object" ? body : {};
}

export function parseProfile(input: Record<string, unknown>) {
  const { diet, allergens = [], city, address = null, budget = 2000 } = input;
  if (typeof diet !== "string" || !DIETS.includes(diet))
    return { error: `diet must be one of ${DIETS.join(", ")}` } as const;
  if (!Array.isArray(allergens) || !allergens.every((a) => ALLERGENS.includes(a)))
    return { error: `allergens must be a list from ${ALLERGENS.join(", ")}` } as const;
  if (typeof city !== "string" || !city.trim()) return { error: "city is required" } as const;
  if (address !== null && typeof address !== "string")
    return { error: "address must be text" } as const;
  if (typeof budget !== "number" || !Number.isInteger(budget) || budget <= 0)
    return { error: "budget must be a positive whole number" } as const;
  return { profile: { diet, allergens: allergens as string[], city: city.trim(), address, budget } } as const;
}
