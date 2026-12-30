# AGENTS.md

Guidance for coding agents and contributors working on HonKit.
See [CONTRIBUTING.md](./CONTRIBUTING.md) for the full contributor guide.

## Commands

```sh
pnpm install              # install dependencies
pnpm run build            # build all packages (TypeScript)
pnpm test                 # unit and integration tests
pnpm run test:unit        # unit tests only
pnpm run test:integration # integration tests only (build books and compare the output)
pnpm run updateSnapshot   # update snapshots
pnpm run lint             # oxlint
pnpm run format           # oxfmt
pnpm run test:e2e         # Playwright E2E tests of the default theme (see e2e/README.md)
pnpm run test:packed      # install the packed tarballs into an empty project and build a book (after a change to dependencies or `files`)
```

The pre-commit hook runs oxlint and oxfmt on staged files through lint-staged.

## Tests

Choose the type of a test by what it protects. When in doubt, write an integration test:
it keeps working when an internal module or a dependency is replaced.

- Integration test: `packages/honkit/src/__tests__/integration/*.integration.test.ts`.
  It builds a fixture book and compares the whole output directory with `__snapshots__/<fixture>/`.
  Do not import internal modules. See [the README](./packages/honkit/src/__tests__/integration/README.md).
- Unit test: any other `*.test.ts` or file in `__tests__/`. Add one only for logic with many branches
  that an integration test cannot cover well.
- E2E test: `e2e/` (Playwright). Use it for behavior that needs a browser (theme, search).

A crash or a wrong output for an unusual or broken input (an `<img>` without a `src`, a broken link in SUMMARY.md, ...)
is not a new kind of test: add an entry to `packages/honkit/src/__tests__/integration/__fixtures__/hostile-inputs.ts`.
The rules for what HonKit does with such an input, and the steps, are in
[Hostile inputs](./packages/honkit/src/__tests__/integration/README.md#hostile-inputs).

The file name decides the CI job: `*.integration.test.ts` runs in the `integration` job, everything else in the `unit` job.

Rules:

- A change under `__snapshots__/` is a change of the output for users. Explain the reason in the pull request.
  A refactoring or a dependency replacement must not change any snapshot.
- Before replacing code or removing a dependency, make sure an integration test runs that code.
  If none does, add the test in a separate pull request first.
- A new test must fail when the code it protects is broken. Break the code on purpose, check that the test fails,
  and write it in the pull request.
- CI limits: each job finishes within 3 minutes. When a change makes a job slower than that,
  split the job with `--shard` in the matrix of `.github/workflows/test.yml`.

## Performance check

Check the build performance of every change to the build: `packages/honkit`, the default theme, built-in plugins,
the Markdown/AsciiDoc parsers and dependency updates. A change that only touches documentation does not need it.

1. Measure the build before and after the change with `--profile`:

    ```sh
    node scripts/perf/generate-book.mjs --pages 200 --out /tmp/synthetic-200
    node packages/honkit/bin/honkit.js build /tmp/synthetic-200 /tmp/synthetic-200/_book --reload --profile
    ```

    `--profile` prints the time of each build phase, render step, theme helper, plugin hook and page.
    `--profile-output <file>` also writes the result as JSON.
    Use `--reload` so that the page cache does not hide the rendering time.

2. To compare two builds of HonKit directly, build the other one in a git worktree and run `scripts/perf/bench.mjs`:

    ```sh
    git worktree add /tmp/honkit-base origin/master
    (cd /tmp/honkit-base && pnpm install && pnpm run build)
    node scripts/perf/bench.mjs --book /tmp/synthetic-200 \
      --target base=/tmp/honkit-base/packages/honkit/bin/honkit.js \
      --target head=packages/honkit/bin/honkit.js \
      --runs 3 --out /tmp/result.json
    node scripts/perf/report.mjs /tmp/result.json
    ```

3. On a pull request, the `perf` workflow runs the same comparison for the HonKit docs, `examples/benchmark` and a
   200-page synthetic book, and shows it in the job summary (and as a comment for pull requests from this repository).
   Read it before merging.

4. Write the result in the pull request:
    - When a change makes the build slower by more than 5% (and more than 50ms) or uses much more memory,
      explain why the cost is acceptable, or fix it.
    - When a change aims to improve performance, show the numbers before and after.

Look at the call counts in the profile as well as the time.
A count that grows faster than the page count (for example, `getPageByPath` called for every article on every page)
means the build time grows faster than the size of the book.
