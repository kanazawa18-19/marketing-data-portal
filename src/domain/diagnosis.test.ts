import { describe, expect, it } from "vitest";
import { facility, service, source } from "./fixtures";
import { itFit } from "./itFit";
import { compareListings } from "./listing";
import { compareOtaSheets, parseOtaSheet, readability, spreadsheetId, summarize } from "./otaSheet";
import { channelGaps, competitorPrices } from "./price";
import { complaints, foreignIncrease, scoreDecline } from "./reviews";
import { detectEngines, entryState, siteFindings } from "./site";
import type { Listing, Price, ReviewStat, SiteCheck } from "./types";

const at = (fetchedOn: string) => ({ ...source, fetchedOn });
const page = (over: Partial<SiteCheck> = {}): SiteCheck => ({
  facilityId: "F1", kind: "公式サイト", url: "https://example.com/", result: "200", title: "架空", viewport: "有",
  languages: ["ja", "en"], links: ["https://engine.example.net/reserve", "https://lin.ee/abc"], phones: [],
  provenance: source, ...over,
});

describe("サイトの判定", () => {
  it("拒否と転送は障害にしない", () => {
    expect(["200", "404", "503", "接続失敗", "403", "301", ""].map(entryState)).toEqual([
      "開けた", "リンク切れ", "つながらない", "つながらない", "確かめられない", "確かめられない", "確かめられない",
    ]);
  });
  it("対応表で予約エンジンを判定する", () => {
    const rules = [{ name: "架空エンジン", pattern: "ENGINE.example.net" }];
    expect(detectEngines(page().links, rules).map((e) => e.name)).toEqual(["架空エンジン"]);
    expect(detectEngines([], rules)).toEqual([]);
  });
  it("読めていなければ何も判定しない", () => {
    expect(siteFindings([page({ result: "403" })], [])).toMatchObject({ page: null, line: "取れていない", improvements: [] });
    expect(siteFindings([page({ viewport: "", links: [] })], [])).toMatchObject({ page: null });
  });
  it("改善の候補と、取れていない項目を分ける", () => {
    const found = siteFindings([page({ viewport: "無", languages: ["ja"], links: ["https://example.com/about"] })], []);
    expect(found.improvements).toHaveLength(3);
    expect(found.line).toBe("公式サイトでは見当たらない");
    expect(siteFindings([page({ languages: [] })], [])).toMatchObject({ unknown: ["言語"], line: "リンクあり" });
  });
});

describe("掲載情報の食い違い", () => {
  const listing = (over: Partial<Listing>): Listing => ({
    facilityId: "F1", media: "公式", name: "架空 ホテル", phone: "03-0000-0000",
    url: "https://www.example.com/", provenance: source, ...over,
  });
  it("表記の違いは一致、片方が無ければ取れていない", () => {
    const { checks } = compareListings(
      [listing({}), listing({ media: "Google", name: "架空ホテル", phone: "+81 3-0000-0000", url: "" })],
      "F1",
      "2026-02-01"
    );
    expect(checks.map((c) => c.result)).toEqual(["一致", "一致", "取れていない"]);
  });
});

describe("料金の比較", () => {
  const price = (over: Partial<Price> = {}): Price => ({
    facilityId: "F1", channel: "公式", stayDate: "2026-03-01", guests: 2, meal: "朝食", cancel: "3日前まで無料",
    price: 20000, vacancy: "有", provenance: at("2026-02-01"), ...over,
  });
  it("条件がそろうものだけ比べる", () => {
    const result = channelGaps(
      [
        price(),
        price({ channel: "架空サイト", price: 18000 }),
        price({ channel: "別条件", meal: "2食", price: 1 }),
        price({ channel: "条件なし", cancel: "", price: 1 }),
      ],
      "F1",
      "2026-02-01"
    );
    expect(result.rows.map((r) => [r.other.channel, r.difference])).toEqual([["架空サイト", -2000]]);
    expect(result.incomplete).toBe(1);
  });
  it("取得日が離れる・満室は差を出さない。競合は同じ販売先どうし", () => {
    const { rows } = competitorPrices(
      [
        price({ provenance: at("2026-01-01") }),
        price({ facilityId: "F2" }),
        price({ facilityId: "F3", vacancy: "無", provenance: at("2026-01-01") }),
        price({ facilityId: "F2", channel: "架空サイト" }),
      ],
      "F1",
      ["F2", "F3"],
      "2026-02-01"
    );
    expect(rows.map((r) => r.difference)).toEqual([null, null]);
    expect(rows.map((r) => r.reason)).toEqual(["取得日が31日離れている", "満室を含む"]);
  });
});

describe("口コミ", () => {
  const months = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"];
  const stats = (count: number, scores: number[], foreign: number[]): ReviewStat[] =>
    months.map((month, i) => ({
      facilityId: "F1", media: "架空サイト", month, count, score: scores[i < 3 ? 0 : 1], foreign: foreign[i < 3 ? 0 : 1],
      provenance: at("2026-07-01"),
    }));

  it("母数が足りるときだけ悪化と増加を判定する", () => {
    expect(scoreDecline(stats(10, [4.5, 4.2], [0, 0]), "F1", "2026-07-10")[0]).toMatchObject({ judged: true, flagged: true });
    expect(foreignIncrease(stats(10, [4, 4], [1, 3]), "F1", "2026-07-10")[0]).toMatchObject({ judged: true, flagged: true });
    expect(scoreDecline(stats(2, [4.5, 1], [0, 0]), "F1", "2026-07-10")[0]).toMatchObject({ judged: false, flagged: false });
  });
  it("月が欠けていれば判定しない", () => {
    expect(scoreDecline(stats(50, [4.5, 1], [0, 0]).slice(1), "F1", "2026-07-10")[0].judged).toBe(false);
  });
  it("不満を分類ごとに数えて商材を並べる", () => {
    const point = { facilityId: "F1", month: "2026-06", category: "予約", count: 3, summary: "電話がつながらない", provenance: at("2026-07-01") };
    const [first] = complaints([point], [{ category: "予約", serviceId: "S1", note: "" }], "F1", "2026-07-10");
    expect(first).toMatchObject({ category: "予約", count: 3 });
    expect(first.products).toHaveLength(1);
  });
});

describe("IT構成の相性", () => {
  const judge = (value: string | null, detected: string[] = []) =>
    itFit({
      services: [service()],
      rules: [{ serviceId: "S1", item: "予約エンジン", mode: "必要", values: ["架空エンジン"] }],
      items: value === null ? [] : [{ facilityId: facility().id, item: "予約エンジン", value, provenance: source }],
      facilityId: "F1",
      detectedEngines: detected,
      date: "2026-02-01",
    })[0].result;

  it("満たす・満たさない・分からない", () => {
    expect(judge("架空エンジン")).toBe("満たす");
    expect(judge("別の製品")).toBe("満たさない");
    expect(judge(null)).toBe("分からない");
    expect(judge(null, ["架空エンジン"])).toBe("満たす");
  });
});

describe("OTA診断シート", () => {
  const rows = (score: string, other: string) => [
    ["施設名: 架空ホテル"],
    ["楽天サイトチェック"],
    ["施設紹介", "チェック項目", "評価"],
    ["写真", "画像枚数は30枚以上か", score, "20枚"],
    ["", "画像は明るいか", other, "要目視確認（自動採点未対応）"],
    ["Expediaサイトチェック"],
    ["写真", "画像は明るいか", ""],
  ];

  it("媒体ごとに読み、点の無い項目は0にしない", () => {
    const sections = parseOtaSheet(rows("5", ""));
    expect(sections.map((s) => s.media)).toEqual(["楽天", "Expedia"]);
    expect(summarize(sections[0])).toEqual({ scored: 1, unscored: 1, average: 5 });
    expect(summarize(sections[1]).average).toBeNull();
    expect(readability("Expedia")).toBe("今は読み取れない");
    expect(readability("楽天")).toBe("読み取り対象");
  });
  it("下がった項目だけ出し、点が消えた項目は別に数える", () => {
    const result = compareOtaSheets(parseOtaSheet(rows("5", "3")), parseOtaSheet(rows("3", "")));
    expect(result.drops).toMatchObject([{ label: "画像枚数は30枚以上か", before: 5, after: 3 }]);
    expect(result.lost).toBe(1);
  });
  it("スプレッドシート以外のURLは読まない", () => {
    expect(spreadsheetId("https://docs.google.com/spreadsheets/d/abc-1/edit")).toBe("abc-1");
    expect(spreadsheetId("https://example.com/spreadsheets/d/abc")).toBeNull();
  });
});
