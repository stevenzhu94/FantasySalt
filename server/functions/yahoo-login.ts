// Netlify adapter: the logic lives in lib/ so it can move to another host unchanged.
import { login } from "../lib/login.js";

export default login;
export const config = { path: "/api/yahoo/login" };
