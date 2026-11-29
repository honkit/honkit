// describe/it/expect are globals (globals: true in vitest.config.mts)
/// <reference types="vitest/globals" />
import "vitest";

// Custom matchers defined in testing/setup.js
interface CustomMatchers<R = unknown> {
    toHaveFile(fileName: string): R;
    toHaveDOMElement(selector: string): R;
}

declare module "vitest" {
    interface Matchers<T = any> extends CustomMatchers<T> {}
}
