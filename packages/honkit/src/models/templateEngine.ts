import nunjucks from "nunjucks";
import { enableCompileCache } from "../templating/compileCache";
import Immutable from "immutable";
import TemplateBlock from "./templateBlock";
import TemplateOutput from "./templateOutput";

type Extensions = Immutable.Map<any, any>;

class TemplateEngine extends Immutable.Record(
    {
        // Map of {TemplateBlock}
        blocks: Immutable.Map() as Immutable.Collection<unknown, TemplateBlock>,

        // Map of Extension
        extensions: Immutable.Map<string, any>(),

        // Map of filters: {string} name -> {Function} fn
        filters: Immutable.Map<string, Function>(),

        // Map of globals: {string} name -> {Mixed}
        globals: Immutable.Map<string, any>(),

        // Context for filters / blocks
        context: Object(),

        // Nunjucks loader
        loader: new nunjucks.FileSystemLoader("views") as nunjucks.ILoaderAny | nunjucks.Loader
    },
    "TemplateEngine"
) {
    getBlocks(): Immutable.Collection<unknown, TemplateBlock> {
        return this.get("blocks");
    }

    getGlobals(): Immutable.Map<string, any> {
        return this.get("globals");
    }

    getFilters() {
        return this.get("filters");
    }

    getShortcuts() {
        // "shortcuts" is not a field of this record, so this always returns undefined.
        // Kept for backward compatibility of the public model API.
        return (this as Immutable.Record<any>).get("shortcuts");
    }

    getLoader(): nunjucks.ILoaderAny | nunjucks.Loader {
        return this.get("loader");
    }

    getContext(): object {
        return this.get("context");
    }

    getExtensions(): Extensions {
        return this.get("extensions");
    }

    /**
     Return a block by its name (or undefined)

     @param {string} name
     @return {TemplateBlock}
     */
    getBlock(name: string): TemplateBlock {
        const blocks = this.getBlocks();
        return blocks.find((block) => {
            return block.getName() === name;
        });
    }

    /**
     Return a nunjucks environment from this configuration
     */
    toNunjucks(blocksOutput?: TemplateOutput): nunjucks.Environment {
        const loader = this.getLoader();
        const blocks = this.getBlocks();
        const filters = this.getFilters();
        const globals = this.getGlobals();
        const extensions = this.getExtensions();
        const context = this.getContext();

        const env = new nunjucks.Environment(loader as nunjucks.ILoaderAny, {
            // Escaping is done after by the asciidoc/markdown parser
            autoescape: false,

            // Syntax
            tags: {
                blockStart: "{%",
                blockEnd: "%}",
                variableStart: "{{",
                variableEnd: "}}",
                commentStart: "{###",
                commentEnd: "###}"
            }
        });

        // Add filters
        filters.forEach((filterFn, filterName) => {
            env.addFilter(filterName, filterFn.bind(context));
        });

        // Add blocks
        blocks.forEach((block) => {
            const extName = block.getExtensionName();
            const Ext = block.toNunjucksExt(context, blocksOutput);

            // @ts-expect-error: toNunjucksExt returns an extension class (constructor), typed as an instance
            env.addExtension(extName, new Ext());
        });

        // Add globals
        globals.forEach((globalValue, globalName) => {
            env.addGlobal(globalName, globalValue);
        });

        // Add other extensions
        extensions.forEach((ext, extName) => {
            env.addExtension(extName, ext);
        });

        return enableCompileCache(env);
    }

    /**
     Create a template engine

     @param {Object} def
     @return {TemplateEngine}
     */
    static create(def: any): TemplateEngine {
        return new TemplateEngine({
            blocks: Immutable.List<TemplateBlock>(def.blocks || []),
            extensions: Immutable.Map<string, any>(def.extensions || {}),
            filters: Immutable.Map<string, Function>(def.filters || {}),
            globals: Immutable.Map<string, any>(def.globals || {}),
            context: def.context,
            loader: def.loader
        });
    }
}

export default TemplateEngine;
