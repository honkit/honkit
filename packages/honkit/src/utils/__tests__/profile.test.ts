import {
    disableProfile,
    enableProfile,
    formatProfileReport,
    getProfileReport,
    profileAsync,
    profileFunction,
    profilePageStep,
    profileSync,
    recordProfile,
    type ProfileReport
} from "../profile";

describe("profile", () => {
    afterEach(() => {
        disableProfile();
    });

    it("when disabled, returns the original function and records nothing", () => {
        const fn = () => 1;
        expect(profileFunction("helper", "fn", fn)).toBe(fn);
        expect(profileSync("phase", "sync", () => 2)).toBe(2);
        enableProfile();
        disableProfile();
        recordProfile("phase", "ignored", 10);
        expect(getProfileReport().phases).toEqual([]);
    });

    it("when enabled, aggregates count, total, min and max per name", () => {
        enableProfile();
        recordProfile("hook", "plugin page", 3);
        recordProfile("hook", "plugin page", 1);
        recordProfile("hook", "other page", 10);
        const report = getProfileReport();
        expect(report.hooks).toEqual([
            { name: "other page", count: 1, totalMs: 10, minMs: 10, maxMs: 10 },
            { name: "plugin page", count: 2, totalMs: 4, minMs: 1, maxMs: 3 }
        ]);
    });

    it("when a measured promise settles, records it and keeps the result or the error", async () => {
        enableProfile();
        await expect(profileAsync("phase", "ok", () => Promise.resolve("value"))).resolves.toBe("value");
        await expect(profileAsync("phase", "ng", () => Promise.reject(new Error("fail")))).rejects.toThrow("fail");
        expect(() =>
            profileSync("phase", "throw", () => {
                throw new Error("sync");
            })
        ).toThrow("sync");
        expect(getProfileReport().phases.map((entry) => [entry.name, entry.count])).toEqual([
            ["ok", 1],
            ["ng", 1],
            ["throw", 1]
        ]);
    });

    it("when a page step is measured, adds it to both the step and the page", async () => {
        enableProfile();
        profilePageStep("a.md", "layout", () => "html");
        await profilePageStep("a.md", "write", () => Promise.resolve());
        profilePageStep("b.md", "layout", () => "html");
        const report = getProfileReport();
        expect(report.pageCount).toBe(2);
        expect(report.pages.find((entry) => entry.name === "a.md")?.count).toBe(2);
        expect(report.render.map((entry) => [entry.name, entry.count]).sort()).toEqual([
            ["layout", 2],
            ["write", 1]
        ]);
    });

    it("formats the report as tables, keeping the phase order and limiting other tables", () => {
        const entry = (name: string, totalMs: number, count = 1) => ({
            name,
            count,
            totalMs,
            minMs: totalMs / count,
            maxMs: totalMs / count
        });
        const report: ProfileReport = {
            version: 1,
            honkitVersion: "0.0.0",
            nodeVersion: "v24.0.0",
            totalMs: 1100,
            startupMs: 100,
            cpu: { userMs: 900, systemMs: 50 },
            maxRssMB: 120,
            pageCount: 3,
            phases: [entry("parse.book", 100), entry("output.generatePages", 800)],
            hooks: [],
            render: [entry("layout", 500, 3)],
            helpers: [entry("getPageByPath", 30, 9)],
            pages: [entry("a.md", 300), entry("b.md", 200), entry("c.md", 100)]
        };
        expect(formatProfileReport(report, { top: 2 })).toMatchInlineSnapshot(`
"honkit profile: 1100.00ms total, 100.00ms startup, 3 pages, cpu user 900.00ms / system 50.00ms, max RSS 120.0MB

Time(ms)     %  Count  Phase
--------  ----  -----  --------------------
  100.00  10.0      1  parse.book
  800.00  80.0      1  output.generatePages

Time(ms)     %  Count  Render
--------  ----  -----  ------
  500.00  50.0      3  layout

Time(ms)  Count  Max(ms)  Helper
--------  -----  -------  -------------
   30.00      9     3.33  getPageByPath

Time(ms)  Count  Max(ms)  Page (top 2 of 3)
--------  -----  -------  -----------------
  300.00      1   300.00  a.md
  200.00      1   200.00  b.md"
`);
    });
});
