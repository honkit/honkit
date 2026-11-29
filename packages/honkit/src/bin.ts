import assert from "assert";
import { Command } from "commander";
import Honkit from "./index";
const pkg = require("../package.json");

/**
 * Read the value of an option that is on by default.
 * An empty value was the only way to turn off such an option, so it stays false.
 */
const parseBooleanOption = (value: string): boolean => {
    return !["", "false", "0", "no", "off"].includes(value.toLowerCase());
};

export const run = (argv = process.argv): Promise<void> => {
    const program = new Command();
    return new Promise<void>((resolve, reject) => {
        program.version(pkg.version);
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
                    // An option that is on by default.
                    // It is turned off by "--no-<name>", "--<name>=false", or an empty value "--<name>=".
                    subcommand = subcommand
                        .option(`--${spec.name} [boolean]`, spec.description, parseBooleanOption, true)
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
        program.parse(argv);
    });
};
