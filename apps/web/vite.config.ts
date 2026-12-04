import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // Generated imports carry `.tsx`, as nodenext resolution needs.
  plugins: [tanstackStart({ router: { addExtensions: true } }), viteReact()],
  // A native addon can't be bundled; the server loads it from node_modules,
  // which is why this app depends on it directly.
  ssr: { external: ["@node-rs/argon2"] },
});
