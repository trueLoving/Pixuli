# 笔记（外部插件）

可安装的笔记插件，不是内置插件。只在 **Desktop** 和 **Mobile**
加载；Web 不安装、也不启用。

笔记是工作区 `notes/`
目录里的 Markdown 文件。活动栏出现「笔记」后，可以新建、改标题、改正文。写入只发生在本机，同步仍用活动栏上的同步。

## 安装（推荐：插件包）

1. 打包：

```bash
pnpm -F @pixuli/ext-notes pack:plugin
# → packages/plugin-ext-notes/dist/ext.notes-0.1.0.pixuli-plugin
```

2. 把该文件拷到另一台电脑或手机（隔空投送、网盘、数据线均可）。
3. Desktop / Mobile：设置 → 插件 → **导入插件包**，选中 `.pixuli-plugin`（也接受
   `.zip`）。

同 id 再导入一次会覆盖本机文件；已加载的入口需**重启应用**后才会换成新代码。

## 安装（开发：文件夹）

设置 → 插件 → **从文件夹安装**，选中本目录下的
`plugin/`。适合本机改代码后快速覆盖。

## 手工制作压缩包

在 `plugin/` 目录内（不要把外层仓库目录打进去）打包 `manifest.json` 与
`main.mjs`：

```bash
cd packages/plugin-ext-notes/plugin
zip -r ../dist/ext.notes-0.1.0.pixuli-plugin manifest.json main.mjs
```

根目录也可以再套一层文件夹（例如
`plugin/manifest.json`），导入时会自动剥掉唯一顶层目录。

## 目录

```text
plugin/
  manifest.json
  main.mjs
```

`manifest.platforms` 为 `desktop` 和 `mobile`。入口 `createRuntimePlugin`
的 manifest 同样声明这两端，Web 上即使被登记也不会 `onload`。
