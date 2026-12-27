import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { z } from "zod";
import { verifyToken } from "../../lib/auth";
import { ALLERGENS } from "../../lib/allergy";
import { searchInput, searchRestaurants } from "../../lib/search";
import { menuInput, getMenu } from "../../lib/menu";
import { addInput, addToCart, viewCart } from "../../lib/cart";
import { placeInput, previewOrder, placeOrder } from "../../lib/order";
import { usualOrder } from "../../lib/usual";
import { suggestInput, suggestFood } from "../../lib/suggest";
import { trackInput, trackOrder, cancelInput, cancelOrder } from "../../lib/track";

// replace_cart and confirm_high_value need a "yes" that only our chat can check.
const blocked = {
  content: [{
    type: "text" as const,
    text: JSON.stringify({ error: "This needs the user's yes in the Twiggy chat. It cannot be done from here." }),
  }],
  isError: true,
};

const handler = createMcpHandler((server) => {
  server.registerTool(
    "whoami",
    { description: "Show the current user profile", inputSchema: z.object({}) },
    async (_args, ctx) => ({
      content: [{ type: "text", text: JSON.stringify(ctx.http?.authInfo?.extra?.profile) }],
    }),
  );

  server.registerTool(
    "search_restaurants",
    { description: "Search restaurants safe for the user's diet and allergies", inputSchema: searchInput },
    async (args, ctx) => {
      const user = ctx.http?.authInfo?.extra?.profile as any;
      const results = await searchRestaurants(args, { ...user, fromApp: !!ctx.http?.authInfo?.extra?.fromApp });
      return { content: [{ type: "text", text: JSON.stringify(results) }] };
    },
  );

  server.registerTool(
    "get_menu",
    { description: "Get a restaurant's dishes that are safe for the user", inputSchema: menuInput },
    async (args, ctx) => {
      const user = ctx.http?.authInfo?.extra?.profile as any;
      return { content: [{ type: "text", text: JSON.stringify(await getMenu(args, { ...user, fromApp: !!ctx.http?.authInfo?.extra?.fromApp })) }] };
    },
  );

  server.registerTool(
    "add_to_cart",
    { description: "Set the quantity of a dish in the user's cart", inputSchema: addInput },
    async (args, ctx) => {
      const user = ctx.http?.authInfo?.extra?.profile as any;
      if (args.replace_cart && !ctx.http?.authInfo?.extra?.fromApp) return blocked;
      return { content: [{ type: "text", text: JSON.stringify(await addToCart(args, { ...user, fromApp: !!ctx.http?.authInfo?.extra?.fromApp })) }] };
    },
  );

  server.registerTool(
    "view_cart",
    { description: "Show the user's cart and total", inputSchema: z.object({}) },
    async (_args, ctx) => {
      const user = ctx.http?.authInfo?.extra?.profile as any;
      return { content: [{ type: "text", text: JSON.stringify(await viewCart(user)) }] };
    },
  );

  server.registerTool(
    "get_usual",
    {
      description: "Show the user's most frequent past order, optionally from one restaurant",
      inputSchema: z.object({ restaurant: z.string().max(80).optional() }),
    },
    async (args, ctx) => {
      const user = ctx.http?.authInfo?.extra?.profile as any;
      return { content: [{ type: "text", text: JSON.stringify(await usualOrder(user, args.restaurant)) }] };
    },
  );

  server.registerTool(
    "suggest_food",
    { description: "Suggest safe dishes for the current time and weather", inputSchema: suggestInput },
    async (args, ctx) => {
      const user = ctx.http?.authInfo?.extra?.profile as any;
      return { content: [{ type: "text", text: JSON.stringify(await suggestFood(args, user)) }] };
    },
  );

  server.registerTool(
    "preview_order",
    { description: "Check the cart and get a confirmation id. Always call before place_order", inputSchema: z.object({}) },
    async (_args, ctx) => {
      const user = ctx.http?.authInfo?.extra?.profile as any;
      return { content: [{ type: "text", text: JSON.stringify(await previewOrder(user)) }] };
    },
  );

  server.registerTool(
    "place_order",
    { description: "Place the previewed order, only after the user says yes", inputSchema: placeInput },
    async (args, ctx) => {
      const user = ctx.http?.authInfo?.extra?.profile as any;
      if (args.confirm_high_value && !ctx.http?.authInfo?.extra?.fromApp) return blocked;
      return { content: [{ type: "text", text: JSON.stringify(await placeOrder(args, user)) }] };
    },
  );

  server.registerTool(
    "track_order",
    { description: "Show the status of an order", inputSchema: trackInput },
    async (args, ctx) => {
      const user = ctx.http?.authInfo?.extra?.profile as any;
      return { content: [{ type: "text", text: JSON.stringify(await trackOrder(args, user)) }] };
    },
  );

  server.registerTool(
    "cancel_order",
    { description: "Cancel an order, only after the user confirms", inputSchema: cancelInput },
    async (args, ctx) => {
      const user = ctx.http?.authInfo?.extra?.profile as any;
      return { content: [{ type: "text", text: JSON.stringify(await cancelOrder(args, user)) }] };
    },
  );
});

// Mark requests that carry the app secret. With no secret set, nothing is trusted.
const verify = async (req: Request, token?: string) => {
  const info = await verifyToken(req, token);
  if (!info) return info;
  const secret = process.env.GENIE_APP_SECRET;
  const fromApp = !!secret && req.headers.get("x-genie-app") === secret;
  // Allergies said in the chat are added to the profile for this call only.
  const said = (req.headers.get("x-genie-allergens") ?? "").split(",").filter((a) => ALLERGENS.includes(a));
  const profile = info.extra.profile as any;
  const allergens = [...new Set([...profile.allergens, ...said])];
  return { ...info, extra: { ...info.extra, profile: { ...profile, allergens }, fromApp } };
};

const authed = withMcpAuth(handler, verify, { required: true });
export { authed as GET, authed as POST };
