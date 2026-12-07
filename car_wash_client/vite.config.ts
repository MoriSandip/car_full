import path from "path";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

const defaultNgrokHost = "stingily-varying-bloomers.ngrok-free.dev";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname, "");
  const ngrokHost = env.NGROK_HOST?.trim() || defaultNgrokHost;

  return {
    plugins: [react()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    build: {
      sourcemap: false,
    },
    server: {
      allowedHosts: [ngrokHost],
      proxy: {
        "/api": {
          target: "http://localhost:3000",
          changeOrigin: true,
        },
        "/uploads": {
          target: "http://localhost:3000",
          changeOrigin: true,
        },
      },
    },
  };
});
