import { defineConfig } from "vite";

const BUILD = String(Date.now());
const dir = `assets/${BUILD}`;

// Relative base so the build works under https://<user>.github.io/<repo>/
// Assets go in a per-build folder so no stale cached copy can ever be reused.
export default defineConfig({
  base: "./",
  define: { __BUILD__: JSON.stringify(BUILD) },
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
        vote: "vote.html",
        drag: "drag.html",
      },
      output: {
        entryFileNames: `${dir}/[name]-[hash].js`,
        chunkFileNames: `${dir}/[name]-[hash].js`,
        assetFileNames: `${dir}/[name]-[hash][extname]`,
      },
    },
  },
});
