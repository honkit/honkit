# Configuration

HonKit allows you to customize your book using a flexible configuration. These options are specified in a `book.json` file. For authors unfamiliar with the JSON syntax, you can validate the syntax using tools such as [JSONlint](http://jsonlint.com).

### General Settings

| Variable | Description |
| -------- | ----------- |
| `root` | Path to the root folder containing all the book's files, except `book.json` |
| `structure` | To specify paths for Readme, Summary, Glossary etc. See [Structure paragraph](#structure). |
| `title` | Title of your book, default value is `HonKit`. |
| `description` | Description of your book, default value is extracted from the README. |
| `author` | Name of the author(s), multiple authors should be separated by ampersands. |
| `authorSort` | String to be used when sorting by author. |
| `producer` | Name of the producer. |
| `publisher` | Name of the publisher. |
| `series` | The series this book belongs to. |
| `seriesIndex` | Index of the book in this series. |
| `pubdate` | Publication date of the book, formatted as YYYY-MM-DDTHH:MM:SS. |
| `isbn` | ISBN of the book |
| `language` | [ISO code](https://en.wikipedia.org/wiki/List_of_ISO_639-1_codes) of the book's language, default value is `en` |
| `direction` | Text's direction. Can be `rtl` or `ltr`, the default value depends on the value of `language` |
| `gitbook` | Version of HonKit that should be used. Uses the [SemVer](http://semver.org) specification and accepts conditions like `">= 3.0.0"` |
| `honkit` | Version of HonKit that should be used. Uses the [SemVer](http://semver.org) specification and accepts conditions like `">= 3.0.0"` |

### Plugins

Plugins and their configurations are specified in the `book.json`. See [the plugins section](plugins/README.md) for more details.

Since version 3.0.0, HonKit can use themes. See [the theming section](themes/README.md) for more details.

| Variable | Description |
| -------- | ----------- |
| `plugins` | List of plugins to load |
| `pluginsConfig` |Configuration for plugins |

### Structure

In addition to the `root` variable, you can tell HonKit the name of the files for Readme, Summary, Glossary, Languages (instead of using the default names such as `README.md`).
These files must be at the root of your book (or the root of every language book). Paths such as `dir/MY_README.md` are not accepted.

| Variable | Description |
| -------- | ----------- |
| `structure.readme` | Readme file name (defaults to `README.md`) |
| `structure.summary` | Summary file name (defaults to `SUMMARY.md`) |
| `structure.glossary` | Glossary file name (defaults to `GLOSSARY.md`) |
| `structure.langs` | Languages file name (defaults to `LANGS.md`) |

### Markdown

| Variable | Description |
| -------- | ----------- |
| `markdown.parser` | Parser of Markdown files. `default` follows CommonMark and GitHub Flavored Markdown. `legacy` is the parser of HonKit 7: it needs the `@honkit/markdown-legacy` package in the book, see [Migrate your Markdown to HonKit 8](migrate-markdown.md#keep-the-parser-of-honkit-7) |

### PDF Options

PDF Output can be customized using a set of options in the `book.json`:

| Variable | Description |
| -------- | ----------- |
| `pdf.pageNumbers` | Add page numbers to the bottom of every page (default is `true`) |
| `pdf.fontSize` | Base font size (default is `12`) |
| `pdf.fontFamily` | Base font family (default is `Arial`) |
| `pdf.paperSize` | Paper size, options are `'a0', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'b0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'legal', 'letter'` (default is `a4`) |
| `pdf.margin.top` | Top margin (default is `56`) |
| `pdf.margin.bottom` | Bottom margin (default is `56`) |
| `pdf.margin.right` | Right margin (default is `62`) |
| `pdf.margin.left` | Left margin (default is `62`) |
| `pdf.embedFonts` | Embed all fonts into the PDF (default is `false`) |

For other settings of the PDF, use [`ebookConvert`](#ebook-convert-options). When `pdf` and `ebookConvert` set the same option of `ebook-convert`, `ebookConvert` wins.

### ebook-convert Options {#ebook-convert-options}

HonKit makes PDF, ePub and Mobi files with `ebook-convert` of [calibre](https://calibre-ebook.com). `ebookConvert` passes any option of `ebook-convert` to it as it is:

```json
{
    "ebookConvert": {
        "options": {
            "--toc-title": "Contents"
        },
        "pdf": {
            "--pdf-hyphenate": true,
            "--pdf-footer-template": null
        },
        "epub": {
            "--epub-version": "3"
        }
    }
}
```

| Variable | Description |
| -------- | ----------- |
| `ebookConvert.options` | Options for every format |
| `ebookConvert.pdf` | Options for `honkit pdf` only |
| `ebookConvert.epub` | Options for `honkit epub` only |
| `ebookConvert.mobi` | Options for `honkit mobi` only |

Write the name of the option with `--`. The value decides how HonKit passes it:

| Value | Result |
| ----- | ------ |
| a string or a number | `--name=value` |
| `true` | `--name`, for an option that takes no value |
| `false` or `null` | The option is not passed. Use it to turn off an option that HonKit sets by default |

When the same option is set in several places, the later one in this list wins:

1. The defaults of HonKit
2. `pdf.*` and the other fields of `book.json`, such as `title`
3. `ebookConvert.options`
4. `ebookConvert.pdf`, `ebookConvert.epub` or `ebookConvert.mobi`

For example, the paper size is A5 when `pdf.paperSize` is `a4` and `--paper-size` in `ebookConvert.pdf` is `a5`.

HonKit does not check the options. The available options depend on the version of calibre, so see the [manual of ebook-convert](https://manual.calibre-ebook.com/generated/en/ebook-convert.html) or run `ebook-convert input.html output.pdf --help`. `honkit pdf --log=debug` shows the output of `ebook-convert`.

### Styles

The default theme allows additional stylesheets to be specified in the `book.json`. The file paths should be specified relative to the `root` path if provided. When provided, `ebook` applies to `epub`, `mobi`, and `pdf` output unless those are provided individually as well.

| Variable | Description |
| -------- | ----------- |
| `styles.ebook` | Location of stylesheet specific to ebook output |
| `styles.epub` | Location of stylesheet specific to epub output |
| `styles.mobi` | Location of stylesheet specific to mobi output |
| `styles.pdf` | Location of stylesheet specific to PDF output |
| `styles.print` | Location of stylesheet specific to print formatting |
| `styles.website` | Location of stylesheet specific to the website output |
