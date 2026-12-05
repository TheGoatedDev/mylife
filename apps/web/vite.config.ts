import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const api = process.env.API_URL ?? "http://localhost:3000";

export default defineConfig({
	plugins: [tanstackRouter({ target: "react", autoCodeSplitting: true }), react(), tailwindcss()],
	resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
	// Same-origin in dev so Better Auth cookies just work.
	server: { proxy: { "/api": api, "/v1": api, "/ics": api, "/mcp": api, "/.well-known": api } },
	test: { environment: "happy-dom", include: ["src/**/*.test.{ts,tsx}"] },
});
