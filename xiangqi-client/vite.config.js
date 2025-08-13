// vite.config.js
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      devOptions: { enabled: true }, // Giữ để test PWA trong dev
      includeAssets: [
        "icons/android-chrome-192x192.png",
        "icons/android-chrome-512x512.png",
        "icons/apple-touch-icon.png",
        "favicon.ico",
      ],
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg}"],
        // (tuỳ chọn) fallback offline cho SPA
        navigateFallback: "/index.html",
      },
      manifest: {
        name: "Xiangqi Game",
        short_name: "Xiangqi",
        start_url: ".",
        display: "standalone",
        background_color: "#ffe5e9", // màu splash mình gợi ý
        theme_color: "#ffffff",
        icons: [
          {
            src: "/icons/android-chrome-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/icons/android-chrome-512x512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: "/icons/apple-touch-icon.png",
            sizes: "180x180",
            type: "image/png",
          },
        ],
      },
    }),
  ],
});
