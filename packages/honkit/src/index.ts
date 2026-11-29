import common from "./common";
import init from "./init";
import fs from "./fs/node";
import output from "./output";
import cli from "./cli";
import Parser from "./models/parser";
import { withQCompatiblePromise, withQCompatiblePromises, wrapModelPromiseMethods } from "./api/qCompatiblePromise";

// Tools that use HonKit as a library may call the Q-style methods (`fail`, `fin`, `nodeify`, ...) on the promises that it returns.
// Keep them on the promises of the entry points and of the model methods, while HonKit moves to native promises inside.
// All of this is removed in the next major version.
wrapModelPromiseMethods({ FS: common.FS, Parser, Summary: common.Summary, Glossary: common.Glossary });

export default {
    initBook: withQCompatiblePromise(init),
    createNodeFS: fs,
    Output: withQCompatiblePromises(output),
    commands: cli.map((command) => ({ ...command, exec: withQCompatiblePromise(command.exec) })),
    ...common,
    Parse: withQCompatiblePromises(common.Parse)
};
