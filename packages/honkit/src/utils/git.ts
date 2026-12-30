import path from "path";
import crc from "crc";
import pathUtil from "./path";
import command from "./command";
import error from "./error";
import fs from "./fs";

const GIT_PREFIX = "git+";

function Git() {
    this.tmpDir = undefined;
    this.cloned = {};
}

// Return an unique ID for a combinaison host/ref
Git.prototype.repoID = function (host, ref) {
    return crc.crc32(`${host}#${ref || ""}`).toString(16);
};

// Allocate a temporary folder for cloning repos in it
Git.prototype.allocateDir = function () {
    const that = this;

    if (this.tmpDir) return Promise.resolve();

    return fs.tmpDir().then((dir) => {
        that.tmpDir = dir;
    });
};

// Clone a git repository if non existant
Git.prototype.clone = function (host, ref) {
    const that = this;

    return (
        this.allocateDir()

            // Return or clone the git repo
            .then(() => {
                // Unique ID for repo/ref combinaison
                const repoId = that.repoID(host, ref);

                // Absolute path to the folder
                const repoPath = path.join(that.tmpDir, repoId);

                if (that.cloned[repoId]) return repoPath;

                // Clone repo
                return (
                    command
                        // "--": a host that starts with "-" is not an option of git
                        .execFile("git", ["clone", "--", host, repoPath])

                        // Checkout reference if specified
                        .then(() => {
                            that.cloned[repoId] = true;

                            if (!ref) return;
                            if (ref.startsWith("-")) {
                                throw new Error(`Invalid git reference "${ref}" for "${host}"`);
                            }
                            return command.execFile("git", ["checkout", ref], { cwd: repoPath });
                        })
                        .then(() => repoPath)
                );
            })
    );
};

// Get file from a git repo
Git.prototype.resolve = function (giturl) {
    // Path to a file in a git repo?
    if (!Git.isUrl(giturl)) {
        if (this.resolveRoot(giturl)) return Promise.resolve(giturl);

        return Promise.resolve(null);
    }
    if (typeof giturl === "string") giturl = Git.parseUrl(giturl);

    if (!giturl) return Promise.resolve(null);

    // Clone or get from cache
    return this.clone(giturl.host, giturl.ref).then((repo) => {
        // The file is in the cloned repository: "repo.git/../../file" must not read a file of the machine.
        // An include between files of the repository has the same limit (see ConrefsLoader.resolve)
        // path.resolve() keeps the name as written: resolveInRoot() would read "\\note.md" as "note.md"
        const filepath = path.resolve(repo, giturl.filepath);
        if (!pathUtil.isInRoot(repo, filepath)) {
            throw error.FileOutOfScopeError({ filename: filepath, root: repo });
        }
        return filepath;
    });
};

// Return root of git repo from a filepath
Git.prototype.resolveRoot = function (filepath) {
    // No git repo cloned, or file is not in a git repository
    if (!this.tmpDir || !pathUtil.isInRoot(this.tmpDir, filepath)) return null;

    // Extract first directory (is the repo id)
    const relativeToGit = path.relative(this.tmpDir, filepath);
    const repoId = relativeToGit.split(path.sep)[0];
    if (!repoId) {
        return;
    }

    // Return an absolute file
    return path.resolve(this.tmpDir, repoId);
};

// Check if an url is a git dependency url
Git.isUrl = function (giturl) {
    return giturl.indexOf(GIT_PREFIX) === 0;
};

// Parse and extract information (git+https://... and git+git@host:path/repo.git/... — no URI.js)
Git.parseUrl = function (giturl) {
    if (!Git.isUrl(giturl)) return null;
    giturl = giturl.slice(GIT_PREFIX.length);

    let ref: string | null = null;
    const hashIdx = giturl.indexOf("#");
    if (hashIdx >= 0) {
        ref = giturl.slice(hashIdx + 1) || null;
        giturl = giturl.slice(0, hashIdx);
    }

    // Match a real repository ".git" suffix (not e.g. "gist.github.com" where ".git" appears inside the hostname)
    const gitSuffix = /\.git(\/|$)/;
    const m = gitSuffix.exec(giturl);
    if (!m) {
        return null;
    }

    const host = giturl.slice(0, m.index + 4);
    let filepath = giturl.slice(m.index + 4);
    if (filepath.startsWith("/")) {
        filepath = filepath.slice(1);
    }

    return {
        host,
        ref,
        filepath
    };
};

export default Git;
