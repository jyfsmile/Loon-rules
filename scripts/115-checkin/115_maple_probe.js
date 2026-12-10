// 115 枫叶签到接口探针（临时用，用完即删）
//
// 用途：枫叶签到在 App 的「相伴/生活」→「权益中心」里，是个 H5 活动页，
// 接口没公开过。打开 115 App 点一次枫叶签到，这个脚本会把当时发出的、
// 疑似签到相关的请求（方法 + 域名 + 路径）弹通知告诉你，用来定位接口。
//
// 安全说明：
//   - 通知里只有 method + host + path，不带 query 参数、不带任何请求头、不带 Cookie，
//     截图发出来是安全的。
//   - 只在 URL 路径含 sign/checkin/activity/rights/benefit/equity 其中之一时才报，
//     平时刷文件列表不会弹。
//   - 同一条 1 小时内最多报一次，避免刷屏。
//   - 探针本身不改任何东西、不存 Cookie，找到接口后请删除本插件。

var PROBE_KEY = "115_probe_seen";
var PROBE_INTERVAL = 3600 * 1000; // 同一条 1 小时内最多报一次

(function main() {
  var url = ($request && $request.url) || "";
  var m = url.match(/^https?:\/\/([^\/]+)(\/[^?#]*)/);
  if (!m) {
    $done({});
    return;
  }
  var host = m[1];
  var path = m[2];

  // 排除下载 / CDN / 视频直链域名
  if (/cdn|oss|vod|download|aliyuncs|cpats|video/i.test(host)) {
    $done({});
    return;
  }

  // 只关心疑似签到 / 活动 / 权益的请求
  var hay = (host + path).toLowerCase();
  if (!/sign|checkin|check-in|signin|sign-in|activity|rights|benefit|equity/.test(hay)) {
    $done({});
    return;
  }

  var method = ($request && $request.method) || "";
  var line = (method ? method + " " : "") + host + path;

  var seen = {};
  try {
    seen = JSON.parse($persistentStore.read(PROBE_KEY) || "{}");
  } catch (e) {
    seen = {};
  }
  var now = Date.now();
  if (!seen[line] || now - seen[line] > PROBE_INTERVAL) {
    seen[line] = now;
    $persistentStore.write(JSON.stringify(seen), PROBE_KEY);
    $notification.post("115 探针", line.slice(0, 140), "点枫叶签到时抓到的请求。");
  }
  $done({});
})();
