import { describe, expect, it } from "vitest";
import { buildPortalData } from "../lib/portalData";
import { achievedStreaks, caseCandidates, effectRows } from "./effect";
import { facility, source } from "./fixtures";
import { healthCheck } from "./health";
import { comparisonTable, figureProblems, marketReport, similarCases } from "./proposal";
import { makeProvenance } from "./provenance";
import { simulate } from "./roi";
import type { PortalData, ProposalFigure } from "./types";

const empty = (over: Partial<PortalData> = {}): PortalData => ({
  ...buildPortalData({}).data,
  facilities: [facility()],
  ...over,
});
const none = makeProvenance("", "", "");

describe("健康診断", () => {
  it("何も登録が無ければ、すべて取れていない（問題なしにしない）", () => {
    expect(new Set(healthCheck(empty(), "F1", "2026-02-01").map((i) => i.status))).toEqual(new Set(["取れていない"]));
  });
  it("一部だけ確かめられたときは候補なしにしない", () => {
    const listing = { facilityId: "F1", name: "架空", phone: "", url: "", provenance: source };
    const data = empty({ listings: [{ ...listing, media: "公式" }, { ...listing, media: "Google" }] });
    const item = healthCheck(data, "F1", "2026-02-01").find((i) => i.label === "Google掲載との食い違い");
    expect(item?.status).toBe("一部取れていない");
  });
});

describe("提案の材料", () => {
  const data = empty({
    facilities: [facility(), facility({ id: "F2" }), facility({ id: "F3" })],
    cases: [
      { id: "C1", serviceId: "S1", facilityId: "F2", title: "架空事例A", url: "https://example.com/a", provenance: source },
      { id: "C2", serviceId: "S1", facilityId: "F3", title: "架空事例B", url: "https://example.com/b", provenance: source },
    ],
    casePublications: [
      { caseId: "C1", publicOk: true, checkedOn: "2026-01-01" },
      { caseId: "C2", publicOk: true, checkedOn: "" },
    ],
  });

  it("確認日の無い事例は社外向けにしない", () => {
    expect(similarCases(data, "F1", "S1", "2026-02-01").map((c) => c.isPublic)).toEqual([true, false]);
    expect(marketReport(data, "F1", "2026-02-01")?.cases.map((c) => c.id)).toEqual(["C1"]);
  });
  it("市場レポートの事例は、同じ地域・施設タイプに近いものから並べる", () => {
    const publicCase = (id: string, facilityId: string) => ({
      id, serviceId: "S1", facilityId, title: "架空事例", url: "https://example.com/", provenance: source,
    });
    const sorted = marketReport(
      empty({
        facilities: [
          facility(),
          facility({ id: "F2", prefecture: "沖縄県", type: "ホテル" }),
          facility({ id: "F3", prefecture: "沖縄県" }),
          facility({ id: "F4", type: "ホテル" }),
        ],
        cases: [publicCase("C2", "F2"), publicCase("C3", "F3"), publicCase("C4", "F4")],
        casePublications: ["C2", "C3", "C4"].map((caseId) => ({ caseId, publicOk: true, checkedOn: "2026-01-01" })),
      }),
      "F1",
      "2026-02-01"
    );
    expect(sorted?.cases.map((c) => c.id)).toEqual(["C4", "C3", "C2"]);
  });
  it("市場レポートは出典の無い数字を出さない", () => {
    const point = { metric: "架空指標", areaKind: "県", area: "長野県", value: 1, unit: "", sample: 50 };
    const report = (provenance: typeof source) =>
      marketReport(
        empty({ market: [{ ...point, month: "2025-01", provenance }, { ...point, month: "2026-01", provenance }] }),
        "F1",
        "2026-02-01"
      );
    expect(report(source)?.trends).toHaveLength(1);
    expect(report(none)?.trends).toHaveLength(0);
  });
  it("比較表は出典と確認日が無い行を出さず、古い行に印を付ける", () => {
    const row = { serviceId: "S1", item: "項目", ours: "a", competitor: "架空社", theirs: "b" };
    const result = comparisonTable(
      empty({ comparisons: [{ ...row, provenance: source }, { ...row, provenance: none }] }),
      "S1",
      "2027-01-01"
    );
    expect(result).toMatchObject({ hidden: 1, rows: [{ stale: true }] });
  });
  it("数字の期限切れと出典なしを挙げる", () => {
    const figure: ProposalFigure = {
      proposal: "架空提案", item: "件数", value: "1", unit: "件", basis: "実測", expiresOn: "2026-01-31", provenance: source,
    };
    expect(figureProblems(figure, "2026-01-31")).toEqual([]);
    expect(figureProblems(figure, "2026-02-01")).toEqual(["有効期限切れ（2026-01-31）"]);
    expect(figureProblems({ ...figure, expiresOn: "", provenance: none }, "2026-02-01")).toHaveLength(3);
  });
});

describe("効果の試算", () => {
  const input = { monthlyFee: 30000, initialFee: 100000, price: 20000, marginRate: 50, extraBookings: 5 };
  it("必要な件数と回収の月数", () => {
    expect(simulate(input)).toMatchObject({ neededBookings: 3, monthlyGain: 20000, paybackMonths: 5 });
  });
  it("0や空欄でも壊れない", () => {
    expect(simulate({ ...input, price: 0 })).toMatchObject({ neededBookings: null, paybackMonths: null });
    expect(simulate({ monthlyFee: null, initialFee: null, price: null, marginRate: null, extraBookings: null }))
      .toMatchObject({ neededBookings: null, monthlyGain: null });
    expect(simulate({ ...input, extraBookings: 0 })).toMatchObject({ paybackMonths: null });
    expect(simulate({ ...input, monthlyFee: 0, initialFee: 0 })).toMatchObject({ neededBookings: 0, paybackMonths: 0 });
  });
});

describe("契約後の効果", () => {
  const goal = (month: string) => ({
    facilityId: "F1", serviceId: "S1", metric: "架空指標", month, target: 100, direction: "以上" as const,
  });
  const actual = (month: string, value: number) => ({
    facilityId: "F1", metric: "架空指標", month, value, unit: "件", provenance: source,
  });
  const region = (month: string, value: number) => ({
    metric: "架空指標", areaKind: "県", area: "長野県", month, value, unit: "件", sample: 50, provenance: source,
  });
  const data = empty({
    goals: [goal("2025-11"), goal("2025-12")],
    actuals: [actual("2024-12", 100), actual("2025-11", 100), actual("2025-12", 130)],
    market: [region("2024-12", 100), region("2025-12", 110)],
  });

  it("前年同月と比べ、地域の伸びを差し引く", () => {
    const rows = effectRows(data, facility(), "2026-02-01");
    expect(rows[0]).toMatchObject({ achieved: true, change: null, gap: null });
    expect(rows[1].change).toBeCloseTo(0.3);
    expect(rows[1].gap).toBeCloseTo(0.2);
    expect(achievedStreaks(rows, "2026-02-01")).toEqual([{ serviceId: "S1", metric: "架空指標", months: 2, latest: "2025-12" }]);
    expect(caseCandidates(data, "2026-02-01").candidates).toHaveLength(1);
  });
  it("基準日の月は集計中として判定せず、候補にしない", () => {
    // 当月の途中で取った実績
    const early = { ...source, fetchedOn: "2025-12-05" };
    const current = { ...data, actuals: data.actuals.map((a) => ({ ...a, provenance: early })) };
    const rows = effectRows(current, facility(), "2025-12-10");
    expect(rows[1]).toMatchObject({ pending: true, achieved: null, gap: null });
    expect(achievedStreaks(rows, "2025-12-10")).toEqual([{ serviceId: "S1", metric: "架空指標", months: 1, latest: "2025-11" }]);
    expect(caseCandidates(current, "2025-12-10").candidates).toEqual([]);
  });
  it("取り直した値を使い、基準日より後に取った値は使わない", () => {
    const later = (fetchedOn: string, value: number) => ({ ...region("2025-12", value), provenance: { ...source, fetchedOn } });
    const retaken = { ...data, market: [...data.market, later("2026-01-20", 120), later("2026-03-01", 500)] };
    expect(effectRows(retaken, facility(), "2026-02-01")[1].regionChange).toBeCloseTo(0.2);
  });
  it("地域の数字が無ければ候補にせず、件数で知らせる", () => {
    expect(caseCandidates({ ...data, market: [] }, "2026-02-01")).toEqual({ candidates: [], noRegion: 1 });
  });
});
