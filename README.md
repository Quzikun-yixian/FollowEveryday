# 每日迹 FollowEveryday

> AI 时代的每日留痕机：自动汇聚本机的 AI 对话与文件变化，一键写成一篇睡前愿意读的日报。做了什么，技能树就长成什么样。

Windows 桌面应用（Electron + React + TypeScript），参加 TRAE AI 全国大学生创造力大赛 · 学习科研赛道，全程使用 TRAE 开发。

![今日工作台](docs/screenshots/home.png)

## 在线体验

**https://quzikun-yixian.github.io/followeveryday-demo/**

网页演示版使用内置的 26 天示例，生成过程在本地模拟，不调用 AI 接口。真实采集与 AI 生成以桌面版为准。

| 技能树（3D 树景） | 时间线 |
| --- | --- |
| ![技能树](docs/screenshots/skill-tree-web-3d.png) | ![时间线](docs/screenshots/timeline.png) |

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
npm run test:web-skills  # 验证去重、转向、长期专精与多领域分页
npm run build:web    # 构建 Web 演示版（单文件 HTML，输出到 dist-web/）
npm run pack         # 打包 Windows 安装包与便携版（输出到 release/）
```

### 在本地体验网页技能树

运行 `npm run build:web`，打开 `dist-web/每日迹-Web演示版.html`，从左侧进入「技能树」。拖动旋转，滚轮缩放。也可切换到 2D 图谱。浏览器不支持 WebGL 2 时会自动回到 2D。

![网页技能树的 3D 总览](docs/screenshots/skill-tree-web-3d.png)

树只有一根主干（0 级）。总览展示全部已成枝的一级领域（不分页，超过 6 个领域时 3D 树冠与 2D 径向图谱自动扩大半径）。点击领域查看二级方向，再点击方向查看三级技能和练习证据。3D 模型画到二级，三级技能共用所属方向的枝条。任意一级领域还可「剪下移入盆栽」，移栽到独立的 3D 陶土花盆中单独浏览和持续生长，随时一键移回主树。

![3D 盆栽视图](docs/screenshots/skill-tree-bonsai.png)

| 层级 | 示例 | 成枝所需的不同练习日 |
| --- | --- | --- |
| 一级领域 | 机械结构设计 | 3 天 |
| 二级方向 | 公差、CNC 加工 | 2 天 |
| 三级技能 | 尺寸链计算、加工路径规划 | 1 天 |

上级达到门槛后，下级才会出现在树上。此前的记录可在「待成枝」中查看。每层按日期取并集，同一天练多项技能只算一个领域练习日。一级枝从下向上按成枝日期排列。方向多、近期活跃的枝更茂盛。侧栏优先列出最近 30 天练习较多的领域。

满 30 天没有新记录，叶色转黄。满 90 天且累计不足 6 个练习日、少于 3 项技能的领域或方向会移到「已隐去」。再次练习即可恢复，原始证据和成枝日期保留。搜索可查到待成枝和已隐去的内容。

「成长推演」用独立的模拟日报重放三个情景，退出后回到原树。

- 「转向嵌入式」对比前 20 天练交互、随后 180 天转向嵌入式和第 201 天重拾交互。
- 「持续深耕」可查看第 12、90、365 天的同一领域。达到「参天」后继续按每 30 个练习日一轮累计。阶段只反映练习天数，实际水平还要结合验收标准和作品判断。
- 「枯萎与重生」可以逐层点开「机械结构设计 → 公差 → 尺寸链计算」，观察第 3、33、93、94 天成枝、黄叶、隐去和恢复。

![第 200 天的交互设计与嵌入式开发](docs/screenshots/skill-tree-web-200.png)

网页按 `skillCatalog.ts` 归类常见操作，再由 `skillDiscovery.ts` 从日报成果中提取有明确领域、动作的新能力。可用「音乐制作｜声音处理｜完成人声混音」明确标注。门槛和状态由 `skillHierarchy.ts` 计算。本地规则可能漏识别或分错类，可用「补记练习」添加记录。补记、改名、换组和修剪只在当前网页会话内有效。

桌面端（Electron）与网页演示版共用同一套 3D 树景 + 2D 图谱与四层生长规则；桌面端由 AI 从每日日报提取三层实践并持久化到本机 `skills.json`，网页演示版使用本地规则与内置 26 天示例。

### 目录结构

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
