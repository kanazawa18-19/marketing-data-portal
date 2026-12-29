// 料金・空室の比較（ADD-013/014）。宿泊日・人数・食事・取消条件がそろわない価格は比べない
import { daysBetween } from "./dates";
import { isUnknown, latestBy } from "./records";
import type { Price } from "./types";

/** 料金は動くので、取った日が離れすぎた記録どうしは比べない */
export const MAX_FETCH_GAP_DAYS = 3;

const condition = (p: Price) => [p.stayDate, p.guests, p.meal, p.cancel];
const complete = (p: Price) => p.guests !== null && !isUnknown(p.meal) && !isUnknown(p.cancel);

export interface PriceRow {
  base: Price;
  other: Price;
  difference: number | null; // other - base（円）。比べられなければ null
  reason: string;
}

function compare(base: Price, other: Price): PriceRow {
  const a = base.provenance.fetchedOn;
  const b = other.provenance.fetchedOn;
  let reason = "";
  if (!a || !b) reason = "取得日が不明";
  else if (Math.abs(daysBetween(a, b)) > MAX_FETCH_GAP_DAYS) reason = `取得日が${Math.abs(daysBetween(a, b))}日離れている`;
  else if (base.vacancy === "無" || other.vacancy === "無") reason = "満室を含む";
  else if (base.price === null || other.price === null) reason = "料金が取れていない";
  return { base, other, reason, difference: reason ? null : other.price! - base.price! };
}

/** 基準日以降の宿泊日で、条件がそろった記録の最新 */
function usable(prices: Price[], date: string) {
  const own = latestBy(prices.filter((p) => p.stayDate >= date), (p) => [p.facilityId, p.channel, ...condition(p)], date);
  return { records: own.filter(complete), incomplete: own.filter((p) => !complete(p)).length };
}

/** unpaired は、同じ条件の比較相手が無かった記録の数 */
function pair(records: Price[], isBase: (p: Price) => boolean, isOther: (p: Price, base: Price) => boolean) {
  const paired = new Set<Price>();
  const rows = records
    .filter(isBase)
    .flatMap((base) => {
      const key = JSON.stringify(condition(base));
      return records.filter((p) => JSON.stringify(condition(p)) === key && isOther(p, base)).map((p) => {
        paired.add(base).add(p);
        return compare(base, p);
      });
    })
    .sort((x, y) => x.base.stayDate.localeCompare(y.base.stayDate));
  return { rows, unpaired: records.length - paired.size };
}

/** 公式サイトと予約サイトの価格差（ADD-014） */
export function channelGaps(prices: Price[], facilityId: string, date: string) {
  const { records, incomplete } = usable(prices.filter((p) => p.facilityId === facilityId), date);
  return { ...pair(records, (p) => p.channel === "公式", (p) => p.channel !== "公式"), incomplete };
}

/** 競合との比較（ADD-013）。販売先も同じものどうしで比べる */
export function competitorPrices(prices: Price[], facilityId: string, competitorIds: string[], date: string) {
  const ids = new Set([facilityId, ...competitorIds]);
  const { records, incomplete } = usable(prices.filter((p) => ids.has(p.facilityId)), date);
  const result = pair(
    records,
    (p) => p.facilityId === facilityId,
    (p, base) => p.facilityId !== facilityId && p.channel === base.channel
  );
  return { ...result, incomplete };
}
