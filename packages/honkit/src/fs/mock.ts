import path from "path";

import { Buffer } from "buffer";
import FS from "../models/fs";
import error from "../utils/error";
import { fromJS } from "../utils/immutableCompat";

/**
 Create a fake filesystem for unit testing HonKit.

 @param {Map<String:String|Map>}
 */

function createMockFS(files) {
    files = fromJS(files);
    const mtime = new Date();

    function getFile(filePath) {
        const parts = path.normalize(filePath).split(path.sep);
        return parts.reduce((list, part, i) => {
            if (!list) return null;

            let file;

            if (!part || part === ".") file = list;
            else file = list.get(part);

            if (!file) return null;

            if (typeof file === "string") {
                if (i === parts.length - 1) return file;
                else return null;
            }

            return file;
        }, files);
    }

    function fsExists(filePath) {
        return Boolean(getFile(filePath) !== null);
    }

    function fsReadFile(filePath) {
        const file = getFile(filePath);
        if (typeof file !== "string") {
            throw error.FileNotFoundError({
                filename: filePath
            });
        }

        return Buffer.from(file, "utf8");
    }

    function fsStatFile(filePath) {
        const file = getFile(filePath);
        if (!file) {
            throw error.FileNotFoundError({
                filename: filePath
            });
        }

        return {
            mtime: mtime,
            isFile: () => typeof file === "string",
            isDirectory: () => typeof file !== "string"
        };
    }

    function fsReadDir(filePath) {
        const dir = getFile(filePath);
        if (!dir || typeof dir === "string") {
            throw error.FileNotFoundError({
                filename: filePath
            });
        }

        return dir
            .map((content, name) => {
                if (typeof content !== "string") {
                    name = `${name}/`;
                }

                return name;
            })
            .valueSeq();
    }

    return FS.create({
        root: "",
        fsExists: fsExists,
        fsReadFile: fsReadFile,
        fsStatFile: fsStatFile,
        fsReadDir: fsReadDir
    });
}

export default createMockFS;
