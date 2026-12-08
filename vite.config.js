import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { editorFonts } from "./scripts/editor-fonts.mjs";
export default defineConfig({
  plugins: [editorFonts(), react()],
  server: { host: "0.0.0.0", watch: { ignored: ["**/.context/**"] }, proxy: Object.fromEntries(["/api", "/content/", "/content-version.json", "/media/"].map((route) => [route, "http://127.0.0.1:8098"])) },
});
