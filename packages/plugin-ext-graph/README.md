# 图谱（外部插件）

可安装的知识图谱插件，不是内置插件。只在 **Desktop** 和 **Mobile**
加载；Web 不安装、也不启用。

## 背景

Pixuli 的主路径是本机资源工作区。图谱是可选场景：宿主只提供活动栏页面，节点格式、节点数据和关系展示由本插件自己实现。

当前是最小 MVP：安装启用后，活动栏「图谱」可新建 Sentence / Word /
Phrase，建立或取消关联，并从 Primary Sentence 读出例句。力导向图谱绘制仍后置。

## 第一试验场景：Word / Phrase / Sentence

图谱插件的第一个试验场景，来自英语学习里的 Sentence First 模型：以 **Sentence**
为知识核心，Word 与 Phrase 从句子中提炼，例句始终回到 Sentence，不在词条上再复制一份。

```text
Sentence
    ├── Word
    └── Phrase
```

关系约定：

- 一个 Sentence 可以关联多个 Word、多个 Phrase
- 一个 Word / Phrase 可以关联多个 Sentence
- 每个 Word / Phrase 可以指定一个 Primary Sentence，作为当前例句来源
- 打开 Word / Phrase 时，Example 从 Primary Sentence 读取，不写回词条文件

本试验只做知识构建与关系展示，不做 Anki 复习、卡片字段缓存、TTS 或自动抽词。Pixuli 管节点和关系；间隔重复仍可留给 Anki。

### 存储

节点格式与节点数据都放在工作区图谱目录，便于随库同步。默认根目录是 `graph/`，在
**设置 → 图谱** 中更改，例如
`english/`。插件设置只记图谱根路径；选中节点等本机状态放
`.pixuli/plugins/ext.graph/`。

```text
english/
  schema.json
  sentences/allowing-short-term-leases/
    node.md
  words/allow/
    node.md
  phrases/short-term-lease/
    node.md
```

约定：

- 一个节点一个文件夹；字符进
  `node.md`，以后若有音频等媒体，放在该文件夹内并用相对路径引用
- `schema.json` 先写死三类节点：`sentence` / `word` / `phrase`
- Sentence 的 `node.md` 存原句；Word / Phrase 只存自身字段和对 Sentence 的引用
- 改节点只写本机，不自动 push

### 第一版最小闭环

1. 活动栏图谱页
2. 能新建 Sentence、Word、Phrase
3. 能建立、查看、取消 Sentence 与 Word / Phrase 的关联
4. 打开 Word 时，例句从 Primary Sentence 读出
5. 修改 Sentence 正文后，引用它的 Word / Phrase 看到新句子

以上闭环已按列表面板落地；节点画布绘制不在这一版。

## 开发

```bash
pnpm -F @pixuli/ext-graph build:plugin   # → plugin/main.mjs
pnpm -F @pixuli/ext-graph pack:plugin    # → dist/*.pixuli-plugin
```

设置 → 插件 → **导入插件包** 或 **从文件夹安装**
`plugin/`。改完需重新打包/安装并重启。安装后默认关闭，需在当前工作区启用。

## 目录

```text
src/                 # 源码
scripts/build-plugin.mjs
plugin/
  manifest.json
  main.mjs           # 构建产物（安装用）
```
