"use client";

// 施設1件の内訳。役割ごとの組織（ADD-009）と導入状況を、基準日の時点で出す
import { adoptionAt } from "@/domain/adoption";
import { statusAt } from "@/domain/facilityStatus";
import { relationsAt } from "@/domain/relations";
import { ROLES, type Facility } from "@/domain/types";
import { ExternalLink, SourceNote, type TabProps } from "./ui";

export default function FacilityDetail({ facility: f, data, date }: TabProps & { facility: Facility }) {
  const relations = relationsAt(data.relations, f.id, date);
  const orgNames = new Map(data.organizations.map((o) => [o.id, o.name]));
  const status = statusAt(data.facilityEvents, f.id, date);

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold text-sm">{f.name}</h3>
        {f.crmUrl && <span className="text-xs"><ExternalLink href={f.crmUrl}>CRMで見る</ExternalLink></span>}
      </div>
      <p className="text-xs text-gray-600 mt-1">
        {f.id} ・ {f.prefecture || "都道府県不明"}{f.city} ・ {f.type || "タイプ不明"} ・{" "}
        {f.rooms === null ? "客室数不明" : `${f.rooms}室`} ・ 営業状況: {status.state}
      </p>
      <p className="mt-1"><SourceNote of={f.provenance} label="基本情報" /></p>

      <details className="mt-2 text-xs">
        <summary className="cursor-pointer text-indigo-600">法人・ブランド・運営と導入状況（{date}時点）</summary>
        <dl className="mt-2 space-y-2">
          {ROLES.map((role) => {
            const found = relations.filter((r) => r.role === role);
            return (
              <div key={role}>
                <dt className="text-gray-500">{role}</dt>
                {found.length === 0 && <dd>不明</dd>}
                {found.map((r, i) => (
                  <dd key={i} className="flex flex-wrap items-center gap-2">
                    <span>{orgNames.get(r.orgId) || r.orgId}</span>
                    <span className="text-gray-500">{r.start || "開始不明"}〜{r.end}</span>
                    <SourceNote of={r.provenance} />
                  </dd>
                ))}
              </div>
            );
          })}
          {data.services.map((s) => {
            const state = adoptionAt(data.adoptions, f.id, s.id, date);
            const record = data.adoptions
              .filter((a) => a.facilityId === f.id && a.serviceId === s.id && a.start <= date)
              .sort((a, b) => b.start.localeCompare(a.start))[0];
            return (
              <div key={s.id}>
                <dt className="text-gray-500">{s.name}</dt>
                <dd className="flex flex-wrap items-center gap-2">
                  <span>{state ?? "不明"}</span>
                  {record && <SourceNote of={record.provenance} />}
                </dd>
              </div>
            );
          })}
        </dl>
      </details>
    </div>
  );
}
