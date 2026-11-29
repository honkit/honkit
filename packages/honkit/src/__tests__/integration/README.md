# Integration tests

An integration test builds a fixture book with the `honkit build` command and compares the whole output directory with a snapshot directory.

It checks only the input (the book) and the output (the files).
Do not import internal modules in these tests, so that they keep working when the implementation or a dependency is replaced.

- `__fixtures__/<name>/`: a book. Keep it small (10 pages or less) and focused on one feature
    - A book for a failing build can be grouped in a folder, like `__fixtures__/templating-errors/<case>/`. It has no snapshot; the test checks the error
- `__snapshots__/<name>/`: the expected output. It has the same structure as the output directory
    - `__files__.txt`: every file of the output directory. The test fails when a file is added or removed
    - `*.html`, `*.json`: the content is compared. The version and the times are replaced with placeholders
    - The keys of JSON objects are sorted, because the pages are rendered in parallel and the key order of `search_index.json` changes between builds
    - The files under `gitbook/` (the assets of the theme and the plugins) are only listed in `__files__.txt`
    - A large generated file whose content another fixture covers can be listed only, with `expectOutputToMatchSnapshot(outputDir, name, { ignoreContentOf: ["search_index.json"] })`
- `__fixtures__/_plugins/<name>/`: a plugin for the fixtures. HonKit resolves a plugin from its own location, like a package that is installed next to `honkit`, so each plugin is a `link:` devDependency of this package
- `__helpers__/`: `buildFixture()` and `expectOutputToMatchSnapshot()`
    - `cli.ts`: `runBuildCommand()` runs `bin/honkit.js` as a child process, to check the exit code and the message of a failed build. It needs `lib/`, so run `pnpm run build` first

## Plugin API

`plugin-api` is the contract of the plugin API.
The plugin of the fixture (`honkit-plugin-recorder`) records the values that hooks, blocks and filters receive, and writes them to `plugin-api.json` in the output directory.

`plugin-promise` is the contract of how HonKit handles promises with plugins.
Its plugins (`honkit-plugin-promise-a` and `honkit-plugin-promise-b`) record the order of async hooks and block `post()` callbacks, the page that each hook receives, and the Q-style methods (`fail`, `fin`, `spread`, `tap`, `thenResolve`, `progress`, `nodeify`) of the promises that HonKit returns to a plugin. They write the records to `plugin-promise.json`.
`failures/plugin-*` use `honkit-plugin-promise-fail` to check that a plugin error stops the build with its message.

`exports.integration.test.ts` records the names that `require("honkit").default` exposes.

## Tests of `honkit serve`

`serve.integration.test.ts` starts `honkit serve` as a child process on a copy of a fixture book, changes a file, and checks the output, the HTTP server and the livereload server.
It uses the built CLI (`bin/honkit.js`), so run `pnpm run build` before the test.

- `__helpers__/serve.ts`: `startServe()`, `rebuildAfter()` and `connectLivereload()`
- Wait for a log line of `honkit serve`, not for a fixed time. `startServe()` waits until the file watcher is ready, and `rebuildAfter()` waits until the rebuild of the changed file has finished
- Check the output of a rebuild in `eventually()`, because a file watcher may report one change twice
- The reload in a browser is tested in `e2e/tests/serve/`

## Add a test

1. Create a book in `__fixtures__/<name>/`
2. Add `<name>.integration.test.ts`
3. Run the test. It writes `__snapshots__/<name>/` when the directory does not exist
4. Review the snapshot files and commit them

## Update snapshots

```sh
pnpm run updateSnapshot
```

A change of a snapshot file is a change of the output for users.
Explain the reason in the pull request when a snapshot file changes.
