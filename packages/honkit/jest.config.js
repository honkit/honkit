// Tests are split into two Jest projects so that CI can run them in separate jobs.
// `pnpm test` runs both. `--selectProjects unit` or `--selectProjects integration` runs one.
//
// An integration test builds a book and checks the output, see src/__tests__/integration/README.md.
// New integration tests must be named `*.integration.test.ts`.
const INTEGRATION_TEST_PATTERNS = [
    "**/*.integration.test.ts",
    // Older integration tests that are not renamed yet.
    // Remove a pattern when the files are moved to `*.integration.test.ts`.
    "**/cli/__tests__/*-integration.test.ts",
    "**/__tests__/snapshot-*.ts"
];

const base = {
    roots: ["<rootDir>/src"],
    preset: "ts-jest",
    setupFilesAfterEnv: ["<rootDir>/testing/setup.js"],
    testPathIgnorePatterns: ["__fixtures__", "__helpers__", "__snapshots__"],
    testEnvironment: "node"
};

module.exports = {
    projects: [
        {
            ...base,
            displayName: "unit",
            // Jest's default testMatch: files in __tests__ and *.test.ts / *.spec.ts files
            testMatch: ["**/__tests__/**/*.[jt]s?(x)", "**/?(*.)+(spec|test).[jt]s?(x)"],
            testPathIgnorePatterns: [
                ...base.testPathIgnorePatterns,
                "\\.integration\\.test\\.ts$",
                "/cli/__tests__/[^/]*-integration\\.test\\.ts$",
                "/__tests__/snapshot-[^/]*\\.ts$"
            ]
        },
        {
            ...base,
            displayName: "integration",
            testMatch: INTEGRATION_TEST_PATTERNS
        }
    ]
};
