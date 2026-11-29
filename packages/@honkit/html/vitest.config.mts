import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        globals: true,
        environment: "node",
        include: ["test/**/*.js"],
        exclude: ["**/node_modules/**", "test/fixtures/**", "test/helper.js"],
        setupFiles: ["./test/helper.js"]
    }
});
