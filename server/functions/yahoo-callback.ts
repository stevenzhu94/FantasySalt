// Netlify adapter: the logic lives in lib/ so it can move to another host unchanged.
import { callback } from "../lib/callback.js";

export default callback;
export const config = { path: "/api/yahoo/callback" };
