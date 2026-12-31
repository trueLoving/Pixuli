# 阅读（外部插件）

可安装的阅读插件，不是内置插件。只在 **Desktop** 和 **Mobile**
加载；Web 不安装、也不启用。

## 背景

Pixuli 的主路径是本机资源工作区：保管、同步、复制链接。阅读是另一条使用场景，适合按需安装，而不是放进首启默认能力。

本插件承接原先独立产品 **Readuli**
的定位：面向长期阅读，先把库里的文档读顺，再逐步补理解与沉淀。合并进 Pixuli 后，只维护这一套 App；阅读能力以第三方插件形式提供，不再单独发版阅读器。

当前从 PDF 起步。资源库继续负责添加、浏览和轻量预览；本插件负责深读。文件来自当前工作区，不另做一套书架导入。原文件只读，进度和书签写在插件数据里。

在当前工作区列出 PDF，提供库内阅读：连续滚动、目录、全文搜索、书签与进度恢复。手机端用精简顶栏和底部工具条，目录/搜索以抽屉打开；正文带文字层，可选择复制，搜索会高亮命中并支持上一条/下一条。混排页按真实尺寸占位，打开失败可重试，并支持夜间反色阅读。PDF 解析由本插件自己维护（`pdfjs-dist`），不依赖
`@pixuli/kind-pdf`。资源库里的 PDF 预览仍由核心文件插件负责。

进度与书签按工作区写入 `.pixuli/plugins/ext.reader/data.json`（永不同步）。

## 开发

```bash
pnpm -F @pixuli/ext-reader build:plugin   # → plugin/main.mjs
pnpm -F @pixuli/ext-reader pack:plugin    # → dist/*.pixuli-plugin
```

设置 → 插件 → **导入插件包** 或 **从文件夹安装**
`plugin/`。改完需重新打包/安装并重启。安装后默认关闭，需在当前工作区启用。

## 目录

```text
src/                 # 源码（含 pdfjs）
scripts/build-plugin.mjs
plugin/
  manifest.json
  main.mjs           # 构建产物（安装用）
```
