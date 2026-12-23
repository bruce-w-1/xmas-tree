# 圣诞树（公网部署版）

这是一个带 3D 圣诞树、名字装饰球、照片/视频详情的完整 Web 应用，后端是零依赖 Node HTTP 服务。

## 公网访问

### 方式 A：任意容器平台（推荐 Render / Railway / Fly.io / 自己的 VPS）

```bash
docker build -t xmas-tree .
docker run -p 8080:8080 -v xmas-data:/app/data xmas-tree
```

平台会自动读取 `Dockerfile`；也可以直接 `node server.mjs`（监听 `PORT`，默认 8123，`HOST=0.0.0.0`）。

> 上传的照片/视频保存在 `/app/data`（`data/tree.json` + `data/media/`）。云平台请给该目录挂一个**持久卷**，否则重新部署会清空。不想配置持久卷时，可以改用下面的 R2/S3 方案（见 `server.mjs` 的媒体路由，可替换为对象存储 URL）。

### 方式 B：自己的服务器 + Nginx

```nginx
server {
  listen 80;
  server_name 你的域名;
  location / {
    proxy_pass http://127.0.0.1:8123;
    proxy_read_timeout 300s;
    client_max_body_size 60m;   # 允许上传视频
  }
}
```

再配 HTTPS（Let's Encrypt），手机和二维码分享链接都走 `https://你的域名/`。

## 功能

- 3D 圣诞树（evergreen 松针簇、彩球、礼物、雪地底板、星星）
- 拖动旋转；双击/转到树顶看二维码；二维码指向 `wish.html` 祝福页
- 挂名字（金色发光装饰球，和普通彩球明显不同），点球弹出详情：
  - 看这个人的照片
  - 看、播放朋友们上传的视频
  - 「上传视频」按钮，朋友也能给这个装饰加视频（mp4/webm/mov，≤36MB）
- 右上角「N 人已签名」列表
- 分享弹窗（二维码 + 链接）

## API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/tree` | 签名、祝福、视频列表 |
| POST | `/api/sign` | `{name, photo(dataURL), pos}` 挂名字（同名覆盖） |
| DELETE | `/api/sign` | `{id}` 删除 |
| POST | `/api/wish` | `{text}` 祝福 |
| GET | `/api/wishes` | 祝福列表 |
| POST | `/api/video` | `{name, video(dataURL), mime}` 上传视频，存到 `data/media/` 返回 `/media/xxx.mp4` |
| GET | `/api/videos?name=` | 查某人的视频 |
| GET | `/media/xxx.mp4` | 视频文件（支持 Range） |
