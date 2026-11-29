# AGENTS.md

Guidance for coding agents and contributors working on HonKit.
See [CONTRIBUTING.md](./CONTRIBUTING.md) for the full contributor guide.

## Commands

```sh
pnpm install          # install dependencies
pnpm run build        # build all packages (TypeScript)
pnpm test             # unit and integration tests
pnpm run lint         # oxlint
pnpm run format       # oxfmt
pnpm run test:e2e     # Playwright E2E tests of the default theme (see e2e/README.md)
pnpm run test:packed  # install the packed tarballs into an empty project and build a book (after a change to dependencies or `files`)
```

The pre-commit hook runs oxlint and oxfmt on staged files through lint-staged.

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
