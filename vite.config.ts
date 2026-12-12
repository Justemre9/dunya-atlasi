import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  // Yerel geliştirmede PHP API'yi `php -S 127.0.0.1:8099 -t public` ile çalıştır
  server: { proxy: { "/api": "http://127.0.0.1:8099" } },
  build: { chunkSizeWarningLimit: 2000 },
});
