module.exports = {
    roots: ["src"],
    preset: "ts-jest",
    setupFilesAfterEnv: ["./testing/setup.js"],
    testPathIgnorePatterns: ["__fixtures__", "__helpers__", "__snapshots__"],
    testEnvironment: "node"
};
