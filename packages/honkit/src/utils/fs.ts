import fs from "fs";
import path from "path";
import os from "os";
import crypto from "crypto";
import Promise from "./promise";
import { pipeline } from "stream/promises";
import http from "http";
import https from "https";

// Write a stream to a file
function writeStream(filename, st) {
    const d = Promise.defer();

    const wstream = fs.createWriteStream(filename);
    const cleanup = function () {
        wstream.destroy();
        wstream.removeAllListeners();
    };

    wstream.on("finish", () => {
        cleanup();
        d.resolve();
    });
    wstream.on("error", (err) => {
        cleanup();
        d.reject(err);
    });

    st.on("error", (err) => {
        cleanup();
        d.reject(err);
    });

    st.pipe(wstream);

    return d.promise;
}

// Return a promise resolved with a boolean
function fileExists(filename) {
    const d = Promise.defer();

    fs.stat(filename, (error) => {
        if (error) {
            d.resolve(false);
        } else {
            d.resolve(true);
        }
    });

    return d.promise;
}

function getTmpDir() {
    try {
        return fs.realpathSync.native(os.tmpdir());
    } catch {
        return os.tmpdir();
    }
}

// Generate temporary file
function genTmpFile() {
    return Promise(
        (async () => {
            const tmpDir = getTmpDir();
            for (let i = 0; i < 10; i++) {
                const name = `honkit-${process.pid}-${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;
                const filePath = path.join(tmpDir, name);
                let handle: fs.promises.FileHandle | undefined;

                try {
                    handle = await fs.promises.open(
                        filePath,
                        fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_RDWR,
                        0o600
                    );
                    return filePath;
                } catch (error) {
                    if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
                        throw error;
                    }
                } finally {
                    await handle?.close();
                }
            }

            throw new Error("Could not create a unique temporary file");
        })()
    );
}

/**
 * Generate temporary dir
 * @deprecated use tmpdir.ts
 */
function genTmpDir() {
    return Promise(fs.promises.mkdtemp(path.join(getTmpDir(), "honkit-")));
}

// https://stackoverflow.com/questions/11944932/how-to-download-a-file-with-node-js-without-using-third-party-libraries
const downloadStream = (url: string, dest: string, cb: (error: Error | null) => void) => {
    const protocol = url.startsWith("https") ? https : http;
    // Some image hosts reject requests without User-Agent
    const request = protocol.get(url, { headers: { "User-Agent": "HonKit" } }, (response) => {
        const statusCode = response.statusCode ?? 0;
        // Do not write error pages (404, 403, ...) or redirect bodies as the downloaded file.
        // Redirects are not followed on purpose: a public host could redirect to a private network service.
        if (statusCode < 200 || statusCode >= 300) {
            response.resume();
            return cb(new Error(`Response status was ${statusCode}: ${url}`));
        }
        const file = fs.createWriteStream(dest);
        // close() is async, call cb after close completes
        file.on("finish", () => file.close(() => cb(null)));
        file.on("error", (err) => {
            fs.unlink(dest, () => cb(err)); // delete the (partial) file and then return the error
        });
        response.pipe(file);
    });
    request.on("error", (err) => {
        fs.unlink(dest, () => cb(err)); // delete the (partial) file if any and then return the error
    });
};

// Download an image
async function download(uri: string, destFilePath: string) {
    // create dest dir if not exists
    const destDir = path.dirname(destFilePath);
    await fs.promises.mkdir(destDir, { recursive: true });
    const d = Promise.defer();
    downloadStream(uri, destFilePath, (err) => {
        if (err) {
            d.reject(err);
        } else {
            d.resolve();
        }
    });
    return d.promise;
}

// Create a directory and its parents if needed
function mkdirp(dir: string) {
    return Promise(fs.promises.mkdir(dir, { recursive: true }));
}

// Write the bytes of src into dest with streams, as the previous "cp" and "cpr" did.
// fs.copyFile() is not used: on Unix it also changes the mode of an existing dest file,
// which fails (after truncating it) when the user can write the file but does not own it.
// mode is used only when dest is created.
function streamCopy(src: string, dest: string, mode?: number) {
    return pipeline(fs.createReadStream(src), fs.createWriteStream(dest, mode === undefined ? {} : { mode }));
}

// Copy a file, overwriting the destination if it exists
function copyFile(src: string, dest: string) {
    return Promise(streamCopy(src, dest));
}

// How many files copyDir copies at the same time.
// Each copy holds up to two file descriptors, so the limit keeps copyDir far from EMFILE.
const COPY_DIR_CONCURRENCY = 16;

// Copy one file of a directory copy.
// A new file is copied with fs.copyFile (fast, and the OS can clone it), and COPYFILE_EXCL makes it fail
// instead of touching a file that already exists. An existing file is overwritten with streamCopy,
// which keeps its mode (see streamCopy).
async function copyDirFile(from: string, to: string, mode: number): globalThis.Promise<void> {
    try {
        await fs.promises.copyFile(from, to, fs.constants.COPYFILE_EXCL);
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
            throw error;
        }
        await streamCopy(from, to, mode);
    }
}

// Create the folders of src in dest, and list the files to copy.
// Symbolic links are followed, and links to missing targets are skipped, as the previous "cpr" did.
async function listCopyDirFiles(
    src: string,
    dest: string,
    files: { from: string; to: string; mode: number }[]
): globalThis.Promise<void> {
    await fs.promises.mkdir(dest, { recursive: true });
    const entries = await fs.promises.readdir(src);
    // stat() does not keep a file descriptor open, so the entries of a folder are checked in parallel
    const stats = await globalThis.Promise.all(
        entries.map((entry) =>
            fs.promises.stat(path.join(src, entry)).catch((error: NodeJS.ErrnoException) => {
                if (error.code === "ENOENT") {
                    // dangling symbolic link
                    return undefined;
                }
                throw error;
            })
        )
    );
    for (let i = 0; i < entries.length; i++) {
        const stat = stats[i];
        const from = path.join(src, entries[i]);
        const to = path.join(dest, entries[i]);
        if (stat?.isDirectory()) {
            await listCopyDirFiles(from, to, files);
        } else if (stat?.isFile()) {
            files.push({ from, to, mode: stat.mode });
        }
    }
}

// Copy a directory recursively, overwriting existing files.
// fs.promises.cp() is not used because it fails with EEXIST when two copies write into the same folder
// at the same time (plugins copy their assets into "_book/gitbook" in parallel, and serve can overlap builds).
// Files are copied by COPY_DIR_CONCURRENCY workers: copying every file at once can run out of file
// descriptors (EMFILE) for plugins with many assets, and one at a time is slow for many small files.
async function copyDirRecursive(src: string, dest: string): globalThis.Promise<void> {
    const files: { from: string; to: string; mode: number }[] = [];
    await listCopyDirFiles(src, dest, files);
    let next = 0;
    const worker = async () => {
        while (next < files.length) {
            const file = files[next++];
            await copyDirFile(file.from, file.to, file.mode);
        }
    };
    await globalThis.Promise.all(Array.from({ length: Math.min(COPY_DIR_CONCURRENCY, files.length) }, worker));
}

// The third argument is accepted for compatibility with the "cpr" options and ignored.
function copyDir(src: string, dest: string, _options?: unknown) {
    return Promise(copyDirRecursive(src, dest));
}

// Find a filename available in a folder
function uniqueFilename(base, filename) {
    const ext = path.extname(filename);
    filename = path.resolve(base, filename);
    filename = path.join(path.dirname(filename), path.basename(filename, ext));

    let _filename = filename + ext;

    let i = 0;
    while (fs.existsSync(filename)) {
        _filename = `${filename}_${i}${ext}`;
        i = i + 1;
    }

    return Promise(path.relative(base, _filename));
}

// Create all required folder to create a file
function ensureFile(filename) {
    const base = path.dirname(filename);

    return mkdirp(base);
}

// Remove a folder
function rmDir(base) {
    return Promise.nfcall(fs.rm, base, {
        recursive: true
    });
}

/**
 Assert a file, if it doesn't exist, call "generator"

 @param {string} filePath
 @param {Function} generator
 @return {Promise}
 */
function assertFile(filePath, generator) {
    return fileExists(filePath).then((exists) => {
        if (exists) return;

        return generator();
    });
}

/**
 Pick a file, returns the absolute path if exists, undefined otherwise

 @param {string} rootFolder
 @param {string} fileName
 @return {string}
 */
function pickFile(rootFolder, fileName) {
    const result = path.join(rootFolder, fileName);
    if (fs.existsSync(result)) {
        return result;
    }

    return undefined;
}

/**
 Ensure that a directory exists and is empty

 @param {string} folder
 @return {Promise}
 */
function ensureFolder(rootFolder) {
    return rmDir(rootFolder)
        .fail(() => {
            return Promise();
        })
        .then(() => {
            return mkdirp(rootFolder);
        });
}

export default {
    exists: fileExists,
    existsSync: fs.existsSync,
    mkdirp: mkdirp,

    readFile: Promise.nfbind(fs.readFile),
    writeFile: (filePath, content) => {
        const d = Promise.defer();
        fs.writeFile(filePath, content, (error) => {
            if (error) {
                d.reject(error);
            } else {
                d.resolve();
            }
        });
        return d.promise;
    },
    assertFile: assertFile,
    pickFile: pickFile,

    stat: Promise.nfbind(fs.lstat),
    statSync: fs.lstatSync,

    readdir: Promise.nfbind(fs.readdir),
    writeStream: writeStream,
    readStream: fs.createReadStream,

    copy: copyFile,

    copyDir: copyDir,
    tmpFile: genTmpFile,
    /**
     * @deprecated use tmpdir.ts
     */
    tmpDir: genTmpDir,
    download: download,
    uniqueFilename: uniqueFilename,
    ensureFile: ensureFile,
    ensureFolder: ensureFolder,
    rmDir: rmDir
};
