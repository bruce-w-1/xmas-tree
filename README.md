# 圣诞树 · 多人共享版

一棵大家都能来装饰的 3D 圣诞树：**进站直接就是树**，可以拖动旋转；转到树顶能看到二维码；每个人都能把自己的名字和照片挂上树；扫码后会跳到一张带圣诞装饰背景的祝福页。

基于开源项目 [tree-qr-cn](https://github.com/MW-max999/tree-qr-cn) 重构，但去掉了它原来的「门禁验证码 / 强制俯视 / 单个祝福」那套玩法，换成多人共享的圣诞树。

## 玩法

| 能做什么 | 怎么用 |
| --- | --- |
| 旋转看树 | 在画面上按住拖动（手机也一样），或双击自动转到树顶 |
| 转到树顶看二维码 | 拖到顶 / 双击，二维码会转平、变清晰 |
| 挂上名字 | 点底部「挂上名字」→ 填名字 → 可选上传照片 → 选位置 → 挂上树 |
| 上传照片 | 选中的照片会作为头像挂在树上的名牌旁边，同时出现在「N 人已签名」列表里 |
| 看谁签了名 | 点右上角「N 人已签名」 |
| 分享 | 点「分享树」→ 弹出二维码和链接（链接指向祝福页） |
| 祝福页 | 扫码打开 `wish.html`，上面是牌子上的圣诞祝福、雪花、彩灯 |

## 运行

需要 Node.js（已内置在环境中）。在 `xmas-tree` 目录执行：

```powershell
node server.mjs
```

然后浏览器打开 <http://localhost:8123/>。

手机也能用：让手机和电脑连同一个 WiFi，访问 `http://<电脑的局域网IP>:8123/`。

## 数据

签名和祝福存在 `data/tree.json` 里，多人访问同一地址就是同一棵树。`/api/tree` 每 10 秒轮询一次，别人挂上去的名字你会自动看到。

## 目录

```
xmas-tree/
├── server.mjs              # Node 后端（零依赖）：静态文件 + /api/tree /api/sign /api/wish
├── app/
│   ├── index.html          # 圣诞树主页面
│   ├── wish.html           # 扫码后的圣诞祝福页
│   ├── assets/
│   │   ├── style.css       # 主页面样式
│   │   ├── bundle.js       # 打包产物（three.js + 二维码 + 应用）
│   │   ├── qr.js           # 二维码矩阵 + 画 canvas
│   │   ├── vendor/         # three.js 与几何体扩展
│   │   ├── vendor-qr/      # qrcode 编码器核心（自带 dijkstra 简化版）
│   │   └── ...
│   └── js/
│       ├── app.js          # 前端逻辑：拖拽、签名、分享、轮询
│       └── tree.js         # 3D 树、二维码板、名牌 sprite
├── data/tree.json          # 数据（自动生成）
└── README.md
```

## 重新打包

改了 `app/js/app.js` 或 `app/js/tree.js` 后，需要重新打包 `assets/bundle.js`：

```powershell
# 需要 esbuild（本机已下载到 %TEMP%\esbuild-win\package\esbuild.exe）
cd app
& "$env:TEMP\esbuild-win\package\esbuild.exe" js\app.js --bundle --minify --format=iife --target=es2019 --outfile=assets\bundle.js
```

## 说明

- 二维码里放的是分享链接（含最新一条祝福和签名者），扫码直达 `wish.html` 祝福页。
- 树上的名牌是 Sprite（永远面向镜头），所以不管怎么转都看得清名字。
- 照片限制 900KB 以内，存成 dataURL 写进 `data/tree.json`。
- 界面是深色夜景风，手机端已适配（窄屏会自动压缩顶部和底部，避免遮挡）。
## 本轮新增（参照视频）

### 1. 二维码粒子变形
俯视时（转到树顶 / 双击），树顶的 1600 个粒子会从树形散开、汇聚成二维码；二维码板同时淡入。
回到侧视时粒子重新散回树形。实现见 `app/js/tree.js` 的 `buildQrTargets` / `applyMorph`。

### 2. 开场动画
进站先看 3.2 秒的「星河汇聚」：1400 个冷白星光围绕树旋转，逐步聚成圣诞树的轮廓；
粒子淡出后树本体显现。点击画面可跳过开场。实现见 `createTree` 的 `updateIntro`。

### 3. 名字挂在装饰球上 · 点击放大
每条签名对应树上的一个**彩色装饰球**（和普通彩灯一样大，不额外抢眼）。
**点击球** → 名字牌从球下方放大弹出；点击别处或拖动 → 收回。实现见 `makeSignBall` / `clickAt` / `enlargeSign`。

### 4. 启动顺序修复
先建 3D 场景、再拉签名数据，避免开场后签名球不出现的问题。

## 当前公网入口

- 固定域名：http://wzxs.cc.cd/
- 二维码与分享链接使用当前访问域名；若通过隧道访问，打开页面时会把二维码写成该公网地址。
