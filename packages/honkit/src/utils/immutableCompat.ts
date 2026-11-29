import Immutable from "immutable";

/**
 * Helpers that keep the Immutable.js v3 behavior that HonKit relies on.
 *
 * Immutable.js v4 changed these functions:
 * - `fromJS()` treats a plain object with a numeric `length` (e.g. `{ length: 0 }`) as array-like
 *   and converts it to a List. It also converts other iterables such as a native `Map` or `Set`.
 * - `mergeDeep()` concatenates Lists instead of merging them by index.
 *
 * HonKit uses these functions for user data (front matter, book.json and plugin config),
 * so they must not change the shape of the data.
 */

function isPlainObject(value: unknown): value is Record<string, unknown> {
    if (value === null || typeof value !== "object") {
        return false;
    }
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
}

/**
 * Deeply convert plain JS arrays to Lists and plain objects to Maps, like `Immutable.fromJS()` of v3.
 * Other values (including Immutable collections and class instances) are returned as is.
 */
export function fromJS(value: unknown): any {
    if (Array.isArray(value)) {
        return Immutable.List(value.map((item) => fromJS(item)));
    }
    if (isPlainObject(value)) {
        return Immutable.Map(Object.keys(value).map((key) => [key, fromJS(value[key])] as [string, unknown]));
    }
    return value;
}

/**
 * Deeply merge `source` into `target`, like `mergeDeep()` of v3:
 * Maps are merged by key and Lists are merged by index.
 * When the two values are not both keyed or both indexed collections, `source` wins.
 */
export function mergeDeep(target: any, source: any): any {
    if (Immutable.isKeyed(target) && Immutable.isKeyed(source)) {
        return (target as Immutable.Map<unknown, unknown>).withMutations((result) => {
            (source as Immutable.Collection.Keyed<unknown, unknown>).forEach((value, key) => {
                result.set(key, result.has(key) ? mergeDeep(result.get(key), value) : value);
            });
        });
    }
    if (Immutable.isIndexed(target) && Immutable.isIndexed(source) && Immutable.List.isList(target)) {
        return (target as Immutable.List<unknown>).withMutations((result) => {
            (source as Immutable.Collection.Indexed<unknown>).forEach((value, index) => {
                result.set(index, index < result.size ? mergeDeep(result.get(index), value) : value);
            });
        });
    }
    return source;
}
