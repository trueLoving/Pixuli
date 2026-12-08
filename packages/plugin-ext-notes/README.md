# 笔记（外部插件）

可安装的笔记插件，不是内置插件。只在 **Desktop** 和 **Mobile**
加载；Web 不安装、也不启用。

笔记是工作区 `notes/`
目录里的 Markdown 文件。活动栏出现「笔记」后，可以新建、改标题、改正文。写入只发生在本机，同步仍用活动栏上的同步。

## 安装

设置 → 插件 → **从文件夹安装**，选中本目录下的 `plugin/`。

Desktop 会复制到 `userData/plugins/ext.notes/`。Mobile 写入应用私有
`plugins/ext.notes/`。安装后保持启用。改完 `plugin/main.mjs`
需要重新安装并重启，已加载的入口不会热替换。

## 目录

```text
plugin/
  manifest.json
  main.mjs
```

`manifest.platforms` 为 `desktop` 和 `mobile`。入口 `createRuntimePlugin`
的 manifest 同样声明这两端，Web 上即使被登记也不会 `onload`。
