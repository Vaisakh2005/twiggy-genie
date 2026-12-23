import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { z } from "zod";
import { verifyToken } from "../../lib/auth";
import { searchInput, searchRestaurants } from "../../lib/search";
import { menuInput, getMenu } from "../../lib/menu";
import { addInput, addToCart, viewCart } from "../../lib/cart";
import { placeInput, previewOrder, placeOrder } from "../../lib/order";
import { trackInput, trackOrder, cancelInput, cancelOrder } from "../../lib/track";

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
      const results = await searchRestaurants(args, user);
      return { content: [{ type: "text", text: JSON.stringify(results) }] };
    },
  );

  server.registerTool(
    "get_menu",
    { description: "Get a restaurant's dishes that are safe for the user", inputSchema: menuInput },
    async (args, ctx) => {
      const user = ctx.http?.authInfo?.extra?.profile as any;
      return { content: [{ type: "text", text: JSON.stringify(await getMenu(args, user)) }] };
    },
  );

  server.registerTool(
    "add_to_cart",
    { description: "Set the quantity of a dish in the user's cart", inputSchema: addInput },
    async (args, ctx) => {
      const user = ctx.http?.authInfo?.extra?.profile as any;
      return { content: [{ type: "text", text: JSON.stringify(await addToCart(args, user)) }] };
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

const authed = withMcpAuth(handler, verifyToken, { required: true });
export { authed as GET, authed as POST };
