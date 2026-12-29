"use client";

// 市場・施設の各タブで共通の表示部品
import { useState, type ReactNode } from "react";
import type { Provenance, Sourced } from "@/domain/provenance";
import { isInternalUrl, weakestConfidence } from "@/domain/provenance";
import { filterFacilities } from "@/domain/search";
import type { PortalData } from "@/domain/types";

export interface TabProps {
  data: PortalData;
  date: string; // 基準日
}

const BADGE = {
  確認済み: "bg-green-50 text-green-700",
  推定: "bg-yellow-50 text-yellow-700",
  不明: "bg-gray-100 text-gray-600",
} as const;

export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center min-h-11 text-indigo-600 underline underline-offset-2">
      {children} ↗
    </a>
  );
}

/** 値の出典・取得日・確からしさ（ADD-164） */
export function SourceNote({ of, label, external }: { of: Provenance; label?: string; external?: boolean }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500">
      {label && <span>{label}</span>}
      <span className={`px-1.5 py-0.5 rounded ${BADGE[of.confidence]}`}>{of.confidence}</span>
      {!of.sourceUrl ? (
        <span>出典なし</span>
      ) : external && isInternalUrl(of.sourceUrl) ? (
        <span>出典: 社内資料</span>
      ) : (
        <ExternalLink href={of.sourceUrl}>出典</ExternalLink>
      )}
      <span>{of.fetchedOn ? `${of.fetchedOn} 取得` : "取得日不明"}</span>
    </span>
  );
}

/** 複数の記録から作った値の出典。弱いほうの確からしさを示し、内訳は開いて見る */
export function SourceList({ items }: { items: Sourced[] }) {
  if (!items.length) return <span className="text-xs text-gray-500">元の記録なし</span>;
  return (
    <details className="text-xs text-gray-500">
      <summary className="cursor-pointer">
        出典 {items.length}件（いちばん弱い確度: {weakestConfidence(items)}）
      </summary>
      <ul className="mt-1 space-y-1">
        {items.slice(0, 50).map((item, i) => (
          <li key={i}>
            <SourceNote of={item.provenance} />
          </li>
        ))}
      </ul>
      {items.length > 50 && <p>ほか{items.length - 50}件はシートで確認してください</p>}
    </details>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <div className="bg-white rounded-xl border border-gray-200 p-4 text-gray-900">{children}</div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-gray-500 py-8 text-center">{children}</p>;
}

export function Reasons({ items, tone = "text-gray-700" }: { items: string[]; tone?: string }) {
  if (!items.length) return null;
  return (
    <ul className={`list-disc pl-5 text-xs space-y-0.5 ${tone}`}>
      {items.map((r, i) => (
        <li key={i}>{r}</li>
      ))}
    </ul>
  );
}

const FIELD = "text-sm border border-gray-300 rounded-lg px-3 py-2 bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 w-full";

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-gray-600 min-w-0">
      {label}
      {children}
    </label>
  );
}

export function Select({ label, value, onChange, options }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <Field label={label}>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={FIELD}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </Field>
  );
}

export function Input({ label, value, onChange, type = "text", placeholder }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
}) {
  return (
    <Field label={label}>
      <input type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={FIELD} />
    </Field>
  );
}

export const options = (values: readonly string[], all?: string) => [
  ...(all ? [{ value: "", label: all }] : []),
  ...values.map((v) => ({ value: v, label: v })),
];

/** 自社サービスの選択。未選択なら先頭 */
export function useService(data: PortalData) {
  const [selected, setSelected] = useState("");
  const serviceId = selected || data.services[0]?.id || "";
  const picker = (
    <Select
      label="サービス"
      value={serviceId}
      onChange={setSelected}
      options={data.services.map((s) => ({ value: s.id, label: s.name }))}
    />
  );
  return { serviceId, picker };
}

// タブを切り替えても同じ施設を見られるように覚えておく
let lastFacility = "";

/** 施設の選択。名前や番号で絞り込める。未選択なら先頭 */
export function useFacility(data: PortalData) {
  const [selected, setSelected] = useState(lastFacility);
  const [keyword, setKeyword] = useState("");
  const facility = data.facilities.find((f) => f.id === selected) ?? data.facilities[0] ?? null;
  const matches = filterFacilities(data.facilities, keyword);
  const choose = (id: string) => { lastFacility = id; setSelected(id); };
  const search = (value: string) => {
    setKeyword(value);
    // 絞り込みで今の施設が外れたら、先頭の候補に移る
    const found = filterFacilities(data.facilities, value);
    if (found.length && !found.some((f) => f.id === facility?.id)) choose(found[0].id);
  };
  const shown = matches.length ? matches : facility ? [facility] : [];
  const picker = (
    <div className="space-y-2">
      <Input label="施設を絞り込む（名前・番号）" value={keyword} onChange={search} />
      {keyword && !matches.length && <p className="text-xs text-amber-700">該当する施設がありません</p>}
      <Select
        label="施設"
        value={facility?.id ?? ""}
        onChange={choose}
        options={shown.map((f) => ({ value: f.id, label: `${f.name}（${f.id}）` }))}
      />
    </div>
  );
  return { facility, picker };
}

/** 長い一覧を少しずつ出す */
export function Paged<T>({ items, render, size = 30 }: { items: T[]; render: (item: T, i: number) => ReactNode; size?: number }) {
  const [limit, setLimit] = useState(size);
  return (
    <div className="space-y-3">
      {items.slice(0, limit).map(render)}
      {items.length > limit && (
        <button
          onClick={() => setLimit(limit + size)}
          className="w-full border border-gray-300 rounded-lg py-2 text-sm text-gray-700 bg-white hover:bg-gray-50"
        >
          さらに表示（残り{items.length - limit}件）
        </button>
      )}
    </div>
  );
}

export const percent = (rate: number | null) => (rate === null ? "不明" : `${Math.round(rate * 100)}%`);
