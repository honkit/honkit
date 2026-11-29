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
 * A hierarchical URL that stands for an id that jsonschema@1.5.0 can not use as a base.
 * The same id always gives the same URL, so `$ref` to the id still points to the same schema.
 */
const OPAQUE_ID_BASE = "honkit-schema-id://id/";
const toHierarchicalId = (id: string): string => `${OPAQUE_ID_BASE}${encodeURIComponent(id)}`;

const hasScheme = (id: string): boolean => /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(id);

/**
 * The ids to replace, and their replacements.
 *
 * - The root id: HonKit gives a plugin schema a path-only id, such as `/pluginsConfig.foo`.
 *   jsonschema@1.5.0 parses a `$ref` against it with the base `thismessage::/`,
 *   and the URL parser of newer Node.js (such as Node.js 24) rejects it with `ERR_INVALID_URL`
 * - A nested id that is not a hierarchical URL, such as `urn:example:options`.
 *   jsonschema@1.5.0 throws `ERR_INVALID_URL` when it resolves the child schemas against it
 *
 * jsonschema@1.1.0 accepted both, so HonKit keeps accepting them.
 */
function collectIdReplacements(schema: unknown, isRoot: boolean, replacements: Map<string, string>): void {
    walkSchema(
        schema,
        (node, nodeIsRoot) => {
            for (const key of ["id", "$id"]) {
                const id = node[key];
                if (typeof id !== "string" || replacements.has(id)) {
                    continue;
                }
                if ((nodeIsRoot && !hasScheme(id)) || !canResolveAgainst(id)) {
                    replacements.set(id, toHierarchicalId(id));
                }
            }
        },
        isRoot
    );
}

/**
 * Rewrite a `$ref` whose base is a replaced id, such as `urn:example:options#/definitions/size`.
 * A fragment-only `$ref` such as `#/definitions/size` is kept, so it still resolves against its own schema.
 */
const rewriteRef = (ref: string, replacements: Map<string, string>): string => {
    const hashIndex = ref.indexOf("#");
    const base = hashIndex === -1 ? ref : ref.slice(0, hashIndex);
    const replacement = replacements.get(base);
    if (base === "" || replacement === undefined) {
        return ref;
    }
    return replacement + (hashIndex === -1 ? "" : ref.slice(hashIndex));
};

/**
 * The keywords whose value is a schema, a list of schemas, or a map of schemas.
 * The other keywords, such as `enum`, `const` and `default`, hold data, and they are not walked.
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
    "extends",
    "allOf",
    "anyOf",
    "oneOf"
]);
const SCHEMA_MAP_KEYWORDS = new Set(["properties", "patternProperties", "definitions", "$defs", "dependencies"]);

/**
 * Copy a schema, and call `visit` with each copied schema object.
 * Only the schemas are walked, so data such as an object in `enum` is copied as it is.
 */
function walkSchema(
    schema: unknown,
    visit: (node: Record<string, unknown>, isRoot: boolean) => void,
    isRoot = false
): unknown {
    if (Array.isArray(schema)) {
        return schema.map((item) => walkSchema(item, visit));
    }
    if (schema === null || typeof schema !== "object") {
        return schema;
    }
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(schema)) {
        if (SCHEMA_KEYWORDS.has(key)) {
            result[key] = walkSchema(value, visit);
        } else if (
            SCHEMA_MAP_KEYWORDS.has(key) &&
            value !== null &&
            typeof value === "object" &&
            !Array.isArray(value)
        ) {
            // `dependencies` can also hold a list of property names, which walkSchema() copies as it is
            result[key] = Object.fromEntries(
                Object.entries(value).map(([name, child]) => [name, walkSchema(child, visit)])
            );
        } else {
            result[key] = value;
        }
    }
    visit(result, isRoot);
    return result;
}

/**
 * A copy of the schema where the ids that jsonschema@1.5.0 can not use are replaced with hierarchical URLs,
 * and the `$ref` to them are rewritten. A schema without such ids is returned as it is.
 */
function withResolvableIds(schema: Record<string, unknown>): Record<string, unknown> {
    const replacements = new Map<string, string>();
    collectIdReplacements(schema, true, replacements);
    if (replacements.size === 0) {
        return schema;
    }
    return walkSchema(
        schema,
        (node) => {
            for (const key of ["id", "$id"]) {
                const id = node[key];
                if (typeof id === "string" && replacements.has(id)) {
                    node[key] = replacements.get(id);
                }
            }
            if (typeof node.$ref === "string") {
                node.$ref = rewriteRef(node.$ref, replacements);
            }
        },
        true
    ) as Record<string, unknown>;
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
    const result = createValidator().validate(value, withResolvableIds(schema));
    if (result.errors.length === 0) {
        return undefined;
    }
    return result.errors[0].stack.replace(/^instance/, propertyName);
}

export default getSchemaError;
