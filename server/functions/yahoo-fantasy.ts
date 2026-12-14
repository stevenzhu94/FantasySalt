// Netlify adapter: the logic lives in lib/ so it can move to another host unchanged.
import { fantasy } from "../lib/fantasy.js";

export default fantasy;
export const config = { path: "/api/yahoo/fantasy" };
