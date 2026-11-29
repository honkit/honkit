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
    const result = createValidator().validate(value, schema);
    if (result.errors.length === 0) {
        return undefined;
    }
    return result.errors[0].stack.replace(/^instance/, propertyName);
}

export default getSchemaError;
