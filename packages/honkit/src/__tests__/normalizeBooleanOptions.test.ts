import { normalizeBooleanOptions } from "../bin";

describe("normalizeBooleanOptions", () => {
    const normalize = (args: string[]) => normalizeBooleanOptions(["serve", ...args], ["watch", "live"]).slice(1);

    it.each([
        // a value that means false
        [["--watch=false"], ["--no-watch"]],
        [["--watch=FALSE"], ["--no-watch"]],
        [["--watch=0"], ["--no-watch"]],
        [["--watch=no"], ["--no-watch"]],
        [["--watch=off"], ["--no-watch"]],
        // an empty value was the only way to turn off the option
        [["--watch="], ["--no-watch"]],
        [["--watch", ""], ["--no-watch"]],
        [["--watch", "false"], ["--no-watch"]],
        // a value that means true
        [["--watch=true"], ["--watch"]],
        [["--watch", "true"], ["--watch"]],
        [["--live=1"], ["--live"]],
        // a value that is not a boolean was read as true
        [["--watch=something"], ["--watch"]],
        // a path after the option is not the value of the option
        [["--watch", "./book", "./output"], ["--watch", "./book", "./output"]],
        [["--live", "./book"], ["--live", "./book"]],
        [["--watch"], ["--watch"]],
        // the other options are not changed
        [["--no-watch", "--port=4000", "--log", "false"], ["--no-watch", "--port=4000", "--log", "false"]],
        [["--watchful=false"], ["--watchful=false"]],
        [["./book", "--live=false", "--watch=false"], ["./book", "--no-live", "--no-watch"]],
        // the arguments after "--" are not options
        [["--", "--watch=false"], ["--", "--watch=false"]]
    ])("%j is rewritten to %j", (args, expected) => {
        expect(normalize(args)).toEqual(expected);
    });
});
