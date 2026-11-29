import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        // describe/it/expect are globals, as they were with Jest
        globals: true,
        environment: "node",
        include: ["**/__tests__/**/*.{js,ts}"],
        exclude: ["**/node_modules/**", "**/lib/**", "**/fixtures/**"],
        setupFiles: ["./testing/setup.js"]
    }
});
