// Netlify adapter: the logic lives in lib/ so it can move to another host unchanged.
import { fantasy } from "../lib/fantasy.js";

export default fantasy;
export const config = {
  path: "/api/yahoo/fantasy",
  // Per IP: one league load is about 20 requests, so this leaves room for switching seasons
  // while stopping anyone from hammering Yahoo with our app's credentials. Over the limit,
  // Netlify answers 429 without running the function. (The free plan allows two such rules.)
  rateLimit: { windowLimit: 150, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
