/**
 * Build an object from the `default` values of a JSON Schema.
 *
 * It is used for the default values of book.json and of the `gitbook` config of plugins.
 * The behavior is the same as json-schema-defaults@0.1.1 (MIT, Copyright (c) 2015 Chute Corporation),
 * which HonKit used before. Keep it the same, because plugins define their own schemas
 * and a different default value changes the config that the plugins read.
 * https://github.com/chute/json-schema-defaults
 *
 * - `default`: the value is used as it is, and the children are not read
 * - `allOf`: the schemas are merged, and then read as one schema
 * - `$ref`: only local references to `#/definitions/...` are supported
 * - `type: "object"`: an object of the properties that have a default value
 * - `type: "array"`: an array of the default value of `items`
 * - other schemas have no default value (`undefined`)
 */

type JSONSchema = {
    default?: unknown;
    allOf?: JSONSchema[];
    $ref?: string;
    type?: unknown;
    properties?: Record<string, JSONSchema>;
    items?: JSONSchema;
    definitions?: Record<string, unknown>;
    [key: string]: unknown;
};

type Definitions = Record<string, unknown>;

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
    return typeof value === "object" && value !== null && value.toString() === {}.toString();
};

const cloneJSON = <T>(value: T): T => JSON.parse(JSON.stringify(value));

/**
 * Deep merge. The objects are merged, and other values of `source` replace the values of `target`.
 */
const merge = (target: Record<string, unknown>, source: Record<string, unknown>): Record<string, unknown> => {
    const result = cloneJSON(target);
    for (const key of Object.keys(source)) {
        const targetValue = result[key];
        const sourceValue = source[key];
        result[key] =
            isPlainObject(targetValue) && isPlainObject(sourceValue) ? merge(targetValue, sourceValue) : sourceValue;
    }
    return result;
};

/**
 * Resolve `#/definitions/a/b`. A missing definition is an empty schema.
 */
const getLocalRef = (ref: string, definitions: Definitions): JSONSchema => {
    const keys = ref.replace(/^#\/definitions\//, "").split("/");
    let current: unknown = definitions;
    for (const key of keys) {
        const next = (current as Record<string, unknown>)[key];
        if (!next) {
            return {};
        }
        current = next;
    }
    return isPlainObject(current) ? cloneJSON(current) : (current as JSONSchema);
};

const mergeAllOf = (schemas: JSONSchema[], definitions: Definitions): JSONSchema => {
    return schemas.reduce<JSONSchema>((result, item) => {
        const schema = typeof item.$ref !== "undefined" ? getLocalRef(item.$ref, definitions) : item;
        return merge(result, schema);
    }, {});
};

const getDefaults = (schema: JSONSchema, definitions: Definitions): unknown => {
    if (typeof schema.default !== "undefined") {
        return schema.default;
    }
    if (typeof schema.allOf !== "undefined") {
        return getDefaults(mergeAllOf(schema.allOf, definitions), definitions);
    }
    if (typeof schema.$ref !== "undefined") {
        return getDefaults(getLocalRef(schema.$ref, definitions), definitions);
    }
    if (schema.type === "object") {
        if (!schema.properties) {
            return {};
        }
        const result: Record<string, unknown> = {};
        for (const key of Object.keys(schema.properties)) {
            const value = getDefaults(schema.properties[key], definitions);
            if (typeof value !== "undefined") {
                result[key] = value;
            }
        }
        return result;
    }
    if (schema.type === "array") {
        if (!schema.items) {
            return [];
        }
        // An item without a default value is kept as `undefined`, as json-schema-defaults@0.1.1 did
        return [getDefaults(schema.items, definitions)];
    }
    return undefined;
};

export function getSchemaDefaults(schema: JSONSchema): any {
    const definitions = schema.definitions || {};
    return getDefaults(cloneJSON(schema), definitions);
}

export default getSchemaDefaults;
