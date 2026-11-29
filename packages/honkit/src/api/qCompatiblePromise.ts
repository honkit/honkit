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

function isThenable(value: unknown): value is PromiseLike<unknown> {
    return (
        (typeof value === "object" || typeof value === "function") &&
        value !== null &&
        typeof (value as PromiseLike<unknown>).then === "function"
    );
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
