// 读取持久化令牌
let token = $persistentStore.read("yjwj_xcxToken");
if (!token) {
    console.log("永劫无间签到：未获取登录令牌，请先打开小程序抓取");
    $done();
    return;
}

const headers = {
    "Host": "api.yjwujian.cn",
    "Content-Type": "application/json",
    "xcxToken": token,
    "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 16_4_1 like Mac OS X) AppleWebKit/605.1.15 Mobile MicroMessenger/8.0.71"
};

// 最终签到函数
function finishSign(){
    $httpClient.post({
        url:"https://api.yjwujian.cn/yjwj/xcx_store/sign/do",
        headers:headers
    },(err,resp,data)=>{
        if(err){
            $notification.post("永劫无间签到","请求异常");
            console.log("签到请求出错：", err);
        }else{
            let txt = String(data);
            console.log("签到返回数据：", txt);
            if(txt.includes("成功")){
                $notification.post("✅永劫无间签到成功","全部流程结束");
            }else if(txt.includes("重复")){
                $notification.post("永劫无间签到","今日已签到");
            }else{
                $notification.post("签到结果",txt.slice(0,25));
            }
        }
        $done();
    })
}

// 逐个执行任务
function execTask(list,idx){
    if(idx >= list.length){
        console.log("任务全部完成，即将执行签到");
        finishSign();
        return;
    }
    let tid = list[idx].taskId;
    let body = JSON.stringify({taskId:tid});
    console.log(`开始执行任务ID：${tid}`);
    $httpClient.post({
        url:"https://api.yjwujian.cn/yjwj/xcx_store/task/do",
        headers:headers,
        body:body
    },()=>{
        execTask(list,idx+1);
    })
}

// 改用真实任务查询接口 task/info
$httpClient.get({
    url:"https://api.yjwujian.cn/yjwj/xcx_store/task/info",
    headers:headers
},(err,resp,data)=>{
    if(err){
        console.log("任务获取失败，直接签到");
        finishSign();
        return;
    }
    try{
        let json = JSON.parse(data);
        if(json.code !== 0){
            console.log("任务接口异常：", json.message);
            finishSign();
            return;
        }
        let taskArr = json.data.taskList;
        // 筛选未完成任务：status=0
        let waitDo = taskArr.filter(item=>item.status === 0);
        if(waitDo.length === 0){
            console.log("今日无待做任务，直接签到");
            finishSign();
            return;
        }
        console.log(`发现暗潮币待做任务，共${waitDo.length}个`);
        execTask(waitDo,0);
    }catch(e){
        console.log("数据解析失败，跳过任务直接签到", e);
        finishSign();
    }
})