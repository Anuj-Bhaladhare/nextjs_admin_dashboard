import path from "node:path";
import { defineConfig } from "vitest/config";

// Unit tests (docs/TESTING.md §1, decision D9). Server-only modules run in Node;
// "server-only" throws outside a React Server Component bundle, so it is replaced by an empty module.
export default defineConfig({
    resolve: {
        alias: {
            "@": path.resolve(__dirname, "src"),
            "server-only": path.resolve(__dirname, "tests/mocks/server-only.ts"),
        },
    },
    test: {
        environment: "node",
        include: ["tests/unit/**/*.test.ts"],
        restoreMocks: true,
    },
});
