import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Send /api requests to the Express server, so the browser only ever talks
    // to one address (no CORS, and login cookies work simply in Phase 7).
    proxy: {
      "/api": "http://localhost:4000",
    },
  },
});
