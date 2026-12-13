import { defineConfig } from "vite";

// Relative base so the build works under https://<user>.github.io/<repo>/
export default defineConfig({
  base: "./",
  define: { __BUILD__: JSON.stringify(String(Date.now())) },
  server: { cors: true },
  preview: { cors: true },
  build: {
    rollupOptions: {
      input: {
        index: "index.html",
        tracker: "tracker.html",
        sheet: "sheet.html",
        background: "background.html",
        gm: "gm.html",
        letter: "letter.html",
        banner: "banner.html",
        notes: "notes.html",
        timer: "timer.html",
      },
    },
  },
});
