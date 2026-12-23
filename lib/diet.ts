export function isDishAllowed(
  dish: { veg_type: string; jain_friendly: boolean; allergens: string[] },
  user: { diet: string; allergens: string[] },
) {
  if (user.diet === "veg" && dish.veg_type !== "veg") return false;
  if (user.diet === "jain" && (dish.veg_type !== "veg" || !dish.jain_friendly)) return false;
  if (user.diet === "eggetarian" && dish.veg_type === "nonveg") return false;
  const blocked = user.allergens.map((a) => a.toLowerCase());
  return !dish.allergens.some((a) => blocked.includes(a.toLowerCase()));
}