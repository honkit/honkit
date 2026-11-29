import Immutable from "immutable";
import { Parsers } from "@honkit/html";
export type ParserOptions = {
    baseDirectory: string;
};
class Parser extends Immutable.Record({
    name: String(),

    // List of extensions that can be processed using this parser
    extensions: Immutable.List<string>(),

    // Parsing functions
    readme: Function() as Parsers["readme"],
    langs: Function() as Parsers["langs"],
    summary: Function() as Parsers["summary"],
    glossary: Function() as Parsers["glossary"],
    page: Function() as Parsers["page"],
    inline: Function() as Parsers["inline"]
}) {
    getName(): string {
        return this.get("name");
    }

    getExtensions(): Immutable.List<string> {
        return this.get("extensions");
    }

    // PARSE

    parseReadme(content: string, options: ParserOptions) {
        const readme = this.get("readme");

        return Promise.resolve(readme(content, options));
    }

    parseSummary(content: string, options: ParserOptions) {
        const summary = this.get("summary");

        return Promise.resolve(summary(content));
    }

    parseGlossary(content: string, options: ParserOptions) {
        const glossary = this.get("glossary");

        return Promise.resolve(glossary(content, options));
    }

    preparePage(content: string) {
        const page = this.get("page");
        if (!page.prepare) {
            return Promise.resolve(content);
        }

        return Promise.resolve(page.prepare(content));
    }

    parsePage(content: string, options: ParserOptions) {
        const page = this.get("page");

        return Promise.resolve(page(content, options));
    }

    parseInline(content: string, options: ParserOptions) {
        const inline = this.get("inline");

        return Promise.resolve(inline(content, options));
    }

    parseLanguages(content: string, options: ParserOptions) {
        const langs = this.get("langs");

        return Promise.resolve(langs(content, options));
    }

    // TO TEXT

    renderLanguages(content: any) {
        const langs = this.get("langs");

        return Promise.resolve(langs.toText(content));
    }

    renderSummary(content: any) {
        const summary = this.get("summary");

        return Promise.resolve(summary.toText(content));
    }

    renderGlossary(content: any) {
        const glossary = this.get("glossary");

        return Promise.resolve(glossary.toText(content));
    }

    /**
     Test if this parser matches an extension

     @param {string} ext
     @return {boolean}
     */
    matchExtension(ext: string) {
        const exts = this.getExtensions();
        return exts.includes(ext.toLowerCase());
    }

    /**
     Create a new parser using a module (gitbook-markdown, etc)

     @param {string} name
     @param {Array<String>} extensions
     @param {Object} module
     @return {Parsers}
     */
    static create(
        name: string,
        extensions: string[] | Immutable.Collection.Indexed<unknown>,
        module: { readme: any; langs: any; summary: any; glossary: any; page: any; inline: any }
    ) {
        return new Parser({
            name: name,
            extensions: Immutable.List<string>(extensions as Iterable<string>),
            readme: module.readme,
            langs: module.langs,
            summary: module.summary,
            glossary: module.glossary,
            page: module.page,
            inline: module.inline
        });
    }
}

export default Parser;
