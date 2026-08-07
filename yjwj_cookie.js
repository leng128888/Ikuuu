// 精确匹配目标路径
const targetPath = "/yjwj/xcx_store/login/info";

// 解析当前请求
let url = new URL($request.url);
let currentPath = url.pathname;

console.log("当前请求路径：", currentPath);
console.log("完整URL：", $request.url);

// 如果不是目标路径，直接放行
if (currentPath !== targetPath) {
    console.log("跳过非目标请求");
    $done();
    return;
}

console.log("✅ 匹配到目标请求！");

// 获取token（兼容不同大小写）
let token = $request.headers["xcxToken"] || $request.headers["XcxToken"];
console.log("原始token值：", token);
console.log("token类型：", typeof token);
console.log("token长度：", token ? token.length : "无");

// 判断token是否有效
if (token && typeof token === "string" && token.length > 60) {
    let saveResult = $persistentStore.write(token, "yjwj_xcxToken");
    if (saveResult) {
        $notification.post("✅ 抓取成功", "令牌已正常存入持久化");
        console.log("写入持久化成功");
    } else {
        $notification.post("❌ 写入失败", "存储接口返回异常");
    }
} else {
    console.log("❌ token无效");
    $notification.post("❌ 抓取无效", `token长度：${token ? token.length : 0}`);
}

$done();