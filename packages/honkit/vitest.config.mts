import { defineConfig } from "vitest/config";

// Tests are split into two projects so that CI can run them in separate jobs.
// `pnpm test` runs both. `--project unit` or `--project integration` runs one.
//
// An integration test builds a book and checks the output, see src/__tests__/integration/README.md.
// New integration tests must be named `*.integration.test.ts`.
const INTEGRATION_TEST_PATTERNS = [
    "src/**/*.integration.test.ts",
    // Older integration tests that are not renamed yet.
    // Remove a pattern when the files are moved to `*.integration.test.ts`.
    "src/**/cli/__tests__/*-integration.test.ts",
    "src/**/__tests__/snapshot-*.ts"
];
const IGNORE_PATTERNS = [
    "**/node_modules/**",
    "**/lib/**",
    "**/__fixtures__/**",
    "**/__helpers__/**",
    "**/__snapshots__/**"
];

export default defineConfig({
    test: {
        // describe/it/expect are globals, as they were with Jest
        globals: true,
        environment: "node",
        setupFiles: ["./testing/setup.js"],
        projects: [
            {
                extends: true,
                test: {
                    name: "unit",
                    // Same files as Jest's default testMatch: files in __tests__ and *.test.ts / *.spec.ts files
                    include: ["src/**/__tests__/**/*.{js,ts}", "src/**/*.{test,spec}.{js,ts}"],
                    exclude: [...IGNORE_PATTERNS, ...INTEGRATION_TEST_PATTERNS]
                }
            },
            {
                extends: true,
                test: {
                    name: "integration",
                    include: INTEGRATION_TEST_PATTERNS,
                    exclude: IGNORE_PATTERNS
                }
            }
        ]
    }
});
