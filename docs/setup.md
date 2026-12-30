# Setup and Installation of HonKit

Getting HonKit installed and ready-to-go should only take a few minutes.

### Local Installation

##### Requirements

Installing HonKit is easy and straightforward. Your system just needs to meet these two requirements:

* Node.js v22.12.0 or later (an [LTS](https://nodejs.org/en/about/previous-releases) version is recommended)
* Windows, Linux, Unix, or Mac OS X

##### Install with NPM

The best way to install HonKit is via **NPM** or **Yarn** At the terminal prompt, simply run the following command to install HonKit:

```
$ npm install honkit --save-dev
# or
$ yarn add honkit --dev
```

⚠️ Warning:

- If you have installed `honkit` globally(`--global`) you must install each plugins rule globally(`--global`) as well
- If you have installed `honkit` locally you must install each plugins locally as well

We recommend installing `honkit` locally.

##### Create a book

HonKit can setup a boilerplate book:

```
$ npx honkit init
```

If you wish to create the book into a new directory, you can do so by running `honkit init ./directory`

Preview and serve your book using:

```
$ npx honkit serve
```

`honkit serve` is a server for preview. It listens on all network interfaces, so other machines on the same network can open the book.
Use `--host` to listen only on your machine:

```
$ npx honkit serve --host 127.0.0.1
```

The next major version of HonKit will listen only on your machine by default.
To keep serving to other machines, such as from a Docker container, pass `--host 0.0.0.0`.

Or build the static website using:

```
$ npx honkit build
```

You can also define `build` and `serve` command in `package.json` as [npm-run-scripts](https://docs.npmjs.com/cli/commands/npm-run).

```diff
  "scripts": {
    "build": "honkit build",
    "serve": "honkit serve"
  },
```

After this configuration, you can use `npm run` command.

```
# Build 
npm run build
# Start to server
npm run serve
```

##### Debugging

You can use the options `--log=debug` and `--debug` to get better error messages (with stack trace). For example:

```
$ honkit build ./ --log=debug --debug
```

