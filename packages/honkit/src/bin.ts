import assert from "assert";
import { Command } from "commander";
import Honkit from "./index";
const pkg = require("../package.json");

const FALSE_VALUES = ["", "false", "0", "no", "off"];
const TRUE_VALUES = ["true", "1", "yes", "on"];

/**
 * Rewrite the value of the options that are on by default into "--<name>" or "--no-<name>".
 *
 * - "--watch=false", "--watch false" and "--watch=" (the only way that worked before) become "--no-watch"
 * - "--watch=true" and "--watch true" become "--watch"
 * - "--watch ./book" stays as it is: a token that is not a boolean is not the value of the option,
 *   so the path of the book is not taken by the option
 *
 * @param argv command line arguments
 * @param names names of the options that are on by default
 */
export const normalizeBooleanOptions = (argv: string[], names: string[]): string[] => {
    const result: string[] = [];
    const toFlag = (name: string, value: string) =>
        FALSE_VALUES.includes(value.toLowerCase()) ? `--no-${name}` : `--${name}`;
    for (let index = 0; index < argv.length; index++) {
        const arg = argv[index];
        if (arg === "--") {
            return result.concat(argv.slice(index));
        }
        const name = names.find((name) => arg === `--${name}` || arg.startsWith(`--${name}=`));
        if (!name) {
            result.push(arg);
            continue;
        }
        if (arg.includes("=")) {
            result.push(toFlag(name, arg.slice(arg.indexOf("=") + 1)));
            continue;
        }
        const next = argv[index + 1];
        if (next !== undefined && [...FALSE_VALUES, ...TRUE_VALUES].includes(next.toLowerCase())) {
            result.push(toFlag(name, next));
            index++;
            continue;
        }
        result.push(arg);
    }
    return result;
};

export const run = (argv = process.argv): Promise<void> => {
    const program = new Command();
    return new Promise<void>((resolve, reject) => {
        program.version(pkg.version);
        const booleanOptionNames: string[] = [];
        Honkit.commands.forEach((spec) => {
            let subcommand = program.command(spec.name).description(spec.description);
            const options = spec.options || [];
            options.forEach((spec) => {
                if (spec.values) {
                    const template = `--${spec.name} <${spec.name}>`;
                    const description = `${spec.description} (${spec.values.map(JSON.stringify).join(", ")})`;
                    subcommand = subcommand.option(
                        template,
                        description,
                        (value, _dummyPrevious) => {
                            assert(spec.values.includes(value), `Invalid value ${value} for ${spec.name}`);
                            return value;
                        },
                        spec.defaults
                    );
                } else if (spec.defaults === true) {
                    // An option that is on by default. Its value is rewritten by normalizeBooleanOptions()
                    booleanOptionNames.push(spec.name);
                    subcommand = subcommand
                        .option(`--${spec.name}`, spec.description, true)
                        .option(`--no-${spec.name}`, `Turn off --${spec.name}`);
                } else {
                    subcommand = subcommand.option(
                        spec.valueName
                            ? `--${spec.name} <${spec.valueName}>`
                            : spec.defaults
                              ? `--${spec.name} <type>`
                              : `--${spec.name}`,
                        spec.description,
                        spec.defaults
                    );
                }
            });

            subcommand = subcommand.action((...joinedArgs) => {
                const args = joinedArgs.slice(0, -1);
                const kwargs = joinedArgs.slice(-1)[0];
                spec.exec(args, kwargs)
                    .then(() => {
                        resolve();
                    })
                    .catch((err) => {
                        reject(err);
                    });
            });
        });
        program.parse(normalizeBooleanOptions(argv, booleanOptionNames));
    });
};
