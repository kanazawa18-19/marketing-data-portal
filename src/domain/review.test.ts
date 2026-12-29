// レビュー指摘の再発防止（判定と読み取り）
import { describe, expect, it, vi } from "vitest";
import { currentResult, readSession } from "../lib/authSession";
import { buildPortalData } from "../lib/portalData";
import { fetchMeasures } from "../lib/sheetsClient";
import { SHEETS, type SheetName } from "../lib/sheetSchema";
import { adoptionAt } from "./adoption";
import { coverage } from "./coverageMap";
import { achievedStreaks, caseCandidates, effectRows } from "./effect";
import { adoption, facility, facilityEvent, source } from "./fixtures";
import { healthCheck } from "./health";
import { hiringSignals } from "./hiring";
import { itFit } from "./itFit";
import { yearOverYear } from "./marketTrend";
import { channelGaps } from "./price";
import { isPublicCase } from "./proposal";
import { isInternalUrl } from "./provenance";
import { latestBy } from "./records";
import { upcomingEvents } from "./regionEvents";
import { complaintCount, complaints } from "./reviews";
import { siteFindings } from "./site";
import type { Goal, PortalData, Price, SiteCheck } from "./types";

const empty = (over: Partial<PortalData> = {}): PortalData => ({
  ...buildPortalData({}).data, facilities: [facility()], ...over,
});
const on = (fetchedOn: string) => ({ ...source, fetchedOn });
const sheet = (name: SheetName, ...rows: Record<string, string>[]) => ({
  [name]: [[...SHEETS[name]], ...rows.map((r) => SHEETS[name].map((c) => r[c] ?? ""))],
});

describe("事例の公開", () => {
  const shown = (...rows: [boolean, string][]) =>
    isPublicCase(empty({ casePublications: rows.map(([publicOk, checkedOn]) => ({ caseId: "C1", publicOk, checkedOn })) }), "C1", "2026-02-01");
  it("いちばん新しい確認を使い、矛盾・未来・不明は公開しない", () => {
    expect(shown([false, "2025-01-01"], [true, "2026-01-01"])).toBe(true);
    expect(shown([true, "2025-01-01"], [false, "2026-01-01"])).toBe(false);
    expect(shown([true, "2026-01-01"], [false, "2026-01-01"])).toBe(false);
    expect(shown([true, "2027-01-01"])).toBe(false);
    expect(shown([true, "2026-01-01"], [false, ""])).toBe(false);
  });
  it("確認日の形が違う「不可」の行も捨てない", () => {
    const { data } = buildPortalData(sheet("事例の公開",
      { 事例番号: "C1", 社外公開: "可", 確認日: "2026/01/01" }, { 事例番号: "C1", 社外公開: "不可", 確認日: "先週" }));
    expect(isPublicCase(data, "C1", "2026-02-01")).toBe(false);
  });
});

describe("効果の判定", () => {
  const goal = (month: string, serviceId = "S1"): Goal => ({ facilityId: "F1", serviceId, metric: "架空指標", month, target: 100, direction: "以上" });
  const actual = (month: string) => ({ facilityId: "F1", metric: "架空指標", month, value: 200, unit: "件", provenance: source });

  it("良い向きの誤字は判定しない", () => {
    const { data, issues } = buildPortalData(sheet("目標",
      { 施設番号: "F1", 指標名: "架空指標", 対象月: "2025/12", 目標値: "100", 良い向き: "いか" }));
    expect(issues).toHaveLength(1);
    expect(effectRows(empty({ goals: data.goals, actuals: [actual("2025-12")] }), facility(), "2026-02-01")[0].achieved).toBeNull();
  });
  it("古い達成は直近にせず、商材ごとに分ける", () => {
    const data = empty({ goals: [goal("2024-06"), goal("2025-12", "S2")], actuals: [actual("2024-06"), actual("2025-12")] });
    const rows = effectRows(data, facility(), "2026-02-01");
    expect(achievedStreaks(rows, "2026-02-01").map((s) => [s.serviceId, s.months])).toEqual([["S1", 0], ["S2", 1]]);
    expect(caseCandidates({ ...data, goals: [goal("2024-06")] }, "2026-02-01")).toEqual({ candidates: [], noRegion: 0 });
  });
  it("地域の比較は都道府県の区分だけを使う", () => {
    const region = (areaKind: string, month: string, value: number) =>
      ({ metric: "架空指標", areaKind, area: "長野県", month, value, unit: "件", sample: 50, provenance: source });
    const data = empty({
      goals: [goal("2025-12")], actuals: [actual("2025-12")],
      market: [region("発地", "2024-12", 100), region("発地", "2025-12", 500), region("県", "2024-12", 100), region("県", "2025-12", 110)],
    });
    expect(effectRows(data, facility(), "2026-02-01")[0].regionChange).toBeCloseTo(0.1);
  });
  it("当月と未来の月は前年比に使わない", () => {
    const p = (month: string) => ({ metric: "架空指標", areaKind: "県", area: "長野県", month, value: 1, unit: "", sample: 50, provenance: source });
    const points = ["2025-01", "2025-02", "2025-03", "2026-01", "2026-02", "2026-03"].map(p);
    expect(yearOverYear(points, 30, "2026-02-10")[0].current.month).toBe("2026-01");
  });
});

describe("不明の扱い", () => {
  it("件数が不明の不満を0件にしない", () => {
    const point = { facilityId: "F1", month: "2026-01", category: "清掃", count: null, summary: "架空", provenance: source };
    expect(complaintCount(complaints([point], [], "F1", "2026-02-01")[0])).toBe("件数不明");
  });
  it("「不明」「未確認」は既知の値にしない", () => {
    const service = { id: "S1", name: "架空", leadDays: null, provenance: source, conditions: { types: [], prefectures: [], minRooms: null, maxRooms: null } };
    const [fit] = itFit({
      services: [service], rules: [{ serviceId: "S1", item: "予約エンジン", mode: "必要", values: [] }],
      items: [{ facilityId: "F1", item: "予約エンジン", value: "未確認", provenance: source }],
      facilityId: "F1", detectedEngines: [], date: "2026-02-01",
    });
    expect(fit.result).toBe("分からない");
  });
  const price = (over: Partial<Price>): Price => ({
    facilityId: "F1", channel: "公式", stayDate: "2026-03-01", guests: 2, meal: "朝食", cancel: "無料", price: 100,
    vacancy: "有", provenance: source, ...over,
  });
  it("食事が「不明」の料金は比べない", () => {
    expect(channelGaps([price({ meal: "不明" }), price({ meal: "不明", channel: "OTA" })], "F1", "2026-02-01").rows).toEqual([]);
  });
  it("比べる相手の無い日があれば「候補なし」にしない", () => {
    const data = empty({ prices: [price({}), price({ channel: "OTA" }), price({ stayDate: "2026-03-02" })] });
    expect(healthCheck(data, "F1", "2026-02-01").find((i) => i.label === "公式より安い予約サイト")?.status).toBe("一部取れていない");
  });
  const page = (over: Partial<SiteCheck>): SiteCheck => ({
    facilityId: "F1", kind: "公式サイト", url: "https://example.com/", result: "200", title: "", viewport: "有",
    languages: ["ja"], links: ["https://example.com/a"], phones: [], provenance: source, ...over,
  });
  it("結果が空の行は読めた扱いにしない", () => {
    expect(siteFindings([page({ result: "" })], []).page).toBeNull();
  });
  it("リンクが打ち切られていれば「見当たらない」と言わない", () => {
    const found = siteFindings([page({ links: ["https://example.com/a", "…"] })], []);
    expect(found.line).toBe("取れていない");
    expect(found.improvements).not.toContain("予約の入口のリンクが見当たらない");
  });
});

describe("記録の選び方", () => {
  it("取得日の無い記録は基準日の集計に使わず、理由を出す", () => {
    expect(latestBy([{ provenance: on("") }], () => [], "2026-02-01")).toEqual([]);
    const { issues } = buildPortalData(sheet("実績", { 施設番号: "F1", 指標名: "架空", 対象月: "2026/01", 取得日: "きのう" }));
    expect(issues.length).toBeGreaterThan(0);
  });
  it("出来事や求人の訂正は新しい行を使い、二重に数えない", () => {
    const event = { kind: "催し", prefecture: "長野県", city: "", name: "架空祭", start: "2026-03-01", end: "", detail: "" };
    const events = upcomingEvents(
      [{ ...event, provenance: on("2026-01-01") }, { ...event, end: "2026-03-05", provenance: on("2026-01-20") }], "2026-02-01", 90);
    expect(events.map((e) => e.end)).toEqual(["2026-03-05"]);
    const job = { facilityId: "F1", job: "清掃", start: "2026-01-01", end: "", headcount: 1 };
    const jobs = [{ ...job, provenance: on("2026-01-02") }, { ...job, end: "2026-01-15", provenance: on("2026-01-20") }];
    expect(hiringSignals(jobs, "2026-02-01")).toEqual([]);
  });
  it("開始日が同じ・空欄なら、取得日が新しい行、次に下の行", () => {
    for (const start of ["", "2025-01-01"]) {
      const rows = [adoption({ start, state: "提案中" }), adoption({ start, state: "導入中" })];
      expect(adoptionAt(rows, "F1", "S1", "2026-02-01")).toBe("導入中");
      expect(adoptionAt([adoption({ start, state: "解約", provenance: on("2026-01-20") }), ...rows], "F1", "S1", "2026-02-01")).toBe("解約");
    }
  });
  it("地図の一覧は件数と同じく閉館を除く", () => {
    const result = coverage({
      facilities: [facility(), facility({ id: "F2" })], adoptions: [], facilityEvents: [facilityEvent()],
      serviceId: "S1", date: "2026-02-01",
    });
    expect(result.open.map((f) => f.id)).toEqual(["F2"]);
    expect(result.byPrefecture.get("長野県")?.total).toBe(1);
  });
});

describe("外に出る値・画面の状態", () => {
  it("社内のURLを見分ける", () => {
    expect(isInternalUrl("https://docs.google.com/spreadsheets/d/x")).toBe(true);
    expect(isInternalUrl("https://team.notion.so/a")).toBe(true);
    expect(isInternalUrl("https://example.com/a")).toBe(false);
  });
  it("収集が付けた ' は外して読む", () => {
    const { data } = buildPortalData(sheet("組織", { 組織番号: "O1", 組織名: "'@架空" }));
    expect(data.organizations[0].name).toBe("@架空");
  });
  it("施策の資料リンクは http(s) だけにする", async () => {
    vi.stubGlobal("fetch", async () => ({
      ok: true, json: async () => ({ values: [["施設", "施策", "", "", "", "", "javascript:alert(1)"]] }),
    }));
    expect((await fetchMeasures("t"))[0].docLink).toBe("");
    vi.unstubAllGlobals();
  });
  it("ログアウト・期限切れは読まず、前のログインの結果は出さない", () => {
    const store = (values: Record<string, string>) => ({ getItem: (k: string) => values[k] ?? null });
    expect(readSession(store({}), 0).token).toBeNull();
    expect(readSession(store({ gapi_token: "a", gapi_expiry: "10" }), 11).token).toBeNull();
    expect(readSession(store({ gapi_token: "a", gapi_expiry: "10" }), 9).token).toBe("a");
    expect(currentResult({ key: "0 a" }, "0 b")).toBeNull();
  });
});
