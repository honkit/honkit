import common from "./common";
import init from "./init";
import fs from "./fs/node";
import output from "./output";
import cli from "./cli";
import { withQCompatiblePromise, withQCompatiblePromises } from "./api/qCompatiblePromise";

// Tools that use HonKit as a library may call the Q-style methods (`fail`, `fin`, ...) on the promises that it returns.
// Keep them on the promises of the entry points, while HonKit moves to native promises inside.
export default {
    initBook: withQCompatiblePromise(init),
    createNodeFS: fs,
    Output: withQCompatiblePromises(output),
    commands: cli.map((command) => ({ ...command, exec: withQCompatiblePromise(command.exec) })),
    ...common,
    Parse: withQCompatiblePromises(common.Parse)
};
