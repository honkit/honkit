import nunjucks from "nunjucks";

/**
 * Cache of compiled templates, shared by all the nunjucks environments of a process.
 *
 * HonKit creates a nunjucks environment for every render, because the template blocks of plugins
 * write to an object of that render. A new environment has an empty template cache, so the theme
 * layouts (page.html, layout.html, summary.html, ...) were lexed, parsed and compiled again for each page.
 * That was about a third of the build time of a book.
 *
 * The compiled code of a template does not depend on the environment: it receives the environment,
 * the context and the runtime as arguments, and looks up filters and extensions through the environment
 * when it runs. It depends only on the source, the path (used for relative includes), the environment options,
 * the async filters and the tags of the extensions (the parser needs them). The cache key contains all of them.
 *
 * Only templates read from a file are cached (layouts and included files), with one entry per path:
 * the content of a page is different for each page and would only fill the memory in `honkit serve`.
 */

type CompiledTemplate = Record<string, unknown>;

// signature of the environment -> path -> last compiled source
// The factory returns new functions for each call. nunjucks finds the parent of a block (super()) by the identity
// of its function, so two loads of the same layout in one render must not share them.
const cache = new Map<string, Map<string, { src: string; factory: () => CompiledTemplate }>>();

// nunjucks does not export its compiler internals in its type definitions
// eslint-disable-next-line @typescript-eslint/no-require-imports
const compiler: { Compiler: new (name: string, throwOnUndefined?: boolean) => any } = require("nunjucks/src/compiler");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const nodes: Record<string, any> = require("nunjucks/src/nodes");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const parser: { parse: (src: string, extensions: any[], opts: any) => any } = require("nunjucks/src/parser");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const transformer: {
    transform: (ast: any, asyncFilters: any[], name?: string) => any;
} = require("nunjucks/src/transformer");

/**
 * Returns true if an AST subtree contains an async node or an `Include` node.
 *
 * Nunjucks's built-in `transformer.convertStatements` does not treat `nodes.Include` as async,
 * so `{% include %}` inside `{% if %}` / `{% for %}` races with async loaders (like ConrefsLoader)
 * and renders nothing. See https://github.com/honkit/honkit/issues/144.
 */
function hasAsyncInclude(node: any): boolean {
    if (!node || typeof node !== "object") {
        return false;
    }
    if (
        node instanceof nodes.Include ||
        node instanceof nodes.IfAsync ||
        node instanceof nodes.AsyncEach ||
        node instanceof nodes.AsyncAll
    ) {
        return true;
    }
    if (Array.isArray(node)) {
        return node.some(hasAsyncInclude);
    }
    if (node instanceof nodes.Node && Array.isArray(node.fields)) {
        return node.fields.some((field: string) => hasAsyncInclude(node[field]));
    }
    return false;
}

function convertAsyncIncludes(node: any): any {
    if (!node || typeof node !== "object") {
        return node;
    }
    if (Array.isArray(node)) {
        return node.map(convertAsyncIncludes);
    }
    if (node instanceof nodes.Node) {
        if (Array.isArray(node.fields)) {
            for (const field of node.fields) {
                if (node[field] !== undefined) {
                    node[field] = convertAsyncIncludes(node[field]);
                }
            }
        }
        if (node instanceof nodes.If && hasAsyncInclude(node)) {
            return new nodes.IfAsync(node.lineno, node.colno, node.cond, node.body, node.else_);
        }
        if (node instanceof nodes.For && !(node instanceof nodes.AsyncAll) && hasAsyncInclude(node)) {
            return new nodes.AsyncEach(node.lineno, node.colno, node.arr, node.name, node.body, node.else_);
        }
    }
    return node;
}

function compileSource(
    src: string,
    asyncFilters: any[],
    extensions: any[],
    name: string,
    opts: { throwOnUndefined?: boolean } = {}
): string {
    const preprocessors = (extensions || []).map((ext) => ext.preprocess).filter(Boolean);
    const processedSrc = preprocessors.reduce((s, processor) => processor(s), src);
    const ast = transformer.transform(parser.parse(processedSrc, extensions, opts), asyncFilters, name);
    const c = new compiler.Compiler(name, opts.throwOnUndefined);
    c.compile(processedSrc.includes("include") ? convertAsyncIncludes(ast) : ast);
    return c.getCode();
}

const extensionIds = new WeakMap<object, number>();
let nextExtensionId = 0;

// Own properties of an extension that are not functions, such as its tags or options
function getOwnValues(ext: object): unknown {
    const values = {};
    for (const [name, value] of Object.entries(ext)) {
        if (typeof value !== "function" && name !== "__name") {
            values[name] = value;
        }
    }
    return values;
}

function getExtensionSignature(ext: any): unknown {
    // Extensions created by HonKit for the blocks of plugins are new objects for every environment,
    // and their parser depends only on the block.
    if (ext && ext.__honkitBlockSignature) {
        return ext.__honkitBlockSignature;
    }
    if (ext === null || typeof ext !== "object") {
        return String(ext);
    }
    // An instance of a class, such as the "do" extension that is created for every page, is identified by its class
    // and its own values (tags and options). Other objects are identified by the object itself.
    const proto = Object.getPrototypeOf(ext);
    const key =
        proto && proto !== Object.prototype && typeof proto.constructor === "function" ? proto.constructor : ext;
    let id = extensionIds.get(key);
    if (id === undefined) {
        id = nextExtensionId++;
        extensionIds.set(key, id);
    }
    return [id, ext.tags, getOwnValues(ext)];
}

// Return undefined when the environment can not be described, for example when an extension has a circular value:
// its templates are then compiled by nunjucks as usual.
function getEnvironmentSignature(env: any): string | undefined {
    try {
        return JSON.stringify([
            env.opts,
            env.asyncFilters,
            (env.extensionsList || []).map((ext) => [ext.__name, getExtensionSignature(ext)])
        ]);
    } catch {
        return undefined;
    }
}

/**
 * Return the compiled template for a source, from the cache or by compiling it.
 * Return undefined when the source can not be compiled, so that nunjucks compiles it and reports the error as usual.
 */
function getCompiled(env: nunjucks.Environment, signature: string, src: string, path: string) {
    let byPath = cache.get(signature);
    if (!byPath) {
        byPath = new Map();
        cache.set(signature, byPath);
    }
    const cached = byPath.get(path);
    if (cached && cached.src === src) {
        return cached.factory();
    }
    let factory: () => CompiledTemplate;
    try {
        const anyEnv = env as any;
        const source = compileSource(src, anyEnv.asyncFilters, anyEnv.extensionsList, path, anyEnv.opts);
        factory = new Function(source) as () => CompiledTemplate;
    } catch {
        return undefined;
    }
    byPath.set(path, { src, factory });
    return factory();
}

/**
 * Compile a template string without adding it to the file cache.
 * Used for page templates containing `include` so control flow wrapping an include runs asynchronously.
 * Return the original source when it can not be compiled, so that nunjucks compiles it and reports the error as usual.
 */
export function toCompiledIncludeSource(env: nunjucks.Environment, src: unknown, path: string | undefined): unknown {
    if (typeof src !== "string" || !path || !src.includes("include")) {
        return src;
    }
    try {
        const anyEnv = env as any;
        const source = compileSource(src, anyEnv.asyncFilters, anyEnv.extensionsList, path, anyEnv.opts);
        const factory = new Function(source) as () => CompiledTemplate;
        return { type: "code", obj: factory() };
    } catch {
        return src;
    }
}

/**
 * Return the source to give to nunjucks for a template read from a file:
 * the compiled template when it can be compiled, or the source itself.
 */
export function toCompiledSource(env: nunjucks.Environment, src: unknown, path: string | undefined): unknown {
    if (typeof src !== "string" || !path) {
        return src;
    }
    const signature = getEnvironmentSignature(env);
    if (signature === undefined) {
        return src;
    }
    const props = getCompiled(env, signature, src, path);
    return props ? { type: "code", obj: props } : src;
}

/**
 * Make the loaders of an environment return compiled templates from the cache.
 */
export function enableCompileCache(env: nunjucks.Environment): nunjucks.Environment {
    const anyEnv = env as any;
    anyEnv.loaders = anyEnv.loaders.map((loader) => {
        const wrapped = Object.create(loader);
        const toResult = (info) => {
            if (!info || typeof info.src !== "string") {
                return info;
            }
            return { ...info, src: toCompiledSource(env, info.src, info.path) };
        };
        if (loader.async) {
            wrapped.getSource = function (name, callback) {
                return loader.getSource(name, (err, info) => {
                    if (err) {
                        return callback(err);
                    }
                    callback(null, toResult(info));
                });
            };
        } else {
            wrapped.getSource = function (name) {
                return toResult(loader.getSource(name));
            };
        }
        return wrapped;
    });
    return env;
}

/**
 * Clear the cache (for tests)
 */
export function clearCompileCache() {
    cache.clear();
}
