// スプレッドシートに紐づく Apps Script。メニューから setupSheets を1回実行すると、
// 足りないシートと見出しを作る。ある見出しは消さず、既存の行は変えない。
// 列の定義は src/lib/sheetSchema.ts と同じにする（テストで照合している）

const SOURCE_COLUMNS = ["出典URL", "取得日", "確度"];

const SHEETS = {
  施設台帳: ["施設番号", "施設名", "都道府県", "市区町村", "緯度", "経度", "施設タイプ", "客室数", "価格帯", "温泉", "CRM参照URL", ...SOURCE_COLUMNS],
  組織: ["組織番号", "組織名", "種別", ...SOURCE_COLUMNS],
  施設の関係: ["施設番号", "役割", "組織番号", "開始日", "終了日", ...SOURCE_COLUMNS],
  自社サービス: ["サービス番号", "サービス名", "対象施設タイプ", "対象都道府県", "最小客室数", "最大客室数", "準備日数", ...SOURCE_COLUMNS],
  導入状況: ["施設番号", "サービス番号", "状態", "開始日", "終了日", ...SOURCE_COLUMNS],
  導入事例: ["事例番号", "サービス番号", "施設番号", "事例名", "事例URL", ...SOURCE_COLUMNS],
  市場指標: ["指標名", "地域区分", "地域", "対象月", "値", "単位", "母数", ...SOURCE_COLUMNS],
  地域の出来事: ["種類", "都道府県", "市区町村", "名称", "開始日", "終了日", "内容", ...SOURCE_COLUMNS],
  求人: ["施設番号", "職種", "掲載開始日", "掲載終了日", "募集人数", ...SOURCE_COLUMNS],
  補助金: ["補助金番号", "名称", "締切日", "対象都道府県", "対象施設タイプ", "最小客室数", "最大客室数", "対象サービス番号", "条件メモ", ...SOURCE_COLUMNS],
  案件: ["案件番号", "施設番号", "サービス番号", "状態", "CRM参照URL", ...SOURCE_COLUMNS],
  施設の出来事: ["施設番号", "施設名", "都道府県", "種類", "日付", "終了予定日", "メモ", ...SOURCE_COLUMNS],
  収集許可: ["取得元番号", "取得元名", "URL", "目的", "規約URL", "規約確認日", "頻度日数", "状態", "取込先シート", "最終実行日時", "最終結果"],
};

function setupSheets() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SHEETS).forEach(function (name) {
    const sheet = book.getSheetByName(name) || book.insertSheet(name);
    const width = sheet.getLastColumn();
    const header = width ? sheet.getRange(1, 1, 1, width).getDisplayValues()[0].map((h) => h.trim()) : [];
    const missing = SHEETS[name].filter((c) => header.indexOf(c) === -1);
    if (!missing.length) return;

    const needed = width + missing.length;
    if (needed > sheet.getMaxColumns()) sheet.insertColumnsAfter(sheet.getMaxColumns(), needed - sheet.getMaxColumns());
    sheet.getRange(1, width + 1, 1, missing.length).setValues([missing]);
    if (!width) sheet.setFrozenRows(1);

    // 状態は空欄も「停止」。選び間違いを防ぐために選択式にする
    const state = missing.indexOf("状態");
    if (name === "収集許可" && state !== -1) {
      const rule = SpreadsheetApp.newDataValidation().requireValueInList(["停止", "許可"], true).build();
      sheet.getRange(2, width + state + 1, sheet.getMaxRows() - 1, 1).setDataValidation(rule);
    }
  });
}
