"use client";

// 施設のタブ: 検索・開業と改装・閉館と休館・営業地図・似た施設・事例に似た施設
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { coverage } from "@/domain/coverageMap";
import { currentEvents, statusAt } from "@/domain/facilityStatus";
import { upcomingOpenings } from "@/domain/openings";
import { PREFECTURES, PREFECTURE_TILES } from "@/domain/prefectures";
import { EMPTY_QUERY, searchFacilities, type SearchQuery } from "@/domain/search";
import { facilitiesLikeCases, similarFacilities, type Similarity } from "@/domain/similarity";
import { ADOPTION_STATES, type Facility } from "@/domain/types";
import FacilityDetail from "./FacilityDetail";
import {
  Card, Empty, ExternalLink, Input, Paged, Reasons, Select, SourceList, SourceNote,
  options, useFacility, useService, type TabProps,
} from "./ui";

export function SearchTab({ data, date }: TabProps) {
  // CRMの取引先から開いたときは、URLの施設番号で絞り込んでおく。
  const facility = useSearchParams().get("facility") ?? "";
  const [query, setQuery] = useState<SearchQuery>({ ...EMPTY_QUERY, keyword: facility });
  const set = <K extends keyof SearchQuery>(key: K) => (value: SearchQuery[K]) => setQuery((q) => ({ ...q, [key]: value }));
  const setRooms = (key: "minRooms" | "maxRooms") => (v: string) => set(key)(v === "" ? null : Number(v));
  const { results, unknownRooms } = searchFacilities(data, query, date);
  const types = Array.from(new Set(data.facilities.map((f) => f.type).filter(Boolean))).sort();

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="col-span-2">
          <Input label="キーワード（施設名・番号・市区町村・法人など）" value={query.keyword} onChange={set("keyword")} />
        </div>
        <Select label="都道府県" value={query.prefecture} onChange={set("prefecture")} options={options(PREFECTURES, "すべて")} />
        <Select label="施設タイプ" value={query.type} onChange={set("type")} options={options(types, "すべて")} />
        <Input label="客室数（以上）" type="number" value={String(query.minRooms ?? "")} onChange={setRooms("minRooms")} />
        <Input label="客室数（以下）" type="number" value={String(query.maxRooms ?? "")} onChange={setRooms("maxRooms")} />
        <Select
          label="サービス"
          value={query.serviceId}
          onChange={set("serviceId")}
          options={[{ value: "", label: "指定なし" }, ...data.services.map((s) => ({ value: s.id, label: s.name }))]}
        />
        <Select
          label="導入状況"
          value={query.adoption}
          onChange={(v) => set("adoption")(v as SearchQuery["adoption"])}
          options={options([...ADOPTION_STATES, "不明"], "すべて")}
        />
        <Select
          label="営業状況"
          value={query.operating}
          onChange={(v) => set("operating")(v as SearchQuery["operating"])}
          options={options(["営業中", "休館中", "閉館", "不明"], "すべて")}
        />
      </div>
      <p className="text-sm text-gray-700">
        {results.length}件
        {unknownRooms > 0 && <span className="text-xs text-amber-700 ml-2">客室数が不明の{unknownRooms}件は含めていません</span>}
        {query.adoption && !query.serviceId && <span className="text-xs text-amber-700 ml-2">導入状況はサービスを選ぶと絞れます</span>}
      </p>
      <Paged
        key={JSON.stringify(query)}
        items={results}
        render={(f) => (
          <Card key={f.id}>
            <FacilityDetail facility={f} data={data} date={date} />
          </Card>
        )}
      />
    </div>
  );
}

export function OpeningTab({ data, date }: TabProps) {
  const openings = upcomingOpenings(data.facilityEvents, data.services, date);
  const facilities = new Map(data.facilities.map((f) => [f.id, f]));

  return (
    <div className="space-y-3">
      {openings.length === 0 && <Empty>これから先の開業・改装・ブランド変更の登録がありません。</Empty>}
      <Paged
        items={openings}
        render={({ event: e, daysLeft, milestones }, i) => {
          const f = facilities.get(e.facilityId);
          return (
            <Card key={i}>
              <p className="text-xs text-gray-500">{e.kind} ・ {e.date}（あと{daysLeft}日）</p>
              <p className="text-sm font-semibold">{e.facilityName || f?.name || e.facilityId}</p>
              <p className="text-xs text-gray-700">{e.prefecture || f?.prefecture || "都道府県不明"} {e.note}</p>
              <ul className="my-1 text-xs space-y-0.5">
                {milestones.map((m) => (
                  <li key={m.service.id} className={m.daysLeft < 0 ? "text-red-700" : "text-gray-700"}>
                    {m.service.name}: 提案の目安 {m.proposeBy}
                    {m.daysLeft < 0 ? `（${-m.daysLeft}日過ぎ）` : `（あと${m.daysLeft}日）`}
                  </li>
                ))}
              </ul>
              <SourceNote of={e.provenance} />
              {f?.crmUrl && <p className="text-xs"><ExternalLink href={f.crmUrl}>CRMで見る</ExternalLink></p>}
            </Card>
          );
        }}
      />
    </div>
  );
}

export function ClosureTab({ data, date }: TabProps) {
  const facilities = new Map(data.facilities.map((f) => [f.id, f]));
  const events = currentEvents(data.facilityEvents, date)
    .filter((e) => e.kind === "閉館" || e.kind === "休館" || e.kind === "再開")
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="space-y-3">
      {events.length === 0 && <Empty>閉館・休館・再開の登録がありません。</Empty>}
      <Paged
        items={events}
        render={(e, i) => {
          const f = facilities.get(e.facilityId);
          return (
            <Card key={i}>
              <p className="text-xs text-gray-500">
                {e.kind} ・ {e.date}{e.date > date && "（予定）"}{e.endDate && ` ・ 終了予定 ${e.endDate}`}
              </p>
              <p className="text-sm font-semibold">{e.facilityName || f?.name || e.facilityId}</p>
              <p className="text-xs text-gray-700">
                {e.facilityId ? `${date}時点の状況: ${statusAt(data.facilityEvents, e.facilityId, date).state}` : "施設番号なし"}
                {e.note && ` ・ ${e.note}`}
              </p>
              <SourceNote of={e.provenance} />
            </Card>
          );
        }}
      />
    </div>
  );
}

const DOT = { 導入中: "#4f46e5", 提案中: "#d97706", 未導入: "#6b7280", 解約: "#6b7280", 不明: "#ffffff" };

export function MapTab({ data, date }: TabProps) {
  const { serviceId, picker } = useService(data);
  const [selected, setSelected] = useState("");
  const { open, byPrefecture, points, noPrefecture, noLocation } = coverage({ ...data, serviceId, date });
  const inPrefecture = open.filter((f) => f.prefecture === selected);

  return (
    <div className="space-y-3">
      <div className="sm:max-w-xs">{picker}</div>
      <p className="text-xs text-gray-500">
        数字は「導入中/台帳の施設数」で、「不明」は状況が分からない施設の数です。色が濃いほど導入中が多く、押すと施設を表示します。閉館した施設は含めません。
      </p>
      <SourceList items={data.adoptions.filter((a) => a.serviceId === serviceId)} />
      <Card>
        <div className="hidden md:grid grid-cols-13 gap-0.5 max-w-3xl" style={{ gridTemplateColumns: "repeat(13, minmax(0, 1fr))" }}>
          {PREFECTURES.map((name) => {
            const [col, row] = PREFECTURE_TILES[name];
            const c = byPrefecture.get(name);
            const rate = c && c.unknown < c.total ? c.adopted / c.total : null;
            return (
              <button
                key={name}
                onClick={() => setSelected(name)}
                aria-label={`${name} ${c ? `導入中${c.adopted} 施設${c.total} 不明${c.unknown}` : "台帳に施設なし"}`}
                className={`aspect-square rounded text-[10px] lg:text-xs leading-tight border ${selected === name ? "border-gray-900" : "border-gray-200"}`}
                style={{
                  gridColumn: col + 1,
                  gridRow: row + 1,
                  backgroundColor: rate === null ? "#f9fafb" : `rgba(79,70,229,${0.08 + rate * 0.6})`,
                }}
              >
                {name === "北海道" ? name : name.slice(0, -1)}
                <br />
                {c ? (rate === null ? "?" : `${c.adopted}/${c.total}`) : "-"}
                {c && c.unknown > 0 && <span className="block text-amber-800">不明{c.unknown}</span>}
              </button>
            );
          })}
        </div>
        <ul className="md:hidden space-y-1">
          {PREFECTURES.filter((name) => byPrefecture.has(name)).map((name) => {
            const c = byPrefecture.get(name)!;
            return (
              <li key={name}>
                <button
                  onClick={() => setSelected(name)}
                  aria-pressed={selected === name}
                  className={`w-full flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border text-sm text-left ${selected === name ? "border-gray-900" : "border-gray-200"}`}
                >
                  <span>{name} ›</span>
                  <span className="text-xs">
                    導入中 {c.unknown < c.total ? c.adopted : "不明"} / 施設 {c.total}
                    {c.unknown > 0 && <span className="text-amber-800 ml-2">状況不明 {c.unknown}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {byPrefecture.size === 0 && <p className="text-sm text-gray-500">都道府県の分かる施設がありません。</p>}
        {noPrefecture > 0 && <p className="text-xs text-amber-700 mt-2">都道府県が不明の{noPrefecture}件は図にありません</p>}
      </Card>

      {selected && (
        <Card>
          <p className="text-sm font-semibold mb-2">{selected}（{inPrefecture.length}件）</p>
          <Paged
            key={selected}
            items={inPrefecture}
            render={(f) => <FacilityDetail key={f.id} facility={f} data={data} date={date} />}
          />
        </Card>
      )}

      <Card>
        <p className="text-sm font-semibold mb-1">位置の分布</p>
        <p className="text-xs text-gray-500 mb-2">
          紫: 導入中 / 橙: 提案中 / 灰: 未導入・解約 / 白: 不明
          {noLocation > 0 && ` ・ 緯度経度が無い${noLocation}件は出ていません`}
        </p>
        {points.length === 0 ? (
          <Empty>緯度経度のある施設がありません。</Empty>
        ) : (
          // 外部の地図へ施設の位置を送らないため、自前で点を置く
          <svg viewBox="0 0 240 230" className="w-full max-w-lg bg-gray-50 rounded" role="img" aria-label="施設の位置の分布">
            {points.map(({ facility: f, state }) => (
              <circle
                key={f.id}
                cx={(f.lng! - 122) * 10}
                cy={(46 - f.lat!) * 10}
                r={2}
                fill={DOT[state ?? "不明"]}
                stroke="#4b5563"
                strokeWidth={0.4}
              >
                <title>{f.name}</title>
              </circle>
            ))}
          </svg>
        )}
      </Card>
    </div>
  );
}

function SimilarityReasons({ similarity }: { similarity: Similarity }) {
  return (
    <>
      <Reasons items={similarity.same} />
      <Reasons items={similarity.different} tone="text-gray-500" />
      {similarity.unknown.length > 0 && <p className="text-xs text-amber-700">不明: {similarity.unknown.join("・")}</p>}
    </>
  );
}

function CompareValues({ facility: f }: { facility: Facility }) {
  return (
    <p className="text-xs text-gray-600">
      {f.prefecture || "都道府県不明"} ・ {f.type || "タイプ不明"} ・ {f.rooms === null ? "客室数不明" : `${f.rooms}室`} ・{" "}
      価格帯 {f.priceRange || "不明"} ・ 温泉 {f.onsen || "不明"}
    </p>
  );
}

export function SimilarTab({ data }: TabProps) {
  const { facility: base, picker } = useFacility(data);
  const list = base ? similarFacilities(base, data.facilities) : [];

  return (
    <div className="space-y-3">
      <div className="sm:max-w-md">{picker}</div>
      {!base ? (
        <Empty>該当する施設がありません。</Empty>
      ) : (
        <>
          <Card>
            <p className="text-sm font-semibold">基準: {base.name}</p>
            <CompareValues facility={base} />
            <SourceNote of={base.provenance} />
          </Card>
          {list.length === 0 && <Empty>2つ以上の条件が一致する施設がありません。</Empty>}
          <Paged
            key={base.id}
            items={list}
            size={20}
            render={({ facility: f, similarity }) => (
              <Card key={f.id}>
                <p className="text-sm font-semibold">{f.name}</p>
                <CompareValues facility={f} />
                <SimilarityReasons similarity={similarity} />
                <SourceNote of={f.provenance} />
              </Card>
            )}
          />
        </>
      )}
    </div>
  );
}

export function CaseTab({ data, date }: TabProps) {
  const { serviceId, picker } = useService(data);
  const list = facilitiesLikeCases({ ...data, serviceId, date });

  return (
    <div className="space-y-3">
      <div className="sm:max-w-xs">{picker}</div>
      {list.length === 0 && <Empty>事例と2つ以上の条件が一致する施設がありません。</Empty>}
      <Paged
        key={serviceId}
        items={list}
        render={({ facility: f, caseStudy, similarity }) => (
          <Card key={f.id}>
            <p className="text-sm font-semibold">{f.name}</p>
            <CompareValues facility={f} />
            <p className="text-xs mt-1">
              似ている事例: {caseStudy.url ? <ExternalLink href={caseStudy.url}>{caseStudy.title}</ExternalLink> : caseStudy.title}
            </p>
            <SimilarityReasons similarity={similarity} />
            <p><SourceNote of={caseStudy.provenance} label="事例" /></p>
            <p><SourceNote of={f.provenance} label="施設情報" /></p>
            {f.crmUrl && <p className="text-xs"><ExternalLink href={f.crmUrl}>CRMで見る</ExternalLink></p>}
          </Card>
        )}
      />
    </div>
  );
}
