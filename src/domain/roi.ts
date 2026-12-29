// 導入効果の試算（ADD-081）。数字はすべて画面で入れた前提から出し、既定の効果は持たない

export interface RoiInput {
  monthlyFee: number | null;
  initialFee: number | null;
  price: number | null; // 予約1件の単価
  marginRate: number | null; // 単価のうち手元に残る割合（%）
  extraBookings: number | null; // 導入で増えると仮定する月の件数
}

export interface RoiResult {
  neededBookings: number | null; // 月額をまかなうのに必要な件数
  monthlyGain: number | null; // 月の差し引き（円）
  paybackMonths: number | null;
  notes: string[];
}

export function simulate(input: RoiInput): RoiResult {
  const valid = (v: number | null): v is number => v !== null && Number.isFinite(v) && v >= 0;
  const { monthlyFee, initialFee, price, marginRate, extraBookings } = input;
  const notes: string[] = [];
  const perBooking = valid(price) && valid(marginRate) && marginRate <= 100 ? (price * marginRate) / 100 : null;
  if (!perBooking) notes.push("予約単価と、残る割合（0より大きく100以下）を入れてください");
  if (!valid(monthlyFee)) notes.push("月額費用を入れてください");

  const neededBookings = perBooking && valid(monthlyFee) ? Math.max(0, Math.ceil(monthlyFee / perBooking - 1e-9)) : null;
  const monthlyGain =
    perBooking && valid(monthlyFee) && valid(extraBookings) ? perBooking * extraBookings - monthlyFee : null;

  let paybackMonths: number | null = null;
  if (monthlyGain !== null && valid(initialFee)) {
    if (initialFee === 0 && monthlyGain >= 0) paybackMonths = 0;
    else if (monthlyGain > 0) paybackMonths = Math.ceil(initialFee / monthlyGain - 1e-9);
    else notes.push("この前提では初期費用を回収できません");
  }
  return { neededBookings, monthlyGain, paybackMonths, notes };
}
