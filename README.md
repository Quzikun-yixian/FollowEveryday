# 每日迹 FollowEveryday

> AI 时代的每日留痕机：自动汇聚本机的 AI 对话与文件变化，一键写成一篇睡前愿意读的日报。做了什么，技能树就长成什么样。

Windows 桌面应用（Electron + React + TypeScript），参加 TRAE AI 全国大学生创造力大赛 · 学习科研赛道，全程使用 TRAE 开发。

![今日工作台](docs/screenshots/home.png)

## 在线体验

**https://quzikun-yixian.github.io/followeveryday-demo/**

网页演示版与桌面版是同一套界面，数据为内置的 26 天示例，生成过程在本地模拟、不调用任何 AI 接口。真实采集与 AI 生成以桌面版为准。

| 技能树 | 时间线 |
| --- | --- |
| ![技能树](docs/screenshots/skill-tree.png) | ![时间线](docs/screenshots/timeline.png) |

## 下载桌面版

系统要求：Windows 10 / 11（64 位）。所有安装包都没有数字签名，第一次运行 Windows 会提示「已保护你的电脑」，点「更多信息」→「仍要运行」即可；介意的话可以用免安装的便携版，或者直接用上面的网页演示版。

| 版本 | 下载 | 说明 |
| --- | --- | --- |
| 安装包 | [FollowEveryday-Setup-1.1.3.exe](https://github.com/Quzikun-yixian/FollowEveryday/releases/latest/download/FollowEveryday-Setup-1.1.3.exe) | 可选安装目录，自动创建桌面快捷方式 |
| 便携版 | [FollowEveryday-Portable-1.1.3.exe](https://github.com/Quzikun-yixian/FollowEveryday/releases/latest/download/FollowEveryday-Portable-1.1.3.exe) | 下载后双击直接运行，不写注册表 |
| 网页演示版 | [FollowEveryday-Web-Demo.html](https://github.com/Quzikun-yixian/FollowEveryday/releases/latest/download/FollowEveryday-Web-Demo.html) | 单个 HTML 文件，离线可用 |

所有历史版本见 [Releases](https://github.com/Quzikun-yixian/FollowEveryday/releases)。

## 五分钟上手

1. **配置 AI 接口**：打开「设置」→「AI 接口」，选一个预设（GLM、豆包、DeepSeek、Kimi，或任意 OpenAI 兼容接口），填入你自己的 API Key，点「测试连接」，再点「保存全部设置」。
2. **关联工作文件夹**：「工作文件夹」里关联你平时写代码、写论文的目录，只读取文件的新增和修改。
3. **检测对话数据源**：「设置」→「AI 对话数据源」→「一键检测对话地址」。Codex CLI、Claude Code、Kimi、Antigravity 可以直接读；Trae 的聊天库是加密的，需要先在 Trae 里导出聊天记录，再把导出目录填进去。
4. **生成日报**：回到「今日工作台」，选日期，选模板（深度复盘 / 速览进度 / 日报头条 / 自定义），点「生成日报」。
5. **还没有 Key，想先看看效果**：「设置」拉到最下面 →「本地数据」→「进入演示模式（示例数据）」，随时可以退出。

![日报头条](docs/screenshots/report-newspaper.png)

## 它能做什么

- **素材自己找**：本机各家 AI 工具的会话记录，加上关联文件夹里的文件变化，汇成当天的「事实库」。
- **提示词管的是证据的分寸**：提出要求、开始尝试和已经验证分开写；文件名、编译成功不能单独证明做了什么；日报里的每句话都能对回当天的素材。
- **技能树**：每篇日报落地后，AI 会在树上走一小步。领域是主干，方向是枝，具体技能是叶，练得越多叶子越大；能手动挪动，也能让 AI 修剪。
- **时间线与周报**：26 周热力图、按日期归档，最近七天可以汇成一篇周报。
- **知识库与目标跟进**：自动提取标签、成果和问题；写下来的目标，AI 会认出哪天有了进展。
- **数据都在本机**：日报、设置、目标是用户数据目录下的 JSON 文件，不上传任何服务器；只有点「生成」时，当天素材才会发往你自己配置的接口。API Key 同样只保存在本机。

## 从源码运行

需要 Node.js 20 或更高版本。

```bash
npm install
npm run dev          # 开发态启动桌面应用
npm run typecheck    # 类型检查
npm run build:web    # 构建 Web 演示版（单文件 HTML，输出到 dist-web/）
npm run pack         # 打包 Windows 安装包与便携版（输出到 release/）
```

目录结构：

```
src/main        主进程：数据源采集、日报生成、技能树培育、IPC
src/renderer    界面：今日工作台、时间线、技能树、知识库、目标跟进、设置
src/shared      两端共用的类型与默认提示词
src/renderer/src/mock   Web 演示版的示例库（26 天）与本地模拟
scripts         构建脚本（单文件内联等）
docs            比赛材料与截图
```

## 说明

- 项目使用 MIT 许可。
- 桌面版只提供 Windows 构建；macOS / Linux 可以用网页演示版，或按上面的步骤从源码运行。
