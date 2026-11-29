import { getSchemaError } from "../getSchemaError";

describe("getSchemaError", () => {
    const schema = {
        type: "object",
        properties: {
            title: { type: "string" },
            size: { type: "object", properties: { width: { type: "integer" } } },
            mode: { type: "string", enum: ["a", "b"] },
            token: { type: "string", required: true }
        }
    };

    it("returns undefined for a valid value", () => {
        expect(getSchemaError({ title: "x", token: "t" }, schema, "config")).toBeUndefined();
    });

    // The same messages as jsonschema@1.1.0 with the propertyName option
    it("returns the first error, with the property name as the root", () => {
        expect(getSchemaError({ title: 1, token: "t" }, schema, "config")).toBe(
            "config.title is not of a type(s) string"
        );
        expect(getSchemaError({ size: { width: "x" }, token: "t" }, schema, "config")).toBe(
            "config.size.width is not of a type(s) integer"
        );
        expect(getSchemaError({ mode: "c", token: "t" }, schema, "pluginsConfig.foo")).toBe(
            "pluginsConfig.foo.mode is not one of enum values: a,b"
        );
        expect(getSchemaError({}, schema, "pluginsConfig.foo")).toBe("pluginsConfig.foo.token is required");
        expect(getSchemaError([], schema, "config")).toBe("config is not of a type(s) object");
    });

    // The Opal runtime of Asciidoctor adds `$id` to String.prototype
    it("names the type when String.prototype has $id", () => {
        const descriptor = { configurable: true, writable: true, value: function method_missing_stub() {} };
        Object.defineProperty(String.prototype, "$id", descriptor);
        try {
            expect(getSchemaError({ title: 1, token: "t" }, schema, "config")).toBe(
                "config.title is not of a type(s) string"
            );
            expect(getSchemaError(1, { type: ["string", "array"] }, "config")).toBe(
                "config is not of a type(s) string,array"
            );
        } finally {
            delete (String.prototype as { $id?: unknown }).$id;
        }
    });

    // jsonschema@1.5.0 throws ERR_INVALID_URL for child schemas of a schema with a URN id
    it("accepts a nested schema with a URN id, as jsonschema@1.1.0 did", () => {
        const pluginSchema = {
            id: "/pluginsConfig.foo",
            type: "object",
            properties: {
                options: { id: "urn:example:options", type: "object", properties: { size: { type: "number" } } }
            }
        };
        expect(getSchemaError({ options: { size: 12 } }, pluginSchema, "pluginsConfig.foo")).toBeUndefined();
        expect(getSchemaError({ options: { size: "x" } }, pluginSchema, "pluginsConfig.foo")).toBe(
            "pluginsConfig.foo.options.size is not of a type(s) number"
        );
    });

    // HonKit gives a plugin schema a path-only id. jsonschema@1.5.0 resolved a $ref against it
    // with the base `thismessage::/`, which the URL parser of Node.js 24 rejects
    it("resolves a $ref to the path-only id that HonKit sets for plugins", () => {
        const pluginSchema = {
            id: "/pluginsConfig.foo",
            type: "object",
            definitions: { size: { type: "number" } },
            properties: { size: { $ref: "/pluginsConfig.foo#/definitions/size" } }
        };
        expect(getSchemaError({ size: 12 }, pluginSchema, "pluginsConfig.foo")).toBeUndefined();
        expect(getSchemaError({ size: "x" }, pluginSchema, "pluginsConfig.foo")).toBe(
            "pluginsConfig.foo.size is not of a type(s) number"
        );
    });

    // A local reference to a definition that is itself a reference
    it("resolves a local $ref alias with the id that HonKit sets for plugins", () => {
        const pluginSchema = {
            id: "/pluginsConfig.foo",
            type: "object",
            definitions: { size: { type: "number" }, alias: { $ref: "#/definitions/size" } },
            properties: { size: { $ref: "#/definitions/alias" } }
        };
        expect(getSchemaError({ size: 12 }, pluginSchema, "pluginsConfig.foo")).toBeUndefined();
        expect(getSchemaError({ size: "x" }, pluginSchema, "pluginsConfig.foo")).toBe(
            "pluginsConfig.foo.size is not of a type(s) number"
        );
    });

    // A fragment-only $ref in a schema with a URN id points into that schema, not into the root
    it("resolves a local $ref inside a schema with a URN id against that schema", () => {
        const pluginSchema = {
            id: "/pluginsConfig.foo",
            type: "object",
            definitions: { size: { type: "string" } },
            properties: {
                options: {
                    id: "urn:example:options",
                    type: "object",
                    definitions: { size: { type: "number" } },
                    properties: { size: { $ref: "#/definitions/size" } }
                }
            }
        };
        expect(getSchemaError({ options: { size: 12 } }, pluginSchema, "pluginsConfig.foo")).toBeUndefined();
        expect(getSchemaError({ options: { size: "x" } }, pluginSchema, "pluginsConfig.foo")).toBe(
            "pluginsConfig.foo.options.size is not of a type(s) number"
        );
    });

    it("resolves a $ref to a URN id", () => {
        const pluginSchema = {
            id: "/pluginsConfig.foo",
            type: "object",
            definitions: { size: { id: "urn:example:size", type: "number" } },
            properties: { size: { $ref: "urn:example:size" } }
        };
        expect(getSchemaError({ size: 12 }, pluginSchema, "pluginsConfig.foo")).toBeUndefined();
        expect(getSchemaError({ size: "x" }, pluginSchema, "pluginsConfig.foo")).toBe(
            "pluginsConfig.foo.size is not of a type(s) number"
        );
    });

    it("does not change an object in enum when a schema has a URN id", () => {
        const pluginSchema = {
            id: "/pluginsConfig.foo",
            type: "object",
            properties: {
                options: { id: "urn:example:options", type: "object" },
                mode: { enum: [{ id: "urn:example:mode", name: "advanced" }] }
            }
        };
        expect(
            getSchemaError({ mode: { id: "urn:example:mode", name: "advanced" } }, pluginSchema, "pluginsConfig.foo")
        ).toBeUndefined();
        expect(getSchemaError({ mode: { name: "advanced" } }, pluginSchema, "pluginsConfig.foo")).toBe(
            "pluginsConfig.foo.mode is not one of enum values: [object Object]"
        );
    });

    it("resolves a relative $ref to the path-only id that HonKit sets for plugins", () => {
        const pluginSchema = {
            id: "/pluginsConfig.foo",
            type: "object",
            definitions: { size: { type: "number" } },
            properties: {
                a: { $ref: "pluginsConfig.foo#/definitions/size" },
                b: { $ref: "./pluginsConfig.foo#/definitions/size" }
            }
        };
        expect(getSchemaError({ a: 12, b: 12 }, pluginSchema, "pluginsConfig.foo")).toBeUndefined();
        expect(getSchemaError({ a: "x" }, pluginSchema, "pluginsConfig.foo")).toBe(
            "pluginsConfig.foo.a is not of a type(s) number"
        );
        expect(getSchemaError({ b: "x" }, pluginSchema, "pluginsConfig.foo")).toBe(
            "pluginsConfig.foo.b is not of a type(s) number"
        );
    });

    it("accepts a draft-03 schema with a URN id in type and disallow", () => {
        const urnSchema = { id: "urn:example:options", type: "object", properties: { size: { type: "number" } } };
        const pluginSchema = {
            id: "/pluginsConfig.foo",
            type: "object",
            properties: { a: { type: ["string", urnSchema] }, b: { disallow: [urnSchema] } }
        };
        expect(getSchemaError({ a: "x", b: "basic" }, pluginSchema, "pluginsConfig.foo")).toBeUndefined();
    });
});
