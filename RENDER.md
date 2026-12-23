# 圣诞树 · Render 部署

## 一键部署（推荐）

1. 打开 [Render](https://render.com) 注册/登录（GitHub 账号最快）。
2. 把当前目录 `xmas-tree-deploy` 上传到 GitHub 仓库（新建空仓库 → 上传文件）。
3. Render 控制台 → **New +** → **Web Service** → 连接该 GitHub 仓库。
4. 配置：
   - Runtime：**Node**
   - Build Command：留空（项目是零依赖）
   - Start Command：`node server.mjs`
   - Health Check Path：`/api/tree`
5. 建好后会得到稳定地址：`https://你的服务名.onrender.com`。
6. 绑定自己的域名 `wzxs.cc.cd`：
   Render 服务 → **Settings → Custom Domains** → 添加 `wzxs.cc.cd` → 按提示把 DNSHE 的解析改成 Render 给的 CNAME / A 记录。

## 注意

- `data/tree.json` 和 `data/media/` 保存签名、祝福、照片、视频。Render 默认磁盘是临时的，重新部署会清空；免费实例休眠后也可能重置。要长期保存请加 Render Disk（或部署到 VPS）。
- 也可以使用 Dockerfile 部署到 Railway / Fly.io / 自己的 VPS。
- 当前可用的临时公网地址是 `https://31381e731fba3ea6-106-119-56-74.serveousercontent.com`，它的地址会在重连后变化，不适合作为长期入口。