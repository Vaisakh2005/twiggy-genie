import { neon } from "@neondatabase/serverless";
import { z } from "zod";
import { isDishAllowed } from "./diet";
import { groupRestaurant } from "./hostOrder";
import { isOpenNow } from "./search";

export const menuInput = z.object({
  restaurant_id: z.string().describe("Restaurant id from search_restaurants, e.g. R001"),
});

export async function getMenu(args: z.infer<typeof menuInput>, user: any) {
  const sql = neon(process.env.DATABASE_URL!);
  const [r] = await sql`SELECT * FROM restaurants
    WHERE id = ${args.restaurant_id} AND lower(city) = lower(${user.city})`;
  if (!r) return { error: "Restaurant not found in your city" };
  const group = await groupRestaurant(user.id);
  if (group && group.id !== r.id)
    return { error: `This group is ordering from ${group.name} (restaurant_id ${group.id}). Show that menu instead.` };
  const dishes = await sql`SELECT * FROM dishes WHERE restaurant_id = ${r.id} ORDER BY rating DESC`;

  return {
    restaurant_id: r.id,
    name: r.name,
    open_now: r.is_open && isOpenNow(r.open_hours),
    dishes: dishes
      // Our chat lists allergen dishes with a warning; other MCP clients never see them.
      .filter((d) => isDishAllowed(d as any, user.fromApp ? { ...user, allergens: [] } : user))
      .filter((d) => !user.fromApp || user.diet !== "nonveg" || d.veg_type === "nonveg")
      .map(({ id, name, veg_type, jain_friendly, allergens, spice_level, price, rating }) =>
        ({ id, name, veg_type, jain_friendly, allergens, spice_level, price, rating,
        warning: allergens.filter((a: string) => user.allergens.includes(a.toLowerCase())).join(", ").replaceAll("_", " ") })),
  };
}
