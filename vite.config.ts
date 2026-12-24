import { defineConfig } from "vite";

// In development the page comes from Vite, and the server from `npm run dev:api`.
export default defineConfig({
  server: { proxy: { "/api": "http://localhost:8787", "/auth": "http://localhost:8787" } },
});
