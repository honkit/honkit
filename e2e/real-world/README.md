# Real-world books

This directory builds public books that use HonKit with the HonKit of this workspace.
It catches regressions that unit tests and the fixture books do not cover:
third-party GitBook plugins, large books, multilingual books, and build time.

The books are listed in [`books.json`](./books.json). Each one is pinned to a commit, so results stay comparable between runs.

| Book                                                                                    | Why it is in the list                                                                       |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| [js-primer](https://github.com/asciidwango/js-primer)                                   | Japanese book on HonKit 7, custom plugins such as sandpack and include-codeblock            |
| [learn-javascript](https://github.com/sumn2u/learn-javascript)                          | Multilingual, about 1,000 Markdown files, third-party theme plugin, HonKit 4                |
| [DjangoGirls tutorial](https://github.com/DjangoGirls/tutorial)                         | Multilingual (20 languages), many old plugins, HonKit 3                                     |
| [algorithm-archive](https://github.com/algorithm-archivists/algorithm-archive)          | Code-heavy book, plugins installed from git, HonKit 3                                       |
| [misp-book](https://github.com/MISP/misp-book)                                          | Plugin-heavy book on the latest HonKit; pinned to the last commit before it moved to Quarto |
| [JavaScript-Plugin-Architecture](https://github.com/azu/JavaScript-Plugin-Architecture) | Small book with old GitBook plugins, HonKit 3                                               |

## Usage

```sh
# from the repository root
pnpm install
pnpm run build
node e2e/real-world/run.mjs --baseline --browser
```

| Option                | Description                                                                                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--book <name>`       | Build only this book. Can be repeated.                                                                                                                              |
| `--baseline`          | Also build with the HonKit version that the book installs, and compare the HTML output.                                                                             |
| `--browser`           | Open the pages listed in `pages` in Chromium, collect page errors, console errors and 4xx/5xx responses, and take screenshots. Requests to other hosts are blocked. |
| `--skip-install`      | Do not run the install command when `node_modules` already exists.                                                                                                  |
| `--work-dir <dir>`    | Where checkouts and outputs are kept. Defaults to `e2e/.real-world/`.                                                                                               |
| `--timeout <seconds>` | Timeout of one build. Defaults to 1800.                                                                                                                             |
| `--repeat <n>`        | Build each book n times and report the median time. Build time of a large book can vary by 50% or more between runs on a shared machine.                            |

The report is written to `e2e/.real-world/report.md` and `report.json`.
The output of each build is in `e2e/.real-world/output/<book>/{candidate,baseline}/`, with its log next to it, and screenshots in `*-screenshots/`.

The command fails when a book can not be built with the workspace HonKit,
or when the browser finds a problem that the baseline output does not have.
Changed HTML is reported but does not fail the command, because a baseline on an older major version differs in the theme.

## How it works

- The book is fetched at the pinned commit with `git fetch --depth 1`.
- Dependencies are installed with `--ignore-scripts`, because they are third-party code.
  The build still runs the books' plugins with your permissions, and books without a lock file resolve the latest matching versions,
  so run it in a disposable environment such as a CI job or a container.
- The workspace HonKit is run with `NODE_PATH` set to links to the book's packages, so that it finds the plugins installed in the book.
  The dependencies of the book's own HonKit that the book does not declare (for example `gitbook-plugin-lunr` of HonKit 3) are left out,
  because a user who upgrades HonKit would not have them, and HonKit would load them instead of its own `@honkit/*` plugins.
- Before comparing, the HTML is normalized: the generator version, build times and file times are removed.
- `relaxEngines` widens `engines.gitbook` of the listed plugins. HonKit 4+ refuses plugins that declare a range such as `3.*`,
  and the books that use them are pinned to HonKit 3. Widening it lets the rest of the book be checked.

## Adding a book

Add an entry to `books.json` with `name`, `repository`, `commit`, `install`, and `pages`.
When the repository has no `package.json`, write one in `packageJson`.
Check that the book builds with its own HonKit version first (`--baseline`).
