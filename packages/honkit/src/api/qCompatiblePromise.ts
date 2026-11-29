import { isThenable } from "../utils/async";

/**
 * Q-compatible promises for code outside of HonKit.
 *
 * HonKit used `q` for its promises, and plugins that were written for GitBook call the Q-style methods
 * (`fail`, `fin`, `spread`, `tap`, `thenResolve`, `progress`, `nodeify`) on the promises that HonKit returns.
 * HonKit itself moves to native promises (https://github.com/honkit/honkit/issues/330),
 * so the promises that reach plugins and users of `require("honkit")` go through `toQCompatiblePromise()`.
 * A promise that is chained from it with `then()` or `catch()` has the methods too.
 *
 * These methods will be removed in the next major version.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ExtendedPromise<T> = Promise<T> & {
    thenResolve<U>(value: U): ExtendedPromise<U>;
    spread(fn: (...args: any[]) => any): ExtendedPromise<any>;
    fail(onRejected: (reason: unknown) => unknown): ExtendedPromise<unknown>;
    get?(index: number): ExtendedPromise<unknown>;
    tap(onFulfilled: (value: T) => unknown): ExtendedPromise<T>;
    progress(onProgress: (data: unknown) => void): ExtendedPromise<T>;
    nodeify(callback?: (err: unknown, result?: T) => void): ExtendedPromise<T> | void;
    /** Q `fin` — like `finally`; preserves fulfillment value or rejection reason. */
    fin(onFinally: () => unknown): ExtendedPromise<T>;
};

const HONKIT = Symbol("honkitPromise");

export function extendPromise<T>(p: Promise<T>): ExtendedPromise<T> {
    const ep = p as ExtendedPromise<T>;
    if ((ep as unknown as { [HONKIT]?: boolean })[HONKIT]) {
        return ep;
    }
    (ep as unknown as { [HONKIT]: boolean })[HONKIT] = true;

    const origThen = p.then.bind(p);
    const origCatch = p.catch.bind(p);

    ep.then = function (onFulfilled, onRejected) {
        return extendPromise(origThen(onFulfilled, onRejected));
    } as typeof ep.then;

    ep.catch = function (onRejected) {
        return extendPromise(origCatch(onRejected));
    } as typeof ep.catch;

    ep.thenResolve = function <U>(this: Promise<T>, value: U) {
        return extendPromise(this.then(() => value));
    };

    ep.spread = function (this: Promise<T>, fn: (...args: any[]) => unknown) {
        return extendPromise(
            this.then((arr: unknown) => {
                if (Array.isArray(arr)) {
                    return fn(...arr);
                }
                return fn(arr);
            })
        );
    };

    ep.fail = function (this: Promise<T>, onRejected: (reason: unknown) => unknown) {
        return extendPromise(this.catch(onRejected));
    };

    ep.tap = function (this: Promise<T>, onFulfilled: (value: T) => unknown) {
        return extendPromise(this.then((value: T) => Promise.resolve(onFulfilled(value)).then(() => value)));
    };

    ep.progress = function (this: Promise<T>, _onProgress: (data: unknown) => void) {
        return ep;
    };

    ep.nodeify = function (this: Promise<T>, callback?: (err: unknown, result?: T) => void) {
        if (!callback) {
            return ep;
        }
        this.then(
            (result) => {
                callback(null, result);
            },
            (err) => {
                callback(err);
            }
        );
        return undefined;
    };

    ep.fin = function (this: Promise<T>, onFinally: () => unknown) {
        return extendPromise(
            (this as Promise<T>).finally(() => {
                return onFinally();
            })
        );
    };

    return ep;
}

/**
 * Return a native promise of `value` with the Q-style methods.
 * `value` is evaluated by the caller, so a synchronous throw of the caller is not turned into a rejection.
 */
export function toQCompatiblePromise<T>(value: T | PromiseLike<T>): ExtendedPromise<T> {
    return extendPromise(Promise.resolve(value));
}

/**
 * Wrap a function so that the promise that it returns has the Q-style methods.
 * A value that is not a promise is returned as is, and a synchronous throw stays synchronous.
 */
export function withQCompatiblePromise<F extends (...args: any[]) => any>(fn: F): F {
    return function (this: unknown, ...args: Parameters<F>) {
        const result = fn.apply(this, args);
        return isThenable(result) ? toQCompatiblePromise(result) : result;
    } as F;
}

/**
 * Wrap every function of `object` with `withQCompatiblePromise()`. The other values are copied as is.
 */
export function withQCompatiblePromises<T extends object>(object: T): T {
    const result = {} as T;
    for (const key of Object.keys(object) as (keyof T)[]) {
        const value = object[key];
        result[key] =
            typeof value === "function"
                ? (withQCompatiblePromise(value as (...args: any[]) => any) as T[keyof T])
                : value;
    }
    return result;
}

/**
 * The model methods that return a promise, for tools that use HonKit as a library
 * (for example `createNodeFS(root).readDir(".")` or `file.getParser().parseSummary(text)`).
 * Only these methods are wrapped, so the other methods keep their cost.
 */
const MODEL_PROMISE_METHODS = {
    FS: [
        "exists",
        "read",
        "readAsString",
        "readAsStream",
        "statFile",
        "readDir",
        "listFiles",
        "listAllFiles",
        "findFile",
        "loadAsObject"
    ],
    Parser: [
        "parseReadme",
        "parseSummary",
        "parseGlossary",
        "preparePage",
        "parsePage",
        "parseInline",
        "parseLanguages",
        "renderLanguages",
        "renderSummary",
        "renderGlossary"
    ],
    Summary: ["toText"],
    Glossary: ["toText"]
} as const;

const WRAPPED = Symbol("qCompatiblePromiseMethod");

/**
 * Add the Q-style methods to the promises that the model methods return.
 * It changes the prototypes of the model classes, so HonKit itself also gets these promises; they are native promises.
 * Calling it more than once does not wrap a method twice.
 */
export function wrapModelPromiseMethods(
    models: Record<keyof typeof MODEL_PROMISE_METHODS, { prototype: object }>
): void {
    for (const className of Object.keys(MODEL_PROMISE_METHODS) as (keyof typeof MODEL_PROMISE_METHODS)[]) {
        const prototype = models[className].prototype as Record<string, any>;
        for (const methodName of MODEL_PROMISE_METHODS[className]) {
            const method = prototype[methodName];
            if (typeof method !== "function") {
                throw new Error(`${className}.prototype.${methodName} is not a function`);
            }
            if (method[WRAPPED]) {
                continue;
            }
            const wrapped = withQCompatiblePromise(method);
            Object.defineProperty(wrapped, WRAPPED, { value: true });
            prototype[methodName] = wrapped;
        }
    }
}
