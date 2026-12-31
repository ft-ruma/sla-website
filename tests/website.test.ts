import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ABOUT_STATEMENTS, COMPETITIONS, NEWS, PAGES, RANKINGS, RECORDS } from "@/content";
import { eventCode, parseRecordRows, recordDate, recordMark, relayTeam } from "@/lib/records";
import { en } from "@/lib/dict/en";
import { si } from "@/lib/dict/si";
import { ta } from "@/lib/dict/ta";
import { EVENT_SPECS, rankedBySpec } from "@/lib/event-specs";
import { formatMark, getEvent } from "@/lib/events";
import { formatDateRange } from "@/lib/i18n";
import { LANGS } from "@/lib/langs";
import { maskEmail } from "@/lib/mask";
import { parseMarkInput, parseRows, rowsToText } from "@/lib/mark-input";
import { bestPerYear, eventSeries, fieldGap, improvement, markValue, standing, topPercent } from "@/lib/marks";
import { isValidSlaaId, normalizeSlaaId } from "@/lib/slaa-id";

describe("rankings per weight and height", () => {
  it("the database separates the same events as the website", () => {
    const sql = readFileSync("db/member_dashboard.sql", "utf8");
    const list = /p_event IN \(([^)]*)\)/.exec(sql)![1].split(",").map((c) => c.trim().replaceAll("'", ""));
    expect(list.sort()).toEqual(Object.keys(EVENT_SPECS).filter(rankedBySpec).sort());
    expect(rankedBySpec("TJ")).toBe(false);
    expect(rankedBySpec("100m")).toBe(false);
  });
});

describe("progress in each event", () => {
  const event = (code: string, pb: string | null, pb_year: number | null, spec: string | null = null) =>
    ({ code, priority: 1, pb, pb_year, competition: "Registered meet", verified: false, place: null, field: null, spec });
  const mark = (id: number, code: string, m: string, year: number, at: string, o: object = {}) =>
    ({ id, event: code, mark: m, year, competition: null, status: "approved" as const, note: null, at, spec: null, ...o });

  it("keeps two results of the same year, in the order they were sent", () => {
    const [s] = eventSeries([event("LJ", "6.51", 2026)], [
      mark(2, "LJ", "6.51", 2026, "2026-12-20"), mark(9, "LJ", "6.46", 2026, "2026-12-20", { status: "previous" }),
      mark(3, "LJ", "6.10", 2024, "2026-12-21"), mark(4, "LJ", "7.00", 2026, "2026-12-21", { status: "rejected" }),
    ]);
    expect(s.points.map((p) => [p.year, p.mark, p.pb])).toEqual([[2024, "6.10", false], [2026, "6.46", false], [2026, "6.51", true]]);
  });

  it("adds the registered personal best, and leaves out events without a result", () => {
    const all = eventSeries([event("TJ", "13.43", 2026), event("100m", null, null), event("HJ", "1.90", null)], []);
    expect(all.map((s) => [s.code, s.points[0].status, s.points[0].year])).toEqual([["TJ", "registered", 2026], ["HJ", "registered", 0]]);
  });

  it("never draws two weights on one line", () => {
    const all = eventSeries([event("DT", "31.00", 2026, "1.5kg")], [
      mark(1, "DT", "35.00", 2024, "2024-01-01", { spec: "1kg" }), mark(2, "DT", "27.00", 2025, "2025-01-01", { spec: "1.5kg" }),
    ]);
    expect(all.map((s) => [s.spec, s.points.map((p) => p.mark)])).toEqual([["1.5kg", ["27.00", "31.00"]], ["1kg", ["35.00"]]]);
  });
});

describe("SLA ID", () => {
  it("matches the plan's test vectors", () => {
    expect(isValidSlaaId("SLA26-000452-8")).toBe(true);
    expect(isValidSlaaId("SLA26-000452-3")).toBe(false);
    expect(isValidSlaaId("SLA26-000001-3")).toBe(true);
    expect(isValidSlaaId("SLA27-000001-1")).toBe(true);
    // Legacy SL… still accepted and normalised to SLA…
    expect(isValidSlaaId("SL27-000001-1")).toBe(true);
    expect(normalizeSlaaId("SL26-000452-8")).toBe("SLA26-000452-8");
  });

  it("accepts the ID typed without dashes or in lowercase", () => {
    expect(normalizeSlaaId("sla26 000452 8")).toBe("SLA26-000452-8");
    expect(isValidSlaaId("sla260004528")).toBe(true);
  });
});

describe("marks", () => {
  it("formats times, distances and points", () => {
    expect(formatMark("100m", 10280)).toBe("10.28");
    expect(formatMark("800m", 125400)).toBe("2:05.40");
    expect(formatMark("MAR", 8054000)).toBe("2:14:14");
    expect(formatMark("LJ", 7680)).toBe("7.68");
    expect(formatMark("DEC", 7012)).toBe("7,012");
  });
});

describe("dates", () => {
  it("shortens ranges inside one month", () => {
    expect(formatDateRange("en", "2026-10-23", "2026-10-25")).toBe("23–25 October 2026");
    expect(formatDateRange("en", "2026-10-23", "2026-10-23")).toBe("23 October 2026");
  });
});

describe("translations", () => {
  it("has every interface text in Sinhala and Tamil", () => {
    for (const dict of [si, ta]) {
      expect(Object.keys(dict).sort()).toEqual(Object.keys(en).sort());
      for (const [k, v] of Object.entries(dict)) {
        expect(v.trim(), k).not.toBe("");
        // a company name stays the same in every language
        if (k !== "footerAscendIt" && /[a-z]{4,}/.test(en[k as keyof typeof en])) {
          expect(v, `${k} looks untranslated`).not.toBe(en[k as keyof typeof en]);
        }
      }
    }
  });

  it("has all content in three languages", () => {
    const texts = [
      ...NEWS.flatMap((n) => [n.title, n.summary]),
      ...COMPETITIONS.map((c) => c.name),
      ...ABOUT_STATEMENTS.flatMap((s) => [s.heading, s.body]),
      ...Object.values(PAGES).flatMap((p) => [p.title, p.intro, ...p.sections.flatMap((s) => [s.heading, s.body])]),
    ];
    for (const text of texts) for (const l of LANGS) expect(text[l]?.trim(), text.en).toBeTruthy();
    for (const n of NEWS) {
      expect(n.body.si.length).toBe(n.body.en.length);
      expect(n.body.ta.length).toBe(n.body.en.length);
    }
  });
});

describe("content", () => {
  it("uses only known events", () => {
    const codes = [
      ...RANKINGS.map((r) => r.event),
      ...RECORDS.map((r) => r.event),
      ...COMPETITIONS.flatMap((c) => c.results?.map((r) => r.event) ?? []),
    ];
    for (const code of codes) expect(() => getEvent(code)).not.toThrow();
  });

  it("has unique addresses", () => {
    expect(new Set(NEWS.map((n) => n.slug)).size).toBe(NEWS.length);
    expect(new Set(COMPETITIONS.map((c) => c.id)).size).toBe(COMPETITIONS.length);
  });
});

describe("masked email", () => {
  it("shows the start, the end and the domain, and hides the length", () => {
    expect(maskEmail("rumeth.thathsilu23@gmail.com")).toBe("ru******23@gmail.com");
    expect(maskEmail("ruma23@gmail.com")).toBe("ru******23@gmail.com");
    expect(maskEmail("abc@sla.lk")).toBe("a******c@sla.lk");
    expect(maskEmail("ab@sla.lk")).toBe("a******@sla.lk");
    expect(maskEmail("a@sla.lk")).toBe("a******@sla.lk");
  });
});

describe("marks for charts", () => {
  it("turns times, distances and points into numbers", () => {
    expect(markValue("10.85")).toBeCloseTo(10.85);
    expect(markValue("1:52.30")).toBeCloseTo(112.3);
    expect(markValue("2.15.30")).toBeCloseTo(135.3);
    expect(markValue("7200")).toBe(7200);
    expect(markValue("fast")).toBeNull();
  });

  it("keeps the best mark of each year, oldest first", () => {
    const marks = [{ year: 2024, mark: "10.90" }, { year: 2024, mark: "10.80" }, { year: 2023, mark: "11.05" }, { year: null, mark: "9.0" }];
    expect(bestPerYear("100m", marks).map((p) => p.mark)).toEqual(["11.05", "10.80"]);
    expect(bestPerYear("LJ", [{ year: 2025, mark: "6.10" }, { year: 2025, mark: "6.40" }])[0].mark).toBe("6.40");
  });
});

describe("dashboard figures", () => {
  it("turns a place into a share of the field", () => {
    expect(standing(1, 18)).toBe(1);
    expect(topPercent(3, 18)).toBe(17);
    expect(topPercent(1, 500)).toBe(1);
  });

  it("describes progress with better always meaning faster or further", () => {
    const run = improvement("100m", bestPerYear("100m", [{ year: 2023, mark: "11.05" }, { year: 2025, mark: "10.72" }]), en);
    expect(run).toEqual({ better: true, text: "0.33 s better than 2023 (3.0%)" });
    const jump = improvement("LJ", bestPerYear("LJ", [{ year: 2024, mark: "6.40" }, { year: 2025, mark: "6.20" }]), en);
    expect(jump?.better).toBe(false);
    expect(jump?.text).toBe("0.20 m off your 2024 mark (3.1%)");
  });
});

describe("field gap", () => {
  const dist = [10.55, 10.64, 10.72, 10.81];
  it("says how far to the next place up", () => {
    expect(fieldGap("100m", dist, 10.72, 3)).toEqual({ leading: false, gap: "0.08 s", target: 2 });
  });
  it("says the lead when first, with further being better in jumps", () => {
    expect(fieldGap("100m", dist, 10.55, 1)).toEqual({ leading: true, gap: "0.09 s", target: 2 });
    expect(fieldGap("LJ", [6.1, 6.4, 7.05], 7.05, 1)?.gap).toBe("0.65 m");
  });
});

describe("admin mark input", () => {
  it("reads marks as people type them", () => {
    expect(parseMarkInput("100m", "10.21")).toBe(10210);
    expect(parseMarkInput("800m", "1:52.30")).toBe(112300);
    expect(parseMarkInput("MAR", "2:14:14")).toBe(8054000);
    expect(parseMarkInput("LJ", "7.68")).toBe(7680);
    expect(parseMarkInput("HEP", "5400")).toBe(5400);
    expect(parseMarkInput("100m", "fast")).toBeNull();
    expect(parseMarkInput("800m", "1:75.00")).toBeNull();
  });

  it("reads pasted rows, with commas or tabs, and round-trips them", () => {
    const { rows, errors } = parseRows("100m", "K. D. Perera, Army, 10.21, +1.4\nM. R. Fernando\tNavy\t10.35\t\nbroken line", "result");
    expect(rows).toEqual([
      { athlete: "K. D. Perera", club: "Army", mark: 10210, wind: 1.4 },
      { athlete: "M. R. Fernando", club: "Navy", mark: 10350 },
    ]);
    expect(errors).toEqual(["Line 3: broken line"]);
    expect(rowsToText("100m", rows, "result")).toBe("K. D. Perera, Army, 10.21, +1.4\nM. R. Fernando, Navy, 10.35, ");
    // only our athletes at a meet abroad: the line keeps the place, and a relay its runners
    const abroad = "3. Saad Jamaldeen, Sri Lanka, 10.57, \n2. Sri Lanka (A. One / B. Two), Sri Lanka, 40.00, ";
    const placed = parseRows("4x100m", abroad, "result");
    expect(placed.rows.map((r) => r.place)).toEqual([3, 2]);
    expect(placed.rows[0].athlete).toBe("Saad Jamaldeen");
    expect(rowsToText("4x100m", placed.rows, "result")).toBe(abroad);
    const ranking = parseRows("LJ", "A. S. Kumara, Air Force, 7.68, +0.9, 2026-07-12, Air Force Open", "ranking");
    expect(ranking.rows[0]).toMatchObject({ mark: 7680, date: "2026-07-12", competition: "Air Force Open" });
  });
});

describe("national records", () => {
  it("has the 23 men's and 23 women's records of 25 November 2026", () => {
    expect(RECORDS.filter((r) => r.gender === "M")).toHaveLength(23);
    expect(RECORDS.filter((r) => r.gender === "F")).toHaveLength(23);
    const find = (event: string, g: "M" | "F") => RECORDS.find((r) => r.event === event && r.gender === g)!;
    expect(recordMark(find("100m", "M"))).toBe("9.96");
    expect(recordMark(find("5000m", "M"))).toBe("14:08.5");
    expect(recordMark(find("10000m", "M"))).toBe("29:18.0");
    expect(recordMark(find("MAR", "M"))).toBe("2:13:47");
    expect(recordMark(find("DEC", "M"))).toBe("7,356");
    expect(recordMark(find("5000m", "F"))).toBe("15:52.60");
    expect(recordMark(find("20kmW", "F"))).toBe("1:39:12");
    expect(find("JT", "M")).toMatchObject({ athlete: "Rumesh Tharanga Pathirage", venue: "Roma (ITA)", date: "2026-06-04", year: 2026 });
    expect(relayTeam(find("4x400m", "F").athlete)).toEqual({ name: "National Team", members: "Tharushi Karunarathna, Nadeesha Ramanayaka, Lakshima Mendis, Jayeshi Uththara" });
  });

  it("keeps the built-in list the same as reading the official rows", () => {
    const { rows, errors } = parseRecordRows("100m\t9.96\tYupun Abeykoon\tLa Chaux-de-Fonds (SUI)\t03.07.2022\n5000m\t14:08.5\tK A Chandradasa\tColombo\t20.02.2004", "M");
    expect(errors).toEqual([]);
    for (const r of rows) expect(RECORDS.find((x) => x.event === r.event && x.gender === "M")).toEqual(r);
  });

  it("reads rows pasted from the records spreadsheet", () => {
    expect(eventCode("Shot Putt")).toBe("SP");
    expect(eventCode("20 KM Race Walk")).toBe("20kmW");
    expect(eventCode("4x100m relay")).toBe("4x100m");
    expect(eventCode("Long Jump")).toBe("LJ");
    expect(eventCode("Skipping")).toBeNull();
    expect(recordDate("03.07.2022")).toBe("2022-07-03");
    expect(recordDate("31.02.2022")).toBeNull();
    const { rows, errors } = parseRecordRows("Event\tPerformance\tName\nPole Vault\t5.20\tA Puvitharan\tDiyagama\t16.05.2026\nHigh Jump\t2,30\tU T Perera\tCanyon\t8.5.2021\nNope\t1\tX\tY\t01.01.2020", "M");
    expect(rows.map((r) => [r.event, r.mark, r.date])).toEqual([["PV", 5200, "2026-05-16"], ["HJ", 2300, "2021-05-08"]]);
    expect(errors).toEqual(["Line 4: Nope\t1\tX\tY\t01.01.2020 (unknown event)"]);
  });
});
