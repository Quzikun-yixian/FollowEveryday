// 示例库（下）：14 天前 ~ 昨天，从接口预设到技能树
// 越近的日子写得越细：评审默认打开的就是昨天，那里是第一印象。
import type { DemoDay } from './days'

export const DAYS_RECENT: DemoDay[] = [
  {
    offset: 14,
    template: 'brief',
    summary: '设置页加上豆包、DeepSeek、Kimi 的接口预设和连接测试；课程设计做了减速器选型计算。',
    details: [
      '设置页加了接口预设：GLM、豆包、DeepSeek、Kimi 各有一个，选完后地址和默认模型自动填好，模型名随时可以改，别家的兼容接口走自定义。',
      '加了"测试连接"，发一条很短的请求，通了就提示成功，没通把原因说出来，不用等到生成日报才发现密钥填错。',
      '预设切换时模型名曾被误覆盖。改成了只在模型为空、或仍是某家预设的默认值时才跟着换，自己填过的模型名会保留。',
      '课程设计做了减速器的选型计算。按电机的额定转速和需要的输出扭矩反推减速比，算下来选十比一的那一档，和指导老师给的范围对得上。'
    ],
    knowledge: {
      tags: ['设置页', '机器人课程设计'],
      projects: ['FollowEveryday', '机器人课程设计'],
      accomplishments: ['设置页加入四家接口预设与连接测试', '预设切换不再覆盖自己填过的模型名', '减速器选型计算完成，减速比定为十比一'],
      problems: ['预设切换时模型名被误覆盖'],
      mood: '充实',
      energy: 'mid',
      goals: [
        { goalId: 'g-contest', progress: '接口预设与连接测试' },
        { goalId: 'g-robot', progress: '减速器选型完成' }
      ]
    },
    sessions: [
      { agent: 'custom', title: '接口预设切换时模型名什么时候该跟着换', turns: 4 },
      { agent: 'custom', title: '测试连接发一条多短的请求合适', turns: 3 },
      { agent: 'custom', title: '减速比怎么按转速和扭矩反推', turns: 5 }
    ],
    memories: 5,
    files: [
      { project: 'FollowEveryday', modified: 4 },
      { project: '机器人课程设计', modified: 1 }
    ]
  },
  {
    offset: 13,
    template: 'brief',
    summary: '设置页补完：一键检测数据源、每晚提醒，检测状态刷新也修了。',
    details: [
      '一键检测数据源。常见的会话目录自动找一遍，找到的标成已发现；目录搬过家的，可以手动把真实路径填进去。',
      '每晚定时提醒。到了点如果昨天还没有日报，就发一条系统通知，点开回到昨天。',
      '修了一个小问题：检测完成后状态没有立刻刷新，要点一下别处才更新。',
      '"全部启用已发现"也理了一遍，检测完点一下就能把找到的数据源都打开，少点好几步。'
    ],
    knowledge: {
      tags: ['设置页', '提醒', '数据源'],
      projects: ['FollowEveryday'],
      accomplishments: ['设置页可以自动找到本机的会话记录', '漏记时每晚收到系统提醒', '修复检测状态不刷新的问题', '检测后可一键启用全部已发现的数据源'],
      problems: ['检测完成后状态没有立刻刷新'],
      mood: '顺利',
      energy: 'mid',
      goals: [{ goalId: 'g-contest', progress: '设置页、提醒补齐' }]
    },
    sessions: [
      { agent: 'custom', title: '一键检测各 AI 工具的数据目录', turns: 5 },
      { agent: 'custom', title: '每晚定时的系统通知提醒', turns: 4 },
      { agent: 'custom', title: '检测完成后界面状态没有刷新', turns: 3 }
    ],
    memories: 4,
    files: [{ project: 'FollowEveryday', created: 3, modified: 6 }]
  },
  {
    offset: 12,
    template: 'review',
    summary: '课程设计装配体完成配合，干涉检查修掉三处问题。',
    details: [
      '把电机、减速器和轮子装进底盘模型，配合关系加了十几条，底盘装配体算是立起来了。',
      '干涉检查发现三处问题：轮子蹭框架、电机座压到横梁，还有一根线缆穿过了支架。调整零件尺寸和走线以后，三处都通过了复查。',
      '装配体转到后面越来越卡。关掉 RealView，把不影响判断的零件先隐藏，操作顺了不少。',
      '排查了一次干涉检查的误报：两个零件只是贴合没有重叠，调了公差以后不再报。'
    ],
    knowledge: {
      tags: ['SolidWorks', '装配体', '干涉检查', '机器人课程设计'],
      projects: ['机器人课程设计'],
      accomplishments: ['底盘装配体完成配合', '干涉检查发现并修正 3 处干涉，复查通过', '排除了一次贴合面的干涉误报'],
      problems: ['装配体卡顿，关闭 RealView 缓解'],
      mood: '踏实',
      energy: 'mid',
      goals: [{ goalId: 'g-robot', progress: '底盘装配体完成，干涉检查通过' }]
    },
    sessions: [
      { agent: 'custom', title: 'SolidWorks 装配体卡顿怎么优化', turns: 3 },
      { agent: 'custom', title: '干涉检查误报怎么排除', turns: 2 },
      { agent: 'custom', title: '线缆走过支架的走线方式', turns: 2 }
    ],
    memories: 3,
    files: [{ project: '机器人课程设计', modified: 4 }]
  },
  {
    offset: 11,
    template: 'brief',
    summary: '接入 Antigravity 和 DeepSeek Harness：一个数据库被占用，一个正文解不开，各自找到了能用的读法。',
    details: [
      '接 Antigravity 的会话记录。它的数据库是 SQLite，应用开着的时候被占用，直接打开失败。改成失败后把数据库连同两个附属文件复制到临时目录，再只读打开。',
      'DeepSeek Harness 的正文帧是 zstd 压缩，实测在 Node 里解不开，可能带了字典。能可靠读到的只有首行的会话元信息。',
      '读不到正文就不编内容。最后只记"当天有这个会话"，日报里不会出现它的细节。',
      '顺手给采集失败加了提示和"重新采集"，哪一路没读出来，界面上看得见。'
    ],
    knowledge: {
      tags: ['采集器', '调试', 'SQLite', '数据源'],
      projects: ['FollowEveryday'],
      accomplishments: ['Antigravity 数据库被占用时改为复制到临时目录再只读打开', '确认 DeepSeek Harness 的正文帧无法解开，只读取会话元信息', '采集失败时给出提示并支持重新采集'],
      problems: ['DeepSeek Harness 正文帧为 zstd 压缩，Node 中解不开', 'Antigravity 的数据库在应用运行时被占用'],
      mood: '耐心',
      energy: 'mid',
      goals: [{ goalId: 'g-contest', progress: '采集器覆盖更多 AI 工具' }]
    },
    sessions: [
      { agent: 'custom', title: 'SQLite 数据库被占用时怎么读', turns: 6 },
      { agent: 'custom', title: 'DeepSeek Harness 的正文帧是什么压缩', turns: 5 },
      { agent: 'codex', title: 'Node 里有哪些 zstd 解压的办法', turns: 3 }
    ],
    memories: 6,
    files: [{ project: 'FollowEveryday', created: 3, modified: 5 }]
  },
  {
    offset: 10,
    template: 'newspaper',
    summary: '重读比赛细则发现体验地址是硬要求，决定做 Web 演示版；采集器补上 Codex、Claude、Kimi。',
    headline: '让评审点开链接就能体验每日迹',
    details: [
      '重读了一遍比赛细则，发现体验地址是硬要求，作品要能让评审直接打开、上手。决定做一个带示例记录的网页版。',
      '桌面版也补上了 Codex、Claude Code、Kimi 的通用采集器，少了一道手动导出的工序。',
      '两边的目录结构差别不小：Codex 按天存，Claude Code 按项目分。通用采集器按行解析，各写一层适配，归一成同一种切片。',
      '按细则逐条列了一份提交清单，帖子、视频、截图和对话编号，后面照着补。'
    ],
    knowledge: {
      tags: ['比赛细则', 'Web 演示版', '采集器', '产品决策'],
      projects: ['FollowEveryday'],
      accomplishments: ['重读比赛细则，确定做 Web 演示版作为体验地址', '补充 Codex、Claude Code、Kimi 的通用采集器', '按细则列了一份提交清单'],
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
    files: [{ project: 'FollowEveryday', created: 4, modified: 5 }]
  },
  {
    offset: 9,
    template: 'brief',
    summary: 'Web 演示版动工：浏览器里跑起界面，示例数据铺了小半个月。',
    details: [
      '渲染层加上浏览器降级：检测不到桌面接口时，自动切到内置示例，界面不用改。',
      '示例数据铺了二十多天的日报、目标进展和热力图。日期全部相对今天生成，不论哪天打开，"昨天"都有东西可看。',
      '演示模式下的流式输出是本地模拟的，一个字一个字往外吐，节奏和真的差不多。',
      '做设置页时发现主进程的提示词常量渲染层拿不到，抽到了 shared 层，两端读同一份默认值。'
    ],
    knowledge: {
      tags: ['Web 演示版', '示例数据'],
      projects: ['FollowEveryday'],
      accomplishments: ['渲染层加上浏览器降级，没有桌面接口时自动切到内置示例', '示例数据铺了二十多天的日报、目标进展和热力图', '演示模式的流式输出改为本地模拟'],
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
    files: [{ project: 'FollowEveryday', created: 3, modified: 4 }]
  },
  {
    offset: 8,
    template: 'review',
    summary: 'Web 演示版部署成公开链接，换了几台设备走查并修掉样式问题。',
    details: [
      '每日迹演示版有了公开链接，手机和笔记本上都能打开。',
      '换到小屏才看出来：日期选择框被挤掉，热力图超宽。调了断点和横向滚动，小屏上也能选日期、看记录。',
      '示例日期原先写死，过一阵就会过期。改成相对今天生成，热力图和日报的日期都跟着走。',
      '网页版单独构建，只打包渲染层，再用脚本把脚本和样式内联进一个 HTML 文件，双击就能打开，不依赖网络。'
    ],
    knowledge: {
      tags: ['Web 演示版', '部署', '可用性测试'],
      projects: ['FollowEveryday'],
      accomplishments: ['Web 演示版部署为公开链接', '换设备完整走查一遍，修掉窄屏样式问题', '示例数据改为相对今天生成', '脚本与样式内联成单个 HTML 文件'],
      problems: ['示例日期写死会过期'],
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
    files: [{ project: 'FollowEveryday', created: 2, modified: 8 }]
  },
  {
    offset: 7,
    template: 'brief',
    summary: '写社区帖子初稿和演示视频脚本，整理开发截图。',
    details: [
      '社区帖子初稿写完，按产品简介、体验地址、演示视频、实践过程四部分来组织。',
      '演示视频脚本按核心流程分了几段，每一段配了画面和口播。',
      '翻聊天记录整理关键开发的截图和对话编号，从选题那一段往后翻，比想象中费时间。',
      '录屏一开口就忘词，录了四遍才有一遍能用；截图里带本机路径的地方都打了码。'
    ],
    knowledge: {
      tags: ['社区帖子', '演示视频', '提交材料'],
      projects: ['FollowEveryday'],
      accomplishments: ['社区帖子初稿：产品简介、体验地址、实践过程四部分', '演示视频脚本写好，按核心流程分段', '整理出关键开发的截图和对话编号'],
      problems: ['录屏一开口就忘词，录了四遍'],
      mood: '轻松',
      energy: 'mid',
      goals: [{ goalId: 'g-contest', progress: '提交材料初稿：帖子、视频脚本、开发截图' }]
    },
    sessions: [
      { agent: 'custom', title: '社区帖子的产品简介怎么写', turns: 4 },
      { agent: 'custom', title: '演示视频分镜建议', turns: 3 },
      { agent: 'custom', title: '截图里哪些路径需要打码', turns: 2 }
    ],
    memories: 3,
    files: [{ project: 'FollowEveryday', created: 3 }]
  },
  {
    offset: 6,
    template: 'review',
    summary: '想做一棵会跟着日报长的技能树：领域是主干，方向是枝，具体技能是叶。培育引擎写出第一版。',
    details: [
      '动笔前找了一圈，没看到"由每天做过的事自动长出来"的技能树，只能自己摸。先定了结构：领域是主干，方向是枝，具体技能是叶，练得越多叶子越大。',
      '难点不在画，而在树不能每天变一张脸。每个节点要有稳定的编号，AI 每次只提交一小步操作，长个儿、发新芽、挪位置或者合并重复。',
      '代码逐条校验 AI 的操作：防成环、防重复、限层数，不合法的直接丢弃。培育失败也不静默，要把原因提示出来。',
      '每篇日报落地后，AI 处理需要几十秒。等待期间界面不卡，长出来了就提示一句。'
    ],
    note: '做了什么，树就长什么样。',
    knowledge: {
      tags: ['技能树', '培育引擎', 'AI 应用开发'],
      projects: ['FollowEveryday'],
      accomplishments: ['确定技能树结构：领域、方向、技能三级', '培育引擎第一版，AI 每次只提交一小步操作', '操作逐条校验：防成环、防重复、限层数'],
      problems: ['AI 提交的操作偶尔不合法，需要逐条校验后丢弃'],
      mood: '兴奋',
      energy: 'high',
      goals: [{ goalId: 'g-contest', progress: '技能树：结构与培育引擎第一版' }]
    },
    sessions: [
      { agent: 'custom', title: '技能树的数据结构怎么设计才稳定', turns: 7 },
      { agent: 'custom', title: '让 AI 每次只提交一小步操作', turns: 6 },
      { agent: 'custom', title: '怎么防成环和重复节点', turns: 4 },
      { agent: 'custom', title: '长树要几十秒，等待时怎么提示', turns: 3 }
    ],
    memories: 8,
    files: [{ project: 'FollowEveryday', created: 4, modified: 6 }]
  },
  {
    offset: 5,
    template: 'newspaper',
    summary: '技能树第一次长歪了：AI 用序号引用新芽，总从 1 开始数。改成用名称引用，又跑通了端到端测试。',
    headline: '让 AI 用名字，而不是用序号',
    details: [
      '树第一次长歪了。让 AI 用序号引用本次新发的芽，它总按"第几个"从 1 开始数，结果 React、软件开发、前端开发各自长成了一个根。',
      '改成用名称引用，写成"新芽：前端开发"这种形式。又拿三篇合成日报跑了端到端测试，从生成、入库到长树完整走了一遍。',
      '测试里盯三件事：叶子是不是挂在正确的枝上，同一个技能有没有重复，树的层数有没有超。三篇跑完，树才一次长正。',
      '培育的超时放宽到五分钟，旧日报补种时能看到进度，出错也会说出来。'
    ],
    knowledge: {
      tags: ['技能树', '自动化测试', 'Bug 修复'],
      projects: ['FollowEveryday'],
      accomplishments: ['技能树引用方式由序号改为名称，树不再长成多个根', '三篇合成日报跑通端到端测试', '培育超时放宽，补种进度与错误可见'],
      problems: ['AI 用序号引用新芽时总从 1 开始数，导致树长出多个根'],
      mood: '踏实',
      energy: 'high',
      goals: [{ goalId: 'g-contest', progress: '技能树培育跑通端到端测试' }]
    },
    sessions: [
      { agent: 'custom', title: '让 AI 用名称引用新芽', turns: 6 },
      { agent: 'custom', title: '三篇合成日报的端到端测试', turns: 5 },
      { agent: 'custom', title: '培育超时和补种进度', turns: 3 },
      { agent: 'codex', title: '测试里怎么构造合成日报', turns: 2 }
    ],
    memories: 6,
    files: [{ project: 'FollowEveryday', created: 2, modified: 7 }]
  },
  {
    offset: 4,
    template: 'review',
    summary: '技能树重绘：手稿风的径向布局，悬停能沿着枝条看到归属，点开叶子有日报证据。',
    details: [
      '树的样子重画了一遍。用确定性的径向布局，子节点按首次出现的时间固定排序，同一份数据每次画出来都一样。',
      '枝条按所属领域着色。悬停在节点上，从根到它的那条路径会高亮，其余部分淡下去，一眼能看出它属于哪个领域。',
      '点开一片叶子，右侧列出它的上级分类、练过几次，还有对应的日报证据，每条证据都能回到那一天。',
      '树是可以打理的：能手动挪动，也能让 AI 修剪，把重复的技能合并。旧日报会分批补种，功能上线前的记录也能长到树上。'
    ],
    knowledge: {
      tags: ['技能树', '数据可视化', '体验打磨'],
      projects: ['FollowEveryday'],
      accomplishments: ['技能树改为手稿风径向布局，确定性绘制', '悬停高亮根路径，叶子可查看日报证据', '支持手动挪动、AI 修剪与旧日报补种'],
      problems: ['节点多时标签容易挤在一起，调了间距'],
      mood: '投入',
      energy: 'high',
      goals: [{ goalId: 'g-contest', progress: '技能树可视化与打理' }]
    },
    sessions: [
      { agent: 'custom', title: '径向布局怎么保证每次画出来都一样', turns: 6 },
      { agent: 'custom', title: '悬停时高亮从根到叶的路径', turns: 4 },
      { agent: 'custom', title: '叶子详情里的日报证据', turns: 3 }
    ],
    memories: 5,
    files: [{ project: 'FollowEveryday', modified: 6 }]
  },
  {
    offset: 3,
    template: 'newspaper',
    summary: '向导师演示每日迹，带回"实验记录"这个新场景，也理清了答辩叙述。',
    headline: '实验记录也可以从每日迹开始',
    details: [
      '给导师看了日报、周报和技能树。他更关心能不能用来记实验。',
      '讨论下来，现有的自定义模板已经可以指定实验过程和结果，只是这个入口还不容易找到，回去要调。',
      '答辩的叙述也理了理：先讲痛点，再讲技术，最后演示技能树。',
      '课程设计的进度一并汇报了，底盘装配这一块没有新的意见。'
    ],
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
      ]
    },
    sessions: [
      { agent: 'custom', title: '实验记录类日报的自定义要求怎么写', turns: 4 },
      { agent: 'custom', title: '答辩叙述的结构建议', turns: 3 },
      { agent: 'codex', title: '录屏软件推荐', turns: 2 }
    ],
    memories: 4,
    files: [
      { project: 'FollowEveryday', modified: 3 },
      { project: '机器人课程设计', modified: 3 }
    ]
  },
  {
    offset: 2,
    template: 'brief',
    summary: '用自定义要求写了一篇实验记录，修掉路径大小写导致的重复关联，旧日报开始补种。',
    details: [
      '用自定义要求写了一篇课程设计的实验记录，实验目的、过程和结果分开写，格式可用。',
      '修了一个问题：同一个文件夹因为路径大小写不同，被重复关联了两次。',
      '功能上线前的旧日报开始分批补种到技能树上，进度看得到。',
      '目录遍历还是偏慢，等扫描要五秒多，记下来改天处理。'
    ],
    knowledge: {
      tags: ['实验记录', '自定义提示词', 'Bug 修复', '技能树'],
      projects: ['FollowEveryday', '文献笔记'],
      accomplishments: ['用自定义要求生成了一篇实验记录，格式可用', '修复路径大小写导致的重复关联', '旧日报分批补种到技能树', '文献笔记里补了一篇综述的提纲'],
      problems: ['实验记录的要求还得再打磨', '目录遍历偏慢，等扫描要五秒多'],
      mood: '平稳',
      energy: 'mid',
      goals: [
        { goalId: 'g-contest', progress: '验证自定义要求可覆盖实验记录场景' },
        { goalId: 'g-paper', progress: '补了综述提纲' }
      ]
    },
    sessions: [
      { agent: 'custom', title: '实验记录的自定义要求模板', turns: 5 },
      { agent: 'custom', title: 'Windows 路径大小写比较', turns: 3 },
      { agent: 'custom', title: '目录遍历太慢怎么办', turns: 4 }
    ],
    memories: 5,
    files: [
      { project: 'FollowEveryday', created: 2, modified: 5 },
      { project: '文献笔记', created: 1 }
    ]
  },
  {
    offset: 1,
    template: 'review',
    summary: '给目录遍历加上时间预算，扫描从五秒降到一秒出头；日报头条的期数不再算错。',
    details: [
      '给目录遍历加了时间预算，到点就把已经扫到的结果先返回。关联同一批工作文件夹，等待扫描的时间从五秒多缩到了一秒出头，选完日期不用再干等。',
      '预算最初压得太紧，会漏掉小文件。试了三档才定下来：最短的那档最快，但靠不住；最后取了中间偏松的一档，既不漏文件，也不用让人等太久。',
      '日报头条的期数 AI 老算错，有时差一天，有时差出一旬。后来把"当年第几天"交给系统填好，提示词里写明"期数是系统给的，照抄，不要自己算"，之后没再错过。',
      '技能树加了 AI 修剪。让它把重复的技能合并、归类调顺，修剪前先列出要动哪几处，确认了才改；觉得哪根枝挂错了，也可以自己拖着挪。',
      '本周给导师的汇报也用上了每日迹。周报草稿把这几天做过的事按日期列好，改了几个措辞就能发出去，省下了翻聊天记录的半个钟头。',
      '时间线里现在有二十多篇记录，热力图上连成了一片。翻出一个月前刚定选题那天的日报，和今天这篇的写法已经不太一样。'
    ],
    note: '最后把安装包的发布清单过了一遍，准备打最终版。',
    knowledge: {
      tags: ['性能优化', '时间预算', '日报头条', '周报', '技能树'],
      projects: ['FollowEveryday', '机器人课程设计', '文献笔记'],
      accomplishments: ['同一批文件夹从五秒多扫到一秒出头', '日报头条期数改由系统填充', '技能树支持 AI 修剪，重复的技能可以合并', '用周报草稿整理了给导师的本周汇报'],
      problems: ['时间预算过紧会漏文件，调了三档'],
      mood: '高效',
      energy: 'high',
      goals: [{ goalId: 'g-contest', progress: '解决扫描慢与期数问题，准备最终版安装包' }]
    },
    sessions: [
      { agent: 'custom', title: '目录遍历增加时间预算，到点即返回', turns: 7 },
      { agent: 'custom', title: '扫描性能对比：五秒降到一秒', turns: 4 },
      { agent: 'custom', title: '日报头条期数由系统填充', turns: 2 },
      { agent: 'custom', title: '技能树的 AI 修剪', turns: 5 },
      { agent: 'custom', title: '汇报发给导师前过一遍措辞', turns: 3 },
      { agent: 'codex', title: 'Node 目录遍历的超时控制', turns: 3 }
    ],
    memories: 9,
    files: [
      { project: 'FollowEveryday', created: 2, modified: 12, uncommitted: 3 },
      { project: '机器人课程设计', modified: 3 },
      { project: '文献笔记', created: 1 }
    ]
  }
]
