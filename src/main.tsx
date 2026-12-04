import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

/**
 * When Microsoft sign-in finishes, it sends the sign-in pop-up back to this page with the result in the URL.
 * In that case, hand the result to the main window (which closes the pop-up) instead of starting the app again.
 */
function isMsalPopupCallback(): boolean {
  const params = new URLSearchParams(window.location.hash.slice(1) || window.location.search.slice(1));
  if (window.self !== window.top) return false;
  // Do not rely on window.opener: Microsoft's pages can cut the link to the opening window.
  return params.has("state") && (params.has("code") || params.has("error"));
}

if (isMsalPopupCallback()) {
  document.body.textContent = "Finishing sign-in…";
  import("@azure/msal-browser/redirect-bridge")
    .then(({ broadcastResponseToMainFrame }) => broadcastResponseToMainFrame())
    .catch((e: unknown) => {
      document.body.textContent = `Sign-in could not be completed: ${e instanceof Error ? e.message : String(e)}`;
    });
} else {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
