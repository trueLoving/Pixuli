# 笔记（外部插件）

可安装的笔记插件，不是内置插件。只在 **Desktop** 和 **Mobile**
加载；Web 不安装、也不启用。

Markdown 编辑使用本插件**自己安装的 Crepe**（与 kind-markdown 同风格、同源交互），不 import 其它插件包。打包时 Crepe
/ Mermaid 打进单文件 `plugin/main.mjs`；React 仍用宿主的 `PixuliReact`。

## 交互

- 笔记根目录在 **设置 → 笔记** 中选择（默认 `/` 工作区根；按库存于
  `.pixuli/settings.json` 的
  `ext.notes.root`，插件设置项，不随仓库同步）。笔记侧栏只显示当前根
- 新建时可填写标题并选择目标文件夹（桌面居中对话框 / 移动端底部抽屉）
- 支持复制、移动笔记（可选目标文件夹；树节点 / 编辑栏）；跨目录时自动调整图片相对路径
- 支持删除笔记（树节点 / 编辑栏；确认后本机软删并入队同步）；删除后可撤销，并恢复对应书签
- 编辑器显示保存状态，保存失败可重试；发生冲突时可打开冲突副本、查看原文件或对比两者
- 侧栏可按文件名或正文搜索（⌘/Ctrl+K）；搜索时显示进度，文件名匹配优先，打开结果后高亮并定位到关键词
- 重新进入时恢复该库上次打开的笔记
- 左侧文件树高度撑满，只展示该目录下的 Markdown；本机按工作区记住展开的文件夹，打开笔记时自动展开所在路径
- 移动端和窄屏将每篇笔记的操作收进「更多」菜单，也可长按笔记打开该菜单
- 右侧 Crepe 实时编辑（撤销/重做、标题、加粗、链接、插图、列表/任务，移动端底栏只显示一行，超出收入「更多」并向上弹出）
- 粘贴或插入的图片写入当前笔记同目录，Markdown 使用相对路径
- ` ```mermaid ` 代码块语法渲染（默认图示，可切回源码）
- 自动保存；⌘/Ctrl+S；窄屏先树后编
- 书签：树节点 / 编辑栏收藏；侧栏顶部快速打开（按工作区存于
  `.pixuli/plugins/ext.notes/data.json`）
- 沉浸阅读（Zen）：隐藏侧栏与编辑控件，Crepe 只读；Esc 或返回退出

## 开发

```bash
pnpm -F @pixuli/ext-notes build:plugin   # → plugin/main.mjs
pnpm -F @pixuli/ext-notes pack:plugin    # → dist/*.pixuli-plugin
```

设置 → 插件 → **导入插件包** 或 **从文件夹安装**
`plugin/`。改完需重新打包/安装并重启。

## 目录

```text
src/                 # 源码（含 Crepe）
scripts/build-plugin.mjs
plugin/
  manifest.json
  main.mjs           # 构建产物（安装用）
```
