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
 * A copy of the schema without the nested `id` and `$id` that jsonschema@1.5.0 can not resolve against.
 * The root id is kept, because HonKit sets it.
 */
function withoutUnresolvableIds(schema: Record<string, unknown>): Record<string, unknown> {
    const copy = (value: unknown, isRoot: boolean): unknown => {
        if (Array.isArray(value)) {
            return value.map((item) => copy(item, false));
        }
        if (value === null || typeof value !== "object") {
            return value;
        }
        const result: Record<string, unknown> = {};
        for (const [key, child] of Object.entries(value)) {
            if (!isRoot && (key === "id" || key === "$id") && typeof child === "string" && !canResolveAgainst(child)) {
                continue;
            }
            result[key] = copy(child, false);
        }
        return result;
    };
    return copy(schema, true) as Record<string, unknown>;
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
        return createValidator().validate(value, withoutUnresolvableIds(schema));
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
