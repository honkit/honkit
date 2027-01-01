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

## Tests of `honkit pdf`

`pdf.integration.test.ts` runs `honkit pdf` as a child process with a fake `ebook-convert` first in PATH, so it does not need calibre.
The fake (`__helpers__/ebookConvert.ts`) records its arguments, and the test checks the HTML of `--pdf-header-template` and `--pdf-footer-template`: the CSS of the theme and of the book is inlined into `style` attributes, and each template is one line.
The fake is a Node.js script, and HonKit runs ebook-convert without a shell, so the test is skipped on Windows.
It uses the built CLI (`bin/honkit.js`), so run `pnpm run build` before the test.

## Hostile inputs

`hostile-inputs.integration.test.ts` builds books that are unusual, broken or made to break the build, in every format.
Every bug report or pull request of this kind ("the build crashes when a page has ...") is handled in the same way:

1. Find the row of the table below that the input belongs to. It decides what HonKit does. Do not decide it again for each bug
2. Add one entry to `__fixtures__/hostile-inputs.ts`, and check that it fails without a fix
3. Fix the code. Look for the same mistake in the code next to it, and add an entry for each one that you find

| Input | What HonKit does | `result` |
|---|---|---|
| HTML, Markdown or AsciiDoc that a browser would show in some way, such as an `<img>` without a `src`, or a link or an image that goes nowhere | Builds, and keeps the element as the author wrote it. The website, the ebook and the JSON behave in the same way | `builds` |
| An entry of SUMMARY.md or GLOSSARY.md that has no page or no text | Builds without the page or the term | `builds` |
| An instruction to HonKit that cannot be followed: template syntax, a front matter that is not valid YAML, an `include` or a language that does not exist | Fails, with a message about what to fix | `fails` |
| Input that is only possible on purpose and has no reader, such as thousands of nested elements | Not supported. No entry and no fix | |

The last test builds random books from the parts in `__helpers__/randomBook.ts`.
Its seed is fixed, so that it does not fail in a pull request because of an older bug.
Before you send a fix, look for other bugs with a random seed and more books:

```sh
cd packages/honkit
HOSTILE_INPUTS_SEED=random HOSTILE_INPUTS_RUNS=300 pnpm run test:integration hostile-inputs
```

When it fails, it prints the smallest book that it found. Add that book to `__fixtures__/hostile-inputs.ts`.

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
