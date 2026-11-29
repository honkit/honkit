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
});
