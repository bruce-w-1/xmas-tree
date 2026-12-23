# 云端运行配置（Render / Railway / 任意支持 Docker 的平台可用）
FROM node:22-alpine
WORKDIR /app
COPY . /app
ENV PORT=8080
EXPOSE 8080
# 媒体上传目录：云平台请挂持久卷，否则重启会丢文件
VOLUME /app/data
CMD ["node", "server.mjs"]
