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
  サイトの確認対象: ["施設番号", "区分", "URL", "取得元番号"],
  サイト確認: ["施設番号", "区分", "URL", "結果", "ページ名", "スマホ指定", "言語", "リンク", "電話番号", ...SOURCE_COLUMNS],
  掲載情報: ["施設番号", "媒体", "施設名", "電話番号", "URL", ...SOURCE_COLUMNS],
  予約エンジン対応表: ["予約エンジン名", "URLの特徴"],
  競合施設: ["施設番号", "競合施設番号"],
  料金記録: ["施設番号", "販売先", "宿泊日", "人数", "食事", "取消条件", "料金", "空室", ...SOURCE_COLUMNS],
  施設のIT: ["施設番号", "項目", "内容", ...SOURCE_COLUMNS],
  相性条件: ["サービス番号", "項目", "判定", "値"],
  口コミ集計: ["施設番号", "媒体", "対象月", "件数", "平均点", "外国語件数", ...SOURCE_COLUMNS],
  口コミ要点: ["施設番号", "対象月", "分類", "件数", "要点", ...SOURCE_COLUMNS],
  不満と商材: ["分類", "サービス番号", "提案メモ"],
  OTA診断: ["施設番号", "診断日", "診断シートURL"],
  事例の公開: ["事例番号", "社外公開", "確認日"],
  競合比較: ["サービス番号", "比較項目", "自社の内容", "競合名", "競合の内容", ...SOURCE_COLUMNS],
  提案の数字: ["提案名", "項目", "数値", "単位", "区分", "有効期限", ...SOURCE_COLUMNS],
  目標: ["施設番号", "サービス番号", "指標名", "対象月", "目標値", "良い向き"],
  実績: ["施設番号", "指標名", "対象月", "値", "単位", ...SOURCE_COLUMNS],
};

function setupSheets() {
  // 二重に実行すると見出しが二重になるので、1つずつ動かす
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    addHeaders_();
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
}

function addHeaders_() {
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
