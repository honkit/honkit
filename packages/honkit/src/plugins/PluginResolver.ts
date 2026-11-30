// LICENSE : MIT
"use strict";

import path from "path";
import * as util from "./package-name-util";
import PathUtils from "../utils/path";

const SPECIAL_PACKAGE_NAME = [
    "fontsettings", // → @honkit/honkit-plugin-fontsettings
    "highlight", // → @honkit/honkit-plugin-highlight
    "lunr", // → @honkit/honkit-plugin-lunr
    "search", // → @honkit/honkit-plugin-search
    "theme-default" // → @honkit/honkit-plugin-theme-default
];

/**
 * Plugins that are a part of the honkit package.
 * They are not looked up in node_modules, so that a package of the same name is not loaded instead.
 */
const BUILTIN_PLUGIN_DIRECTORY = {
    // `honkit serve` adds this plugin. Its script talks with the livereload server of `honkit serve`
    livereload: path.join(__dirname, "../../builtin-plugins/livereload")
};

/**
 * This class aim to resolve honkit's package name and get the module path.
 *
 * Define
 *
 * - `package` is npm package
 * - `module` is package's main module
 *
 * ## Support
 *
 * - honkit-plugin-*
 * - gitbook-plugin-*
 */

export class PluginResolver {
    baseDirectory: string;
    paths?: string[];

    constructor(config: { baseDirectory?: string; paths?: string[] } = {}) {
        /**
         * @type {string} baseDirectory for resolving
         */
        this.baseDirectory = config && config.baseDirectory ? config.baseDirectory : "";
        this.paths = config && config.paths ? config.paths : undefined;
    }

    /**
     * Take package name, and return path to module.
     * @param {string} packageName
     * @returns {string} return path to module
     */
    resolvePluginPackageName(packageName) {
        if (Object.hasOwn(BUILTIN_PLUGIN_DIRECTORY, packageName)) {
            return BUILTIN_PLUGIN_DIRECTORY[packageName];
        }
        const baseDir = this.baseDirectory;
        // When resolving by package name (no explicit baseDirectory), search from the caller's
        // paths (or cwd) first so locally installed plugins work when HonKit runs globally/in Docker,
        // then fall back to HonKit's own module directory for bundled default plugins.
        const resolvePaths = baseDir
            ? undefined
            : Array.from(new Set([...(this.paths ?? [process.cwd()]), __dirname].filter(Boolean)));
        const resolvePackageJson = (pkgName: string): string | undefined => {
            const target = baseDir ? path.join(baseDir, pkgName, "/package.json") : `${pkgName}/package.json`;
            return PathUtils.tryResolve(target, resolvePaths);
        };
        const honkitFullPackageName = util.createFullPackageName("honkit-plugin-", packageName);
        // honkit > gitbook > normal
        const gitbookFullPackageName = util.createFullPackageName("gitbook-plugin-", packageName);
        // special case for backward-compatible
        // e.g.) load theme-default as @honkit/honkit-plugins-theme-default
        // A full name such as "gitbook-plugin-search" also maps to the @honkit/ package,
        // because HonKit used to depend on gitbook-plugin-search and a book could name it in book.json.
        const shortName = util.removePrefixFromPackageName(["honkit-plugin-", "gitbook-plugin-"], packageName);
        const honkitScopePackageName = `@honkit/honkit-plugin-${shortName}`;
        // In sometimes, HonKit package has not main field - so search package.json
        // The scoped package is tried before the bare name: a bare name such as "lunr" is
        // also a regular library (a dependency of the plugin) and is not a HonKit plugin.
        // A full name ("gitbook-plugin-search") is a plugin, so the installed package of that name wins.
        const isFullName = shortName !== packageName;
        const pkgPath =
            resolvePackageJson(honkitFullPackageName) ||
            resolvePackageJson(gitbookFullPackageName) ||
            (isFullName && resolvePackageJson(packageName)) ||
            (SPECIAL_PACKAGE_NAME.includes(shortName) && resolvePackageJson(honkitScopePackageName)) ||
            resolvePackageJson(packageName);
        if (!pkgPath) {
            const pathsInfo = resolvePaths ? `\npaths: ${resolvePaths.join(", ")}` : "";
            throw new ReferenceError(`Failed to load HonKit's plugin module: "${packageName}" is not found.

cwd: ${process.cwd()}
baseDir: ${baseDir}${pathsInfo}

`);
        }
        return pkgPath.substring(0, pkgPath.length - "/package.json".length);
    }
}
