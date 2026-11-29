import jsonschema from "jsonschema";

const hasOwn = (value: object, key: string) => Object.prototype.hasOwnProperty.call(value, key);

/**
 * The message of a `type` error, such as `is not of a type(s) string`.
 *
 * jsonschema@1.5.0 names each type with `type.$id || type.id`, also when the type is a string.
 * The Opal runtime of Asciidoctor (loaded by @honkit/asciidoc) adds `$id` to the prototype chain of strings,
 * so the message of jsonschema shows the source of a function instead of the type name.
 * Build the message from the schema here, reading only own properties.
 */
function getTypeErrorMessage(schema: { type?: unknown }): string {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    const list = types.map((item) => {
        if (item !== null && typeof item === "object") {
            const id = hasOwn(item, "$id") ? item.$id : hasOwn(item, "id") ? item.id : undefined;
            if (id) {
                return `<${id}>`;
            }
        }
        return String(item);
    });
    return `is not of a type(s) ${list.join(",")}`;
}

/**
 * A validator whose `type` keyword writes the message with `getTypeErrorMessage()`.
 * `validator.attributes` is the documented way to define a keyword of jsonschema.
 */
function createValidator(): jsonschema.Validator {
    const validator = new jsonschema.Validator();
    const validateType = validator.attributes.type;
    validator.attributes.type = function (instance, schema, options, ctx) {
        const result = validateType.call(this, instance, schema, options, ctx);
        if (result instanceof jsonschema.ValidatorResult) {
            result.errors.forEach((error) => {
                if (error.name === "type") {
                    error.message = getTypeErrorMessage(schema);
                    error.stack = error.toString();
                }
            });
        }
        return result;
    };
    return validator;
}

/**
 * Whether jsonschema@1.5.0 can resolve a URL against this `id`.
 * A URN such as `urn:example:options` is a valid id, but it is not a hierarchical URL,
 * so resolving the child schemas against it throws `ERR_INVALID_URL`.
 * jsonschema@1.1.0 accepted it, so HonKit keeps accepting it.
 */
const canResolveAgainst = (id: string): boolean => {
    try {
        new URL("child", new URL(id, "resolve://"));
        return true;
    } catch {
        return false;
    }
};

/**
 * A hierarchical URL that stands for an id that can not be resolved against.
 * The same id always gives the same URL, so `$ref` to the id still points to the same schema.
 */
const OPAQUE_ID_BASE = "honkit-opaque-id://id/";
const toResolvableId = (id: string): string =>
    canResolveAgainst(id) ? id : `${OPAQUE_ID_BASE}${encodeURIComponent(id)}`;

/**
 * Rewrite a `$ref` that starts with an opaque id, such as `urn:example:options#/definitions/size`.
 * A fragment-only `$ref` such as `#/definitions/size` is kept, so it still resolves against its own schema.
 */
const toResolvableRef = (ref: string): string => {
    const hashIndex = ref.indexOf("#");
    const base = hashIndex === -1 ? ref : ref.slice(0, hashIndex);
    if (base === "") {
        return ref;
    }
    return toResolvableId(base) + (hashIndex === -1 ? "" : ref.slice(hashIndex));
};

/**
 * The keywords whose value is a schema, a list of schemas, or a map of schemas.
 * The other keywords, such as `enum`, `const` and `default`, hold data, and they are copied as they are.
 */
const SCHEMA_KEYWORDS = new Set([
    "items",
    "additionalItems",
    "additionalProperties",
    "contains",
    "propertyNames",
    "not",
    "if",
    "then",
    "else",
    "extends"
]);
const SCHEMA_LIST_KEYWORDS = new Set(["allOf", "anyOf", "oneOf"]);
const SCHEMA_MAP_KEYWORDS = new Set(["properties", "patternProperties", "definitions", "$defs", "dependencies"]);

/**
 * A copy of the schema where every `id` / `$id` that jsonschema@1.5.0 can not resolve against
 * is replaced with a hierarchical URL, and the `$ref` to it is rewritten.
 * Only the schemas are walked, so data such as an object in `enum` is not changed.
 */
function withResolvableIds(schema: unknown): unknown {
    if (Array.isArray(schema)) {
        return schema.map((item) => withResolvableIds(item));
    }
    if (schema === null || typeof schema !== "object") {
        return schema;
    }
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(schema)) {
        if ((key === "id" || key === "$id") && typeof value === "string") {
            result[key] = toResolvableId(value);
        } else if (key === "$ref" && typeof value === "string") {
            result[key] = toResolvableRef(value);
        } else if (SCHEMA_KEYWORDS.has(key) || SCHEMA_LIST_KEYWORDS.has(key)) {
            result[key] = withResolvableIds(value);
        } else if (
            SCHEMA_MAP_KEYWORDS.has(key) &&
            value !== null &&
            typeof value === "object" &&
            !Array.isArray(value)
        ) {
            // `dependencies` can also hold a list of property names, which is kept by withResolvableIds()
            result[key] = Object.fromEntries(
                Object.entries(value).map(([name, child]) => [name, withResolvableIds(child)])
            );
        } else {
            result[key] = value;
        }
    }
    return result;
}

const isInvalidUrlError = (error: unknown): boolean => {
    // Do not use `instanceof TypeError`: the error can come from another realm, such as the vm of Jest
    return error !== null && typeof error === "object" && (error as { code?: unknown }).code === "ERR_INVALID_URL";
};

function validate(value: unknown, schema: Record<string, unknown>): jsonschema.ValidatorResult {
    try {
        return createValidator().validate(value, schema);
    } catch (error) {
        if (!isInvalidUrlError(error)) {
            throw error;
        }
        return createValidator().validate(value, withResolvableIds(schema) as Record<string, unknown>);
    }
}

/**
 * Validate a value with a JSON Schema, and return the message of the first error.
 * Return `undefined` when the value is valid.
 *
 * The message starts with `propertyName`, such as `config.title is not of a type(s) string`.
 * jsonschema@1.1.0 had the `propertyName` option for it, but newer versions (such as 1.5.0)
 * always name the root `instance`, so replace it here to keep the message the same.
 */
export function getSchemaError(
    value: unknown,
    schema: Record<string, unknown>,
    propertyName: string
): string | undefined {
    const result = validate(value, schema);
    if (result.errors.length === 0) {
        return undefined;
    }
    return result.errors[0].stack.replace(/^instance/, propertyName);
}

export default getSchemaError;
