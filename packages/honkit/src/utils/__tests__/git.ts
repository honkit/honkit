import fs from "fs";
import { execFileSync } from "child_process";
import { createTmpDirWithRealPath } from "../../fs/tmpdir";
import path from "path";
import Git from "../git";

describe("Git", () => {
    describe("URL parsing", () => {
        test("should correctly validate git urls", () => {
            // HTTPS
            expect(Git.isUrl("git+https://github.com/Hello/world.git")).toBeTruthy();

            // SSH
            expect(
                Git.isUrl(
                    "git+git@github.com:GitbookIO/gitbook.git/directory/README.md#e1594cde2c32e4ff48f6c4eff3d3d461743d74e1"
                )
            ).toBeTruthy();

            // Non valid
            expect(Git.isUrl("https://github.com/Hello/world.git")).toBeFalsy();
            expect(Git.isUrl("README.md")).toBeFalsy();
        }, 60 * 1000);

        test("should parse HTTPS urls", () => {
            const parts = Git.parseUrl("git+https://gist.github.com/69ea4542e4c8967d2fa7.git/test.md");

            expect(parts.host).toBe("https://gist.github.com/69ea4542e4c8967d2fa7.git");
            expect(parts.ref).toBe(null);
            expect(parts.filepath).toBe("test.md");
        }, 60 * 1000);

        test("should parse HTTPS urls with a reference", () => {
            const parts = Git.parseUrl("git+https://gist.github.com/69ea4542e4c8967d2fa7.git/test.md#1.0.0");

            expect(parts.host).toBe("https://gist.github.com/69ea4542e4c8967d2fa7.git");
            expect(parts.ref).toBe("1.0.0");
            expect(parts.filepath).toBe("test.md");
        }, 60 * 1000);

        test("should parse SSH urls", () => {
            const parts = Git.parseUrl(
                "git+git@github.com:GitbookIO/gitbook.git/directory/README.md#e1594cde2c32e4ff48f6c4eff3d3d461743d74e1"
            );

            expect(parts.host).toBe("git@github.com:GitbookIO/gitbook.git");
            expect(parts.ref).toBe("e1594cde2c32e4ff48f6c4eff3d3d461743d74e1");
            expect(parts.filepath).toBe("directory/README.md");
        }, 60 * 1000);
    });

    describe("Cloning and resolving", () => {
        test("should clone an HTTPS url", () => {
            const git = new Git();
            return git.resolve("git+https://gist.github.com/69ea4542e4c8967d2fa7.git/test.md").then((filename) => {
                expect(path.extname(filename)).toBe(".md");
            });
        }, 60 * 1000);

        // git runs without a shell: the path of the repository and the reference are passed as they are
        describe("a local repository in a path with a space", () => {
            let root: string;
            let repoUrl: string;

            beforeAll(() => {
                root = createTmpDirWithRealPath("honkit-git-");
                const repoDir = path.join(root, "dir with space", "repo.git");
                fs.mkdirSync(repoDir, { recursive: true });
                const git = (...args: string[]) => execFileSync("git", args, { cwd: repoDir, stdio: "ignore" });
                git("init", "-q");
                git("config", "user.email", "test@example.com");
                git("config", "user.name", "test");
                fs.writeFileSync(path.join(repoDir, "README.md"), "v1");
                git("add", "README.md");
                git("commit", "-q", "-m", "v1");
                git("tag", "v1");
                fs.writeFileSync(path.join(repoDir, "README.md"), "v2");
                git("commit", "-q", "-am", "v2");
                repoUrl = `git+${repoDir.split(path.sep).join("/")}/README.md`;
            });

            afterAll(() => {
                fs.rmSync(root, { recursive: true, force: true });
            });

            test("should clone it and checkout the reference", async () => {
                const filename = await new Git().resolve(`${repoUrl}#v1`);
                expect(fs.readFileSync(filename, "utf8")).toBe("v1");
            }, 60 * 1000);

            test("should reject a file outside of the repository", async () => {
                // "root/outside.md" is next to "root/dir with space", two folders above the clone
                fs.writeFileSync(path.join(root, "outside.md"), "outside");
                const outsideUrl = repoUrl.replace(/README\.md$/, "../../../outside.md");
                await expect(new Git().resolve(outsideUrl)).rejects.toThrow(/outside\.md" not in "/);
            }, 60 * 1000);

            test("should reject a reference that looks like an option of git", async () => {
                await expect(new Git().resolve(`${repoUrl}#--orphan=x`)).rejects.toThrow(/Invalid git reference/);
            }, 60 * 1000);
        });
    });
});
