# 115 网盘每日签到（Loon）

每天 09:00 自动调用 115 签到接口领连续签到积分。Cookie 只存在你手机 Loon 里，不上传到任何地方。

## 文件

| 文件 | 作用 |
| --- | --- |
| `115_checkin.js` | 定时签到脚本（每天 09:00 跑一次） |
| `115_cookie.js` | Cookie 捕获脚本（打开 115 App 时自动抓） |
| `115-checkin.plugin` | 一键导入的插件文件 |

## 一键导入

Loon 里打开下面这个链接导入插件（或在 Loon → 配置 → 插件 → 右上角 + → 输入插件地址）：

```
https://cdn.jsdelivr.net/gh/jyfsmile/Loon-rules@main/scripts/115-checkin/115-checkin.plugin
```

也可以用 Loon 的导入协议（在 Safari / Loon 里打开）：

```
loon://import?plugin=https%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2Fjyfsmile%2FLoon-rules%40main%2Fscripts%2F115-checkin%2F115-checkin.plugin
```

## 使用步骤

1. **确认 MITM 可用**：Loon 的证书必须已安装并信任（设置 → 通用 → 描述文件与设备管理里信任证书），否则 Loon 读不到 115 App 请求头里的 Cookie。
2. **导入插件**后，**正常打开一次 115 App**（首页刷一下就行，不用点签到）。
   - 插件会命中 App 启动时发往 `proapi.115.com` 的请求，从请求头里取出 Cookie 存进 Loon。
   - 第一次抓到会弹通知「115 Cookie 已更新」，就说明这一步成了。
   - 如果你装了多个 115 系 App（115 / 115生活），用哪个 App 打开就抓哪个的；签到用的是 115 App（UID 里 ssoent 为 D3）的 Cookie。
3. 之后每天 **09:00** 自动签到，成功、已签过、失败都会弹通知告诉你结果。

## Cookie 相关说明

- 存的键名：`115_cookie`（签到脚本和捕获脚本共用同一个键）。
- 只保存同时带 `UID`、`CID`、`SEID` 的完整 Cookie；缺字段时不会覆盖已存的完整 Cookie。
- 已存 Cookie 不满 6 小时视为未失效，打开 App 不会重复抓；超过 6 小时才静默刷新一次（成功不通知），只有抓取失败时才通知。
- **网页版 Cookie 不能用**：115 签到接口不接受浏览器网页版 Cookie（UID 里 ssoent 为 `A1`）。如果抓到的是网页版，脚本不会保存，还会提醒你去打开 115 App。
- Cookie 过期时签到会失败并通知「Cookie 已过期」，同时旧 Cookie 会被清掉——这时只要再打开一次 115 App 就会自动更新，不用手动填。
- 通知里不会带 Cookie 的任何值。

## 接口依据

实现对照开源库 `p115client`（ChenyangGao，MIT 协议）的签到接口：

- 签到信息：`GET https://proapi.115.com/android/2.0/user/points_sign`
- 每日签到：`POST https://proapi.115.com/android/2.0/user/points_sign`
  - form 参数：`token`、`token_time`
  - `token = sha1("<user_id>-Points_Sign@#115-<秒级时间戳>")`（十六进制小写）
  - `token_time` = 发请求时的秒级时间戳
  - `user_id` = Cookie 里 `UID` 字段下划线前的数字
- 请求头沿用 p115client 的默认 UA：`Mozilla/5.0 AppleWebKit/600 Safari/600 Chrome/124.0.0.0 115disk/99.99.99.99`
- SHA1 是脚本内联的纯 JS 实现（Loon 没有 crypto 模块），已用 Node.js 对照 Python hashlib 校验过 6 组向量（含真实 token 格式），结果一致。
- 错误码含义按 p115client 的 `check_response`：`99` / `911` / `40101032` = 登录态失效（Cookie 过期）；`40101004` = IP 登录异常。

## 未验证的地方（实话）

- **没有用真实 115 账号跑通过**：接口地址、签名算法、Cookie 字段都是按 p115client 源码写的，但签到接口当前是否还有效、返回体里的具体字段名（连续天数、积分数字段叫什么）没有实测过。脚本对返回体是通用解析：成功就按 `state` 认，详情里有啥字段就展示啥。
- **App 启动请求不保证 100% 命中**：`proapi.115.com` 是 115 App 的原生接口域名，App 打开时一般会请求它；如果某次打开没弹「Cookie 已更新」，在 App 里刷新一次文件列表或进一次「我的」页面再试。
- **115 账号风控未知**：115 对异地登录敏感（`40101004` IP 登录异常）。脚本走的是手机自己的网络，比服务器 IP 安全，但 115 是否会因为“非 App 内点击签到”做限制，目前没有实测结论。第一次跑如果失败，看通知里的原因再调。
- **Cookie 有效期未知**：115 的 Cookie 能撑多久没有定论；过期了就按上面说的重开一次 App。
