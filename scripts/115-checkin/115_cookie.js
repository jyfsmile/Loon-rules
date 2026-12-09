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
// 新鲜度：已存 Cookie 不满 6 小时视为未失效，直接跳过不抓；
// 超过 6 小时才抓一次对比，抓到了静默保存，只有第一次抓到和失败时才通知。
// 通知规则：成功时静默（只有第一次抓到 Cookie 时弹一次确认）；
// 失败（Cookie 不完整 / 网页版）才通知，同一类失败提醒 1 小时内最多一次。
// 通知里不带 Cookie 的任何值。
//
// 存取键名（与 115_checkin.js 一致）：
//   115_cookie            - 完整 Cookie 字符串
//   115_cookie_at         - 上次更新时间戳（毫秒）
//   115_cookie_notify_at  - 上次发提醒的时间戳（毫秒，节流用）

var COOKIE_KEY = "115_cookie";
var AT_KEY = "115_cookie_at";
var NOTIFY_KEY = "115_cookie_notify_at";
var NOTIFY_INTERVAL = 3600 * 1000; // 同一类失败提醒 1 小时最多一次
var FRESH_INTERVAL = 6 * 3600 * 1000; // 已存 Cookie 6 小时内视为未失效，不重复抓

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
  // 新鲜度检查：已存 Cookie 不满 6 小时视为未失效，直接跳过，不抓也不通知
  var stored = $persistentStore.read(COOKIE_KEY) || "";
  var storedAt = parseInt($persistentStore.read(AT_KEY) || "0", 10) || 0;
  var isFirst = !stored;
  if (!isFirst && Date.now() - storedAt < FRESH_INTERVAL) {
    $done({});
    return;
  }

  var cookieHeader = getHeader($request.headers, "Cookie");
  if (!cookieHeader) {
    $done({});
    return;
  }

  var uid = getCookieValue(cookieHeader, "UID");
  var cid = getCookieValue(cookieHeader, "CID");
  var seid = getCookieValue(cookieHeader, "SEID");

  // 字段不全：不保存、不覆盖已有 Cookie；失败才通知（1 小时内最多一次）
  if (!uid || !cid || !seid) {
    throttledNotify("115 Cookie 未抓全", "缺 UID/CID/SEID", "这次请求里的 Cookie 不完整。请打开 115 App 首页（或刷新一次文件列表）再试。");
    $done({});
    return;
  }

  var ssoent = uid.split("_")[1] || "";

  // 网页版 Cookie（ssoent 为 A1）：签到会失败，不保存；失败才通知
  if (ssoent === "A1") {
    throttledNotify("115 Cookie 是网页版", "签到会失败", "抓到的是浏览器网页版 Cookie，不能用来签到。请打开 115 App（不是浏览器）再试一次。");
    $done({});
    return;
  }

  // 完整 App Cookie：保存最新的完整串（供签到用）。
  // 成功时静默：只有第一次抓到时弹一次确认，之后每 6 小时的对比刷新都不再通知。
  $persistentStore.write(cookieHeader, COOKIE_KEY);
  $persistentStore.write(String(Date.now()), AT_KEY);
  if (isFirst) {
    $notification.post("115 Cookie 已更新", ssoent ? ("App：" + ssoent) : "", "明早 09:00 自动签到。");
  }
  $done({});
})();
