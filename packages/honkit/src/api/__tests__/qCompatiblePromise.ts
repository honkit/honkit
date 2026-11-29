import { toQCompatiblePromise, withQCompatiblePromise, withQCompatiblePromises } from "../qCompatiblePromise";

const Q_METHODS = ["fail", "fin", "spread", "tap", "thenResolve", "progress", "nodeify"];

const expectQMethods = (value: unknown) => {
    Q_METHODS.forEach((name) => {
        expect(typeof (value as Record<string, unknown>)[name]).toBe("function");
    });
};

describe("toQCompatiblePromise", () => {
    it("returns a native promise with the Q-style methods, and the promises chained from it have them too", async () => {
        const promise = toQCompatiblePromise(1);
        expect(promise).toBeInstanceOf(Promise);
        expectQMethods(promise);
        expectQMethods(promise.then((value) => value + 1));
        expectQMethods(promise.catch(() => 0));
        await expect(promise.then((value) => value + 1)).resolves.toBe(2);
    });

    it("resolves a thenable", async () => {
        const thenable = { then: (resolve: (value: string) => void) => resolve("value") } as unknown as PromiseLike<string>;
        await expect(toQCompatiblePromise(thenable)).resolves.toBe("value");
    });

    it("fail() handles a rejection, and fin() keeps the value", async () => {
        await expect(toQCompatiblePromise(Promise.reject(new Error("x"))).fail((error) => (error as Error).message)).resolves.toBe("x");
        const onFinally = vi.fn();
        await expect(toQCompatiblePromise("value").fin(onFinally)).resolves.toBe("value");
        expect(onFinally).toHaveBeenCalledTimes(1);
    });

    it("keeps the behavior of the Q-style methods", async () => {
        await expect(toQCompatiblePromise("a").thenResolve("b")).resolves.toBe("b");
        await expect(toQCompatiblePromise([1, 2, 3]).spread((a: number, b: number, c: number) => a + b + c)).resolves.toBe(6);
        const order: string[] = [];
        await expect(
            toQCompatiblePromise(5).tap(async (value) => {
                order.push(`tap ${value}`);
            })
        ).resolves.toBe(5);
        order.push("after");
        expect(order).toEqual(["tap 5", "after"]);
        await expect(toQCompatiblePromise(Promise.reject(new Error("boom"))).fin(() => undefined)).rejects.toThrow("boom");
        await expect(toQCompatiblePromise(5).progress(() => undefined)).resolves.toBe(5);
        await expect(toQCompatiblePromise(1).nodeify()).resolves.toBe(1);
    });

    it("nodeify() calls the callback with the value or the error", async () => {
        await new Promise<void>((resolve) => {
            toQCompatiblePromise("value").nodeify((error, value) => {
                expect(error).toBeNull();
                expect(value).toBe("value");
                resolve();
            });
        });
        const error = new Error("x");
        await new Promise<void>((resolve) => {
            toQCompatiblePromise(Promise.reject(error)).nodeify((reason) => {
                expect(reason).toBe(error);
                resolve();
            });
        });
    });
});

describe("withQCompatiblePromise", () => {
    it("adds the Q-style methods to the returned promise and passes the arguments and this", async () => {
        const object = {
            base: 1,
            add(value: number) {
                return Promise.resolve(this.base + value);
            }
        };
        const add = withQCompatiblePromise(object.add);
        const promise = add.call(object, 2);
        expectQMethods(promise);
        await expect(promise).resolves.toBe(3);
    });

    it("returns a value that is not a promise as is", () => {
        const value = { key: "value" };
        expect(withQCompatiblePromise(() => value)()).toBe(value);
    });

    it("keeps a synchronous throw synchronous", () => {
        const fn = withQCompatiblePromise(() => {
            throw new Error("sync");
        });
        expect(() => fn()).toThrow("sync");
    });
});

describe("withQCompatiblePromises", () => {
    it("wraps the functions of an object and copies the other values", async () => {
        const object = { name: "name", read: () => Promise.resolve("content") };
        const wrapped = withQCompatiblePromises(object);
        expect(wrapped.name).toBe("name");
        expectQMethods(wrapped.read());
        await expect(wrapped.read()).resolves.toBe("content");
        expect(object.read()).not.toHaveProperty("fail");
    });
});
