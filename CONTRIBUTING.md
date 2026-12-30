# Contributing Guide


### Installing Prerequisites

Please install following development prerequisites. You also need a [GitHub](https://github.com/) account for contribution.

- [Git](https://git-scm.com/)
- [Node.js](https://nodejs.org/en/)
- [pnpm](https://pnpm.io/)


### Cloning Copy of HonKit

Forking a repository allows you to work with HonKit codebase without special permission to the HonKit repository itself.

1. Navigate to [HonKit](https://github.com/honkit/honkit/) repository
2. In the top-right corner of the page, click **Fork** button
3. Create a clone of the fork locally in your terminal:

    ```sh
    $ git clone --recursive https://github.com/YOUR_ACCOUNT/honkit YOUR_FORKED_REPOSITORY
    ```

See [Fork A Repo: GitHub Help](https://help.github.com/articles/fork-a-repo/) for further detail.

### Building HonKit

After getting your clone, you can start playing with HonKit.

1. Change directory to your clone:

    ```sh
    $ cd YOUR_FORKED_REPOSITORY
    ```

2. Install dependencies and build packages:

    ```sh
    $ pnpm install
    ```

3. Run build:

    ```sh
    $ pnpm run build
    ```

Under the hood, HonKit uses [pnpm workspaces](https://pnpm.io/workspaces) to manage multiple packages:

- `packages/*`
- `packages/@honkit/*`
- `examples/*`

If you are new to pnpm workspaces, it seems to add another layer of complexity, but it's simpler than you think; you can edit codes, run tests, commit changes, etc. as usual in most cases.

Note that `pnpm install` also builds a codebase, you can manually build by running `pnpm run build`.

### Checking Performance

If your change affects the build, check its performance with `honkit build --profile`.
See [Performance check in AGENTS.md](./AGENTS.md#performance-check) for the steps.

### Creating a Branch for Your Work

Before adding changes to your clone, please create a new branch (typically called _feature branch_). Changes made to feature branch don't affect or corrupt `master` branch so you will feel safe. In Git, creating a branch is easy and fast:

```sh
$ git checkout -b your-new-feature
```

### Making Changes

You have your feature branch with working HonKit then it's time to start making changes! Edit codes with text editor of your choice and add commits as you work on. Please don't forget to add or modify test cases and documents according to your changes.


#### Coding Guideline

##### Linting and Style

This repository uses [oxfmt](https://oxc.rs/docs/guide/usage/formatter) for formatting and [oxlint](https://oxc.rs/docs/guide/usage/linter) for linting.
`pnpm install` sets `core.hooksPath` to `.githooks`, and the pre-commit hook runs [`lint-staged`](https://www.npmjs.com/package/lint-staged), which runs `oxlint --fix` and `oxfmt` on the staged files.
If you use your own [Git hooks](https://git-scm.com/book/en/v2/Customizing-Git-Git-Hooks) locally, this setup does not work. In such case, please run the checks manually after making changes. CI runs the same checks for all files.

- Format code:

    ```sh
    $ pnpm format
    ```

- Lint code (`pnpm lint:fix` applies auto-fixes):

    ```sh
    $ pnpm lint
    ```

##### Commit Message Format

We use [Angular Convention](https://github.com/conventional-changelog/conventional-changelog/tree/master/packages/conventional-changelog-angular) for commit message.

In order to make repository history clean, please use the following guideline as possible as you can. It also enables us creating comprehensive changelog semi-automatically.

```
                      component        commit title
       commit type       /                /
               \        |                |
                feat(rule-context): add template url parameter to events
                (a blank line)
       body ->  The `src` (i.e. the url of the template to load) is now provided to the
                `$includeContentRequested`, `$includeContentLoaded` and `$includeContentError`
                events.

referenced  ->  Closes #8453
issues          Ref. #8454
```

- commit type:
    - `docs`: create or update document
    - `feat`: add new feature
    - `fix`: fix a bug
    - `style`: change formatting
    - `perf`: performance related change
    - `test`: update on tests
    - `chore`: housekeeping
    - `refactor`: refactoring related change
- component: package or file name
- commit title:
    - Limit to 50 characters including commit type and component (as possible as you can)
    - Do not capitalize first character
    - Do not end with a period
    - Use imperative mood, in present tense; commit title should always be able to complete the following sentence:
        - If applied, this commit will _commit title here_
- body:
    - Separate from subject with a blank line
    - Wrap texts at 72 characters
    - Explain _what_ and _why_, not _how_
    - [GitHub flavored Markdown](https://github.github.com/gfm/) is ok to use
    - Start with `BREAKING CHANGE: ` when you made significant change in the commit (see versioning section below).

Example commit message:

```
test(formatter): check types while testing

- Add strict type check option to `ts-node` to make sure future
  interface changes will be took into account while running test.
- Update test case for interface changes made at #430.

Closes #448.
```

Please see [Commit Message Format](https://github.com/conventional-changelog/conventional-changelog/tree/master/packages/conventional-changelog-angular) and [How to Write a Git Commit Message](https://chris.beams.io/posts/git-commit/) for detail.


### Running Tests

We have some type of tests. You should run at least **unit test** before submitting a pull request.

All tests should be run at the top directory of your fork.

#### Unit Test and Integration Test

Run all tests (unit and integration) for all packages:

```sh
$ pnpm test
```

You can run each type of test separately. CI runs them in separate jobs:

```sh
$ pnpm run test:unit          # tests that check a function or a module
$ pnpm run test:integration   # tests that build a book and check the output
```

An integration test is a file named `*.integration.test.ts`.
See [packages/honkit/src/\_\_tests\_\_/integration/README.md](./packages/honkit/src/__tests__/integration/README.md) for how to write one.

To fix a crash or a wrong output for an unusual or broken input, such as an `<img>` without a `src`, follow
[Hostile inputs](./packages/honkit/src/__tests__/integration/README.md#hostile-inputs): one entry in a list, and the fix.
A pull request of this kind without an entry that fails on `master` can be closed without a review.

While developing, it would be good to run package level unit test since it will run faster:

```sh
$ cd packages/PACKAGE
$ pnpm test
```


### Pushing the Commit and Opening a Pull Request

After finishing your changes and unit tests or documentation test ran fine, you can push your feature branch to GitHub. Please see [GitHub Help](https://help.github.com/articles/pushing-to-a-remote/) for detail but typically, run `git push` at your terminal.

```sh
$ git push origin feature-branch
```

Then follow another [GitHub Help](https://help.github.com/articles/creating-a-pull-request-from-a-fork/) to create a pull request.

### Working with Reviews (if any)

Once a pull request has been created, it will initiate continuous integration builds and we can work on your changes. You can push additional commits to your fork according to feedback.

### Merging

After all participants on pull request are satisfied to the changes, we will merge your code into the HonKit master branch. Yay!

## Benchmark

HonKit has a continuous benchmark:

- <https://honkit.github.io/honkit/dev/bench/>

## Release Flow

A Maintainer releases a new version of HonKit by following way.

1. Checkout release branch

```
# checkout release branch like "release/2019-10-10"
git checkout -b "release/$(date '+%Y-%m-%d')"
```

2. Version up and Update CHANGELOG via `versionup` script

`npm run versionup:*` script update version and generate CHANGELOG.md

```
# bump version and update changelog
npm run versionup
## Also, available npm run versionup:{patch,minor,major}
# push the changes to release branch
git push origin HEAD -u
```

3. Create a Pull Request and Review the release

Create a Pull Request from the release branch, and we will review it.

:memo: GitHub Release page use this pull request.

- Pull Request's title = Release title
- Pull Request's body = Release body

4. Merge the Pull Request

Finally, GitHub Actions(CI) publish it to npm and dockerhub automatically.
