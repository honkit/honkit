import { getSchemaDefaults } from "../getSchemaDefaults";
import configSchema from "../../constants/configSchema";

// The expected values are the results of json-schema-defaults@0.1.1, which HonKit used before
describe("getSchemaDefaults", () => {
    it("returns the default value, and does not read the children", () => {
        expect(getSchemaDefaults({ type: "object", default: { a: 1 }, properties: { b: { default: 2 } } })).toEqual({
            a: 1
        });
    });

    it("returns an object of the properties that have a default value", () => {
        expect(
            getSchemaDefaults({
                type: "object",
                properties: {
                    a: { type: "string", default: "x" },
                    b: { type: "string" },
                    c: { type: "object", properties: { d: { type: "number", default: 0 } } },
                    e: { type: "object" }
                }
            })
        ).toEqual({ a: "x", c: { d: 0 }, e: {} });
    });

    it("keeps false, 0 and an empty string as default values", () => {
        expect(
            getSchemaDefaults({
                type: "object",
                properties: { a: { default: false }, b: { default: 0 }, c: { default: "" }, d: { default: null } }
            })
        ).toEqual({ a: false, b: 0, c: "", d: null });
    });

    it("returns an array of the default value of items", () => {
        expect(getSchemaDefaults({ type: "array" })).toEqual([]);
        expect(getSchemaDefaults({ type: "array", items: { type: "string", default: "x" } })).toEqual(["x"]);
        // json-schema-defaults@0.1.1 keeps an item without a default value as undefined
        expect(getSchemaDefaults({ type: "array", items: { type: "string" } })).toEqual([undefined]);
    });

    it("returns undefined for a schema without a default value", () => {
        expect(getSchemaDefaults({ type: "string" })).toBeUndefined();
    });

    it("resolves a local $ref to the definitions", () => {
        const schema = {
            type: "object",
            definitions: { size: { type: "number", default: 12 }, nested: { a: { default: "deep" } } },
            properties: {
                size: { $ref: "#/definitions/size" },
                deep: { $ref: "#/definitions/nested/a" },
                missing: { $ref: "#/definitions/missing" }
            }
        };
        expect(getSchemaDefaults(schema)).toEqual({ size: 12, deep: "deep" });
    });

    it("merges allOf, and the later schema wins", () => {
        const schema = {
            definitions: { base: { type: "object", properties: { a: { default: 1 }, b: { default: 2 } } } },
            allOf: [{ $ref: "#/definitions/base" }, { properties: { b: { default: 3 }, c: { default: 4 } } }]
        };
        expect(getSchemaDefaults(schema)).toEqual({ a: 1, b: 3, c: 4 });
    });

    it("does not modify the schema", () => {
        const schema = { type: "object", properties: { a: { default: 1 }, b: { type: "string" } } };
        const copy = JSON.parse(JSON.stringify(schema));
        getSchemaDefaults(schema);
        expect(schema).toEqual(copy);
    });

    it("returns the default config of book.json", () => {
        expect(getSchemaDefaults(configSchema)).toMatchSnapshot();
    });
});
