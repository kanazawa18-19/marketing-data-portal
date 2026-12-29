import { describe, expect, it } from "vitest";
import { adoption, facility, facilityEvent, source } from "./fixtures";
import { hiringSignals } from "./hiring";
import { yearOverYear } from "./marketTrend";
import { penetration, scaleLabel } from "./penetration";
import { upcomingEvents } from "./regionEvents";
import { subsidyViews } from "./subsidies";
import type { JobPosting, MarketPoint, Subsidy } from "./types";

describe("浸透率", () => {
  const base = {
    relations: [], organizations: [], facilityEvents: [], serviceId: "S1", date: "2026-01-01",
    groupBy: "地域" as const,
  };
  it("分母と不明の件数を分けて出し、閉館は除く", () => {
    const [row] = penetration({
      ...base,
      facilities: ["F1", "F2", "F3", "F4"].map((id) => facility({ id })),
      adoptions: [adoption(), adoption({ facilityId: "F2", state: "未導入" })],
      facilityEvents: [facilityEvent({ facilityId: "F4" })],
    });
    expect(row).toMatchObject({ total: 3, adopted: 1, unknown: 1, rateOfKnown: 0.5 });
    expect(row.rateFloor).toBeCloseTo(1 / 3);
  });
  it("状況が1件も分からなければ 0% にしない", () => {
    const [row] = penetration({ ...base, facilities: [facility()], adoptions: [] });
    expect(row.rateOfKnown).toBeNull();
    expect(row.rateFloor).toBeNull();
  });
  it("欠けている属性は別のまとまりにする", () => {
    expect(penetration({ ...base, groupBy: "チェーン", facilities: [facility()], adoptions: [] })[0].group).toBe("チェーン未登録");
    expect(scaleLabel(null)).toBe("客室数不明");
    expect([29, 30, 100, 300].map(scaleLabel)).toEqual(["〜29室", "30〜99室", "100〜299室", "300室〜"]);
  });
});

describe("前年同月比", () => {
  const point = (month: string, value: number | null, sample: number | null = 100): MarketPoint => ({
    metric: "架空指標", areaKind: "都道府県", area: "長野県", month, value, unit: "件", sample, provenance: source,
  });
  it("前年同月と比べる", () => {
    const [t] = yearOverYear([point("2025-03", 100), point("2026-02", 999), point("2026-03", 120)], 30, "2026-04-01");
    expect(t.change).toBeCloseTo(0.2);
  });
  it.each([
    ["母数が少ない", [point("2025-03", 100, 10), point("2026-03", 120)]],
    ["母数が不明", [point("2025-03", 100), point("2026-03", 120, null)]],
    ["前年が無い", [point("2026-03", 120)]],
    ["前年が0", [point("2025-03", 0), point("2026-03", 120)]],
    ["値が無い", [point("2025-03", 100), point("2026-03", null)]],
  ])("%s ときは比べず、理由を返す", (_, points) => {
    const [t] = yearOverYear(points, 30, "2026-04-01");
    expect(t.change).toBeNull();
    expect(t.excluded.length).toBeGreaterThan(0);
  });
});

describe("地域の出来事", () => {
  const event = (name: string, start: string, end = "") => ({
    kind: "催し", prefecture: "長野県", city: "", name, start, end, detail: "", provenance: source,
  });
  it("開催中と期間内に始まるものを日付順に返す", () => {
    const list = [event("先", "2026-03-01"), event("開催中", "2025-12-01", "2026-01-31"), event("済", "2025-12-01"), event("遠い", "2027-01-01")];
    expect(upcomingEvents(list, "2026-01-01", 90).map((e) => e.name)).toEqual(["開催中", "先"]);
  });
});

describe("求人", () => {
  const job = (start: string, end = "", name = "清掃"): JobPosting => ({
    facilityId: "F1", job: name, start, end, headcount: null, provenance: source,
  });
  it("理由を並べる", () => {
    const [s] = hiringSignals([job("2025-09-01", "2025-10-01"), job("2025-10-15")], "2026-01-01");
    expect(s.openCount).toBe(1);
    expect(s.reasons).toEqual(["掲載中の求人が1件（清掃）", "清掃を78日間掲載中", "清掃の掲載が180日以内に2回"]);
  });
  it("古い求人や開始日の無い求人は数えない", () => {
    expect(hiringSignals([job("2024-01-01", "2024-02-01"), job("")], "2026-01-01")).toEqual([]);
  });
});

describe("補助金", () => {
  const subsidy = (over: Partial<Subsidy> = {}): Subsidy => ({
    id: "H1", name: "架空補助金", deadline: "2026-02-01", serviceIds: ["S1"], note: "", provenance: source,
    conditions: { types: [], prefectures: ["長野県"], minRooms: 30, maxRooms: null }, ...over,
  });
  const input = {
    facilityEvents: [], date: "2026-01-01",
    deals: [{ id: "D1", facilityId: "F2", serviceId: "S1", state: "提案中", crmUrl: "", provenance: source }],
    facilities: [facility(), facility({ id: "F2", rooms: null }), facility({ id: "F3", prefecture: "東京都" })],
  };
  it("締切切れを除き、条件に反しない施設を理由つきで返す", () => {
    const views = subsidyViews({ ...input, subsidies: [subsidy(), subsidy({ id: "H0", deadline: "2025-12-31" })] });
    expect(views).toHaveLength(1);
    expect(views[0].daysLeft).toBe(31);
    expect(views[0].candidates.map((c) => c.facility.id)).toEqual(["F2", "F1"]);
    expect(views[0].candidates[0].check.unknown).toHaveLength(1);
  });
  it("理由を出せない施設は候補にしない", () => {
    const [view] = subsidyViews({
      ...input,
      subsidies: [subsidy({ conditions: { types: [], prefectures: [], minRooms: null, maxRooms: null }, deadline: "" })],
    });
    expect(view.daysLeft).toBeNull();
    expect(view.candidates.map((c) => c.facility.id)).toEqual(["F2"]);
  });
});
