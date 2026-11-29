import buildEbook from "./buildEbook";
import build from "./build";
import serve from "./serve";
import parse from "./parse";
import init from "./init";
import migrate from "./migrate";
export default [build, serve, parse, init, migrate, buildEbook("pdf"), buildEbook("epub"), buildEbook("mobi")];
