import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// Link previews need absolute URLs. Uses VITE_SITE_URL if set, otherwise
// Vercel's production domain (provided automatically at build time).
function siteUrl(mode: string) {
  const env = loadEnv(mode, process.cwd(), "");
  const raw = env.VITE_SITE_URL || (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : "");
  return raw.replace(/\/$/, "");
}

function linkPreview(url: string): Plugin {
  return {
    name: "raven-link-preview",
    transformIndexHtml: (html) => html.replaceAll("__SITE_URL__", url),
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), linkPreview(siteUrl(mode))],
  build: { target: "es2020", sourcemap: true },
}));
