import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "node:path";
import { remotePlugin } from "./src/remote/plugin";

const root = import.meta.dirname;

// Two HTML entry points:
//   index.html  -> operator window (library, playlist, controls)
//   output.html -> output window (fullscreen slide renderer for the projector)
// The phone remote page is served by remotePlugin (src/remote/plugin.ts).
export default defineConfig({
  plugins: [react(), tailwindcss(), remotePlugin()],

  // Tauri expects a fixed port and wants to see Rust errors in the terminal.
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    // Listen on the local network too, so phones on the same Wi-Fi can open the remote.
    host: true,
    watch: { ignored: ["**/src-tauri/**"] },
  },
  preview: { host: true },

  // Libraries loaded only when needed (PDF, PowerPoint, pictures, QR codes). Preparing them at
  // start-up stops the dev server from finding them late and failing with
  // "Failed to fetch dynamically imported module …/.vite/deps/…".
  optimizeDeps: {
    include: ["jspdf", "pptxgenjs", "html-to-image", "qrcode"],
  },

  build: {
    rollupOptions: {
      input: {
        main: resolve(root, "index.html"),
        output: resolve(root, "output.html"),
      },
    },
  },

  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "tools/**/*.test.mjs"],
  },
});
