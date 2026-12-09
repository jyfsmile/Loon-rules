// 115 Cookie 自动捕获（Loon http-request 脚本）
//
// 用法：导入 115-checkin.plugin 后，只要正常打开 115 App，
// 本脚本就会命中 115 App 启动时发往 proapi.115.com 的请求，
// 从请求头里取出 Cookie 存进 Loon，供每日签到脚本使用。
//
// 匹配说明：
//   - 只匹配 proapi.115.com（115 App 的原生接口域名）。
//     App 启动时会请求该域名下的接口（拉用户信息、文件列表等），
//     这些请求头里带的都是 App 的 Cookie。
//   - 不匹配 webapi.115.com / 115.com 网页版：
//     p115client 明确注明签到不要用网页版 Cookie，会失败。
//     万一抓到网页版 Cookie（UID 里 ssoent 为 A1），本脚本不会保存，
//     还会提醒用户去打开 115 App。
//
// Cookie 字段要求：必须同时有 UID、CID、SEID 才保存；
// 缺字段时不覆盖已存的完整 Cookie，避免把好的 Cookie 冲掉。
// 通知做了节流：提醒类通知同一类 1 小时内最多发一次；
// “Cookie 已更新”成功通知只在 UID/CID/SEID 变了、且距离上次超过 6 小时才发，
// 避免打开一次 App 连弹好几次。通知里不带 Cookie 的任何值。
//
// 存取键名（与 115_checkin.js 一致）：
//   115_cookie            - 完整 Cookie 字符串
//   115_cookie_at         - 上次更新时间戳（毫秒）
//   115_cookie_notify_at  - 上次发提醒的时间戳（毫秒，节流用）

var COOKIE_KEY = "115_cookie";
var AT_KEY = "115_cookie_at";
var NOTIFY_KEY = "115_cookie_notify_at";
var NOTIFY_INTERVAL = 3600 * 1000; // 同一类提醒 1 小时最多一次
var OK_KEY = "115_cookie_ok_at";
var OK_INTERVAL = 6 * 3600 * 1000; // 成功通知 6 小时最多一次

function getCookieValue(cookieStr, name) {
  var m = cookieStr.match(new RegExp("(?:^|;\\s*)" + name + "=([^;]+)"));
  return m ? m[1] : "";
}

function getHeader(headers, name) {
  if (!headers) return "";
  var lower = name.toLowerCase();
  for (var k in headers) {
    if (k.toLowerCase() === lower) return headers[k] || "";
  }
  return "";
}

function throttledNotify(title, sub, body) {
  var now = Date.now();
  var last = parseInt($persistentStore.read(NOTIFY_KEY) || "0", 10) || 0;
  if (now - last < NOTIFY_INTERVAL) return;
  $persistentStore.write(String(now), NOTIFY_KEY);
  $notification.post(title, sub || "", body || "");
}

(function main() {
  var cookieHeader = getHeader($request.headers, "Cookie");
  if (!cookieHeader) {
    $done({});
    return;
  }

  var uid = getCookieValue(cookieHeader, "UID");
  var cid = getCookieValue(cookieHeader, "CID");
  var seid = getCookieValue(cookieHeader, "SEID");

  // 字段不全：不保存、不覆盖已有 Cookie
  if (!uid || !cid || !seid) {
    var stored = $persistentStore.read(COOKIE_KEY) || "";
    if (!stored) {
      throttledNotify("115 Cookie 未抓全", "缺 UID/CID/SEID", "这次请求里的 Cookie 不完整。请打开 115 App 首页（或刷新一次文件列表）再试。");
    }
    $done({});
    return;
  }

  var ssoent = uid.split("_")[1] || "";

  // 网页版 Cookie（ssoent 为 A1）：签到会失败，不保存
  if (ssoent === "A1") {
    var storedNow = $persistentStore.read(COOKIE_KEY) || "";
    var storedUid = getCookieValue(storedNow, "UID");
    var storedSsoent = storedUid ? (storedUid.split("_")[1] || "") : "";
    if (!storedNow || storedSsoent === "A1") {
      throttledNotify("115 Cookie 是网页版", "签到会失败", "抓到的是浏览器网页版 Cookie，不能用来签到。请打开 115 App（不是浏览器）再试一次。");
    }
    $done({});
    return;
  }

  // App 的 Cookie：只有 UID/CID/SEID 其中之一变了才算“更新”。
  // 115 每次请求带的完整 Cookie 字符串都可能有细微差别（字段顺序、附加字段），
  // 直接比整串会导致打开一次 App 连弹好几次通知。
  // 每次都保存最新的完整 Cookie（供签到用），但“已更新”通知只在关键字段变了、
  // 且距离上次成功通知超过 6 小时才发一次。
  var oldCookie = $persistentStore.read(COOKIE_KEY) || "";
  var oldUid = getCookieValue(oldCookie, "UID");
  var oldCid = getCookieValue(oldCookie, "CID");
  var oldSeid = getCookieValue(oldCookie, "SEID");
  var changed = (!oldCookie || uid !== oldUid || cid !== oldCid || seid !== oldSeid);
  $persistentStore.write(cookieHeader, COOKIE_KEY);
  $persistentStore.write(String(Date.now()), AT_KEY);
  if (changed) {
    var nowOk = Date.now();
    var lastOk = parseInt($persistentStore.read(OK_KEY) || "0", 10) || 0;
    if (nowOk - lastOk >= OK_INTERVAL) {
      $persistentStore.write(String(nowOk), OK_KEY);
      $notification.post("115 Cookie 已更新", ssoent ? ("App：" + ssoent) : "", "明早 09:00 自动签到。");
    }
  }
  $done({});
})();
