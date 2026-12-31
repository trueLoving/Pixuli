# Pixuli Web 的 Docker 配置

本目录存放 Pixuli Web 的 Docker 相关文件。

## 文件

- `Dockerfile` — 镜像构建
- `nginx.conf` — Nginx 配置
- `.dockerignore` — 构建上下文排除项

## 构建镜像

### 前置

1. 先构建 Web 应用：

   ```bash
   # 仓库根目录
   pnpm build:web
   ```

2. 确认 `app/dist` 已有构建产物。

### 构建命令

在仓库根目录：

```bash
docker build -f app/docker/Dockerfile -t pixuli-web .
```

### 运行容器

```bash
docker run -d -p 8080:80 --name pixuli-web pixuli-web:latest
```

浏览器打开 http://localhost:8080 。

## 配置

### Nginx

`nginx.conf` 包含 Gzip、安全头、静态资源缓存、SPA 路由和健康检查。

### Docker Ignore

`.dockerignore` 会排除 `node_modules`、开发文件、构建产物（`dist`
除外）、Git与测试文件、编辑器配置。

## 说明

- Dockerfile 假定应用已在本地构建完成
- 环境变量应在构建过程中配置
