// 任意で使う公開ページの確認。「サイトの確認対象」のうち、「収集許可」で許可した取得元と
// 同じホストのページだけを GET で読み、「サイト確認」に1行ずつ追記する。入力や予約の操作はしない

const SITE_SHEET = "サイト確認";
const SITE_TARGET_SHEET = "サイトの確認対象";
const MAX_PAGES_PER_RUN = 30;
const MAX_REDIRECTS = 3;
const MAX_LINKS_LENGTH = 40000; // セルの上限（5万字）より手前で切る

function hostOf(url) {
  // ユーザー名・ポート付きや、ホスト名として読めないものは空（＝読まない）
  const m = String(url).match(/^https:\/\/([a-z0-9\-]+(?:\.[a-z0-9\-]+)+)(?:[\/?#][^\s\\]*)?$/i);
  return m ? m[1].toLowerCase() : "";
}

/** 相対のリンクを絶対URLにする。http(s) 以外は空 */
function absoluteUrl(href, base) {
  const v = String(href).trim().replace(/&amp;/g, "&");
  if (/\s/.test(v) || !v) return "";
  if (/^https?:\/\//i.test(v)) return v;
  if (/^\/\//.test(v)) return "https:" + v;
  if (/^[a-z][a-z0-9+.\-]*:/i.test(v) || v.charAt(0) === "#") return "";
  const root = base.match(/^https?:\/\/[^\/?#]+/i)[0];
  if (v.charAt(0) === "/") return root + v;
  const path = base.slice(root.length).replace(/[?#].*$/, "").replace(/[^\/]*$/, "");
  return root + (path || "/") + v.replace(/^\.\//, "");
}

/** HTML から判定の材料だけを抜き出す。本文は持たない */
function pageFacts(html, url) {
  const source = String(html).replace(/<!--[\s\S]*?-->/g, "");
  const attr = (tag, name) => {
    const m = tag.match(new RegExp("\\s" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>\"']+))", "i"));
    return m ? m[1] || m[2] || m[3] || "" : "";
  };
  const tags = source.match(/<(?:html|meta|a|area|link|iframe|form|script)\b[^>]*>/gi) || [];
  const languages = {};
  const links = {};
  const phones = {};
  let viewport = "無";
  tags.forEach(function (tag) {
    const name = tag.slice(1).match(/^[a-z]+/i)[0].toLowerCase();
    if (name === "html" && attr(tag, "lang")) languages[attr(tag, "lang").toLowerCase()] = true;
    if (name === "meta" && attr(tag, "name").toLowerCase() === "viewport") viewport = "有";
    if (name === "link") {
      const lang = attr(tag, "hreflang");
      if (lang && lang !== "x-default") languages[lang.toLowerCase()] = true;
      return;
    }
    const href = attr(tag, name === "iframe" || name === "script" ? "src" : name === "form" ? "action" : "href");
    if (/^tel:/i.test(href)) phones[href.slice(4).replace(/[^\d+\-]/g, "")] = true;
    const absolute = href ? absoluteUrl(href, url) : "";
    if (absolute) links[absolute] = true;
  });
  const title = source.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  let joined = "";
  let cut = false;
  Object.keys(links).forEach(function (link) {
    if (joined.length + link.length < MAX_LINKS_LENGTH) joined += (joined ? " " : "") + link;
    else cut = true;
  });
  // 末尾の … は「全部は残せていない」の印（site.ts が読む）
  if (cut) joined += " …";
  return {
    ページ名: title ? title[1].replace(/\s+/g, " ").trim().slice(0, 200) : "",
    スマホ指定: viewport,
    言語: Object.keys(languages).join("、"),
    リンク: joined,
    電話番号: Object.keys(phones).filter(Boolean).join("、"),
  };
}

/** 同じホスト内の転送だけを追う。別のホストは許可していないので読まない */
function fetchPage_(url) {
  let current = url;
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    let response;
    try {
      response = UrlFetchApp.fetch(current, { followRedirects: false, muteHttpExceptions: true });
    } catch (e) {
      return { 結果: "接続失敗" };
    }
    const code = response.getResponseCode();
    if (code >= 300 && code < 400) {
      const headers = response.getHeaders();
      const next = absoluteUrl(headers["Location"] || headers["location"] || "", current);
      if (!hostOf(next) || hostOf(next) !== hostOf(url)) return { 結果: String(code) };
      current = next;
      continue;
    }
    if (code !== 200) return { 結果: String(code) };
    const headers = response.getHeaders();
    const type = String(headers["Content-Type"] || headers["content-type"] || "");
    const body = response.getContentText();
    // HTML でなければ開けたことだけを残し、中身は判定しない
    if (type ? !/html/i.test(type) : !/<html[\s>]/i.test(body)) return { 結果: "200" };
    const facts = pageFacts(body, current);
    facts["結果"] = "200";
    return facts;
  }
  return { 結果: "301" };
}

/** 許可した取得元の行1つ分。戻り値は追記した件数 */
function collectSites_(book, source, today) {
  const host = hostOf(source["URL"]);
  const targets = book.getSheetByName(SITE_TARGET_SHEET);
  const out = book.getSheetByName(SITE_SHEET);
  if (!targets || !out) throw new Error("シートが無い");
  const values = targets.getDataRange().getDisplayValues();
  const header = values[0].map((h) => h.trim());
  const pages = values.slice(1)
    .map(function (row) {
      const page = {};
      header.forEach((h, c) => (page[h] = String(row[c]).trim()));
      return page;
    })
    .filter((p) => p["取得元番号"] === source["取得元番号"] && p["施設番号"] && p["区分"] && host && hostOf(p["URL"]) === host);
  if (!pages.length) return 0;

  const outValues = out.getDataRange().getDisplayValues();
  const outHeader = outValues[0].map((h) => h.trim());
  const keyOf = (get) => JSON.stringify(["施設番号", "区分", "URL"].map((c) => comparable(get(c))));
  const checked = {};
  outValues.slice(1).forEach(function (row) {
    const key = keyOf((c) => row[outHeader.indexOf(c)]);
    const day = toDay(row[outHeader.indexOf("取得日")]);
    if (!checked[key] || day > checked[key]) checked[key] = day;
  });
  // 未確認・確認が古いものから読み、1回の上限を超えても順番に回るようにする
  const lastDay = (p) => checked[keyOf((c) => p[c])] || "";
  pages.sort((a, b) => lastDay(a).localeCompare(lastDay(b)));
  const rows = pages.slice(0, MAX_PAGES_PER_RUN).map(function (page) {
    const record = fetchPage_(page["URL"]);
    ["施設番号", "区分", "URL"].forEach((c) => (record[c] = page[c]));
    record["出典URL"] = page["URL"];
    record["取得日"] = today;
    record["確度"] = "推定";
    return outHeader.map((c) => escapeCell(record[c] === undefined ? "" : record[c]));
  });
  const range = out.getRange(out.getLastRow() + 1, 1, rows.length, rows[0].length);
  range.setNumberFormat("@");
  range.setValues(rows);
  return rows.length;
}
