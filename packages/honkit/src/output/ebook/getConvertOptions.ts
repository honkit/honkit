import getPDFTemplate from "./getPDFTemplate";
import getCoverPath from "./getCoverPath";

type ConvertOptions = Record<string, unknown>;

const toPlainObject = (value: unknown): ConvertOptions => {
    if (value && typeof (value as { toJS?: unknown }).toJS === "function") {
        return (value as { toJS: () => ConvertOptions }).toJS();
    }
    return (value as ConvertOptions) || {};
};

/**
 Put the options of "ebookConvert" in book.json over the options that HonKit made.
 "ebookConvert.options" applies to every format, and "ebookConvert.pdf", "ebookConvert.epub" and
 "ebookConvert.mobi" apply to one format and win over "ebookConvert.options".
 A value of false or null removes the option, so a default of HonKit can be turned off.
 HonKit does not check the values: ebook-convert gets them as they are.

 @param {Object} options
 @param {Config} config
 @param {string} format
 @return {Object}
 */
export function applyUserOptions(options: ConvertOptions, config, format: string): ConvertOptions {
    const ebookConvert = toPlainObject(config.getValue("ebookConvert"));
    const common = toPlainObject(ebookConvert.options);
    const forFormat = toPlainObject(ebookConvert[format]);
    return Object.assign({}, options, common, forFormat);
}

/**
 Generate options for ebook-convert

 @param {Output}
 @return {Promise<Object>}
 */

function getConvertOptions(output) {
    const options = output.getOptions();
    const format = options.get("format");

    const book = output.getBook();
    const config = book.getConfig();

    return Promise.resolve().then(() => {
        const coverPath = getCoverPath(output);
        let options = {
            "--cover": coverPath,
            "--title": config.getValue("title"),
            "--comments": config.getValue("description"),
            "--isbn": config.getValue("isbn"),
            "--authors": config.getValue("author"),
            "--author-sort": config.getValue("authorSort"),
            "--language": book.getLanguage() || config.getValue("language"),
            "--book-producer": config.getValue("producer") || "HonKit",
            "--publisher": config.getValue("publisher") || "HonKit",
            "--pubdate": config.getValue("pubdate"),
            "--series": config.getValue("series"),
            "--series-index": config.getValue("seriesIndex"),
            "--chapter": "descendant-or-self::*[contains(concat(' ', normalize-space(@class), ' '), ' book-chapter ')]",
            "--level1-toc":
                "descendant-or-self::*[contains(concat(' ', normalize-space(@class), ' '), ' book-chapter-1 ')]",
            "--level2-toc":
                "descendant-or-self::*[contains(concat(' ', normalize-space(@class), ' '), ' book-chapter-2 ')]",
            "--level3-toc":
                "descendant-or-self::*[contains(concat(' ', normalize-space(@class), ' '), ' book-chapter-3 ')]",
            "--max-levels": "1",
            "--no-chapters-in-toc": true,
            "--breadth-first": true,
            "--dont-split-on-page-breaks": format === "epub" ? true : undefined
        };

        if (format !== "pdf") {
            return applyUserOptions(options, config, format);
        }

        return Promise.all([getPDFTemplate(output, "header"), getPDFTemplate(output, "footer")]).then(
            ([headerTpl, footerTpl]) => {
                const pdfOptions = config.getValue("pdf").toJS();

                options = Object.assign(options, {
                    "--chapter-mark": String(pdfOptions.chapterMark),
                    "--page-breaks-before": String(pdfOptions.pageBreaksBefore),
                    "--pdf-page-margin-left": String(pdfOptions.margin.left),
                    "--pdf-page-margin-right": String(pdfOptions.margin.right),
                    "--pdf-page-margin-top": String(pdfOptions.margin.top),
                    "--pdf-page-margin-bottom": String(pdfOptions.margin.bottom),
                    "--pdf-default-font-size": String(pdfOptions.fontSize),
                    "--pdf-mono-font-size": String(pdfOptions.fontSize),
                    "--paper-size": String(pdfOptions.paperSize),
                    "--pdf-page-numbers": Boolean(pdfOptions.pageNumbers),
                    "--pdf-sans-family": String(pdfOptions.fontFamily),
                    "--pdf-header-template": headerTpl,
                    "--pdf-footer-template": footerTpl,
                    "--embed-all-fonts": Boolean(pdfOptions.embedFonts)
                });
                return applyUserOptions(options, config, format);
            }
        );
    });
}

export default getConvertOptions;
