import Immutable from "immutable";
import {
    findMapSeries,
    forEachSeries,
    fromCallback,
    isThenable,
    mapSeries,
    reduceSeries,
    withResolvers
} from "../async";

const delay = <T>(ms: number, value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));

describe("forEachSeries", () => {
    it("runs the iterator in order and waits for each promise", async () => {
        const order: string[] = [];
        await forEachSeries([30, 0, 10], async (ms, index) => {
            order.push(`start ${index}`);
            await delay(ms, undefined);
            order.push(`end ${index}`);
        });
        expect(order).toEqual(["start 0", "end 0", "start 1", "end 1", "start 2", "end 2"]);
    });

    it("passes the key of a keyed Immutable collection and the index of a List", async () => {
        const keys: unknown[] = [];
        await forEachSeries(Immutable.OrderedMap({ b: 1, a: 2 }), (value, key) => {
            keys.push([key, value]);
        });
        await forEachSeries(Immutable.List(["x", "y"]), (value, key) => {
            keys.push([key, value]);
        });
        expect(keys).toEqual([
            ["b", 1],
            ["a", 2],
            [0, "x"],
            [1, "y"]
        ]);
    });

    it("accepts an array-like object", async () => {
        const items: unknown[] = [];
        await forEachSeries({ length: 2, 0: "a", 1: "b" }, (item, index) => {
            items.push([index, item]);
        });
        expect(items).toEqual([
            [0, "a"],
            [1, "b"]
        ]);
    });

    it("calls the iterator after it has returned, and a synchronous throw becomes a rejection", async () => {
        const iterator = vi.fn(() => {
            throw new Error("sync");
        });
        const promise = forEachSeries([1], iterator);
        expect(iterator).not.toHaveBeenCalled();
        await expect(promise).rejects.toThrow("sync");
    });

    it("stops at the first rejection", async () => {
        const visited: number[] = [];
        await expect(
            forEachSeries([1, 2, 3], (item) => {
                visited.push(item);
                if (item === 2) {
                    return Promise.reject(new Error("2"));
                }
            })
        ).rejects.toThrow("2");
        expect(visited).toEqual([1, 2]);
    });

    it("waits for a thenable that is not a native promise", async () => {
        const order: string[] = [];
        await forEachSeries([1], () => ({
            then(resolve: () => void) {
                setTimeout(() => {
                    order.push("thenable");
                    resolve();
                }, 5);
            }
        }));
        order.push("after");
        expect(order).toEqual(["thenable", "after"]);
    });
});

describe("reduceSeries", () => {
    it("reduces an array and an Immutable List in order", async () => {
        await expect(reduceSeries([1, 2, 3], (sum, item) => sum + item, 0)).resolves.toBe(6);
        await expect(reduceSeries(Immutable.List([2, 3]), async (product, item) => product * item, 2)).resolves.toBe(12);
    });

    it("resolves a promise of the initial value and passes the resolved value of each step", async () => {
        const seen: string[] = [];
        const result = await reduceSeries(
            ["b", "c"],
            (text, item) => {
                seen.push(text);
                return delay(1, text + item);
            },
            Promise.resolve("a")
        );
        expect(result).toBe("abc");
        expect(seen).toEqual(["a", "ab"]);
    });

    it("returns the initial value for no item", async () => {
        await expect(reduceSeries([], (value) => value, "base")).resolves.toBe("base");
    });
});

describe("mapSeries", () => {
    it("maps in order into an array", async () => {
        await expect(mapSeries(["a", "b"], (item) => delay(1, item.toUpperCase()))).resolves.toEqual(["A", "B"]);
    });
});

describe("findMapSeries", () => {
    it("returns the first truthy result and does not visit the next items", async () => {
        const visited: unknown[] = [];
        const result = await findMapSeries([0, "", 42, 99], (item) => {
            visited.push(item);
            return item;
        });
        expect(result).toBe(42);
        expect(visited).toEqual([0, "", 42]);
    });

    it("returns the last result when no result is truthy, and undefined for no item", async () => {
        await expect(findMapSeries([0, "", null], (item) => item)).resolves.toBeNull();
        await expect(findMapSeries([], (item) => item)).resolves.toBeUndefined();
    });
});

describe("fromCallback", () => {
    it("resolves the result of the callback, or an array for more than one result", async () => {
        await expect(fromCallback((cb: (error: null, value: string) => void) => cb(null, "value"))).resolves.toBe("value");
        await expect(
            fromCallback((a: string, cb: (error: null, b: string, c: string) => void) => cb(null, a, "c"), "b")
        ).resolves.toEqual(["b", "c"]);
    });

    it("rejects the same error object", async () => {
        const error = new Error("callback");
        await expect(fromCallback((cb: (error: Error) => void) => cb(error))).rejects.toBe(error);
    });
});

describe("withResolvers", () => {
    it("resolves and rejects the promise from outside", async () => {
        const resolved = withResolvers<number>();
        resolved.resolve(1);
        await expect(resolved.promise).resolves.toBe(1);
        const rejected = withResolvers();
        rejected.reject(new Error("rejected"));
        await expect(rejected.promise).rejects.toThrow("rejected");
    });
});

describe("isThenable", () => {
    it("returns true for an object or a function with then()", () => {
        expect(isThenable(Promise.resolve())).toBe(true);
        expect(isThenable({ then() {} })).toBe(true);
        expect(isThenable(Object.assign(() => {}, { then() {} }))).toBe(true);
        expect(isThenable(null)).toBe(false);
        expect(isThenable({})).toBe(false);
        expect(isThenable("then")).toBe(false);
    });
});
