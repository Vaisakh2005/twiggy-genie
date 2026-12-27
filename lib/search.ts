import { neon } from "@neondatabase/serverless";
import { z } from "zod";
import { isDishAllowed } from "./diet";

export const searchInput = z.object({
  query: z.string().optional().describe('Restaurant, cuisine or dish name. Use "dessert" for any sweet dish'),
  max_price: z.number().optional().describe("Highest price of one dish, in Rs"),
  cuisine: z.string().optional(),
  max_eta_minutes: z.number().optional(),
  min_rating: z.number().optional(),
  max_price_band: z.number().int().optional(),
  include_closed: z.boolean().optional(),
});

const DESSERT_QUERY = /^\s*(desserts?|sweets?)\s*$/i;
const DESSERT_DISH = /rasmalai|fruit custard|peanut chikki|gulab jamun|chocolate brownie/i;

export function isOpenNow(hours: string) {
  const [start, end] = hours.split("-").map((t) => {
    const [h, m] = t.trim().split(":").map(Number);
    return h * 60 + m;
  });
  const now = new Date();
  const ist = (now.getUTCHours() * 60 + now.getUTCMinutes() + 330) % 1440;
  return start <= end ? ist >= start && ist < end : ist >= start || ist < end;
}

// Used when the user has no saved coordinates (for example, eval users).
export const CITY_CENTRES: Record<string, [number, number]> = {
  bengaluru: [12.9716, 77.5946],
  mumbai: [19.076, 72.8777],
  delhi: [28.6139, 77.209],
  hyderabad: [17.385, 78.4867],
  chennai: [13.0827, 80.2707],
  pune: [18.5204, 73.8567],
};

const MINUTES_PER_KM = 3; // about 20 km/h

function km(lat1: number, lng1: number, lat2: number, lng2: number) {
  const r = Math.PI / 180;
  const x = (lng2 - lng1) * r * Math.cos(((lat1 + lat2) / 2) * r);
  const y = (lat2 - lat1) * r;
  return Math.sqrt(x * x + y * y) * 6371;
}

function travelMinutes(user: any, r: any) {
  const centre = CITY_CENTRES[String(user.city).toLowerCase()];
  const lat = user.lat ?? centre?.[0] ?? r.lat;
  const lng = user.lng ?? centre?.[1] ?? r.lng;
  return km(Number(lat), Number(lng), Number(r.lat), Number(r.lng)) * MINUTES_PER_KM;
}

export async function searchRestaurants(args: z.infer<typeof searchInput>, user: any) {
  const sql = neon(process.env.DATABASE_URL!);
  const restaurants = await sql`SELECT * FROM restaurants WHERE lower(city) = lower(${user.city})`;
  const dishes = await sql`SELECT d.* FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
    WHERE lower(r.city) = lower(${user.city})`;
  // "spicy" and "non veg" are filters, not words to find in a dish name.
  const SPICY = /\b(spicy|spiciest)\b/g;
  const NONVEG = /\bnon[- ]?veg(etarian)?\b/g;
  const raw = args.query?.toLowerCase() ?? "";
  const spicy = raw.search(SPICY) >= 0;
  const nonveg = raw.search(NONVEG) >= 0;
  const q = raw.replace(SPICY, "").replace(NONVEG, "").replace(/\b(food|dish|dishes)\b/g, "").trim() || undefined;
  const has = (text: string) => !q || text.toLowerCase().includes(q);
  const dessert = DESSERT_QUERY.test(q ?? "");

  return restaurants
    .map((r) => {
      const allowed = dishes.filter((d: any) => d.restaurant_id === r.id && isDishAllowed(d as any, user.fromApp ? { ...user, allergens: [] } : user));
      const named = dessert
        ? allowed.filter((d) => DESSERT_DISH.test(d.name))
        : has(r.name) || has(r.cuisine) ? allowed : allowed.filter((d) => has(d.name));
      const matching = named.filter((d) => (!spicy || d.spice_level >= 3) && (!nonveg || d.veg_type === "nonveg"));
      const travel = travelMinutes(user, r);
      const eligible = matching.filter(
        (d) => (!args.max_eta_minutes || Math.round(d.prep_minutes + travel) <= args.max_eta_minutes)
          && (!args.max_price || Number(d.price) <= args.max_price),
      );
      // Slowest eligible dish, so any of these dishes arrives within this time.
      const prep = Math.max(0, ...eligible.map((d) => d.prep_minutes));
      return {
        id: r.id, name: r.name, cuisine: r.cuisine, rating: r.rating, price_band: r.price_band,
        eta_minutes: Math.round(prep + travel),
        open_now: r.is_open && isOpenNow(r.open_hours),
        safe_dishes: allowed.length,
        matches: eligible.length > 0,
        ...((q || spicy || nonveg || args.max_price) && {
          dishes: eligible.slice(0, 5).map((d) => ({ id: d.id, name: d.name, price: d.price })),
        }),
      };
    })
    .filter((r) => r.matches
      && (args.include_closed || r.open_now)
      && (!args.cuisine || r.cuisine.toLowerCase().includes(args.cuisine.toLowerCase()))
      && (!args.min_rating || r.rating >= args.min_rating)
      && (!args.max_price_band || r.price_band <= args.max_price_band))
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 10)
    .map(({ matches, ...r }) => r);
}
