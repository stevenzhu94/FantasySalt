// Netlify adapter: the logic lives in lib/ so it can move to another host unchanged.
import { login } from "../lib/login.js";

export default login;
export const config = {
  path: "/api/yahoo/login",
  // Per IP: nobody needs more than a few sign-in attempts a minute. Over the limit, Netlify
  // answers 429 without running the function. (The free plan allows two such rules.)
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
