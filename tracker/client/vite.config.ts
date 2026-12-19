import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Fail instead of quietly moving to 5174 when 5173 is busy: the API only
    // accepts requests from APP_ORIGIN (http://localhost:5173), so another port
    // would make every login fail with a confusing error.
    strictPort: true,
    // Send /api requests to the Express server, so the browser only ever talks
    // to one address (no CORS, and login cookies work simply).
    proxy: {
      "/api": "http://localhost:4000",
    },
  },
});
