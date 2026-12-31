# PLANS

> **进度以 [GitHub Issues](https://github.com/trueLoving/Pixuli/issues)
> 为准**。  
> 本文只做薄索引，避免与远程双份长表。  
> **最近同步**：2026-12-31

---

## 产品底线

三端维护 · 本地工作区 SSOT · GitHub/Gitee 插件同步 · 复制链接（无「发布」）·
core/provider ↛ UI。  
细则：[docs/product.md](docs/product.md) · [DECISIONS.md](./DECISIONS.md)

---

## 当前 OPEN（远程）

| Issue                                                   | 标题                          | 备注                                                                                                                                                             |
| ------------------------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [#126](https://github.com/trueLoving/Pixuli/issues/126) | 插件体系重设计（Obsidian 式） | P1；管理 UI 已有；**D2.10 / D2.14**；Feature API + 官方 LAN / 图床 / 操作日志已落地；第三方笔记 / 阅读 / 图谱可离线安装；商店 / 签名未做；Web 禁止第三方（D2.9） |
| [#127](https://github.com/trueLoving/Pixuli/issues/127) | 集成测试体系                  | P2；基线稳后薄做                                                                                                                                                 |
| [#138](https://github.com/trueLoving/Pixuli/issues/138) | 文档中/英策略                 | P2；用户文档仍以中文为主                                                                                                                                         |
| [#88](https://github.com/trueLoving/Pixuli/issues/88)   | Desktop 离线同步队列          | P2                                                                                                                                                               |
| [#89](https://github.com/trueLoving/Pixuli/issues/89)   | Desktop 自动更新              | P2                                                                                                                                                               |
| [#285](https://github.com/trueLoving/Pixuli/issues/285) | 欢迎页/设置仍写「管理图片」   | 文案与资源工作区定位不一致                                                                                                                                       |
| [#286](https://github.com/trueLoving/Pixuli/issues/286) | 无远端时点活动栏「同步」      | 直接进设置，意图不清                                                                                                                                             |

已关近期：图床官方可选插件（#390）、阅读插件交互与可读性（#389）、同步拉取删除本机残留（#387）、笔记合并与批量删除（#386）、图谱最小闭环（#385）、第三方阅读插件（#381）。更早主路径见Sprint
A～D（#241～#245、#132）与合并 PR。

---

## 建议焦点（非 Issue 编号顺序）

1. J0 自测：添加 → 同步公开仓 → 复制链接；记下摩擦再开小 Issue
2. 文案与同步入口：#285 / #286
3. 多工作区：~~会话数据模型~~ → ~~管理 Activity + 同库多视图页签~~ →
   SceneProfile 过滤（product §4.1 / D2.10）
4. 图片压缩写回处理弹窗（若需要）
5. 集成测试薄切片（#127）；暂缓：#88/#89、完整 SceneProfile
6. 文档若再落后，以 `docs/` 与根目录 Markdown 对照现状修补

---

## Won't Do / 延后

**不做：**
官方 Server；用户向发布；恢复幻灯片/时间线/照片墙；取消任一端；默认 Gitee
Host 代理。

**延后：**
Drive、全员 OAuth、任务抽屉、网格切换、回收站、AI、局域网可写/移动端 Host、文档全英镜像、会话级场景包（SceneProfile）实现。

---

## 协作

```bash
gh issue list --state open
```

开 PR：完整关闭 Issue 用
`Fixes #n`；合并后以 GitHub 状态为准更新本表 OPEN 列表即可。
