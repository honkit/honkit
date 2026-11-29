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
- `__helpers__/`: `buildFixture()` and `expectOutputToMatchSnapshot()`
    - `cli.ts`: `runBuildCommand()` runs `bin/honkit.js` as a child process, to check the exit code and the message of a failed build. It needs `lib/`, so run `pnpm run build` first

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
