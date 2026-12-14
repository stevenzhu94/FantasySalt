import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { captureSignIn } from "./yahoo";
import "@fontsource-variable/inter";
import "@fontsource/space-grotesk/500.css";
import "@fontsource/space-grotesk/700.css";
import "./styles.css";

// Coming back from Yahoo sign-in: take the session out of the URL before the app reads the hash.
const yahooError = captureSignIn();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App yahooError={yahooError} />
  </StrictMode>,
);
