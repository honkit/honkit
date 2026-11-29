# @honkit/honkit-plugin-search

`@honkit/honkit-plugin-search` is a fork of [GitbookIO/plugin-search](https://github.com/GitbookIO/plugin-search)@2.2.1 (Apache-2.0).
It adds an interactive search bar to your book and is a default plugin of HonKit.

The files are copied from the [`gitbook-plugin-search@2.2.1`](https://www.npmjs.com/package/gitbook-plugin-search/v/2.2.1) npm package.
Changes from the original:

- The unused `assets/lunr.min.js` is removed. The search index is built and queried by [@honkit/honkit-plugin-lunr](../honkit-plugin-lunr), which ships its own copy of lunr.
- `index.js` and the files in `assets/` are formatted with the formatter of this repository (oxfmt). The behavior is unchanged.
- `getParameterByName` in `assets/search.js` reads the `?q=` parameter with `URLSearchParams` instead of a hand-written regular expression.

This plugin is backend agnostic. The default backend is the `lunr` plugin.

## Disable this plugin

This is a default plugin and it can be disabled using a `book.json` configuration:

```json
{
    "plugins": ["-search"]
}
```

## License

Apache-2.0. See [LICENSE](./LICENSE).
Based on [GitbookIO/plugin-search](https://github.com/GitbookIO/plugin-search) by GitBook.
