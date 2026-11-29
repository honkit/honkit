import childProcess from "child_process";

export type ExecFileOptions = {
    /** The working directory of the command */
    cwd?: string;
    /** Called with each chunk of the output (stdout and stderr) of the command */
    onData?: (data: string | Buffer) => void;
};

/**
 Run a command without a shell.

 The arguments are passed to the command as they are, so a path with a space or a quote stays one argument,
 and no value is interpreted by a shell.
 When the command fails, the error has the output of the command as its message.
 When the command is not installed, the error has `code: "ENOENT"`.

 @param {string} file the command
 @param {string[]} args the arguments
 @param {ExecFileOptions} options
 @return {Promise<void>}
 */
function execFile(file: string, args: string[], options: ExecFileOptions = {}): Promise<void> {
    const { onData, ...execOptions } = options;
    return new Promise<void>((resolve, reject) => {
        const child = childProcess.execFile(file, args, execOptions, (err, stdout, stderr) => {
            if (!err) {
                resolve();
                return;
            }
            // The message of a missing command ("spawn ebook-convert ENOENT") is kept, because the output is empty
            const output = String(stdout) + String(stderr);
            if (output) {
                err.message = output;
            }
            reject(err);
        });

        child.stdout?.on("data", (data) => {
            onData?.(data);
        });

        child.stderr?.on("data", (data) => {
            onData?.(data);
        });
    });
}

/**
 Transform a map of options into command line arguments, such as `["--title=My book", "--no-default-epub-cover"]`.
 An option whose value is `true` has no value, and an option whose value is null, undefined or false is left out.

 @param {Object} options
 @return {string[]}
 */
function optionsToArgs(options: Record<string, unknown>): string[] {
    const result: string[] = [];

    for (const key in options) {
        const value = options[key];

        if (value === null || value === undefined || value === false) {
            continue;
        }

        if (typeof value === "boolean") {
            result.push(key);
        } else {
            result.push(`${key}=${value}`);
        }
    }

    return result;
}

export default {
    execFile: execFile,
    optionsToArgs: optionsToArgs
};
