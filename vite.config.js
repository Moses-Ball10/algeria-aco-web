import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Static version: no Python server. All data comes from public/data/*.json
export default defineConfig({
  plugins: [react()],
  server: { port: 5174 },
});
