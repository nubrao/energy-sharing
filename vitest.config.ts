import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
	test: {
		environment: "node",
		// tools/sofar-mcp tem a própria suíte (npm test dentro da pasta)
		exclude: ["**/node_modules/**", "tools/**"],
	},
	resolve: {
		alias: {
			"@": path.resolve(__dirname, "./src"),
		},
	},
});
