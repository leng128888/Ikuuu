// 2026/12/20
/*
@Name：美的服务签到（Loon 最新版 / Quantumult X 双端兼容）
@Author：TG@ZenMoFiShi
@Version：1.0.6

━━━━━━━━━━━━━━━━━━━━ Loon 最新版配置 ━━━━━━━━━━━━━━━━━━━━
直接导入 midea.plugin 即可；若手动添加，[Script] 使用 Loon 3.5.1+ 新版语法：

[Argument]
cron = switch,true,type=boolean,tag=美的自动打卡
cookie = switch,true,type=boolean,tag=美的自动获取CK
crontime = input,"10 9 * * *",type=string,tag=打卡时间

[Script]
request if ${url} ~= /^https:\/\/(mcsp\.midea\.com|mcsp-api\.midea\.com)\//i then script("midea.js") with enable=${cookie}, requires_body=false, tag="Cookie"
cron ${crontime} then script("midea.js") with enable=${cron}, timeout=60, tag="打卡"

[MITM]
hostname = mcsp.midea.com, mcsp-api.midea.com

━━━━━━━━━━━━━━━━━━ Quantumult X 配置 ━━━━━━━━━━━━━━━━━━
[rewrite_local]
^https:\/\/mcsp\.midea\.com\/api\/ url script-request-header https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/midea.js?v=1.0.3
^https:\/\/mcsp-api\.midea\.com\/api\/ url script-request-header https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/midea.js?v=1.0.3

[task_local]
10 9 * * * https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/midea.js?v=1.0.3, tag=美的服务签到, enabled=true

[MITM]
hostname = mcsp.midea.com, mcsp-api.midea.com
*/

const MD_NAME = "美的服务签到";
const MD_STATE_KEY = "midea_service_qx_v1";
const MD_APIKEY = "b6db9d5cf2d449538d3a0dd5d77b2e35";
const MD_APPID = "ee07f27990db48109efcccd322d3a873";
const MD_APPSECRET = "2646746f07bb46199aff49002e6dce81";
const MD_MINI_VERSION = "3.0.383";
const MD_WX_APPID = "wx49a622805968d156";
const MD_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 27_2_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.81(0x18005130) NetType/WIFI Language/zh_CN";
const MD_INIT_URL = "https://mcsp-api.midea.com/api/cms_api/activity-center-im-service/im-svr/cmimp/activity/initData?apikey=" + MD_APIKEY;
const MD_SIGN_URL = "https://mcsp-api.midea.com/api/cms_api/activity-center-im-service/im-svr/im/game/page/sign?apikey=" + MD_APIKEY;
const MD_ACTV_ID = "401670810827462661";
const MD_GAME_ID = "28";
const MD_ROOT_CODE = "DJ";
const MD_APP_CODE = "DJ_WX";
const MD_TEMPLATE_ID = "2";
const MD_CHANNEL_ID = "401670810907154451";
const MD_HTTP_TIMEOUT = 15000;

function mdIsQX() {
    return typeof $prefs !== "undefined" && typeof $task !== "undefined";
}

function mdHeader(headers, name) {
    const keys = Object.keys(headers || {});
    const target = String(name).toLowerCase();
    for (let i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === target) return String(headers[keys[i]] || "");
    }
    return "";
}

function mdJson(text) {
    try { return JSON.parse(text || "{}") || {}; } catch (e) { return {}; }
}

function mdBodyText(data) {
    if (data === undefined || data === null) return "";
    if (typeof data === "string") return data;
    if (typeof data === "object" && typeof data.length === "number") {
        let out = "";
        try {
            if (typeof TextDecoder !== "undefined") {
                return new TextDecoder("utf-8").decode(data);
            }
            for (let i = 0; i < data.length; i++) out += String.fromCharCode(data[i]);
            return out;
        } catch (e) {
            return out;
        }
    }
    return String(data);
}

function mdPrefsRead(key) {
    try {
        if (typeof $persistentStore !== "undefined" && $persistentStore && typeof $persistentStore.read === "function") {
            const v = $persistentStore.read(key);
            return v === undefined || v === null ? "" : String(v);
        }
        if (typeof $prefs !== "undefined" && $prefs && typeof $prefs.valueForKey === "function") {
            const v = $prefs.valueForKey(key);
            return v === undefined || v === null ? "" : String(v);
        }
    } catch (e) {}
    return "";
}

function mdPrefsWrite(value, key) {
    try {
        if (typeof $persistentStore !== "undefined" && $persistentStore && typeof $persistentStore.write === "function") {
            return $persistentStore.write(String(value), key);
        }
        if (typeof $prefs !== "undefined" && $prefs && typeof $prefs.setValueForKey === "function") {
            return $prefs.setValueForKey(String(value), key);
        }
    } catch (e) {}
    return false;
}

function mdTokenTag(token) {
    let h = 0;
    const s = String(token || "");
    for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
}

function mdSameAccount(a, b) {
    if (!a || !b) return false;
    if (a.token && b.token && a.token === b.token) return true;
    if (a.openId && b.openId && a.openId === b.openId) return true;
    if (a.uid && b.uid && a.uid === b.uid) return true;
    if (a.c4aUid && b.c4aUid && a.c4aUid === b.c4aUid) return true;
    if (a.sukey && b.sukey && a.sukey === b.sukey) return true;
    return false;
}

function mdFindAccountKey(root, info) {
    const accounts = (root && root.accounts) || {};
    const keys = Object.keys(accounts);
    for (let i = 0; i < keys.length; i++) {
        if (mdSameAccount(accounts[keys[i]], info)) return keys[i];
    }
    return "";
}

function mdAccountId(info) {
    if (info.openId) return "oid_" + info.openId;
    if (info.uid) return "uid_" + info.uid;
    if (info.c4aUid) return "c4a_" + info.c4aUid;
    if (info.sukey) return "sk_" + mdTokenTag(info.sukey);
    if (info.token) return "tk_" + mdTokenTag(info.token);
    return "";
}

function mdAccountLabel(acc) {
    const id = String((acc && (acc.openId || acc.uid || acc.c4aUid || acc.token)) || "");
    return id ? "账号" + id.slice(-6) : "账号";
}

function mdLoad() {
    let st = {};
    try { st = JSON.parse(mdPrefsRead(MD_STATE_KEY) || "{}") || {}; } catch (e) { st = {}; }
    if (typeof st !== "object" || Array.isArray(st)) st = {};
    if (!st.accounts || typeof st.accounts !== "object" || Array.isArray(st.accounts)) st.accounts = {};
    // 兼容旧版单账号数据：迁移到 accounts
    if (st.token) {
        const legacy = {
            token: st.token,
            openId: st.openId || "",
            uid: st.uid || "",
            c4aUid: st.c4aUid || "",
            sukey: st.sukey || "",
            refreshToken: st.refreshToken || "",
            cookies: st.cookies || {},
            ua: st.ua || "",
            expireAt: st.expireAt || 0,
            refreshExpireAt: st.refreshExpireAt || 0,
            updatedAt: st.updatedAt || 0
        };
        const key = mdFindAccountKey(st, legacy) || mdAccountId(legacy);
        if (key) st.accounts[key] = Object.assign({}, st.accounts[key] || {}, legacy, { id: key });
        ["token", "openId", "uid", "c4aUid", "sukey", "refreshToken", "cookies", "ua", "expireAt", "refreshExpireAt", "platformType"].forEach(k => { delete st[k]; });
    }
    return st;
}

function mdSave(root) {
    mdPrefsWrite(JSON.stringify(root), MD_STATE_KEY);
}

function mdSaveAccount(acc) {
    if (!acc) return;
    const key = acc.__key;
    if (!key) return;
    const root = mdLoad();
    const copy = Object.assign({}, acc);
    delete copy.__key;
    copy.id = key;
    root.accounts[key] = copy;
    mdSave(root);
}

function mdLog(text) {
    console.log("[美的服务签到] " + text);
}

function mdNotifyRaw(title, subtitle, body) {
    try {
        if (typeof $notification !== "undefined" && $notification && typeof $notification.post === "function") {
            $notification.post(title, subtitle || "", body || "");
        } else if (typeof $notify === "function") {
            $notify(title, subtitle || "", body || "");
        }
    } catch (e) {}
}

function mdNotify(title, body) {
    mdNotifyRaw(MD_NAME, title, body || "");
}

function mdError(err) {
    return (err && (err.message || err.error)) || String(err || "未知错误");
}

function mdSleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function mdDateKey(ts) {
    const d = new Date((ts || Date.now()) + 28800000);
    return String(d.getUTCFullYear()) + String(d.getUTCMonth() + 1).padStart(2, "0") + String(d.getUTCDate()).padStart(2, "0");
}

function mdDayText(ts) {
    const d = new Date((ts || Date.now()) + 28800000);
    return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") + "-" + String(d.getUTCDate()).padStart(2, "0");
}

function mdCode(json) {
    if (!json || typeof json !== "object") return "";
    const c = json.code !== undefined ? json.code : json.errorCode;
    return c === undefined || c === null ? "" : String(c);
}

function mdMsg(json) {
    if (!json || typeof json !== "object") return "";
    return String(json.message || json.msg || json.msgTemp || "");
}

function mdAuthFail(json) {
    const code = mdCode(json);
    const msg = mdMsg(json);
    return code === "40302" || code === "401" || /登录.*(过期|失效)|未登录|重新登录|请登录/.test(msg);
}

function mdParseCookie(str) {
    const map = {};
    String(str || "").split(";").forEach(part => {
        const idx = part.indexOf("=");
        if (idx <= 0) return;
        const key = part.slice(0, idx).trim();
        const val = part.slice(idx + 1).trim();
        if (key) map[key] = val;
    });
    return map;
}

function mdPick(obj, names) {
    const keys = Object.keys(obj || {});
    for (let i = 0; i < keys.length; i++) {
        for (let j = 0; j < names.length; j++) {
            if (keys[i].toLowerCase() === names[j].toLowerCase()) {
                const raw = obj[keys[i]];
                const v = String(raw === undefined || raw === null ? "" : raw).trim();
                if (v) return v;
            }
        }
    }
    return "";
}

function mdMergeCookies(dst, src) {
    let changed = false;
    const keys = Object.keys(src || {});
    for (let i = 0; i < keys.length; i++) {
        const val = String(src[keys[i]] === undefined || src[keys[i]] === null ? "" : src[keys[i]]);
        if (!val) continue;
        if (String(dst[keys[i]] === undefined ? "" : dst[keys[i]]) !== val) {
            dst[keys[i]] = val;
            changed = true;
        }
    }
    return changed;
}

function mdFindCookieToken(map) {
    const keys = Object.keys(map || {});
    for (let i = 0; i < keys.length; i++) {
        const low = keys[i].toLowerCase().replace(/[_\-\s]/g, "");
        if (low === "ucaccesstoken" || low === "ucaccesstokenstr" || low === "accesstoken" || low === "userkey") {
            const v = String(map[keys[i]] || "").trim();
            if (v) return v;
        }
    }
    return "";
}

function mdQueryGet(url, name) {
    try {
        const qIdx = String(url || "").indexOf("?");
        if (qIdx < 0) return "";
        const hashIdx = String(url).indexOf("#", qIdx);
        const qs = String(url).slice(qIdx + 1, hashIdx >= 0 ? hashIdx : String(url).length);
        const parts = qs.split("&");
        const target = String(name).toLowerCase();
        for (let i = 0; i < parts.length; i++) {
            const idx = parts[i].indexOf("=");
            if (idx <= 0) continue;
            let k = parts[i].slice(0, idx);
            try { k = decodeURIComponent(k); } catch (e) {}
            if (k.toLowerCase() === target) {
                let v = parts[i].slice(idx + 1);
                try { v = decodeURIComponent(v.replace(/\+/g, " ")); } catch (e) {}
                return String(v || "").trim();
            }
        }
    } catch (e) {}
    return "";
}

function mdCaptureRequest(req) {
    const url = String((req && req.url) || "");
    if (!/^https?:\/\/(?:mcsp|mcsp-api)\.midea\.com\//i.test(url)) return;
    const headers = (req && req.headers) || {};

    const cookieMap = mdParseCookie(mdHeader(headers, "cookie"));

    // 1. 优先从请求头取 CK，其次从 Cookie / URL 参数兜底
    let token = (
        mdHeader(headers, "ucAccessToken") ||
        mdHeader(headers, "userKey") ||
        mdHeader(headers, "accessToken")
    ).trim();
    if (token.toLowerCase().indexOf("bearer ") === 0) token = token.slice(7).trim();
    if (!token) token = mdFindCookieToken(cookieMap);
    if (!token) {
        token = mdQueryGet(url, "ucAccessToken") || mdQueryGet(url, "accessToken") || mdQueryGet(url, "userKey");
    }

    const ua = mdHeader(headers, "user-agent").trim();
    const openId = (
        mdHeader(headers, "openId") ||
        mdHeader(headers, "openid") ||
        mdPick(cookieMap, ["openId", "open_id", "openid"]) ||
        mdQueryGet(url, "openId") ||
        mdQueryGet(url, "openid")
    ).trim();
    const uid = (
        mdHeader(headers, "uid") ||
        mdPick(cookieMap, ["uid", "userId", "user_id"]) ||
        mdQueryGet(url, "uid")
    ).trim();
    const c4aUid = (
        mdHeader(headers, "c4aUid") ||
        mdPick(cookieMap, ["c4aUid", "c4auid"]) ||
        mdQueryGet(url, "c4aUid")
    ).trim();
    const sukey = mdPick(cookieMap, ["sukey"]) || mdHeader(headers, "sukey");
    const refreshToken = mdPick(cookieMap, ["ucRefreshToken", "refreshToken", "refresh_token"]) || mdHeader(headers, "ucRefreshToken");

    const info = {
        token: token,
        openId: openId,
        uid: uid === "0" ? "" : uid,
        c4aUid: c4aUid,
        sukey: sukey
    };
    if (!token && !openId && !info.uid && !c4aUid && !sukey) return;

    const root = mdLoad();
    let key = mdFindAccountKey(root, info);
    if (!key) key = mdAccountId(info);
    if (!key) return;
    if (!root.accounts[key] && !token) return;

    const acc = Object.assign({}, root.accounts[key] || {}, { __key: key });
    const oldToken = String(acc.token || "");
    let dirty = false;

    if (Object.keys(cookieMap).length) {
        if (!acc.cookies || typeof acc.cookies !== "object") acc.cookies = {};
        if (mdMergeCookies(acc.cookies, cookieMap)) dirty = true;
    }
    if (ua && /iPhone|iPad|Android/i.test(ua) && ua !== acc.ua) {
        acc.ua = ua;
        dirty = true;
    }
    if (openId && openId !== acc.openId) {
        acc.openId = openId;
        dirty = true;
    }
    if (info.uid && info.uid !== acc.uid) {
        acc.uid = info.uid;
        dirty = true;
    }
    if (c4aUid && c4aUid !== acc.c4aUid) {
        acc.c4aUid = c4aUid;
        dirty = true;
    }
    if (sukey && sukey !== acc.sukey) {
        acc.sukey = sukey;
        dirty = true;
    }
    if (refreshToken && refreshToken !== acc.refreshToken) {
        acc.refreshToken = refreshToken;
        dirty = true;
    }
    if (token && token.length >= 16 && token !== acc.token) {
        acc.token = token;
        acc.expireAt = 0;
        dirty = true;
    }

    if (!dirty) return;
    acc.id = key;
    acc.updatedAt = Date.now();
    delete acc.__key;
    root.accounts[key] = acc;
    mdSave(root);

    if (acc.token && acc.token !== oldToken) {
        const label = mdAccountLabel(acc);
        mdLog("请求命中（" + label + "）：" + url.replace(/\?.*$/, "") + "，" + (oldToken ? "CK 已更新" : "CK 获取成功") + "（" + acc.token.length + " 位，Cookie=" + Object.keys(acc.cookies || {}).length + " 项）");
        mdNotify(oldToken ? "CK 已更新" : "CK 获取成功", label + " 登录凭证已保存，每日自动签到");
    }
}

function mdPost(url, payload, st) {
    const headers = {
        "Content-Type": "application/json",
        "apikey": MD_APIKEY,
        "ucAccessToken": st.token,
        "userKey": st.token,
        "appId": MD_APPID,
        "appsecret": MD_APPSECRET,
        "miniAppVersion": MD_MINI_VERSION,
        "Referer": "https://servicewechat.com/" + MD_WX_APPID + "/588/page-frame.html",
        "User-Agent": st.ua || MD_UA
    };
    const body = JSON.stringify(payload || {});

    // Loon 原生 API（$httpClient，回调 error, response, data）
    if (typeof $httpClient !== "undefined" && $httpClient && typeof $httpClient.post === "function") {
        return new Promise((resolve, reject) => {
            $httpClient.post({
                url: url,
                headers: headers,
                body: body,
                timeout: MD_HTTP_TIMEOUT
            }, (error, response, data) => {
                if (error) {
                    reject(new Error(mdError(error)));
                    return;
                }
                const text = mdBodyText(data);
                let json = null;
                try { json = JSON.parse(text); } catch (e) { json = null; }
                resolve({
                    status: response && (response.status || response.statusCode),
                    json: json,
                    body: text
                });
            });
        });
    }

    // Quantumult X 兼容（$task.fetch）
    const opts = { url: url, method: "POST", headers: headers, body: body };
    return new Promise((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
            if (settled) return;
            settled = true;
            reject(new Error("请求超时"));
        }, MD_HTTP_TIMEOUT);
        $task.fetch(opts).then(res => {
            if (settled) return;
            settled = true;
            if (typeof clearTimeout === "function") clearTimeout(timer);
            const text = mdBodyText(res && res.body);
            let json = null;
            try { json = JSON.parse(text); } catch (e) { json = null; }
            resolve({ status: res && res.statusCode, json: json, body: text });
        }, err => {
            if (settled) return;
            settled = true;
            if (typeof clearTimeout === "function") clearTimeout(timer);
            reject(new Error(mdError(err)));
        });
    });
}

function mdInitPayload(st) {
    const rest = {
        actvId: MD_ACTV_ID,
        rootCode: MD_ROOT_CODE,
        appCode: MD_APP_CODE,
        userType: 1,
        templateId: MD_TEMPLATE_ID,
        channelId: MD_CHANNEL_ID,
        wasLogin: true
    };
    if (st.openId) rest.openId = String(st.openId);
    return { restParams: rest };
}

function mdParseInit(json) {
    const root = json && json.data;
    const arr = Array.isArray(root) ? root : (root ? [root] : []);
    let item = null;
    for (let i = 0; i < arr.length; i++) {
        if (arr[i] && String(arr[i].playId) === MD_GAME_ID) { item = arr[i]; break; }
    }
    if (!item) {
        for (let i = 0; i < arr.length; i++) {
            if (arr[i] && Array.isArray(arr[i].rollSignList) && arr[i].rollSignList.length) { item = arr[i]; break; }
        }
    }
    if (!item) item = arr[0] || {};
    const list = Array.isArray(item.rollSignList) ? item.rollSignList : [];
    const day = mdDateKey();
    let today = null;
    for (let i = 0; i < list.length; i++) {
        const it = list[i] || {};
        if (it.isToday === true || String(it.signDate) === day) {
            if (!today || it.isToday === true) today = it;
            if (it.isToday === true) break;
        }
    }
    const status = today ? String(today.signStatus === undefined || today.signStatus === null ? "0" : today.signStatus) : "0";
    const totalRaw = item.totalScore;
    const total = totalRaw !== undefined && totalRaw !== null && totalRaw !== "" && isFinite(Number(totalRaw)) ? Number(totalRaw) : null;
    const detail = item.signStyleContentDetail && typeof item.signStyleContentDetail === "object" ? item.signStyleContentDetail : {};
    const daysRaw = detail.signedDays;
    const days = daysRaw !== undefined && daysRaw !== null && daysRaw !== "" && isFinite(Number(daysRaw)) ? Number(daysRaw) : null;
    const dayPrize = detail.daySignPrize && typeof detail.daySignPrize === "object" ? detail.daySignPrize : {};
    const prize = String(dayPrize.prizeName || dayPrize.points || "").trim();
    return {
        hasData: arr.length > 0,
        isLoad: item.isLoad !== false && arr.length > 0,
        signed: status !== "0",
        status: status,
        total: total,
        days: days,
        prize: prize
    };
}

function mdSummary(info) {
    const lines = [];
    if (info && info.total !== null) lines.push("当前积分：" + info.total);
    if (info && info.days !== null) lines.push("已签到：" + info.days + " 天");
    return lines.join("\n");
}

async function mdRefreshToken(st) {
    const uid = String(st.uid || st.c4aUid || "");
    const key = String(st.refreshToken || st.sukey || "");
    if (!uid || !key) return false;
    try {
        const res = await mdPost("https://mcsp.midea.com/api/cms_bff/mcsp-uc-mvip-bff/app/login/refreshUcToken.do", {
            uid: uid,
            suKey: key,
            platformType: st.platformType || "WX_MVIP_MINI"
        }, st);
        const data = (res.json && res.json.data) || {};
        const token = String(data.ucAccessToken || "").trim();
        if (!token) return false;
        st.token = token;
        if (data.uid) st.uid = String(data.uid);
        if (data.sukey) st.sukey = String(data.sukey);
        if (data.ucRefreshToken) st.refreshToken = String(data.ucRefreshToken);
        const exp = Number(data.ucAccessTokenExpireTime);
        if (isFinite(exp) && exp > 0) st.expireAt = exp > 1e12 ? exp : exp * 1000;
        st.updatedAt = Date.now();
        mdSaveAccount(st);
        mdLog("CK 已自动刷新");
        return true;
    } catch (e) {
        mdLog("CK 自动刷新失败：" + mdError(e));
        return false;
    }
}

function mdHandleExpired(st, label) {
    st.lastRunDate = mdDateKey();
    st.lastResult = "expired";
    mdSaveAccount(st);
    mdNotify((label ? label + " · " : "") + "CK 已失效", "请打开美的服务小程序进入会员中心一次，自动获取新的 CK");
}

async function mdCheckinAccount(st, label) {
    const prefix = label ? label + " " : "";
    const day = mdDateKey();
    mdLog(prefix + "开始：token 长度=" + String(st.token).length);

    let initRes = null;
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            initRes = await mdPost(MD_INIT_URL, mdInitPayload(st), st);
        } catch (e) {
            mdNotify((label ? label + " · " : "") + "签到失败", "网络请求失败：" + mdError(e));
            return;
        }
        mdLog(prefix + "initData HTTP=" + initRes.status + " body=" + String(initRes.body || "").slice(0, 200));
        if (mdAuthFail(initRes.json)) {
            if (attempt === 0 && await mdRefreshToken(st)) continue;
            mdLog(prefix + "CK 已失效，自动刷新不可用");
            mdHandleExpired(st, label);
            return;
        }
        if (!initRes.json || mdCode(initRes.json) !== "000000") {
            mdNotify((label ? label + " · " : "") + "签到失败", (mdCode(initRes.json) ? "错误码：" + mdCode(initRes.json) + "\n" : "") + (mdMsg(initRes.json) || ("HTTP " + initRes.status)));
            return;
        }
        if (!mdParseInit(initRes.json).isLoad) {
            if (attempt === 0 && await mdRefreshToken(st)) continue;
            mdLog(prefix + "CK 已失效，自动刷新不可用");
            mdHandleExpired(st, label);
            return;
        }
        break;
    }

    const before = mdParseInit(initRes.json);
    mdLog(prefix + "状态：isLoad=" + before.isLoad + "，今日 signStatus=" + before.status + "，积分=" + before.total + "，已签到=" + before.signed);
    // 不因 signStatus 提前跳过：直接请求签到接口，由服务端判定是否已签到
    if (before.signed) mdLog(prefix + "接口标记 signStatus=" + before.status + "，仍尝试签到接口确认");

    let signRes;
    try {
        signRes = await mdPost(MD_SIGN_URL, {
            restParams: { gameId: MD_GAME_ID, actvId: MD_ACTV_ID, rootCode: MD_ROOT_CODE, appCode: MD_APP_CODE }
        }, st);
    } catch (e) {
        mdNotify((label ? label + " · " : "") + "签到失败", "签到请求失败：" + mdError(e));
        return;
    }
    mdLog(prefix + "sign HTTP=" + signRes.status + " body=" + String(signRes.body || "").slice(0, 200));

    if (mdAuthFail(signRes.json)) {
        if (await mdRefreshToken(st)) {
            try {
                signRes = await mdPost(MD_SIGN_URL, {
                    restParams: { gameId: MD_GAME_ID, actvId: MD_ACTV_ID, rootCode: MD_ROOT_CODE, appCode: MD_APP_CODE }
                }, st);
            } catch (e) {
                mdNotify((label ? label + " · " : "") + "签到失败", "签到请求失败：" + mdError(e));
                return;
            }
        } else {
            mdLog(prefix + "CK 已失效，自动刷新不可用");
            mdHandleExpired(st, label);
            return;
        }
    }
    if (!signRes.json || mdCode(signRes.json) !== "000000") {
        const failMsg = (mdCode(signRes.json) ? "错误码：" + mdCode(signRes.json) + "\n" : "") + (mdMsg(signRes.json) || ("HTTP " + signRes.status));
        if (/已签到|已经签到|已签|重复|已完成/.test(failMsg)) {
            mdLog(prefix + "签到接口返回：" + failMsg.replace(/\n/g, " "));
            mdNotify((label ? label + " · " : "") + "已经打过卡了", (mdSummary(before) || "明日可继续签到"));
            st.lastRunDate = day;
            st.lastResult = "signed";
            mdSaveAccount(st);
            return;
        }
        mdNotify((label ? label + " · " : "") + "签到失败", failMsg);
        return;
    }
    const sd = signRes.json.data && typeof signRes.json.data === "object" ? signRes.json.data : {};
    if (sd.result !== true) {
        const tip = String(sd.tips || mdMsg(signRes.json) || "").trim();
        if (before.signed || /已签到|已经签到|已签|重复|已完成|已领取/.test(tip)) {
            mdLog(prefix + "签到接口返回 result=false（signStatus=" + before.status + "，tips=" + (tip || "空") + "），判定今日已打过卡");
            mdNotify((label ? label + " · " : "") + "已经打过卡了", (mdSummary(before) || "明日可继续签到"));
            st.lastRunDate = day;
            st.lastResult = "signed";
            mdSaveAccount(st);
            return;
        }
        mdNotify((label ? label + " · " : "") + "今日未签到成功", tip ? "服务器返回：" + tip : "服务器未返回成功，请稍后再试");
        st.lastRunDate = day;
        st.lastResult = "fail";
        mdSaveAccount(st);
        return;
    }

    const reward = sd.dailyRewardInfo && typeof sd.dailyRewardInfo === "object" ? sd.dailyRewardInfo : {};
    const rewardName = String(reward.name || reward.prizeName || (reward.points ? reward.points + "积分" : "")).trim();
    let after = null;
    try {
        await mdSleep(600);
        const recheck = await mdPost(MD_INIT_URL, mdInitPayload(st), st);
        if (recheck.json && mdCode(recheck.json) === "000000") after = mdParseInit(recheck.json);
    } catch (e) {
        mdLog(prefix + "复查失败：" + mdError(e));
    }

    const lines = [];
    if (rewardName) lines.push("获得：" + rewardName);
    if (sd.consecutiveDays !== undefined && sd.consecutiveDays !== null) lines.push("连续签到：" + sd.consecutiveDays + " 天");
    if (after && after.total !== null) lines.push("当前积分：" + after.total);
    if (after && after.days !== null) lines.push("已签到：" + after.days + " 天");
    mdNotify((label ? label + " · " : "") + "签到成功", lines.join("\n") || "签到完成");

    st.lastRunDate = day;
    st.lastSignDate = day;
    st.lastResult = "signed";
    st.lastReward = rewardName;
    mdSaveAccount(st);
}

async function mdTask() {
    const root = mdLoad();
    const keys = Object.keys(root.accounts || {});
    mdLog("定时任务启动：共 " + keys.length + " 个账号");
    if (!keys.length) {
        mdLog("未获取到 CK，等待小程序请求自动捕获");
        mdNotify("未获取到 CK", "请先打开美的服务小程序进入会员中心一次，自动获取登录凭证");
        return;
    }
    const multi = keys.length > 1;
    for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        const acc = Object.assign({}, root.accounts[key] || {}, { __key: key });
        const label = multi ? mdAccountLabel(acc) : "";
        if (!acc.token) {
            mdLog((label ? label + " " : "") + "跳过：未保存 token");
            continue;
        }
        try {
            await mdCheckinAccount(acc, label);
        } catch (e) {
            mdLog((label ? label + " " : "") + "任务异常：" + mdError(e));
            mdNotify((label ? label + " · " : "") + "签到异常", mdError(e));
        }
        if (i < keys.length - 1) await mdSleep(800);
    }
}

function mdDone(arg) {
    if (typeof $done !== "function") return;
    if (arguments.length > 0) {
        $done(arg);
    } else {
        $done();
    }
}

function mdMain() {
    // Loon / QX 的 http-response 脚本：不再依赖响应体，原样放行
    if (typeof $response !== "undefined" && $response) {
        mdDone({});
        return;
    }
    // Loon / QX 的 http-request 脚本：从请求头/Cookie 捕获 CK（参考 pdddk.js 思路）
    if (typeof $request !== "undefined" && $request) {
        try { mdCaptureRequest($request); } catch (e) { mdLog("请求保存失败：" + mdError(e)); }
        mdDone({});
        return;
    }
    // Loon cron 任务 / QX task_local 任务
    mdTask().catch(e => {
        mdLog("任务异常：" + mdError(e));
        mdNotify("签到异常", mdError(e));
    }).then(() => {
        // Loon 定时脚本用 $done() 结束；QX 任务沿用 $done({})
        if (mdIsQX()) mdDone({});
        else mdDone();
    });
}

mdMain();
