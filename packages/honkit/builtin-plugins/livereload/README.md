# livereload plugin

`honkit serve` adds this plugin to the book. It is a part of the `honkit` package and is not published to npm.

The script `book/plugin.js` connects to the livereload server of `honkit serve` (`packages/honkit/src/cli/livereload.ts`) and reloads the page when the book has been rebuilt.
The livereload server also serves the same script as `/livereload.js`.

The name in `package.json` is `gitbook-plugin-livereload`, because the name is the folder of the assets in the output.
`honkit serve` used the `gitbook-plugin-livereload` package before, and the output keeps the same path: `gitbook/gitbook-plugin-livereload/plugin.js`.

## Port

The script connects to the port of `pluginsConfig.livereload.port`, and to 35729 when it is not set.
`honkit serve --lrport <port>` sets the option when the port is not 35729.
