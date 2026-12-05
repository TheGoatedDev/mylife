import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
	resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
	// PGlite setup (migrations + password hashing) can take >10 s on shared CI runners.
	test: { environment: "node", hookTimeout: 30_000 },
});
