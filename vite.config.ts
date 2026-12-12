import { defineConfig } from "vite";

// Relative base so the build works under https://<user>.github.io/<repo>/
export default defineConfig({
  base: "./",
  server: { cors: true },
  preview: { cors: true },
});
