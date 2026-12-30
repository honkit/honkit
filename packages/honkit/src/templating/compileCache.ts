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

// nunjucks does not export its compiler in its type definitions
/* eslint-disable @typescript-eslint/no-require-imports */
const { Compiler } = require("nunjucks/src/compiler");
const nodes = require("nunjucks/src/nodes");
const parser = require("nunjucks/src/parser");
const transformer = require("nunjucks/src/transformer");
/* eslint-enable @typescript-eslint/no-require-imports */

/**
 * Make the "if" and "for" tags that contain an "include" asynchronous.
 *
 * nunjucks does this for async filters and async extensions, but not for "include". The loader of HonKit is
 * asynchronous, so the page was written before the included file was loaded, and the content was lost (#144).
 */
function waitForIncludes(node: any): any {
    if (node instanceof nodes.NodeList) {
        node.children = node.children.map(waitForIncludes);
        return node;
    }
    // The body of a macro, a "filter" or a block "set" returns its text synchronously, so it can not wait
    if (!(node instanceof nodes.Node) || node instanceof nodes.Macro || node instanceof nodes.Capture) {
        return node;
    }
    for (const field of node.fields) {
        node[field] = waitForIncludes(node[field]);
    }
    if (node.findAll(nodes.Include).length === 0) {
        return node;
    }
    const { lineno, colno } = node;
    if (node.typename === "If") {
        return new nodes.IfAsync(lineno, colno, node.cond, node.body, node.else_);
    }
    if (node.typename === "For") {
        const loop = new nodes.AsyncEach(lineno, colno, node.arr, node.name, node.body);
        if (!node.else_) {
            return loop;
        }
        // The "else" of an async loop reads `.length` of the value: it throws for undefined,
        // and is rendered for an object that has values. So test the length before the loop instead.
        const length = new nodes.Filter(
            lineno,
            colno,
            new nodes.Symbol(lineno, colno, "length"),
            new nodes.NodeList(lineno, colno, [node.arr])
        );
        return new nodes.IfAsync(lineno, colno, length, loop, node.else_);
    }
    return node;
}

// The theme loader is synchronous: its includes need no wait, and an async loop is not equal to a sync loop
// in all cases (for example, it overflows the stack with many items).
function hasAsyncLoader(env: any): boolean {
    return env.loaders.some((loader) => loader.async);
}

// Same as compile() of nunjucks, with waitForIncludes() when a loader is asynchronous
function compile(env: any, src: string, path: string): () => CompiledTemplate {
    const source = env.extensionsList.reduce((text, ext) => (ext.preprocess ? ext.preprocess(text) : text), src);
    const parsed = parser.parse(source, env.extensionsList, env.opts);
    const ast = hasAsyncLoader(env) ? waitForIncludes(parsed) : parsed;
    const compiler = new Compiler(path, env.opts.throwOnUndefined);
    compiler.compile(transformer.transform(ast, env.asyncFilters, path));
    return new Function(compiler.getCode()) as () => CompiledTemplate;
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
            hasAsyncLoader(env),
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
        factory = compile(env, src, path);
    } catch {
        return undefined;
    }
    byPath.set(path, { src, factory });
    return factory();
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
 * Return the source to give to nunjucks for the content of a page. It is not cached, because each page is different.
 * Only a page with an "include" needs to be compiled here (see waitForIncludes).
 */
export function toPageSource(env: nunjucks.Environment, src: unknown, path: string): unknown {
    if (typeof src !== "string" || !src.includes("include")) {
        return src;
    }
    try {
        return { type: "code", obj: compile(env, src, path)() };
    } catch {
        // nunjucks compiles it again and reports the error as usual
        return src;
    }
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
