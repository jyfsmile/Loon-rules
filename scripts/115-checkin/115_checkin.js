// 115 网盘每日签到（Loon 定时脚本）
//
// 接口依据：p115client（ChenyangGao，MIT）
//   - 签到信息：GET  https://proapi.115.com/android/2.0/user/points_sign
//   - 每日签到：POST https://proapi.115.com/android/2.0/user/points_sign
//     form 参数：token = sha1("<user_id>-Points_Sign@#115-<秒级时间戳>")
//                 token_time = <秒级时间戳>
//   - user_id 取自 Cookie 里 UID 字段下划线前的数字
//   - 注意：不要用网页版（浏览器）的 Cookie 签到，会失败；必须用 115 App 的 Cookie
//   - Cookie 字段：UID、CID、SEID（由配套的 115_cookie.js 从 115 App 请求里捕获）
//
// Cookie 存取键名（与 115_cookie.js 一致）：
//   115_cookie     - 完整 Cookie 字符串
//   115_last_sign  - 上次签到成功的日期（YYYY-MM-DD）

var API_URL = "https://proapi.115.com/android/2.0/user/points_sign";
// 注意：UA 必须用普通的 "Mozilla/5.0"（与 p115client 默认一致）。
// 之前用的仿 115 客户端 UA（带 115disk/99.99.99.99）会被 115 网关直接以 HTTP 405 拒绝
//（2026-12-10 09:00 首次自动签到因此失败；已用 curl 对照验证：换 UA 立即恢复 200）。
var UA = "Mozilla/5.0";
var COOKIE_KEY = "115_cookie";
var AT_KEY = "115_cookie_at";
var LAST_SIGN_KEY = "115_last_sign";

// ---------- SHA-1（FIPS 180-1，纯 JS 实现，Loon 没有 crypto 模块）----------
function sha1Hex(msg) {
  function rol(n, b) { return (n << b) | (n >>> (32 - b)); }
  var bytes = [];
  var i, c, c2, cp;
  for (i = 0; i < msg.length; i++) {
    c = msg.charCodeAt(i);
    if (c < 0x80) {
      bytes.push(c);
    } else if (c < 0x800) {
      bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    } else if (c >= 0xd800 && c < 0xdc00) {
      c2 = msg.charCodeAt(++i);
      cp = 0x10000 + ((c & 0x3ff) << 10) + (c2 & 0x3ff);
      bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    } else {
      bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
  }
  var bitLen = bytes.length * 8;
  var bitLenHi = Math.floor(bitLen / 0x100000000);
  var bitLenLo = bitLen >>> 0;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  bytes.push((bitLenHi >>> 24) & 0xff, (bitLenHi >>> 16) & 0xff, (bitLenHi >>> 8) & 0xff, bitLenHi & 0xff,
             (bitLenLo >>> 24) & 0xff, (bitLenLo >>> 16) & 0xff, (bitLenLo >>> 8) & 0xff, bitLenLo & 0xff);

  var h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
  var w = new Array(80);
  var a, b, cc, d, e, f, k, temp, j, off;
  for (off = 0; off < bytes.length; off += 64) {
    for (j = 0; j < 16; j++) {
      w[j] = ((bytes[off + j * 4] << 24) | (bytes[off + j * 4 + 1] << 16) | (bytes[off + j * 4 + 2] << 8) | bytes[off + j * 4 + 3]) | 0;
    }
    for (j = 16; j < 80; j++) {
      w[j] = rol(w[j - 3] ^ w[j - 8] ^ w[j - 14] ^ w[j - 16], 1);
    }
    a = h0; b = h1; cc = h2; d = h3; e = h4;
    for (j = 0; j < 80; j++) {
      if (j < 20)      { f = (b & cc) | (~b & d);            k = 0x5a827999; }
      else if (j < 40) { f = b ^ cc ^ d;                     k = 0x6ed9eba1; }
      else if (j < 60) { f = (b & cc) | (b & d) | (cc & d);  k = 0x8f1bbcdc; }
      else             { f = b ^ cc ^ d;                     k = 0xca62c1d6; }
      temp = (rol(a, 5) + f + e + k + w[j]) | 0;
      e = d; d = cc; cc = rol(b, 30); b = a; a = temp;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + cc) | 0; h3 = (h3 + d) | 0; h4 = (h4 + e) | 0;
  }
  function hex(n) {
    var s = "";
    for (var i = 7; i >= 0; i--) s += "0123456789abcdef".charAt((n >>> (i * 4)) & 0xf);
    return s;
  }
  return hex(h0) + hex(h1) + hex(h2) + hex(h3) + hex(h4);
}

// ---------- 小工具 ----------
function getCookieValue(cookieStr, name) {
  var m = cookieStr.match(new RegExp("(?:^|;\\s*)" + name + "=([^;]+)"));
  return m ? m[1] : "";
}

function todayStr() {
  var d = new Date();
  function p(n) { return (n < 10 ? "0" : "") + n; }
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}

function notify(title, sub, body) {
  $notification.post(title, sub || "", body || "");
}

function finish() {
  $done();
}

// 从签到响应里拼一段中文可读的详情。
// 2026-12-10 09:10 真实账号手动签到验证过的字段：points_num（本次积分 1）、
// continuous_day（连续签到 1 天）。其余字段名仍按 p115client 惯例尽力匹配，
// 都对不上时才回退到原始 JSON（不丢信息）。
function detailFromData(data) {
  if (!data || typeof data !== "object") return "";
  var parts = [];
  // [字段名, 中文标签, 后缀]：按展示顺序排列
  var map = [
    ["points_num", "本次积分", ""],
    ["points", "本次积分", ""],
    ["point", "本次积分", ""],
    ["continuous_day", "连续签到", "天"],
    ["continue_sign_days", "连续签到", "天"],
    ["sign_days", "连续签到", "天"],
    ["days", "连续签到", "天"]
  ];
  for (var i = 0; i < map.length; i++) {
    var v = data[map[i][0]];
    if (v !== undefined && v !== null && v !== "") {
      parts.push(map[i][1] + " " + v + map[i][2]);
    }
  }
  if (data.msg !== undefined && data.msg !== null && data.msg !== "") parts.push(String(data.msg));
  else if (data.message !== undefined && data.message !== null && data.message !== "") parts.push(String(data.message));
  if (parts.length) return parts.join("，");
  try { return JSON.stringify(data).slice(0, 200); } catch (e) { return ""; }
}

// ---------- 主流程 ----------
(function main() {
  var cookie = $persistentStore.read(COOKIE_KEY) || "";
  if (!cookie) {
    notify("115 签到失败", "未找到 Cookie", "请先打开一次 115 App（Cookie 会自动捕获），再等明早 09:00 自动签到。");
    finish();
    return;
  }

  var uid = getCookieValue(cookie, "UID");
  var cid = getCookieValue(cookie, "CID");
  var seid = getCookieValue(cookie, "SEID");
  if (!uid || !cid || !seid) {
    notify("115 签到失败", "Cookie 不完整", "存的 Cookie 缺 UID/CID/SEID，请打开一次 115 App 重新捕获。");
    finish();
    return;
  }

  var userId = uid.split("_")[0];
  var ssoent = uid.split("_")[1] || "";
  if (!/^\d+$/.test(userId)) {
    notify("115 签到失败", "Cookie 异常", "UID 里取不到数字 user_id，请打开 115 App 重新捕获 Cookie。");
    finish();
    return;
  }
  if (ssoent === "A1") {
    // p115client 注明：不要用网页版 Cookie 签到，会失败
    notify("115 签到失败", "Cookie 是网页版", "当前存的是浏览器网页版 Cookie，签到会失败。请打开 115 App（不是浏览器）重新捕获。");
    finish();
    return;
  }

  var t = Math.floor(Date.now() / 1000);
  var token = sha1Hex(userId + "-Points_Sign@#115-" + t);
  var body = "token=" + token + "&token_time=" + t;

  $httpClient.post({
    url: API_URL,
    headers: {
      "Accept": "application/json, text/plain, */*",
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": UA,
      "Cookie": cookie
    },
    body: body
  }, function (error, response, data) {
    if (error) {
      notify("115 签到失败", "网络请求失败", String(error).slice(0, 200));
      finish();
      return;
    }
    var status = response && response.status ? response.status : 0;
    if (status !== 200) {
      notify("115 签到失败", "HTTP " + status, "接口返回异常，请稍后再试。");
      finish();
      return;
    }

    var resp;
    try {
      resp = JSON.parse(data);
    } catch (e) {
      notify("115 签到失败", "响应解析失败", "服务器返回的不是 JSON：" + String(data).slice(0, 200));
      finish();
      return;
    }

    var state = resp.state;
    var ok = (state === true || state === 1 || state === "1");
    var errno = (resp.errno !== undefined) ? resp.errno : (resp.errcode !== undefined ? resp.errcode : resp.code);
    var msg = resp.error || resp.message || resp.msg || "";

    if (ok) {
      $persistentStore.write(todayStr(), LAST_SIGN_KEY);
      var detail = detailFromData(resp.data);
      notify("115 签到成功", "连续签到积分已领取", detail || "今日签到完成。");
      finish();
      return;
    }

    // 已签过的情况不算失败
    if (/已签|重复|already/i.test(msg)) {
      $persistentStore.write(todayStr(), LAST_SIGN_KEY);
      notify("115 今日已签到", "", msg || "今天已经签过到了。");
      finish();
      return;
    }

    // 115 的登录态错误码（见 p115client check_response）
    if (errno === 99 || errno === 911 || errno === 40101032 || errno === "99" || errno === "911" || errno === "40101032") {
      // 登录态已死：清掉已存 Cookie，下次打开 115 App 时捕获脚本会重新抓（不再受 6 小时新鲜度限制）
      $persistentStore.write("", COOKIE_KEY);
      $persistentStore.write("0", AT_KEY);
      notify("115 签到失败", "Cookie 已过期", "请打开一次 115 App 重新获取 Cookie（会自动更新）。");
    } else if (errno === 40101004 || errno === "40101004") {
      notify("115 签到失败", "IP 登录异常", "115 提示 IP 登录异常，请稍候再试（换个网络或过段时间再打开 App）。");
    } else {
      notify("115 签到失败", "errno " + (errno !== undefined ? errno : "?"), (msg || "未知错误").slice(0, 200));
    }
    finish();
  });
})();
