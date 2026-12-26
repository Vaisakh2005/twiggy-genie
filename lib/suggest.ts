import { z } from "zod";
import { CITY_CENTRES, searchRestaurants } from "./search";

export const suggestInput = z.object({
  meal: z.enum(["breakfast", "lunch", "snack", "dinner"]).optional(),
  max_price: z.number().optional(),
});

// Dish words to try, best first. Only dishes that search finds are ever suggested.
const MEALS: Record<string, string[]> = {
  breakfast: ["idli", "dosa", "vada", "poha", "upma", "paratha"],
  lunch: ["biryani", "thali", "meals", "rice", "paneer", "dosa"],
  snack: ["samosa", "chaat", "sandwich", "vada", "pakora", "brownie"],
  dinner: ["biryani", "roti", "naan", "paneer", "noodles", "dosa"],
  "late night": ["sandwich", "noodles", "biryani", "brownie", "dosa"],
};
const RAINY = ["soup", "pakora", "samosa", "vada"];
const HOT = ["lassi", "juice", "custard", "salad"];
const COOL = ["soup", "chai", "coffee"];

export function mealAt(now = new Date()) {
  const hour = Math.floor(((now.getUTCHours() * 60 + now.getUTCMinutes() + 330) % 1440) / 60);
  if (hour >= 5 && hour < 11) return "breakfast";
  if (hour >= 11 && hour < 16) return "lunch";
  if (hour >= 16 && hour < 19) return "snack";
  if (hour >= 19 && hour < 23) return "dinner";
  return "late night";
}

// Open-Meteo needs no key. If it fails or is slow, suggestions use the time only.
async function weatherFor(user: any) {
  const centre = CITY_CENTRES[String(user.city).toLowerCase()];
  const lat = user.lat ?? centre?.[0];
  const lng = user.lng ?? centre?.[1];
  if (lat === undefined || lng === undefined) return null;
  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,precipitation`,
      { signal: AbortSignal.timeout(2000) },
    );
    const now = (await res.json()).current;
    if (typeof now?.temperature_2m !== "number") return null;
    return { temp: Math.round(now.temperature_2m), raining: now.precipitation > 0 };
  } catch {
    return null;
  }
}

export async function suggestFood(args: z.infer<typeof suggestInput>, user: any) {
  const meal = args.meal ?? mealAt();
  const weather = await weatherFor(user);
  const extra = !weather ? [] : weather.raining ? RAINY : weather.temp >= 30 ? HOT : weather.temp <= 20 ? COOL : [];
  const picks: { dish: string; restaurant: string; price: number; eta_minutes: number }[] = [];
  let fromWeather = 0;
  for (const term of [...extra, ...MEALS[meal]]) {
    const enough = extra.includes(term) ? fromWeather >= 1 : picks.length >= 3;
    if (enough) continue;
    // Search also matches restaurant names ("Biryani Express"), so check the dish name too.
    const fits = (x: any) => x.name.toLowerCase().includes(term) && !picks.some((p) => p.dish === x.name);
    const found = await searchRestaurants({ query: term, max_price: args.max_price }, user);
    const r: any = found.find((x: any) => x.dishes?.some(fits));
    const d: any = r?.dishes.find(fits);
    if (!d) continue;
    picks.push({ dish: d.name, restaurant: r.name, price: Number(d.price), eta_minutes: r.eta_minutes });
    if (extra.includes(term)) fromWeather++;
  }
  return { meal, weather, picks };
}
