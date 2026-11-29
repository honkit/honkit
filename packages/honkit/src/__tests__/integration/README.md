# Integration tests

An integration test builds a fixture book with the `honkit build` command and compares the whole output directory with a snapshot directory.

It checks only the input (the book) and the output (the files).
Do not import internal modules in these tests, so that they keep working when the implementation or a dependency is replaced.

- `__fixtures__/<name>/`: a book. Keep it small (10 pages or less) and focused on one feature
- `__snapshots__/<name>/`: the expected output. It has the same structure as the output directory
    - `__files__.txt`: every file of the output directory. The test fails when a file is added or removed
    - `*.html`, `*.json`: the content is compared. The version and the times are replaced with placeholders
    - The files under `gitbook/` (the assets of the theme and the plugins) are only listed in `__files__.txt`
- `__helpers__/`: `buildFixture()` and `expectOutputToMatchSnapshot()`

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
