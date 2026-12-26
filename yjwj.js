/*
// 永劫无间小程序签到（Loon 移植）
@Name：永劫无间签到
@Author：TG@ZenMoFiShi
@Version：1.0.0
@Desc：自动捕获 xcxToken 并立即签到；token 有效期仅 1 小时且无刷新机制，
       cron 仅作兜底，过期会通知用户重新打开小程序。
*/

const YJWJ_NAME = "永劫无间签到";
const YJWJ_STORE = "yjwj_xcxToken";      // 兼容原有 key
const YJWJ_EXPIRE_KEY = "yjwj_xcxToken_exp";
const YJWJ_SIGN_DATE = "yjwj_sign_date";
const YJWJ_API = "https://api.yjwujian.cn";
const YJWJ_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 16_4_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.71(0x18004730) NetType/WIFI Language/zh_CN";

function yjwjHeader(h, name) {
  h = h || {};
  const t = String(name).toLowerCase();
  for (const k of Object.keys(h)) if (k.toLowerCase() === t) return String(h[k] || "");
  return "";
}

function yjwjLog(t) { console.log("[永劫无间] " + t); }
function yjwjNotify(title, body) { $notification.post(YJWJ_NAME, title || "", body || ""); }

function yjwjToday() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function yjwjParseExp(token) {
  try {
    const parts = String(token || "").split(".");
    if (parts.length < 2) return 0;
    let s = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    const payload = JSON.parse(atob(s));
    return Number(payload.expire_at || payload.exp || 0);
  } catch (e) { return 0; }
}

function yjwjIsExpired(token) {
  const exp = yjwjParseExp(token);
  if (!exp) return false;
  return Date.now() >= exp - 60000; // 留 1 分钟余量
}

function yjwjFetch(method, url, body, token) {
  return new Promise((resolve, reject) => {
    const headers = {
      "Host": "api.yjwujian.cn",
      "Content-Type": "application/json",
      "xcxToken": token,
      "User-Agent": YJWJ_UA
    };
    const opts = { url, headers };
    if (body) opts.body = body;
    const fn = method === "POST" ? $httpClient.post : $httpClient.get;
    fn(opts, (err, resp, data) => {
      if (err) { reject(new Error(String(err))); return; }
      try { resolve(JSON.parse(data)); }
      catch (e) { resolve({ code: -1, message: "非JSON", raw: String(data).slice(0, 200) }); }
    });
  });
}

async function yjwjRunSign(token) {
  // 1. 查询任务
  let tasks = [];
  try {
    const r = await yjwjFetch("GET", YJWJ_API + "/yjwj/xcx_store/task/info", null, token);
    if (r && r.code === 0 && r.data && Array.isArray(r.data.taskList)) {
      tasks = r.data.taskList.filter(x => x && x.status === 0);
      yjwjLog("待做任务数：" + tasks.length);
    } else {
      yjwjLog("任务接口异常：" + JSON.stringify(r).slice(0, 100));
    }
  } catch (e) {
    yjwjLog("查询任务失败：" + e.message);
  }

  // 2. 逐个执行任务
  for (const t of tasks) {
    try {
      const r = await yjwjFetch("POST", YJWJ_API + "/yjwj/xcx_store/task/do",
        JSON.stringify({ taskId: t.taskId }), token);
      yjwjLog("执行任务 " + t.taskId + "：" + (r && (r.message || r.msg) || "无返回"));
    } catch (e) {
      yjwjLog("执行任务 " + t.taskId + " 失败：" + e.message);
    }
  }

  // 3. 签到
  let signRes = null;
  try {
    signRes = await yjwjFetch("POST", YJWJ_API + "/yjwj/xcx_store/sign/do", null, token);
  } catch (e) {
    yjwjNotify("签到异常", e.message);
    return;
  }
  const txt = String((signRes && (signRes.message || signRes.msg)) || "") + " " + JSON.stringify(signRes || {});
  yjwjLog("签到返回：" + txt.slice(0, 200));

  if (/成功|ok|success/i.test(txt)) {
    yjwjNotify("✅ 签到成功", tasks.length ? "已完成 " + tasks.length + " 个任务\n签到完成" : "签到完成");
  } else if (/重复|已签|已打卡|今日已/i.test(txt)) {
    yjwjNotify("今日已签到", "");
  } else if ((signRes && signRes.code === 401) || /token|登录|过期|失效/i.test(txt)) {
    yjwjNotify("CK 已失效", "请打开永劫无间小程序签到页重新捕获");
  } else {
    yjwjNotify("签到结果", txt.slice(0, 100));
  }
}

/* ============ 捕获分支（打开小程序时触发） ============ */
async function yjwjCaptureFlow() {
  const token = yjwjHeader($request.headers, "xcxToken") || yjwjHeader($request.headers, "XcxToken");
  if (!token || token.length < 60) {
    yjwjLog("未捕获到有效 token");
    return;
  }
  $persistentStore.write(token, YJWJ_STORE);
  const exp = yjwjParseExp(token);
  if (exp) $persistentStore.write(String(exp), YJWJ_EXPIRE_KEY);
  yjwjLog("CK 已保存，有效期至 " + (exp ? new Date(exp).toLocaleString() : "未知"));

  const env = yjwjArgs();
  if (!env.autoSignOnCapture) {
    yjwjNotify("CK 已捕获", "自动签到已关闭");
    return;
  }
  const today = yjwjToday();
  const lastSign = $persistentStore.read(YJWJ_SIGN_DATE) || "";
  if (lastSign === today) {
    yjwjLog("今日已签过，跳过自动签到");
    yjwjNotify("CK 已捕获", "今日已签到");
    return;
  }
  yjwjLog("开始自动签到...");
  await yjwjRunSign(token);
  $persistentStore.write(today, YJWJ_SIGN_DATE);
}

/* ============ cron 分支（兜底） ============ */
async function yjwjCronFlow() {
  const token = $persistentStore.read(YJWJ_STORE);
  if (!token) {
    yjwjNotify("未获取 CK", "请打开永劫无间小程序签到页一次");
    return;
  }
  if (yjwjIsExpired(token)) {
    const exp = yjwjParseExp(token);
    yjwjNotify("CK 已过期",
      "永劫无间 token 有效期约 1 小时且无法刷新，请打开小程序签到页重新捕获" +
      (exp ? "\n过期时间：" + new Date(exp).toLocaleString() : ""));
    return;
  }
  const today = yjwjToday();
  const lastSign = $persistentStore.read(YJWJ_SIGN_DATE) || "";
  if (lastSign === today) {
    yjwjLog("今日已签过，跳过");
    return;
  }
  yjwjLog("cron 触发签到...");
  await yjwjRunSign(token);
  $persistentStore.write(today, YJWJ_SIGN_DATE);
}

/* ============ 参数开关 ============ */
function yjwjArgEnabled(v, def) {
  if (v === undefined || v === null) return def;
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  const s = String(v).trim().toLowerCase();
  if (s === "") return def;
  if (["false", "0", "off", "no", "disabled", "关", "关闭"].includes(s)) return false;
  if (["true", "1", "on", "yes", "enabled", "开", "开启"].includes(s)) return true;
  return def;
}

function yjwjArgs() {
  const def = { cron: true, cookie: true, autoSignOnCapture: true };
  try {
    if (typeof $argument === "object" && $argument !== null) {
      if ("cron" in $argument) def.cron = yjwjArgEnabled($argument.cron, true);
      if ("cookie" in $argument) def.cookie = yjwjArgEnabled($argument.cookie, true);
      if ("autoSignOnCapture" in $argument) def.autoSignOnCapture = yjwjArgEnabled($argument.autoSignOnCapture, true);
    } else if (typeof $argument === "string" && $argument) {
      $argument.split("&").forEach(p => {
        const i = p.indexOf("=");
        if (i < 0) return;
        const k = p.slice(0, i), v = p.slice(i + 1);
        if (k === "cron" || k === "cookie" || k === "autoSignOnCapture")
          def[k] = yjwjArgEnabled(v, true);
      });
    }
  } catch (e) {}
  return def;
}

/* ============ 入口 ============ */
(async () => {
  const env = yjwjArgs();
  try {
    if (typeof $request !== "undefined" && $request) {
      if (!env.cookie) { yjwjLog("cookie 开关关闭，跳过捕获"); $done({}); return; }
      await yjwjCaptureFlow();
      $done({});
    } else {
      if (!env.cron) { yjwjLog("cron 开关关闭，跳过签到"); $done(); return; }
      await yjwjCronFlow();
      $done();
    }
  } catch (e) {
    yjwjLog("异常：" + e);
    yjwjNotify("运行异常", String(e).slice(0, 100));
    $done({});
  }
})();