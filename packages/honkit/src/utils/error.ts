type ErrorOptions = {
    type: string;
    message: string;
    name?: string;
    [key: string]: any;
};

// Error factories can be called with or without `new`, as with the "error" package
type ErrorFactory = {
    (...args: any[]): any;
    new (...args: any[]): any;
};

const has = (obj: object | undefined, key: string) => obj != null && Object.prototype.hasOwnProperty.call(obj, key);

// Replace "{key}" with values[key]. Missing, null or undefined values become "".
// "{{key}}" keeps "{key}" as a literal. Same behavior as the "string-template" package used by "error" before.
function template(message: string, values: Record<string, any>) {
    return message.replace(/\{([0-9a-zA-Z]+)\}/g, (match, key, index) => {
        if (message[index - 1] === "{" && message[index + match.length] === "}") {
            return key;
        }
        const value = has(values, key) ? values[key] : null;
        return value === null || value === undefined ? "" : value;
    });
}

// "file.not-found" -> "FileNotFoundError"
function toErrorName(type: string) {
    const name = `${type.replace(/[_.-](\w|$)/g, (_, x) => x.toUpperCase())}Error`;
    return name[0].toUpperCase() + name.slice(1);
}

/**
 * Create a factory of typed errors.
 * Port of "error/typed" (error@7): it works with and without `new`,
 * and copies the options (type, fullType, name and custom fields) onto the Error object.
 */
function TypedError(args: ErrorOptions): ErrorFactory {
    const defaults = { ...args, name: args.name ?? toErrorName(args.type) };
    return function createError(opts?: Record<string, any>): any {
        const result = new Error();
        // Define "type" first to keep the same key order as "error/typed"
        Object.defineProperty(result, "type", {
            value: undefined,
            enumerable: true,
            writable: true,
            configurable: true
        });
        const options: Record<string, any> = { ...defaults, ...opts };
        if (!options.fullType) {
            options.fullType = options.type;
        }
        Object.assign(result, options);
        result.message = template(opts?.message ? opts.message : defaults.message, options);
        return result;
    } as ErrorFactory;
}

/**
 * Create a factory of errors that wrap another error (the cause).
 * Port of "error/wrapped" (error@7): "{origMessage}" and "{causeMessage}" are the message of the cause,
 * and code/errno/syscall are copied from the cause.
 */
function WrappedError(options: ErrorOptions): ErrorFactory {
    const createTypedError = TypedError(options);
    return function createError(cause: any, opts?: Record<string, any>): any {
        if (Object.prototype.toString.call(cause) !== "[object Error]") {
            throw new Error("WrappedError: first argument must be an error");
        }
        const causeMessage = cause.message
            .replace(/\{causeMessage\}/g, "$INVALID_CAUSE_MESSAGE_LITERAL")
            .replace(/\{origMessage\}/g, "$INVALID_ORIG_MESSAGE_LITERAL");
        const errOptions: Record<string, any> = { ...opts, causeMessage, origMessage: causeMessage };
        let nodeCause = false;
        if (has(cause, "code") && !has(errOptions, "code")) {
            errOptions.code = cause.code;
        }
        if (has(cause, "errno") && !has(errOptions, "errno")) {
            errOptions.errno = cause.errno;
            nodeCause = true;
        }
        if (has(cause, "syscall") && !has(errOptions, "syscall")) {
            errOptions.syscall = cause.syscall;
            nodeCause = true;
        }
        const causeType =
            !cause.type && nodeCause
                ? `error.wrapped-io.${cause.syscall || "unknown"}.${cause.errno || "unknown"}`
                : "error.wrapped-unknown";
        errOptions.fullType = `${options.type}~!~${cause.fullType || cause.type || causeType}`;
        const err = createTypedError(errOptions);
        Object.defineProperty(err, "cause", {
            value: cause,
            configurable: true,
            enumerable: false
        });
        return err;
    } as ErrorFactory;
}

// Enforce as an Error object, and cleanup message
function enforce(err) {
    if (typeof err === "string") err = new Error(err);
    err.message = err.message.replace(/^Error: /, "");

    return err;
}

// Random error wrappers during parsing/generation
const ParsingError = WrappedError({
    message: "Parsing Error: {origMessage}",
    type: "parse"
});
const OutputError = WrappedError({
    message: "Output Error: {origMessage}",
    type: "generate"
});

// A file does not exists
const FileNotFoundError = TypedError({
    type: "file.not-found",
    message: 'No "{filename}" file (or is ignored)',
    filename: null
});

// A file cannot be parsed
const FileNotParsableError = TypedError({
    type: "file.not-parsable",
    message: '"{filename}" file cannot be parsed',
    filename: null
});

// A file is outside the scope
const FileOutOfScopeError = TypedError({
    type: "file.out-of-scope",
    message: '"{filename}" not in "{root}"',
    filename: null,
    root: null,
    code: "EACCESS"
});

// A file is outside the scope
const RequireInstallError = TypedError({
    type: "install.required",
    message: '"{cmd}" is not installed.\n{install}',
    cmd: null,
    code: "ENOENT",
    install: ""
});

// Error for nunjucks templates
const TemplateError = WrappedError({
    message: 'Error compiling template "{filename}": {origMessage}',
    type: "template",
    filename: null
});

// Error for nunjucks templates
const PluginError = WrappedError({
    message: 'Error with plugin "{plugin}": {origMessage}',
    type: "plugin",
    plugin: null
});

// Error with the book's configuration
const ConfigurationError = WrappedError({
    message: "Error with book's configuration: {origMessage}",
    type: "configuration"
});

// Error during ebook generation
const EbookError = WrappedError({
    message: "Error during ebook generation: {origMessage}\n{stdout}",
    type: "ebook",
    stdout: ""
});

export default {
    enforce: enforce,

    ParsingError: ParsingError,
    OutputError: OutputError,
    RequireInstallError: RequireInstallError,

    FileNotParsableError: FileNotParsableError,
    FileNotFoundError: FileNotFoundError,
    FileOutOfScopeError: FileOutOfScopeError,

    TemplateError: TemplateError,
    PluginError: PluginError,
    ConfigurationError: ConfigurationError,
    EbookError: EbookError
};
