import { describe, expect, it } from "vitest";
import { coverage } from "./coverageMap";
import { statusAt } from "./facilityStatus";
import { buildPortalData } from "../lib/portalData";
import { adoption, facility, facilityEvent, service, source } from "./fixtures";
import { upcomingOpenings } from "./openings";
import { PREFECTURES, PREFECTURE_TILES } from "./prefectures";
import { EMPTY_QUERY, filterFacilities, searchFacilities } from "./search";
import { compareFacilities, facilitiesLikeCases, similarFacilities } from "./similarity";
import type { PortalData } from "./types";

describe("営業状況", () => {
  it("記録が無ければ不明", () => {
    expect(statusAt([], "F1", "2026-01-01").state).toBe("不明");
  });
  it("基準日までの最後の出来事で決まり、後の予定は分ける", () => {
    const events = [facilityEvent({ kind: "休館" }), facilityEvent({ kind: "再開", date: "2026-03-01" })];
    const s = statusAt(events, "F1", "2026-01-01");
    expect(s.state).toBe("休館中");
    expect(s.planned).toHaveLength(1);
    expect(statusAt(events, "F1", "2026-03-01").state).toBe("営業中");
  });
  it("休館の終了予定を過ぎても再開の記録が無ければ不明", () => {
    expect(statusAt([facilityEvent({ kind: "休館", endDate: "2025-12-01" })], "F1", "2026-01-01").state).toBe("不明");
  });
});

describe("開業日からの逆算", () => {
  it("近い順に並べ、準備日数のあるサービスの目安日を出す", () => {
    const list = upcomingOpenings(
      [
        facilityEvent({ kind: "改装", date: "2026-12-01" }),
        facilityEvent({ kind: "新規開業", date: "2026-03-01" }),
        facilityEvent({ kind: "新規開業", date: "2025-01-01" }),
      ],
      [service(), service({ id: "S2", leadDays: null })],
      "2026-01-01"
    );
    expect(list.map((o) => o.event.date)).toEqual(["2026-03-01", "2026-12-01"]);
    expect(list[0].milestones).toHaveLength(1);
    expect(list[0].milestones[0]).toMatchObject({ proposeBy: "2025-12-01", daysLeft: -31 });
  });
});

describe("似た施設", () => {
  it("似ている条件・違う条件・不明を分ける", () => {
    const r = compareFacilities(facility(), facility({ id: "F2", rooms: 65, type: "ホテル", onsen: "" }));
    expect(r.same).toContain("客室数が近い（50室 / 65室）");
    expect(r.different).toEqual(["施設タイプが違う（旅館 / ホテル）"]);
    expect(r.unknown).toEqual(["温泉"]);
  });
  it("一致が少ない施設は出さない", () => {
    const other = facility({ id: "F2", prefecture: "", type: "", priceRange: "", onsen: "", rooms: 500 });
    expect(similarFacilities(facility(), [facility(), other])).toEqual([]);
  });
  it("事例に似た未導入の施設を返し、導入中と事例の施設は除く", () => {
    const result = facilitiesLikeCases({
      cases: [{ id: "C1", serviceId: "S1", facilityId: "F1", title: "架空事例", url: "", provenance: source }],
      facilities: [facility(), facility({ id: "F2" }), facility({ id: "F3" })],
      adoptions: [adoption({ facilityId: "F3" })],
      facilityEvents: [],
      serviceId: "S1",
      date: "2026-01-01",
    });
    expect(result.map((m) => m.facility.id)).toEqual(["F2"]);
    expect(result[0].similarity.same.length).toBeGreaterThan(0);
  });
});

describe("営業地図", () => {
  it("47都道府県の位置が重ならない", () => {
    expect(PREFECTURES).toHaveLength(47);
    expect(new Set(Object.values(PREFECTURE_TILES).map(String)).size).toBe(47);
  });
  it("位置の欠けを数える", () => {
    const r = coverage({
      facilities: [facility(), facility({ id: "F2", prefecture: "", lat: null })],
      adoptions: [adoption()], facilityEvents: [], serviceId: "S1", date: "2026-01-01",
    });
    expect(r.byPrefecture.get("長野県")).toEqual({ total: 1, adopted: 1, unknown: 0 });
    expect(r).toMatchObject({ noPrefecture: 1, noLocation: 1 });
  });
});

describe("施設の検索", () => {
  it("選択欄は名前と番号で絞り、全角半角を区別しない", () => {
    const list = [facility(), facility({ id: "F2", name: "架空ビジネスホテル" })];
    expect(filterFacilities(list, "ｆ２ ホテル").map((f) => f.id)).toEqual(["F2"]);
    expect(filterFacilities(list, "")).toHaveLength(2);
  });
  const data: PortalData = {
    ...buildPortalData({}).data,
    facilities: [facility(), facility({ id: "F2", name: "架空ビジネスホテル", rooms: null })],
    organizations: [{ id: "O1", name: "架空リゾート", kind: "チェーン", provenance: source }],
    relations: [{ facilityId: "F1", role: "チェーン", orgId: "O1", start: "", end: "", provenance: source }],
    adoptions: [adoption()],
    services: [], cases: [], market: [], regionEvents: [], jobs: [], subsidies: [], deals: [], facilityEvents: [],
  };
  const ids = (q: Partial<typeof EMPTY_QUERY>) =>
    searchFacilities(data, { ...EMPTY_QUERY, ...q }, "2026-01-01").results.map((f) => f.id);

  it("組織名でも引け、全角半角を区別しない", () => {
    expect(ids({ keyword: "架空リゾート" })).toEqual(["F1"]);
    expect(ids({ keyword: "ｆ２ 長野" })).toEqual(["F2"]);
  });
  it("導入状況の不明で絞れる", () => {
    expect(ids({ serviceId: "S1", adoption: "不明" })).toEqual(["F2"]);
  });
  it("客室数が不明の施設は範囲検索から外し、件数を返す", () => {
    const r = searchFacilities(data, { ...EMPTY_QUERY, minRooms: 10 }, "2026-01-01");
    expect(r.results.map((f) => f.id)).toEqual(["F1"]);
    expect(r.unknownRooms).toBe(1);
  });
});
