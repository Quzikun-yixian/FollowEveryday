// Web 演示版的示例数据
// 主角设定：一位用 Trae 开发「每日迹」的研究生，同时在机器人课程设计里用 SolidWorks 建模、读文献。
// 数据源与真实产品一致：Trae 的对话库加密，读取的是导出后放在文件夹里的聊天记录（自定义目录）；Codex、Claude 可直接读。
// 所有日期都相对"今天"生成，评审无论哪天打开，昨天都有数据可回看。
import type { DayTotals, ExtractedKnowledge, Goal, Project, Report, TemplateId } from '../../../shared/types'
import { addDays, dayOfYear, fmtDate, parseDate } from '../util'

export type DemoAgent = 'custom' | 'codex' | 'claude'
export type DemoTemplate = 'review' | 'brief' | 'newspaper'

export interface DemoCommit {
  msg: string
  files: number
}

export interface DemoFiles {
  project: string
  created?: number
  modified?: number
  deleted?: number
  uncommitted?: number
  commits?: DemoCommit[]
}

export interface DemoSession {
  agent: DemoAgent
  title: string
  turns: number
}

export interface DemoDay {
  /** 距今天数：1 = 昨天 */
  offset: number
  template: TemplateId
  /** 主线一句话（周报表格用） */
  summary: string
  /** 已生成的那篇日报正文；brief 留空，由成果自动拼成 */
  content: string
  /** 其它模板的现成版本；没有的模板按素材合成 */
  alt?: Partial<Record<DemoTemplate, string>>
  /** 合成复盘时"值得记下的细节" */
  note?: string
  knowledge: ExtractedKnowledge
  sessions: DemoSession[]
  memories: number
  files: DemoFiles[]
}

export type DayStats = DayTotals & { agents: string[] }

export const AGENT_NAMES: Record<DemoAgent, string> = { custom: '自定义目录', codex: 'Codex CLI', claude: 'Claude Code' }

const PALETTE = ['#b5432a', '#3d6b5e', '#8a6d2f', '#4a5d8a', '#7a4a6b', '#3f7a52']

export const DEMO_PROJECTS: Project[] = [
  { id: 'p-fed', name: 'FollowEveryday', path: 'D:\\Study\\FollowEveryday', isGit: true, color: PALETTE[0], createdAt: daysAgoTs(27) },
  { id: 'p-robot', name: '机器人课程设计', path: 'E:\\科研\\机器人课程设计', isGit: true, color: PALETTE[1], createdAt: daysAgoTs(41) },
  { id: 'p-notes', name: '文献笔记', path: 'E:\\科研\\文献笔记', isGit: false, color: PALETTE[2], createdAt: daysAgoTs(60) }
]

export const DEMO_GOALS: Goal[] = [
  {
    id: 'g-contest',
    title: '「每日迹」参加 TRAE 创造力大赛',
    note: '做出可公开体验的 Web 演示版，备齐社区帖子、演示视频和开发过程材料。',
    status: 'active',
    createdAt: daysAgoTs(27)
  },
  {
    id: 'g-robot',
    title: '机器人课程设计：完成底盘装配体',
    note: '零件建模、装配与干涉检查，两周内完成。',
    status: 'active',
    createdAt: daysAgoTs(41)
  },
  {
    id: 'g-paper',
    title: '读完 3 篇机械臂力控文献',
    note: '各写一页笔记，整理出能用在课程设计里的控制方案。',
    status: 'active',
    createdAt: daysAgoTs(20)
  },
  { id: 'g-habit', title: '连续 14 天留下日报', note: '', status: 'done', createdAt: daysAgoTs(30) }
]

/** 每个项目里"会被改动"的文件，按名称取样 */
const FILE_POOLS: Record<string, string[]> = {
  FollowEveryday: [
    'src/main/collectors/index.ts',
    'src/main/collectors/trae.ts',
    'src/main/util.ts',
    'src/main/generator.ts',
    'src/main/ai/prompts.ts',
    'src/main/ipc.ts',
    'src/main/traeWatcher.ts',
    'src/renderer/src/pages/Home.tsx',
    'src/renderer/src/pages/Timeline.tsx',
    'src/renderer/src/pages/Settings.tsx',
    'src/renderer/src/styles.css',
    'src/renderer/src/mock/data.ts',
    'package.json',
    'docs/演示视频分镜.md'
  ],
  机器人课程设计: ['底盘框架.SLDPRT', '电机座.SLDPRT', '轮组.SLDPRT', '减速器.SLDPRT', '横梁.SLDPRT', '底盘装配体.SLDASM', '课程设计说明书.docx'],
  文献笔记: ['阻抗控制与导纳控制.md', '力控文献笔记.md', '综述提纲.md', '机械臂动力学.md']
}

export function projectFiles(name: string): string[] {
  return FILE_POOLS[name] ?? ['README.md', 'notes.md']
}

export function dateAgo(offset: number): string {
  return fmtDate(addDays(new Date(), -offset))
}

function daysAgoTs(offset: number): number {
  return parseDate(dateAgo(offset)).getTime() + 10 * 3600_000
}

/** 可复现的伪随机：同一个种子每次得到同一串数，保证同一天的示例数据稳定 */
export function seeded(seed: string): () => number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  let a = h >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ---------------------------------------------------------------- 示例日程

const DEMO_DAYS: DemoDay[] = [
  {
    offset: 26,
    template: 'review',
    summary: '读完比赛细则定下选题，用 Trae 从零搭起 Electron 骨架，跑通了第一个窗口。',
    content: `# 今日复盘 · {{date}}

参赛选题定了下来。每天关掉电脑以后，很难说清零散的对话和改动最后做成了什么。我想把这些痕迹整理成一份自己愿意回看的日报，给它起名叫「每日迹」。

桌面窗口已经能打开、切换页面。记录按自己设定的一天归集，保存在本机。`,
    knowledge: {
      tags: ['Electron', '项目启动', 'Trae', '比赛'],
      projects: ['FollowEveryday'],
      accomplishments: ['定下参赛选题：把 AI 对话与文件变化整理成每日日报', '搭起 Electron + React + TypeScript 项目骨架并跑通窗口', '想清楚数据分层：本地读取、按"一天"聚合、本机存储'],
      problems: ['窗口启动时闪白，背景色未与页面底色对齐'],
      mood: '兴奋',
      energy: 'high',
      goals: [{ goalId: 'g-contest', progress: '定下选题，搭好项目骨架' }]
    },
    sessions: [
      { agent: 'custom', title: '用 electron-vite 搭一个 Electron + React 项目骨架', turns: 6 },
      { agent: 'custom', title: '侧边栏导航和多页面切换', turns: 4 },
      { agent: 'custom', title: '窗口启动闪白的原因', turns: 2 },
      { agent: 'codex', title: 'Electron preload 用 contextBridge 暴露 API', turns: 3 }
    ],
    memories: 5,
    files: [{ project: 'FollowEveryday', created: 14, uncommitted: 14 }]
  },
  {
    offset: 24,
    template: 'brief',
    summary: '摸清各家 AI 工具的本地记录：Trae 的对话库加密读不了，定下"导出后再读"的方案。',
    content: '',
    note: '加密的库硬碰硬没有意义。让用户在 Trae 里把对话导出成文件，再关联那个文件夹——多一步导出，换来的是稳定和透明。',
    knowledge: {
      tags: ['采集器', '数据源', 'Trae', '调试'],
      projects: ['FollowEveryday'],
      accomplishments: ['摸清各家 AI 工具本地记录的格式与位置', '确认 Trae 对话库加密，定下"导出聊天记录后按自定义目录读取"的方案', '写出通用采集器第一版，jsonl、md、txt 都能读', '搞定"一天"的时间范围计算，支持自定义起始小时'],
      problems: ['Trae 对话库加密，无法直接读取'],
      mood: '专注',
      energy: 'high',
      goals: [{ goalId: 'g-contest', progress: '采集器第一版跑通，明确 Trae 的导出方案' }]
    },
    sessions: [
      { agent: 'custom', title: '各家 AI 工具的本地对话记录都存在哪', turns: 5 },
      { agent: 'custom', title: 'Trae 对话库加密，导出后怎么读', turns: 4 },
      { agent: 'custom', title: '跨天的时间范围怎么算', turns: 3 }
    ],
    memories: 4,
    files: [
      {
        project: 'FollowEveryday',
        created: 5,
        modified: 3,
        commits: [
          { msg: 'feat: Trae 会话采集器（摘要部分）', files: 4 },
          { msg: 'fix: 跨天时间范围计算', files: 1 }
        ]
      }
    ]
  },
  {
    offset: 22,
    template: 'newspaper',
    summary: '接入文件夹与 git 提交采集，对话和文件两路数据合流，热力图上线。',
    content: `【每日迹日报】{{date}} · 第 {{dayOfYear}} 期

# 工作记录里有了文件变化

关联项目文件夹后，当天改过的文档和代码提交可以和对话一起回看。时间线也能看到过去半年哪些日子有工作痕迹。`,
    knowledge: {
      tags: ['文件采集', 'Git', '热力图', '日报'],
      projects: ['FollowEveryday'],
      accomplishments: ['文件变化与 git 提交采集接入，关联文件夹即可纳入日报', '时间线热力图上线，按文件修改时间分桶', '设计当日数据总览，作为 AI 写作的事实库存'],
      problems: [],
      mood: '高效',
      energy: 'high',
      goals: [{ goalId: 'g-contest', progress: '采集层合流：对话 + 文件 + 提交' }]
    },
    sessions: [
      { agent: 'custom', title: '遍历目录统计当天的文件变化', turns: 6 },
      { agent: 'custom', title: '读取 git log 采集当日提交', turns: 4 },
      { agent: 'custom', title: '时间线热力图组件', turns: 5 },
      { agent: 'codex', title: 'Node 里安全执行 git 命令', turns: 2 }
    ],
    memories: 6,
    files: [
      {
        project: 'FollowEveryday',
        created: 7,
        modified: 6,
        commits: [
          { msg: 'feat: 文件变化与 git 提交采集', files: 5 },
          { msg: 'feat: 时间线热力图', files: 3 },
          { msg: 'perf: 目录遍历跳过 node_modules', files: 1 },
          { msg: 'fix: 提交时间按本地时区显示', files: 1 },
          { msg: 'chore: 类型整理', files: 2 }
        ]
      }
    ]
  },
  {
    offset: 20,
    template: 'review',
    summary: '一整天都在和提示词较劲：立下五条铁律，写出三套日报模板。',
    content: `# 今日复盘 · {{date}}

给日报定下了一个判断标准：聊过的想法只记为讨论，有实际结果才写成完成。深度复盘、速览进度和日报头条都沿用这条规则，三种写法也都可以在设置里调整。`,
    knowledge: {
      tags: ['提示词工程', '防幻觉', '模板设计'],
      projects: ['FollowEveryday'],
      accomplishments: ['定下系统提示词五条铁律，约束 AI 只写材料内的事实', '完成深度复盘、速览进度、日报头条三套模板', '设置页支持提示词覆盖，只保存与默认不同的部分'],
      problems: ['模板期数被 AI 算错，改为占位符由系统填充'],
      mood: '投入',
      energy: 'mid',
      goals: [{ goalId: 'g-contest', progress: '提示词引擎完成：铁律 + 三套模板' }]
    },
    sessions: [
      { agent: 'custom', title: '系统提示词里的防幻觉约束怎么写', turns: 7 },
      { agent: 'custom', title: '三种日报模板的提示词', turns: 5 },
      { agent: 'custom', title: '占位符替换 date 和 dayOfYear', turns: 2 },
      { agent: 'custom', title: '设置页的提示词覆盖与恢复默认', turns: 4 }
    ],
    memories: 7,
    files: [
      {
        project: 'FollowEveryday',
        created: 3,
        modified: 4,
        commits: [
          { msg: 'feat: 系统提示词与三套模板', files: 2 },
          { msg: 'feat: 占位符填充', files: 1 },
          { msg: 'feat: 提示词自定义', files: 2 },
          { msg: 'fix: 期数由系统计算', files: 1 }
        ]
      }
    ]
  },
  {
    offset: 18,
    template: 'brief',
    summary: '周报、知识提取和目标页上线，日报开始能沉淀。',
    content: '',
    knowledge: {
      tags: ['周报', '知识提取', '目标跟进'],
      projects: ['FollowEveryday'],
      accomplishments: ['周报生成上线：按天组织一周材料，单日篇幅减半', '日报生成后自动提取标签、成果、问题和状态基调', '目标页上线，AI 会识别日报里推进了哪些目标'],
      problems: ['一周七天的材料超出上下文，需要按天截断'],
      mood: '充实',
      energy: 'high',
      goals: [{ goalId: 'g-contest', progress: '从日报扩展到周报、知识库和目标跟进' }]
    },
    sessions: [
      { agent: 'custom', title: '按天组织材料生成周报', turns: 6 },
      { agent: 'custom', title: '日报的知识提取（只输出 JSON）', turns: 5 },
      { agent: 'custom', title: '目标进展自动识别', turns: 4 }
    ],
    memories: 5,
    files: [
      {
        project: 'FollowEveryday',
        created: 6,
        modified: 5,
        commits: [
          { msg: 'feat: 每周回顾生成', files: 3 },
          { msg: 'feat: 知识提取与标签索引', files: 4 },
          { msg: 'feat: 目标页', files: 3 },
          { msg: 'fix: JSON 提取容错', files: 1 }
        ]
      }
    ]
  },
  {
    offset: 16,
    template: 'newspaper',
    summary: '打出第一个安装包，在另一台电脑上从安装到生成日报走通全程。',
    content: `【每日迹日报】{{date}} · 第 {{dayOfYear}} 期

# 换台电脑，也能写出第一篇日报

在实验室另一台电脑上装好了每日迹，关联项目、配置接口后，顺利生成了第一篇日报。记录也能导出为 Markdown，方便分享。`,
    knowledge: {
      tags: ['打包', '安装包', 'electron-builder', '导出'],
      projects: ['FollowEveryday'],
      accomplishments: ['打出第一个 0.1.0 安装包', '在另一台电脑上完成从安装到生成日报的完整验证', '日报支持导出为 Markdown，并带上数据来源注释'],
      problems: [],
      mood: '踏实',
      energy: 'high',
      goals: [{ goalId: 'g-contest', progress: '打出首个安装包并完成换机验证' }]
    },
    sessions: [
      { agent: 'custom', title: 'electron-builder 打包配置', turns: 6 },
      { agent: 'custom', title: '安装向导、快捷方式与安装目录', turns: 4 },
      { agent: 'custom', title: '产品名、图标与数据目录', turns: 3 },
      { agent: 'custom', title: '导出日报为 Markdown 文件', turns: 4 },
      { agent: 'custom', title: '安装包在另一台电脑冒烟测试', turns: 2 },
      { agent: 'codex', title: 'Node 里保存文件对话框的用法', turns: 3 }
    ],
    memories: 8,
    files: [
      {
        project: 'FollowEveryday',
        created: 5,
        modified: 6,
        commits: [
          { msg: 'build: electron-builder 配置', files: 2 },
          { msg: 'chore: 图标与产品名', files: 3 },
          { msg: 'fix: 打包后的数据目录位置', files: 1 },
          { msg: 'feat: 导出 Markdown', files: 2 },
          { msg: 'docs: 冒烟测试步骤', files: 1 },
          { msg: 'chore: 安装向导选项', files: 1 }
        ]
      }
    ]
  },
  {
    offset: 15,
    template: 'review',
    summary: '没写代码的一天：读完两篇力控文献，课程设计底盘的主要零件建模完成。',
    content: `# 今日复盘 · {{date}}

底盘框架、电机座和轮组的模型已经建好。核对实物时发现电机座的孔位偏了一毫米，按手册重新测量后修正了模型。

读完两篇机械臂力控论文，把阻抗控制和导纳控制各自适用的场景整理成了笔记。`,
    knowledge: {
      tags: ['文献阅读', 'SolidWorks', '机器人课程设计', '力控'],
      projects: ['文献笔记', '机器人课程设计'],
      accomplishments: ['读完两篇机械臂力控文献并整理笔记', '课程设计底盘框架、电机座、轮组建模完成'],
      problems: ['电机座孔位与实物差一毫米，重查手册修正'],
      mood: '平静',
      energy: 'mid',
      goals: [
        { goalId: 'g-paper', progress: '读完两篇力控文献，理清阻抗与导纳控制的区别' },
        { goalId: 'g-robot', progress: '底盘框架、电机座、轮组建模完成' }
      ],
      tomorrowFocus: '回去补完每日迹的设置页和导出'
    },
    sessions: [{ agent: 'custom', title: '阻抗控制和导纳控制分别适合什么场景', turns: 4 }],
    memories: 2,
    files: [
      { project: '机器人课程设计', created: 6, modified: 1 },
      { project: '文献笔记', created: 2 }
    ]
  },
  {
    offset: 13,
    template: 'brief',
    summary: '设置页补完：一键检测数据源、导出 Markdown、每晚提醒。',
    content: '',
    knowledge: {
      tags: ['设置页', '导出', '提醒'],
      projects: ['FollowEveryday'],
      accomplishments: ['设置页支持一键检测各 AI 工具的会话目录', '日报可导出为 Markdown，并带上数据来源注释', '每晚定时提醒：昨天还没生成日报就发系统通知'],
      problems: [],
      mood: '顺利',
      energy: 'mid',
      goals: [{ goalId: 'g-contest', progress: '设置页、导出与提醒补齐' }]
    },
    sessions: [
      { agent: 'custom', title: '一键检测各 AI 工具的数据目录', turns: 5 },
      { agent: 'custom', title: '每晚定时的系统通知提醒', turns: 4 },
      { agent: 'custom', title: '导出日报为 Markdown 文件', turns: 3 }
    ],
    memories: 4,
    files: [
      {
        project: 'FollowEveryday',
        created: 3,
        modified: 6,
        commits: [
          { msg: 'feat: 数据源一键检测', files: 3 },
          { msg: 'feat: 每晚提醒', files: 2 },
          { msg: 'feat: 导出 Markdown', files: 2 }
        ]
      }
    ]
  },
  {
    offset: 12,
    template: 'review',
    summary: '课程设计装配体完成配合，干涉检查修掉三处问题。',
    content: `# 今日复盘 · {{date}}

把电机、减速器和轮子装进底盘模型后，发现轮子蹭框架、电机座压到横梁，还有一根线缆穿过了支架。调整零件尺寸和走线后，三处干涉都通过了复查。`,
    knowledge: {
      tags: ['SolidWorks', '装配体', '干涉检查', '机器人课程设计'],
      projects: ['机器人课程设计'],
      accomplishments: ['底盘装配体完成配合', '干涉检查发现并修正 3 处干涉，复查通过'],
      problems: ['装配体卡顿，关闭 RealView 缓解'],
      mood: '踏实',
      energy: 'mid',
      goals: [{ goalId: 'g-robot', progress: '底盘装配体完成，干涉检查通过' }]
    },
    sessions: [
      { agent: 'custom', title: 'SolidWorks 装配体卡顿怎么优化', turns: 3 },
      { agent: 'custom', title: '干涉检查误报怎么排除', turns: 2 }
    ],
    memories: 3,
    files: [
      {
        project: '机器人课程设计',
        modified: 4,
        commits: [
          { msg: 'feat: 底盘装配体配合', files: 2 },
          { msg: 'fix: 轮组与框架干涉', files: 2 }
        ]
      }
    ]
  },
  {
    offset: 10,
    template: 'newspaper',
    summary: '重读比赛细则发现体验地址是硬要求，决定做 Web 演示版；采集器补上 Codex、Claude、Kimi。',
    content: `【每日迹日报】{{date}} · 第 {{dayOfYear}} 期

# 让评审点开链接就能体验每日迹

重读参赛细则后，决定做一个带示例记录的网页版。这样评审可以直接试用，不用先安装桌面软件。

桌面版也接入了更多本机会话记录，少了一道手动导出的工序。`,
    knowledge: {
      tags: ['比赛细则', 'Web 演示版', '采集器', '产品决策'],
      projects: ['FollowEveryday'],
      accomplishments: ['重读比赛细则，确定做 Web 演示版作为体验地址', '补充 Codex、Claude Code、Kimi 的通用采集器'],
      problems: [],
      mood: '清醒',
      energy: 'high',
      goals: [{ goalId: 'g-contest', progress: '明确体验地址方案：Web 演示版' }]
    },
    sessions: [
      { agent: 'custom', title: '通用 jsonl 会话采集器', turns: 6 },
      { agent: 'custom', title: 'Codex 与 Claude Code 的目录结构差异', turns: 4 },
      { agent: 'custom', title: '浏览器里直接构建渲染层的配置', turns: 3 },
      { agent: 'codex', title: 'codex 会话目录结构', turns: 2 },
      { agent: 'custom', title: '比赛细则逐条核对清单', turns: 2 }
    ],
    memories: 6,
    files: [
      {
        project: 'FollowEveryday',
        created: 4,
        modified: 5,
        commits: [
          { msg: 'feat: 通用会话采集器', files: 3 },
          { msg: 'feat: 接入更多 AI 工具', files: 2 },
          { msg: 'build: 纯浏览器构建配置', files: 1 },
          { msg: 'docs: 比赛提交检查清单', files: 1 }
        ]
      }
    ]
  },
  {
    offset: 9,
    template: 'brief',
    summary: 'Web 演示版动工：浏览器里跑起界面，示例数据铺了小半个月。',
    content: '',
    knowledge: {
      tags: ['Web 演示版', '示例数据'],
      projects: ['FollowEveryday'],
      accomplishments: ['渲染层加上浏览器降级：没有桌面接口时自动切到内置示例', '示例数据铺了二十来天的日报、目标进展和热力图', '演示模式下的流式输出改为本地模拟，节奏和真的差不多'],
      problems: ['主进程的提示词常量渲染层拿不到，抽到了 shared 层'],
      mood: '专注',
      energy: 'high',
      goals: [{ goalId: 'g-contest', progress: 'Web 演示版动工：浏览器降级与示例数据' }]
    },
    sessions: [
      { agent: 'custom', title: '渲染层在浏览器里的降级方案', turns: 5 },
      { agent: 'custom', title: '示例日报数据怎么设计才不像假的', turns: 6 },
      { agent: 'custom', title: '模拟流式输出的节奏', turns: 3 }
    ],
    memories: 5,
    files: [
      {
        project: 'FollowEveryday',
        created: 3,
        modified: 4,
        commits: [
          { msg: 'feat: Web 演示模式', files: 2 },
          { msg: 'feat: 示例数据', files: 1 },
          { msg: 'refactor: 提示词常量移到 shared', files: 3 }
        ]
      }
    ]
  },
  {
    offset: 8,
    template: 'review',
    summary: 'Web 演示版部署成公开链接，换了几台设备走查并修掉样式问题。',
    content: `# 今日复盘 · {{date}}

每日迹演示版有了公开链接，在手机和笔记本上都能打开。换到小屏后才发现日期选择框被挤掉、热力图超宽。现在小屏上也能选日期、看记录了。`,
    knowledge: {
      tags: ['Web 演示版', '部署', '可用性测试'],
      projects: ['FollowEveryday'],
      accomplishments: ['Web 演示版部署为公开链接', '换设备完整走查一遍，修掉三处窄屏样式问题'],
      problems: ['示例日期写死会过期，改为相对今天生成'],
      mood: '满意',
      energy: 'high',
      goals: [{ goalId: 'g-contest', progress: 'Web 演示版上线并完成多设备走查' }]
    },
    sessions: [
      { agent: 'custom', title: '窄屏下的布局修复', turns: 6 },
      { agent: 'custom', title: '热力图在手机上的滚动', turns: 3 },
      { agent: 'custom', title: '示例数据按相对日期生成', turns: 4 },
      { agent: 'custom', title: '部署后用手机走查一遍', turns: 2 }
    ],
    memories: 6,
    files: [
      {
        project: 'FollowEveryday',
        created: 2,
        modified: 8,
        commits: [
          { msg: 'fix: 窄屏布局', files: 2 },
          { msg: 'fix: 热力图横向滚动', files: 1 },
          { msg: 'feat: 示例数据相对日期', files: 1 },
          { msg: 'chore: 部署配置', files: 1 }
        ]
      }
    ]
  },
  {
    offset: 6,
    template: 'brief',
    summary: '写社区帖子初稿和演示视频脚本，整理开发截图。',
    content: '',
    knowledge: {
      tags: ['社区帖子', '演示视频', '提交材料'],
      projects: ['FollowEveryday'],
      accomplishments: ['社区帖子初稿：产品简介、体验地址、实践过程四部分', '演示视频脚本写好，按核心流程分了六段', '翻聊天记录整理出关键开发的截图和对话编号'],
      problems: ['录屏一开口就忘词，录了四遍'],
      mood: '轻松',
      energy: 'mid',
      goals: [{ goalId: 'g-contest', progress: '提交材料初稿：帖子、视频脚本、开发截图' }]
    },
    sessions: [
      { agent: 'custom', title: '社区帖子的产品简介怎么写', turns: 4 },
      { agent: 'custom', title: '演示视频分镜建议', turns: 3 }
    ],
    memories: 3,
    files: [
      {
        project: 'FollowEveryday',
        created: 3,
        commits: [{ msg: 'docs: 社区帖子与演示视频脚本', files: 3 }]
      }
    ]
  },
  {
    offset: 4,
    template: 'review',
    summary: '回头打磨产品：流式输出更顺滑，设置页少点一步。',
    content: `# 今日复盘 · {{date}}

日报生成时，文字原先会停一会儿再跳出一截。缩短刷新间隔后，边生成边读顺畅了许多。`,
    knowledge: {
      tags: ['体验打磨', '流式输出', '设置页'],
      projects: ['FollowEveryday'],
      accomplishments: ['流式输出的刷新更密，消除了卡顿的观感', '设置页"全部启用已发现"理了一遍，少点一步'],
      problems: [],
      mood: '细致',
      energy: 'mid',
      goals: [{ goalId: 'g-contest', progress: '体验打磨：流式节奏与设置页交互' }]
    },
    sessions: [
      { agent: 'custom', title: '流式输出缓冲与刷新间隔', turns: 4 },
      { agent: 'custom', title: '设置页检测后一键启用', turns: 3 },
      { agent: 'custom', title: '复制到剪贴板的兼容处理', turns: 2 }
    ],
    memories: 4,
    files: [
      {
        project: 'FollowEveryday',
        modified: 6,
        commits: [
          { msg: 'perf: 流式输出刷新更密', files: 1 },
          { msg: 'feat: 设置页一键启用已发现', files: 1 },
          { msg: 'fix: 剪贴板不可用时给出提示', files: 1 }
        ]
      }
    ]
  },
  {
    offset: 3,
    template: 'newspaper',
    summary: '向导师演示每日迹，带回"实验记录"这个新场景，也理清了答辩叙述。',
    content: `【每日迹日报】{{date}} · 第 {{dayOfYear}} 期

# 实验记录也可以从每日迹开始

给导师看了日报和周报，他更关心能不能用来记实验。讨论下来，现有的自定义模板已经可以指定实验过程和结果，只是这个入口还不容易找到。`,
    knowledge: {
      tags: ['导师反馈', '实验记录', '自定义提示词', '答辩'],
      projects: ['FollowEveryday', '机器人课程设计'],
      accomplishments: ['向导师演示每日迹并收集反馈', '确认自定义要求可以覆盖实验记录场景', '理清答辩叙述：先讲痛点，再讲技术'],
      problems: ['实验记录的入口不够显眼'],
      mood: '受启发',
      energy: 'high',
      goals: [
        { goalId: 'g-contest', progress: '收集导师反馈，明确实验记录场景' },
        { goalId: 'g-robot', progress: '向导师汇报课程设计进度' }
      ],
      tomorrowFocus: '用自定义要求写一篇实验记录'
    },
    sessions: [
      { agent: 'custom', title: '实验记录类日报的自定义要求怎么写', turns: 4 },
      { agent: 'custom', title: '答辩叙述的结构建议', turns: 3 },
      { agent: 'codex', title: '录屏软件推荐', turns: 2 }
    ],
    memories: 4,
    files: [
      {
        project: 'FollowEveryday',
        modified: 3,
        commits: [
          { msg: 'docs: 导师反馈记录', files: 1 },
          { msg: 'feat: 自定义要求示例', files: 1 }
        ]
      },
      { project: '机器人课程设计', modified: 3 }
    ]
  },
  {
    offset: 2,
    template: 'brief',
    summary: '用自定义要求写了一篇实验记录，修掉路径大小写导致的重复关联。',
    content: '',
    knowledge: {
      tags: ['实验记录', '自定义提示词', 'Bug 修复', '文献'],
      projects: ['FollowEveryday', '文献笔记'],
      accomplishments: ['用自定义要求生成了一篇课程设计的实验记录，格式可用', '修复同一文件夹因路径大小写不同被重复关联的问题', '文献笔记里补了一篇综述的提纲'],
      problems: ['实验记录的要求还得再打磨'],
      mood: '平稳',
      energy: 'mid',
      goals: [
        { goalId: 'g-contest', progress: '验证自定义要求可覆盖实验记录场景' },
        { goalId: 'g-paper', progress: '补了综述提纲' }
      ],
      tomorrowFocus: '解决文件夹一多扫描就慢的问题'
    },
    sessions: [
      { agent: 'custom', title: '实验记录的自定义要求模板', turns: 5 },
      { agent: 'custom', title: 'Windows 路径大小写比较', turns: 3 },
      { agent: 'custom', title: '目录遍历太慢怎么办', turns: 4 }
    ],
    memories: 5,
    files: [
      {
        project: 'FollowEveryday',
        created: 2,
        modified: 5,
        commits: [
          { msg: 'fix: 路径大小写导致的重复关联', files: 1 },
          { msg: 'feat: 自定义要求示例', files: 1 }
        ]
      },
      { project: '文献笔记', created: 1 }
    ]
  },
  {
    offset: 1,
    template: 'review',
    summary: '给目录遍历加上时间预算，扫描从五秒降到一秒出头；日报头条期数不再算错。',
    content: `# 今日复盘 · {{date}}

关联同一批工作文件夹，等待扫描的时间从五秒多缩到了一秒出头。最初把扫描时间压得太紧，会漏掉小文件，试过三档才定下来。

本周给导师的汇报也用上了每日迹。周报草稿改了几个措辞就能发出去。`,
    alt: {
      brief: `- 改过扫描方式后，同一批文件夹从五秒多扫到一秒出头。
- 用每日迹整理了本周给导师的汇报，改了几个措辞就发出去了。`,
      newspaper: `【每日迹日报】{{date}} · 第 {{dayOfYear}} 期

# 同一批文件夹，一秒多就能扫完

之前等扫描要五秒多。给每个目录限定扫描时间后，等待缩短了。试过三档时限，最短的一档会漏掉小文件。`
    },
    knowledge: {
      tags: ['性能优化', '时间预算', '日报头条', '周报', '打包'],
      projects: ['FollowEveryday', '机器人课程设计', '文献笔记'],
      accomplishments: ['目录遍历加入时间预算，扫描耗时从五秒多降到一秒出头', '日报头条期数改由系统填充，不再算错', '基于周报草稿完成了发给导师的本周汇报', '整理好安装包与演示视频的准备清单'],
      problems: ['时间预算过紧会漏文件，调了三档'],
      mood: '高效',
      energy: 'high',
      goals: [
        { goalId: 'g-contest', progress: '解决扫描慢与期数问题，准备最终版安装包' },
        { goalId: 'g-habit', progress: '连续第 14 天留下记录' }
      ],
      tomorrowFocus: '打出最终版安装包，完整录一遍演示视频'
    },
    sessions: [
      { agent: 'custom', title: '目录遍历增加时间预算，到点即返回', turns: 7 },
      { agent: 'custom', title: '扫描性能对比：五秒降到一秒', turns: 4 },
      { agent: 'custom', title: '日报头条期数由系统填充', turns: 2 },
      { agent: 'custom', title: '汇报发给导师前过一遍措辞', turns: 3 },
      { agent: 'custom', title: '安装包发布清单', turns: 2 },
      { agent: 'codex', title: 'Node 目录遍历的超时控制', turns: 3 }
    ],
    memories: 9,
    files: [
      {
        project: 'FollowEveryday',
        created: 2,
        modified: 12,
        uncommitted: 3,
        commits: [
          { msg: 'perf: 目录遍历加入时间预算', files: 2 },
          { msg: 'fix: 日报头条期数由系统填充', files: 1 },
          { msg: 'feat: 周报草稿导出', files: 2 },
          { msg: 'chore: 版本号升到 1.0.0', files: 1 },
          { msg: 'docs: 演示视频分镜', files: 1 },
          { msg: 'fix: 设置页检测状态刷新', files: 1 }
        ]
      },
      { project: '机器人课程设计', modified: 3 },
      { project: '文献笔记', created: 1 }
    ]
  }
]

// ---------------------------------------------------------------- 统计与正文合成

export function dayStats(day: DemoDay): DayStats {
  const byAgent = new Map<DemoAgent, number>()
  let turns = 0
  for (const s of day.sessions) {
    byAgent.set(s.agent, (byAgent.get(s.agent) ?? 0) + 1)
    turns += s.turns
  }
  let files = 0
  let commits = 0
  for (const f of day.files) {
    files += (f.created ?? 0) + (f.modified ?? 0)
    commits += f.commits?.length ?? 0
  }
  return {
    conversations: day.sessions.length,
    turns,
    memories: day.memories,
    files,
    commits,
    agentsActive: byAgent.size,
    agents: [...byAgent.keys()].map((a) => AGENT_NAMES[a])
  }
}

export function briefOf(day: DemoDay): string {
  const lines = day.knowledge.accomplishments.map((a) => `- ${a}`)
  for (const p of day.knowledge.problems) lines.push(`- ${p}`)
  lines.push('', `明天：${day.knowledge.tomorrowFocus}`)
  return lines.join('\n')
}

function composeReview(day: DemoDay, date: string): string {
  const k = day.knowledge
  const stuck = k.problems.length ? k.problems.join('；').replace(/([^。！？])$/, '$1。') : '挺顺的。'
  return `# 今日复盘 · ${date}

## 今天整体在忙什么
${day.summary}

## 做成了什么
${k.accomplishments.join('\n\n')}

## 值得记下的细节
${day.note ?? '今天主要是把事情往前推，没有特别需要记下的结论。'}

## 卡住的地方
${stuck}

## 明天
- ${k.tomorrowFocus}`
}

function composeNewspaper(day: DemoDay, date: string, stats: DayStats): string {
  const k = day.knowledge
  const rest = k.accomplishments.slice(1).map((a) => `- ${a}`).join('\n')
  return `【每日迹日报】${date} · 第 ${dayOfYear(date)} 期

# ${day.summary}

> ${k.accomplishments[0] ?? '又是留下痕迹的一天。'}

${rest}

**数字速览**：${stats.conversations} 个 AI 会话 · ${stats.files} 个文件变化 · ${stats.commits} 次提交

**明日预告**：${k.tomorrowFocus}。`
}

/** 取某天某模板的正文：优先现成的，其次按素材合成 */
export function contentFor(day: DemoDay, date: string, template: TemplateId): string {
  const stats = dayStats(day)
  const raw =
    template === 'custom'
      ? ''
      : (day.alt?.[template as DemoTemplate] ?? (day.template === template ? day.content : ''))
  const body = raw || (template === 'brief' ? briefOf(day) : template === 'newspaper' ? composeNewspaper(day, date, stats) : composeReview(day, date))
  return body
    .replaceAll('{{date}}', date)
    .replaceAll('{{dayOfYear}}', String(dayOfYear(date)))
    .replaceAll('{{sessions}}', String(stats.conversations))
    .replaceAll('{{files}}', String(stats.files))
    .replaceAll('{{commits}}', String(stats.commits))
}

export function extractTitle(content: string, fallback: string): string {
  const m = content.match(/^#\s+(.+)$/m)
  return (m ? m[1].trim() : fallback).slice(0, 100)
}

export function sumStats(reports: Report[]): DayStats {
  const out: DayStats = { conversations: 0, turns: 0, memories: 0, files: 0, commits: 0, agentsActive: 0, agents: [] }
  for (const r of reports) {
    out.conversations += r.stats.conversations
    out.turns += r.stats.turns
    out.memories += r.stats.memories
    out.files += r.stats.files
    out.commits += r.stats.commits
    for (const a of r.stats.agents) if (!out.agents.includes(a)) out.agents.push(a)
  }
  out.agentsActive = out.agents.length
  return out
}

/** 把一段日期范围内的日报排成一篇周报 */
export function composeWeekly(
  reports: Report[],
  start: string,
  end: string,
  summaryOf: (date: string) => string | undefined,
  activeGoals: Goal[]
): string {
  const byDate = new Map(reports.map((r) => [r.date, r]))
  const rows: string[] = []
  const accomplishments: { date: string; text: string }[] = []
  const tags = new Map<string, number>()
  const energy = { high: 0, mid: 0, low: 0 }
  const problems = new Set<string>()
  let cursor = parseDate(start)
  const stop = parseDate(end)
  let withData = 0
  while (cursor <= stop) {
    const key = fmtDate(cursor)
    const md = `${cursor.getMonth() + 1}/${cursor.getDate()}`
    const k = byDate.get(key)?.knowledge
    if (k) {
      withData++
      rows.push(`| ${md} | ${summaryOf(key) ?? '—'} | ${k.accomplishments[0] ?? '—'} |`)
      for (const a of k.accomplishments) accomplishments.push({ date: md, text: a })
      for (const t of k.tags) tags.set(t, (tags.get(t) ?? 0) + 1)
      energy[k.energy]++
      for (const p of k.problems) problems.add(p)
    } else {
      rows.push(`| ${md} | 没留下记录 | — |`)
    }
    cursor = addDays(cursor, 1)
  }

  const topTags = [...tags.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map((e) => e[0])
  const mainLine = topTags.length ? `这 ${withData} 天留下的记录主要围绕${topTags.map((t) => `「${t}」`).join('、')}展开。` : '材料里没体现这周的主线。'
  const pace =
    energy.low > 0
      ? `有 ${energy.low} 天状态偏低，${energy.high} 天精力充沛，节奏不算均匀。`
      : `${energy.high} 天精力充沛，整体节奏比较稳。`

  const latest = reports[reports.length - 1]?.knowledge
  const next = [`- ${latest?.tomorrowFocus || '先补上一篇日报，把节奏找回来。'}`]
  activeGoals.slice(0, 2).forEach((g) => next.push(`- 推进目标：${g.title}`))
  while (next.length < 3) next.push('- 留一个完整的晚上休息')

  return `# 本周回顾 · ${start} ~ ${end}

## 这周的主线
${mainLine}

## 分日速览
| 日期 | 在忙什么 | 进展 |
| --- | --- | --- |
${rows.join('\n')}

## 拿得出手的成果
${accomplishments
  .slice(-5)
  .reverse()
  .map((a) => `- ${a.text}（${a.date}）`)
  .join('\n')}

## 一些观察
${pace}这是按日报里的状态标注推测的，仅供参考。
${
  problems.size
    ? `这几天记录到的小插曲：${[...problems].slice(0, 2).join('；').replace(/([^。！？])$/, '$1。')}`
    : '这一周没有记录到卡住的地方。'
}

## 下周先做这三件
${next.join('\n')}`
}

// ---------------------------------------------------------------- 组装

export interface Demo {
  reports: Report[]
  days: Map<string, DemoDay>
  summaryOf: (date: string) => string | undefined
}

function createdAtOf(date: string, weekly = false): number {
  const minutes = weekly ? 23 * 60 : 21 * 60 + 40 + Math.floor(seeded(date)() * 50)
  return parseDate(date).getTime() + minutes * 60_000
}

export function buildDemo(): Demo {
  const days = new Map<string, DemoDay>()
  const summaries = new Map<string, string>()
  const reports: Report[] = []
  for (const day of DEMO_DAYS) {
    const date = dateAgo(day.offset)
    days.set(date, day)
    summaries.set(date, day.summary)
    const content = contentFor(day, date, day.template)
    reports.push({
      id: `demo-${date}-${day.template}`,
      date,
      template: day.template,
      title: extractTitle(content, `${date} · ${day.template === 'brief' ? '速览进度' : '今日记录'}`),
      content,
      createdAt: createdAtOf(date),
      stats: dayStats(day),
      knowledge: day.knowledge,
      model: 'demo'
    })
  }
  // 两篇已经生成过的周报：分别覆盖 上上周 ~ 上周、上周 ~ 本周 的 7 天
  const summaryOf = (d: string): string | undefined => summaries.get(d)
  for (const offset of [10, 3]) {
    const end = dateAgo(offset)
    const start = dateAgo(offset + 6)
    const inRange = reports.filter((r) => r.date >= start && r.date <= end)
    if (inRange.length === 0) continue
    const content = composeWeekly(inRange, start, end, summaryOf, DEMO_GOALS.filter((g) => g.status === 'active'))
    reports.push({
      id: `demo-${end}-weekly`,
      date: end,
      template: 'weekly',
      title: extractTitle(content, `每周回顾 ${start} ~ ${end}`),
      content,
      createdAt: createdAtOf(end, true),
      stats: sumStats(inRange),
      model: 'demo'
    })
  }
  return { reports, days, summaryOf }
}
