import Immutable from "immutable";

/**
 * Native async helpers. They replaced the static helpers of the Q shim (`utils/promise.ts`).
 * See https://github.com/honkit/honkit/issues/330
 *
 * The helpers run the iterator one item at a time, in order, never in parallel:
 * plugin hooks chain their values, block `post()` callbacks run in order and the HTML modifiers mutate one document.
 *
 * Like the Q shim, the first iterator call happens after the helper has returned (in a microtask),
 * and a synchronous throw of the iterator becomes a rejection.
 */

/**
 * The values that the helpers accept:
 * - an Immutable collection: a keyed collection passes the key, an indexed collection passes the index
 * - an array or an array-like (for example a cheerio selection): passes the index
 */
export type SeriesInput<T> = Immutable.Collection<unknown, T> | ArrayLike<T> | Iterable<T>;

/**
 * The item type that the iterator receives. Most callers pass a collection of `unknown` (untyped models),
 * so an `unknown` item becomes `any` to keep those callers working.
 */
type Item<T> = unknown extends T ? any : T;

function toEntries<T>(items: SeriesInput<T>): [unknown, T][] {
    if (Immutable.isCollection(items)) {
        return (items as Immutable.Collection<unknown, T>).entrySeq().toArray() as [unknown, T][];
    }
    return Array.from(items as ArrayLike<T>, (item, index) => [index, item]);
}

/**
 * Run `iterator` for each item in order, and wait for the promise that it returns before the next item.
 */
export async function forEachSeries<T>(
    items: SeriesInput<T>,
    iterator: (item: Item<T>, key: any) => unknown
): Promise<void> {
    await undefined;
    for (const [key, item] of toEntries(items)) {
        await iterator(item, key);
    }
}

/**
 * Reduce the items in order. `iterator` receives the resolved value of the previous step.
 */
export async function reduceSeries<T, A>(
    items: SeriesInput<T>,
    iterator: (accumulator: A, item: Item<T>, key: any) => A | PromiseLike<A>,
    initialValue: A | PromiseLike<A>
): Promise<A> {
    let accumulator = await initialValue;
    for (const [key, item] of toEntries(items)) {
        accumulator = await iterator(accumulator, item, key);
    }
    return accumulator;
}

/**
 * Map the items in order into an array.
 */
export async function mapSeries<T, R>(
    items: SeriesInput<T>,
    iterator: (item: Item<T>, key: any) => R | PromiseLike<R>
): Promise<R[]> {
    await undefined;
    const results: R[] = [];
    for (const [key, item] of toEntries(items)) {
        results.push(await iterator(item, key));
    }
    return results;
}

/**
 * Call `iterator` in order until it returns a truthy value, and return that value.
 * The items after it are not visited. When no result is truthy, return the last result (`undefined` for no item),
 * like `some()` of the Q shim.
 *
 * It returns the result of `iterator`, not the item.
 */
export async function findMapSeries<T, R>(
    items: SeriesInput<T>,
    iterator: (item: Item<T>, key: any) => R | PromiseLike<R>
): Promise<R | undefined> {
    await undefined;
    let result: R | undefined;
    for (const [key, item] of toEntries(items)) {
        result = await iterator(item, key);
        if (result) {
            return result;
        }
    }
    return result;
}

/**
 * Call a Node.js style function with a callback and return a promise.
 * The promise resolves with the result of the callback, or an array when the callback has more than one result.
 * The error of the callback is rejected as is.
 */
export function fromCallback<R = any>(fn: (...args: any[]) => unknown, ...args: unknown[]): Promise<R> {
    return new Promise<R>((resolve, reject) => {
        fn(...args, (error: unknown, ...results: unknown[]) => {
            if (error) {
                reject(error);
            } else {
                resolve((results.length <= 1 ? results[0] : results) as R);
            }
        });
    });
}

export type Resolvers<T> = {
    promise: Promise<T>;
    resolve: (value: T | PromiseLike<T>) => void;
    reject: (reason?: unknown) => void;
};

/**
 * `Promise.withResolvers()`, which Node.js 20 does not have.
 */
export function withResolvers<T = void>(): Resolvers<T> {
    let resolve!: Resolvers<T>["resolve"];
    let reject!: Resolvers<T>["reject"];
    const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

/**
 * Return true when `value` has a `then()` method: a native promise, a Q promise or another thenable.
 */
export function isThenable(value: unknown): value is PromiseLike<unknown> {
    return (
        (typeof value === "object" || typeof value === "function") &&
        value !== null &&
        typeof (value as PromiseLike<unknown>).then === "function"
    );
}
