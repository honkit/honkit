import Immutable from "immutable";
import { fromJS, mergeDeep } from "../immutableCompat";
import mergeDefaults from "../mergeDefaults";
import parsePageFromString from "../../parse/parsePageFromString";
import Page from "../../models/page";
import Config from "../../models/config";

describe("immutableCompat", () => {
    describe("fromJS", () => {
        test("when a plain object has a numeric length, it is converted to a Map, not a List", () => {
            const value = fromJS({ length: 0 });
            expect(Immutable.Map.isMap(value)).toBe(true);
            expect(value.toJS()).toEqual({ length: 0 });
        });

        test("when the value has nested arrays and objects, they are converted to Lists and Maps", () => {
            const value = fromJS({ a: [1, { b: 2 }], c: { length: 1 } });
            expect(Immutable.List.isList(value.get("a"))).toBe(true);
            expect(Immutable.Map.isMap(value.getIn(["a", 1]))).toBe(true);
            expect(Immutable.Map.isMap(value.get("c"))).toBe(true);
            expect(value.toJS()).toEqual({ a: [1, { b: 2 }], c: { length: 1 } });
        });

        test("when the value is not a plain object or an array, it is returned as is", () => {
            const date = new Date(0);
            const map = Immutable.Map({ a: 1 });
            const nativeSet = new Set([1]);
            expect(fromJS(date)).toBe(date);
            expect(fromJS(map)).toBe(map);
            expect(fromJS(nativeSet)).toBe(nativeSet);
            expect(fromJS("text")).toBe("text");
        });
    });

    describe("mergeDeep", () => {
        test("when both values have a List, the Lists are merged by index", () => {
            const target = fromJS({ labels: ["Welcome", "Next"] });
            const source = fromJS({ labels: ["Bonjour"] });
            expect(mergeDeep(target, source).toJS()).toEqual({ labels: ["Bonjour", "Next"] });
        });

        test("when the source List is longer, the extra items are added", () => {
            const target = fromJS({ labels: [{ a: 1 }] });
            const source = fromJS({ labels: [{ b: 2 }, { c: 3 }] });
            expect(mergeDeep(target, source).toJS()).toEqual({ labels: [{ a: 1, b: 2 }, { c: 3 }] });
        });

        test("when one side is not a collection, the source value wins", () => {
            expect(mergeDeep(fromJS({ a: { b: 1 } }), fromJS({ a: "x" })).toJS()).toEqual({ a: "x" });
            expect(mergeDeep(fromJS({ a: "x" }), fromJS({ a: [1] })).toJS()).toEqual({ a: [1] });
        });
    });

    describe("callers", () => {
        test("when front matter has only `length`, the page attributes stay a Map", () => {
            const page = parsePageFromString(Page.createForFile(undefined), "---\nlength: 0\n---\n\nHello");
            expect(Immutable.Map.isMap(page.getAttributes())).toBe(true);
            expect(page.getAttributes().toJS()).toEqual({ length: 0 });
        });

        test("when a language book overrides an array in the config, the array is replaced by index", () => {
            const config = Config.createWithValues({ variables: { labels: ["Welcome"] } });
            const merged = config.mergeValues({ variables: { labels: ["Bonjour"] } });
            expect(merged.getValue(["variables", "labels"]).toJS()).toEqual(["Bonjour"]);
        });

        test("when plugin defaults have an array, the user's array items replace the default items", () => {
            expect(mergeDefaults({ list: ["user"] }, { list: ["default", "second"] })).toEqual({
                list: ["user", "second"]
            });
        });
    });
});
