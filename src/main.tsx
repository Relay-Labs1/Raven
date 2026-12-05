import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { isConfigured } from "./lib/config";
import { registerServiceWorker } from "./lib/push";
import "./styles.css";

function SetupNeeded() {
  return (
    <div className="narrow empty" style={{ paddingTop: 80 }}>
      <img src="/raven.svg" alt="" />
      <h1 style={{ fontSize: 28, marginTop: 16 }}>Raven needs its Supabase keys</h1>
      <p className="muted">
        Copy <code>.env.example</code> to <code>.env.local</code>, fill in <code>VITE_SUPABASE_URL</code> and{" "}
        <code>VITE_SUPABASE_ANON_KEY</code>, then restart <code>npm run dev</code>. See SETUP.md.
      </p>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>{isConfigured ? <App /> : <SetupNeeded />}</StrictMode>,
);

if (import.meta.env.PROD && isConfigured) registerServiceWorker();
