// 任意で使う収集。「収集許可」の状態が「許可」の取得元だけを読み、CSVの新しい行を追記する。
// 既存の行は書き換えない。営業先への登録や送信はしない

// 取込先と、同じ行かどうかを見分ける列。ここに無いシートへは書かない
const TARGETS = {
  市場指標: ["指標名", "地域区分", "地域", "対象月"],
  地域の出来事: ["都道府県", "名称", "開始日"],
  求人: ["施設番号", "職種", "掲載開始日"],
  補助金: ["補助金番号"],
  施設の出来事: ["施設番号", "施設名", "種類", "日付"],
  // 取るたびに値が変わるものは、取得日が違えば別の行として残す
  料金記録: ["施設番号", "販売先", "宿泊日", "人数", "食事", "取消条件", "取得日"],
  掲載情報: ["施設番号", "媒体", "取得日"],
  口コミ集計: ["施設番号", "媒体", "対象月", "取得日"],
};
const MAX_ROWS_PER_RUN = 1000;

function toDay(value) {
  const m = String(value).trim().match(/^(\d{4})[-/](\d{1,2})(?:[-/](\d{1,2}))?/);
  if (!m) return String(value).trim();
  return m[1] + "-" + ("0" + m[2]).slice(-2) + (m[3] ? "-" + ("0" + m[3]).slice(-2) : "");
}

/** 動かさない理由。動かしてよければ空文字 */
function sourceBlockReason(source, today) {
  if (source["状態"] !== "許可") return "停止中";
  const missing = ["取得元番号", "URL", "目的", "規約URL", "規約確認日", "頻度日数", "取込先シート"].filter((c) => !source[c]);
  if (missing.length) return "未記入: " + missing.join("、");
  if (!hostOf(source["URL"])) return "URLは https://ホスト名/ の形にする（ポート・ユーザー名は不可）";
  if (!TARGETS.hasOwnProperty(source["取込先シート"]) && source["取込先シート"] !== "サイト確認") return "取込先にできないシート";
  const days = Number(source["頻度日数"]);
  if (!(days >= 1)) return "頻度日数は1以上";
  const last = Date.parse(toDay(source["最終実行日時"]));
  if (!isNaN(last) && (Date.parse(today) - last) / 86400000 < days) return "次の実行日の前";
  return "";
}

/** 外から来た値を数式として実行させない */
function escapeCell(value) {
  const v = String(value);
  // @書式で ' が文字として残る場合に備え、画面側（sheetTable.ts）で外して読む
  return /^[=+\-@\t\r]/.test(v) && !/^[+-]?\d+(\.\d+)?$/.test(v) ? "'" + v : v;
}

/** 比べるための形にそろえる。日付だけの値は書き方の違いを無視する */
function comparable(value) {
  const v = String(value === undefined ? "" : value).trim().replace(/^'(?=[=+\-@\t\r])/, "");
  return /^\d{4}[-/]\d{1,2}([-/]\d{1,2})?$/.test(v) ? toDay(v) : v;
}

/** 対象月は日付で来ても YYYY-MM にする（月末日のままだと画面が読めない） */
function toMonth(value) {
  return /^\d{4}[-/]\d{1,2}([-/]\d{1,2})?$/.test(value) ? toDay(value).slice(0, 7) : value;
}

/** 追記する行を作る。見出しの名前で対応づけるので、列の順番は問わない */
function planRows(target, existing, csv, sourceUrl, today) {
  const header = existing[0].map((h) => String(h).trim());
  const csvHeader = (csv[0] || []).map((h) => String(h).replace(/^\uFEFF/, "").trim());
  const keys = TARGETS[target];
  const lacking = keys.concat(["出典URL", "取得日", "確度"]).filter((c) => header.indexOf(c) === -1)
    .concat(keys.filter((c) => c !== "取得日" && csvHeader.indexOf(c) === -1));
  if (lacking.length) throw new Error("列が足りない: " + lacking.join("、"));

  const keyOf = (get) =>
    JSON.stringify(keys.map((c) => (c === "対象月" ? toMonth(comparable(get(c))).slice(0, 7) : toDay(comparable(get(c))))));
  const cellOf = (row, c) => String(row[header.indexOf(c)] || "");
  const history = {};
  existing.slice(1).forEach(function (row) {
    const key = keyOf((c) => cellOf(row, c));
    (history[key] = history[key] || []).push(row);
  });
  // 同じ行の中で取得日がいちばん新しいもの。同じ日なら下の行
  const newest = (list) => list.reduce((a, b) => (!a || toDay(cellOf(b, "取得日")) >= toDay(cellOf(a, "取得日")) ? b : a), null);
  const compared = csvHeader.filter((c) => header.indexOf(c) !== -1 && keys.indexOf(c) === -1 && ["出典URL", "取得日", "確度"].indexOf(c) === -1);

  const rows = [];
  const seen = {};
  for (let i = 1; i < csv.length && rows.length < MAX_ROWS_PER_RUN; i++) {
    const line = csv[i];
    const get = (c) => (csvHeader.indexOf(c) === -1 ? "" : String(line[csvHeader.indexOf(c)] || "").trim());
    if (keys.every((c) => c === "取得日" || !get(c))) continue;
    const key = keyOf((c) => (c === "取得日" ? today : get(c)));
    if (seen[key]) continue;
    seen[key] = true;
    const url = /^https?:\/\/\S+$/.test(get("出典URL")) ? get("出典URL") : sourceUrl;
    const past = history[key] || [];
    // この取得元が前に書いた内容と比べる。人が別の出典で足した訂正は、取り直しで上書きしない
    const same = past.filter((row) => comparable(cellOf(row, "出典URL")) === url);
    const previous = newest(same.length ? same : past);
    const value = (c) => (c === "対象月" ? toMonth(get(c)) : get(c));
    if (previous && compared.every((c) => comparable(value(c)) === comparable(cellOf(previous, c)))) continue;
    rows.push(header.map(function (column) {
      if (column === "出典URL") return escapeCell(url);
      if (column === "取得日") return today;
      // 自動で集めた値は、人が見るまで「確認済み」にしない
      if (column === "確度") return get(column) === "不明" ? "不明" : "推定";
      // CSVに無い列は、前の行の値を引き継ぐ
      if (csvHeader.indexOf(column) === -1) return previous ? escapeCell(comparable(cellOf(previous, column))) : "";
      return escapeCell(value(column));
    }));
  }
  return rows;
}

function collectOne_(book, source, today) {
  if (source["取込先シート"] === "サイト確認") return collectSites_(book, source, today);
  const response = UrlFetchApp.fetch(source["URL"], { followRedirects: false, muteHttpExceptions: true });
  // 転送先は許可した取得元ではないので追わない
  if (response.getResponseCode() !== 200) throw new Error("取得に失敗（" + response.getResponseCode() + "）");
  const sheet = book.getSheetByName(source["取込先シート"]);
  if (!sheet) throw new Error("取込先シートが無い");
  const csv = Utilities.parseCsv(response.getContentText());
  const rows = planRows(source["取込先シート"], sheet.getDataRange().getDisplayValues(), csv, source["URL"], today);
  if (rows.length) {
    const range = sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, rows[0].length);
    range.setNumberFormat("@");
    range.setValues(rows);
  }
  return rows.length;
}

function runCollection() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const book = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = book.getSheetByName("収集許可");
    if (!sheet) return;
    const today = Utilities.formatDate(new Date(), "Asia/Tokyo", "yyyy-MM-dd");

    // 実行中に行が動いたり停止されたりするので、毎回読み直して取得元番号で探す
    const read = function () {
      const values = sheet.getDataRange().getDisplayValues();
      const header = values[0].map((h) => h.trim());
      const sources = values.slice(1).map(function (row, i) {
        const source = { line: i + 2 };
        header.forEach((h, c) => (source[h] = String(row[c]).trim()));
        return source;
      });
      return { header: header, sources: sources };
    };
    // 番号が無い・重複している行は、書き戻し先を決められないので動かさない
    const find = function (table, id) {
      const found = table.sources.filter((s) => s["取得元番号"] === id);
      return id && found.length === 1 ? found[0] : null;
    };

    read().sources.map((s) => s["取得元番号"]).forEach(function (id) {
      const before = read();
      const source = find(before, id);
      if (!source || before.header.indexOf("最終実行日時") === -1 || before.header.indexOf("最終結果") === -1) return;
      if (sourceBlockReason(source, today)) return;
      let message;
      try {
        message = collectOne_(book, source, today) + "件を追記";
      } catch (e) {
        message = "失敗: " + e.message;
      }
      const after = read();
      const target = find(after, id);
      if (!target) return;
      // 失敗しても実行日は残し、次の実行日まで取り直さない
      sheet.getRange(target.line, after.header.indexOf("最終実行日時") + 1).setValue(today);
      sheet.getRange(target.line, after.header.indexOf("最終結果") + 1).setValue(escapeCell(message));
    });
  } finally {
    lock.releaseLock();
  }
}

/** 自動実行を使うときだけ、手で1回実行する */
function installDailyTrigger() {
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === "runCollection")
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("runCollection").timeBased().everyDays(1).atHour(6).create();
}
