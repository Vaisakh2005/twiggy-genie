import { neon } from "@neondatabase/serverless";
import { z } from "zod";
import { isDishAllowed } from "./diet";
import { groupRestaurant } from "./hostOrder";

export const searchInput = z.object({
  query: z.string().optional().describe('Restaurant, cuisine or dish name. Use "dessert" for any sweet dish'),
  max_price: z.number().optional().describe("Highest price of one dish, in Rs"),
  cuisine: z.string().optional(),
  max_eta_minutes: z.number().optional(),
  min_rating: z.number().optional(),
  max_price_band: z.number().int().optional(),
  include_closed: z.boolean().optional(),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional().describe("Diet said in this request; only narrows the saved profile"),
  exclude_allergens: z.array(z.string()).optional().describe('Allergens to leave out for this request, such as "peanut"'),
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

// A kilometre costs a tenth of a star, so nearer and better rated both rank higher.
const score = (rating: number, distance: number) => Number(rating) - 0.1 * distance;

function distanceKm(user: any, r: any) {
  const centre = CITY_CENTRES[String(user.city).toLowerCase()];
  const lat = user.lat ?? centre?.[0] ?? r.lat;
  const lng = user.lng ?? centre?.[1] ?? r.lng;
  return km(Number(lat), Number(lng), Number(r.lat), Number(r.lng));
}

export async function searchRestaurants(args: z.infer<typeof searchInput>, user: any) {
  const sql = neon(process.env.DATABASE_URL!);
  const restaurants = await sql`SELECT * FROM restaurants WHERE lower(city) = lower(${user.city})`;
  const dishes = await sql`SELECT d.* FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
    WHERE lower(r.city) = lower(${user.city})`;
  // "spicy" and "non veg" are filters, not words to find in a dish name.
  const SPICY = /\b(spicy|spiciest)\b/g;
  const NONVEG = /\bnon[- ]?veg(etarian)?\b/g;
  const BEST = /\b(best|top[- ]rated|top)\b/g;
  const said = args.query?.toLowerCase() ?? "";
  const best = said.search(BEST) >= 0;
  const raw = said.replace(BEST, "");
  const banned = (args.exclude_allergens ?? []).map((a) => a.toLowerCase().trim().replace(/ /g, "_").replace(/s$/, ""))
    .flatMap((a) => (a === "nut" ? ["peanut", "tree_nut"] : [a]));
  const person = { ...user, allergens: [...(user.allergens ?? []), ...banned] };
  const MILD = /\b(not (very |too )?spicy|non[- ]?spicy|less spicy|mild)\b/g;
  const mild = raw.search(MILD) >= 0;
  const spicy = !mild && raw.search(SPICY) >= 0;
  const nonveg = raw.search(NONVEG) >= 0;
  const q = raw.replace(MILD, "").replace(SPICY, "").replace(NONVEG, "").replace(/\b(food|dish|dishes)\b/g, "").trim() || undefined;
  const has = (text: string) => !q || text.toLowerCase().includes(q);
  const dessert = DESSERT_QUERY.test(q ?? "");

  // A group guest can only use the restaurant the host picked.
  const group = await groupRestaurant(user.id);
  return restaurants
    .filter((r) => !group || r.id === group.id)
    .map((r) => {
      const allowed = dishes.filter((d: any) => d.restaurant_id === r.id && isDishAllowed(d as any, person)
        && (!args.diet || isDishAllowed(d as any, { ...person, diet: args.diet })));
      const named = dessert
        ? allowed.filter((d) => DESSERT_DISH.test(d.name))
        : has(r.name) || has(r.cuisine) ? allowed : allowed.filter((d) => has(d.name));
      const matching = named.filter((d) => (!spicy || d.spice_level >= 3) && (!mild || d.spice_level <= 1) && (!nonveg || d.veg_type === "nonveg"));
      const distance = distanceKm(user, r);
      const travel = distance * MINUTES_PER_KM;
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
        distance_km: Math.round(distance * 10) / 10,
        matches: eligible.length > 0,
        ...((best || q || mild || spicy || nonveg || args.max_price) && {
          dishes: (best ? [...eligible].sort((a, b) => Number(b.rating) - Number(a.rating)) : eligible)
            .slice(0, 5).map((d) => ({ id: d.id, name: d.name, price: d.price, rating: d.rating })),
        }),
      };
    })
    .filter((r) => r.matches
      && (args.include_closed || r.open_now)
      && (!args.cuisine || r.cuisine.toLowerCase().includes(args.cuisine.toLowerCase()))
      && (!args.min_rating || r.rating >= args.min_rating)
      && (!args.max_price_band || r.price_band <= args.max_price_band))
    .sort((a, b) => best ? score(b.rating, b.distance_km) - score(a.rating, a.distance_km) : b.rating - a.rating)
    .slice(0, 10)
    .map(({ matches, ...r }) => r);
}
