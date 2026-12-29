// 施設のIT構成と自社商材の相性（ADD-020）。満たす・満たさない・分からないの3つ
import { isUnknown, latestBy } from "./records";
import type { FitRule, ItItem, Service } from "./types";

export type Fit = "満たす" | "満たさない" | "分からない";

export interface FitResult {
  service: Service;
  result: Fit;
  reasons: string[];
}

const norm = (v: string) => v.normalize("NFKC").toLowerCase().replace(/\s/g, "");

function judgeRule(rule: FitRule, value: string | undefined): { result: Fit; reason: string } {
  const label = `${rule.item}: ${value || "不明"}（条件: ${rule.mode} ${rule.values.join("・") || "何か使っている"}）`;
  if (!value) return { result: "分からない", reason: label };
  const listed = rule.values.some((v) => norm(v) === norm(value));
  if (rule.mode === "不可") {
    // 値の無い「不可」は条件の書き忘れなので判定しない
    if (!rule.values.length) return { result: "分からない", reason: label };
    return { result: listed ? "満たさない" : "満たす", reason: label };
  }
  const ok = rule.values.length ? listed : norm(value) !== "なし";
  return { result: ok ? "満たす" : "満たさない", reason: label };
}

export function itFit(input: {
  services: Service[];
  rules: FitRule[];
  items: ItItem[];
  facilityId: string;
  detectedEngines: string[];
  date: string;
}): FitResult[] {
  const known = new Map<string, string>();
  // サイトからの推定は、登録した記録が無いときだけ使う
  if (input.detectedEngines.length === 1) known.set("予約エンジン", input.detectedEngines[0]);
  for (const i of latestBy(input.items.filter((i) => i.facilityId === input.facilityId), (i) => [i.item], input.date)) {
    if (!isUnknown(i.value)) known.set(i.item, i.value);
  }

  return input.services.map((service) => {
    const judged = input.rules.filter((r) => r.serviceId === service.id).map((r) => judgeRule(r, known.get(r.item)));
    const result: Fit = !judged.length
      ? "分からない"
      : judged.some((j) => j.result === "満たさない")
        ? "満たさない"
        : judged.some((j) => j.result === "分からない")
          ? "分からない"
          : "満たす";
    return { service, result, reasons: judged.length ? judged.map((j) => j.reason) : ["条件の登録がない"] };
  });
}
