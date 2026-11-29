import childProcess from "child_process";
import { withResolvers } from "./async";

/**
 Execute a command

 @param {string} command
 @param {Object} options
 @return {Promise}
 */
function exec(
    command: string,
    options: {
        encoding?: "buffer";
        /** Called with each chunk of the output (stdout and stderr) of the command */
        onData?: (data: string | Buffer) => void;
    } & childProcess.ExecOptions = {}
) {
    const { onData, ...execOptions } = options;
    const d = withResolvers();

    const child = childProcess.exec(command, execOptions, (err, stdout, stderr) => {
        if (!err) {
            return d.resolve();
        }

        err.message = stdout.toString() + stderr.toString();
        d.reject(err);
    });

    child.stdout.on("data", (data) => {
        onData?.(data);
    });

    child.stderr.on("data", (data) => {
        onData?.(data);
    });

    return d.promise;
}

/**
 Transform an option object to a command line string

 @param {String|number} value
 @param {string}
 */
function escapeShellArg(value: string) {
    if (typeof value === "number") {
        return value;
    }

    value = String(value);
    value = value.replace(/"/g, '\\"');

    return `"${value}"`;
}

/**
 Transform a map of options into a command line arguments string

 @param {Object} options
 @return {string}
 */
function optionsToShellArgs(options) {
    const result = [];

    for (const key in options) {
        const value = options[key];

        if (value === null || value === undefined || value === false) {
            continue;
        }

        if (typeof value === "boolean") {
            result.push(key);
        } else {
            result.push(`${key}=${escapeShellArg(value)}`);
        }
    }

    return result.join(" ");
}

export default {
    exec: exec,
    optionsToShellArgs: optionsToShellArgs
};
