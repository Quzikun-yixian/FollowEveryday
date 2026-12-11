// 示例库（上）：26 天前 ~ 15 天前，从定选题到打出第一个安装包
import type { DemoDay } from './days'

export const DAYS_EARLY: DemoDay[] = [
  {
    offset: 26,
    template: 'review',
    summary: '定下参赛选题，用对话和文件变化帮自己回顾一天；每日迹的第一个桌面窗口已经可以切换页面。',
    details: [
      '参赛选题定了下来。每天关掉电脑以后，很难说清零散的对话和改动最后做成了什么，我想把这些痕迹整理成一份自己愿意回看的日报，给它起名叫「每日迹」。',
      '用 electron-vite 搭了 Electron + React 的项目骨架。主进程只负责读文件和调用接口，界面放在渲染层，两边约定一组固定的调用，后面加功能都照这个分工走。',
      '侧边栏导航和多页面切换做了出来。窗口第一次打开时会闪一下白屏，查下来是窗口底色和页面底色没对齐，调成同一个暖白以后就看不出来了。',
      'Codex CLI 那边确认了 preload 的写法：用 contextBridge 把允许的方法暴露给界面，其余的都碰不到。这一步做得早，后面接真实数据时省了不少事。'
    ],
    note: '原型还只是个空壳，但页面之间已经能来回走。',
    knowledge: {
      tags: ['Electron', '项目启动', 'Trae', '比赛'],
      projects: ['FollowEveryday'],
      accomplishments: ['定下参赛选题，把对话和文件变化整理成每日工作记录', '每日迹已有可以打开并切换页面的桌面原型', '确定主进程与渲染层的分工，preload 只暴露约定好的方法'],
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
    files: [{ project: 'FollowEveryday', created: 14 }]
  },
  {
    offset: 25,
    template: 'brief',
    summary: '打通主进程和界面之间的调用，日报、设置和目标都落成本机用户目录里的 JSON 文件。',
    details: [
      '主进程和界面之间的调用打通了。读取状态、保存设置、扫描某一天，各自对应一个固定的通道，界面拿到的永远是整理好的数据。',
      '日报、设置和目标都存成用户数据目录下的 JSON 文件，不上传服务器。数据目录留了入口，想备份或者手动改都能做到。',
      '写文件改成先写临时文件再改名，免得写到一半退出，留下半截内容。',
      '设置页有了雏形，接口地址和模型名可以先填进去。窗口的安全配置也核对了一遍：界面不直接接触 Node，预加载脚本只暴露约定好的方法。'
    ],
    knowledge: {
      tags: ['Electron', '数据本地化', '设置页'],
      projects: ['FollowEveryday'],
      accomplishments: ['打通主进程与界面之间的调用', '日报、设置、目标保存为本机 JSON 文件', '写入改为先临时后改名，避免留下半截内容'],
      problems: [],
      mood: '专注',
      energy: 'high',
      goals: [{ goalId: 'g-contest', progress: '数据层打通，设置页有了雏形' }]
    },
    sessions: [
      { agent: 'custom', title: '主进程和渲染层之间怎么传数据', turns: 5 },
      { agent: 'custom', title: 'JSON 写到一半退出会不会损坏文件', turns: 4 },
      { agent: 'codex', title: 'Electron 用户数据目录的用法', turns: 2 }
    ],
    memories: 4,
    files: [{ project: 'FollowEveryday', created: 6, modified: 4 }]
  },
  {
    offset: 24,
    template: 'brief',
    summary: '摸清各家 AI 工具的本地记录：Trae 的对话库加密读不了，定下"导出后再读"的方案。',
    details: [
      '把各家 AI 工具留在本机的对话记录摸了一遍。Codex 是按天存的 jsonl，Claude Code 按项目分目录、每行一条消息；格式不同，但都能直接读。',
      'Trae 的聊天数据库经 SQLCipher 加密，产品里读不了，只能标成加密，只检测、不采集。办法是在 Trae 里手动导出聊天记录，放进一个文件夹，再到设置里作为自定义目录关联。',
      '通用采集器写出第一版，jsonl 按会话解析，md 和 txt 当作工作笔记读进来，最后归一成同一种会话切片。',
      '"一天"的时间范围也算了清楚：支持自定义起始小时，跨天的会话按时间戳归日，熬夜到两点的记录不会被判成第二天。'
    ],
    note: '多一步导出，换来的是稳定和透明。',
    knowledge: {
      tags: ['采集器', '数据源', 'Trae', '调试'],
      projects: ['FollowEveryday'],
      accomplishments: ['摸清各家 AI 工具本地记录的格式与位置', '确认 Trae 对话库加密，定下"导出聊天记录后按自定义目录读取"的方案', '写出通用采集器第一版，jsonl、md、txt 都能读', '"一天"的时间范围支持自定义起始小时'],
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
    files: [{ project: 'FollowEveryday', created: 5, modified: 3 }]
  },
  {
    offset: 23,
    template: 'review',
    summary: '接上 OpenAI 兼容接口，日报一个字一个字地写出来，第一篇日报诞生。',
    details: [
      '接上了 OpenAI 兼容的对话接口，地址、密钥和模型名都从设置里读。第一次点"生成"，等到最后只看到一段干巴巴的流水账，但那确实是第一篇由当天素材写出来的日报。',
      '正文改成了流式输出。接口每吐一段，界面就跟着长一截，生成中可以随时取消；等到最后一个字落下，日报才存进时间线。',
      '把当天的会话切片和文件变化拼成"事实库"交给模型，要求只写素材里出现过的东西，材料里没有的，不补。',
      '第一篇读下来问题很明显：会话标题被原样抄进正文，读起来像一份目录。这个留到提示词那一轮再处理。'
    ],
    note: '从"能生成"到"愿意读"，中间还有一段路。',
    knowledge: {
      tags: ['日报', '流式输出', 'AI 应用开发'],
      projects: ['FollowEveryday'],
      accomplishments: ['接入 OpenAI 兼容接口，生成第一篇日报', '正文改为流式输出，生成中可以取消', '当日素材整理成事实库，只写素材里出现过的内容'],
      problems: ['第一篇日报把会话标题原样抄进正文，读起来像目录'],
      mood: '期待',
      energy: 'high',
      goals: [{ goalId: 'g-contest', progress: '接通 AI 接口，产出第一篇日报' }]
    },
    sessions: [
      { agent: 'custom', title: 'OpenAI 兼容接口的流式响应怎么解析', turns: 6 },
      { agent: 'custom', title: '生成中途取消时怎么收尾', turns: 4 },
      { agent: 'custom', title: '事实库交给模型时的格式', turns: 5 },
      { agent: 'codex', title: 'SSE 数据帧的断行处理', turns: 2 }
    ],
    memories: 6,
    files: [{ project: 'FollowEveryday', created: 4, modified: 5 }]
  },
  {
    offset: 22,
    template: 'newspaper',
    summary: '接入文件夹采集，对话和文件两路数据合流，热力图上线。',
    headline: '工作记录里有了文件变化',
    details: [
      '关联项目文件夹后，当天新增和修改的文件可以和对话一起回看了。遍历时跳过 node_modules、.git、dist 和图片、压缩包这类后缀，只看真正动过的内容。',
      '时间线热力图上线，按文件修改时间分桶，过去半年哪些日子有工作痕迹，一眼能看出来。',
      '当日数据总览也设计好了：几个会话、多少文件变化、哪些工具在用，作为 AI 写作时的事实库存。',
      '在 Node 里执行 git 命令查了安全写法，参数不拼字符串，路径走数组，目录名里带空格或特殊字符也不会出问题。'
    ],
    knowledge: {
      tags: ['文件采集', 'Git', '热力图', '日报'],
      projects: ['FollowEveryday'],
      accomplishments: ['文件变化采集接入，关联文件夹即可纳入日报', '时间线热力图上线，按文件修改时间分桶', '当日数据总览作为 AI 写作的事实库'],
      problems: [],
      mood: '高效',
      energy: 'high',
      goals: [{ goalId: 'g-contest', progress: '采集层合流：对话 + 文件' }]
    },
    sessions: [
      { agent: 'custom', title: '遍历目录统计当天的文件变化', turns: 6 },
      { agent: 'custom', title: '扫描文件夹里当天改过的文档', turns: 4 },
      { agent: 'custom', title: '时间线热力图组件', turns: 5 },
      { agent: 'codex', title: 'Node 里安全执行 git 命令', turns: 2 }
    ],
    memories: 6,
    files: [{ project: 'FollowEveryday', created: 7, modified: 6 }]
  },
  {
    offset: 21,
    template: 'brief',
    summary: '日报可以编辑和删除，设置里能手动添加别的 AI 工具和工作笔记目录。',
    details: [
      '日报可以编辑和删除了。AI 写得不对的地方直接改，改完标题跟着正文的第一行走；不想要的记录删掉，时间线里不再出现。',
      '设置里加了"添加新的 AI 工具"：填一个名字和目录，支持 jsonl、md 和 txt，可以加多个。平时记在本地的工作笔记，也能被算进当天的素材。',
      '检测数据源的结果需要点保存才生效，这一点在界面上写清楚了。',
      '修了一个漏网的情况：正在添加新工具时直接点了保存，表单里那条会被落下，现在会一并收进去。'
    ],
    knowledge: {
      tags: ['设置页', '数据源', '采集器'],
      projects: ['FollowEveryday'],
      accomplishments: ['日报支持编辑与删除，标题随正文首行更新', '设置页可手动添加 AI 工具，读取 jsonl、md、txt 目录', '保存设置时一并收纳还没进列表的新工具'],
      problems: ['添加工具后直接点保存，容易漏掉还没进列表的那一条'],
      mood: '顺利',
      energy: 'mid',
      goals: [{ goalId: 'g-contest', progress: '设置页与日报管理补齐' }]
    },
    sessions: [
      { agent: 'custom', title: '日报编辑后标题怎么跟着变', turns: 4 },
      { agent: 'custom', title: '自定义 AI 工具的目录格式', turns: 5 },
      { agent: 'custom', title: '保存设置时收纳未提交的表单', turns: 3 }
    ],
    memories: 4,
    files: [{ project: 'FollowEveryday', created: 3, modified: 6 }]
  },
  {
    offset: 20,
    template: 'review',
    summary: '写出系统提示的第一版和三套日报模板，深度复盘、速览进度、日报头条各有各的写法。',
    details: [
      '给日报立了第一版规矩，五条"不许编"：不许编内容、不许写没做过的事，等等。先跑起来，看看口号到底管不管用。',
      '三套模板写了出来。深度复盘记下进展和关键取舍，速览进度用几句话交代重要变化，日报头条把一天的进展排成报纸。',
      '模板不再固定栏目。一件事写一段，一句话够就收笔；要是不硬凑小标题，一天只做了一件事，就只写那一件事。',
      '设置页支持提示词覆盖，只保存和默认不同的部分，想恢复默认随时可以点回去。'
    ],
    note: '这个时候还没意识到，规矩写得再多，也管不住模型。',
    knowledge: {
      tags: ['提示词工程', '防幻觉', '模板设计'],
      projects: ['FollowEveryday'],
      accomplishments: ['系统提示第一版与三套日报模板', '模板取消固定栏目，一事一段', '设置页支持提示词覆盖与恢复默认'],
      problems: ['固定栏目会把一件事拆到两处，读起来断裂'],
      mood: '投入',
      energy: 'mid',
      goals: [{ goalId: 'g-contest', progress: '提示词初版：三套模板' }]
    },
    sessions: [
      { agent: 'custom', title: '系统提示词里的防幻觉约束怎么写', turns: 7 },
      { agent: 'custom', title: '三种日报模板的提示词', turns: 5 },
      { agent: 'custom', title: '模板为什么要取消固定栏目', turns: 3 },
      { agent: 'custom', title: '设置页的提示词覆盖与恢复默认', turns: 4 }
    ],
    memories: 7,
    files: [{ project: 'FollowEveryday', created: 3, modified: 4 }]
  },
  {
    offset: 19,
    template: 'newspaper',
    summary: '推倒重来：删掉五条"不许编"，改成规定证据的分量，术语也要还原成要解决的具体问题。',
    headline: '规矩管不住模型，分量可以',
    details: [
      '第一版的五条"不许编"全删了。口号管不住模型，写了不许编，它照样编。新的系统提示不再喊话，改成规定证据的分量。',
      '提出要求、给出建议、开始尝试和已经验证，分开写。文件名、修改时间、编译成功都不能单独证明做了什么，有收尾才说做完，只是聊过就说讨论了。',
      '术语要还原成要解决的具体问题。材料里写的是"试着让车按指定路线走"，日报就这么写，实车跑通了才写"能按路线走了"。',
      '工作都记在我名下，不写"让 AI 写了"，也不报会话数和文件数；正文写到当期进展为止，不写明天和下一步。'
    ],
    note: '这一版之后，日报里的每句话都能对回当天的素材。',
    knowledge: {
      tags: ['提示词工程', '防幻觉', '模板设计'],
      projects: ['FollowEveryday'],
      accomplishments: ['删掉五条禁令，系统提示改为规定证据的分量', '区分提出要求、开始尝试与已经验证', '术语还原为具体问题，正文只写到当期进展'],
      problems: [],
      mood: '较真',
      energy: 'high',
      goals: [{ goalId: 'g-contest', progress: '提示词重写：证据的分量' }]
    },
    sessions: [
      { agent: 'custom', title: '提示词里怎么区分讨论过和验证过', turns: 8 },
      { agent: 'custom', title: '文件名和编译成功为什么不能算做完', turns: 5 },
      { agent: 'custom', title: '日报里不报会话数和文件数', turns: 3 }
    ],
    memories: 7,
    files: [{ project: 'FollowEveryday', modified: 3 }]
  },
  {
    offset: 18,
    template: 'brief',
    summary: '周报、知识提取和目标页上线，日报开始能沉淀。',
    details: [
      '周报生成上线。把一周的材料按天组织，单日篇幅减半，七天加起来也不会超出上下文。',
      '日报生成后自动做一次知识提取：标签、成果、问题和状态基调，低温输出 JSON，失败就跳过，不影响日报。',
      '目标页上线。写下来的目标，AI 会自己认出哪天有了进展，按日期排成一条记录。',
      'JSON 提取偶尔带出多余的文字，做了一层容错：先截出大括号里的部分再解析，实在读不懂就当没有。'
    ],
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
    files: [{ project: 'FollowEveryday', created: 6, modified: 5 }]
  },
  {
    offset: 17,
    template: 'review',
    summary: '知识库页面上线：标签、成果摘录和搜索都能用，日报开始能串起来。',
    details: [
      '知识库页面做了出来。日报里提取到的标签按出现次数排开，点一个标签，右边列出对应的日报和成果摘录。',
      '搜索能同时匹配标题、正文和标签，输入几个字就有结果；没输入时默认列出全部记录。',
      '成果摘录按日期倒序排，每条后面标上是哪天的日报，翻起来像一份写给自己看的进展清单。',
      '提取失败的日报没有知识条目，页面把它当成普通记录处理，不会报错。'
    ],
    note: '日报是一天一天写的，知识库是把它们串起来的那根线。',
    knowledge: {
      tags: ['知识库', '知识提取', '响应式'],
      projects: ['FollowEveryday'],
      accomplishments: ['知识库页面：标签索引、成果摘录与搜索', '搜索同时匹配标题、正文和标签', '没有知识条目的日报按普通记录处理'],
      problems: [],
      mood: '满意',
      energy: 'mid',
      goals: [{ goalId: 'g-contest', progress: '知识库页面上线' }]
    },
    sessions: [
      { agent: 'custom', title: '知识库按标签还是按时间组织', turns: 5 },
      { agent: 'custom', title: '搜索同时匹配标题、正文和标签', turns: 4 },
      { agent: 'custom', title: '没有知识条目的日报怎么处理', turns: 2 }
    ],
    memories: 4,
    files: [{ project: 'FollowEveryday', created: 4, modified: 3 }]
  },
  {
    offset: 16,
    template: 'newspaper',
    summary: '打出第一个安装包，在另一台电脑上从安装到生成日报走通全程。',
    headline: '换台电脑，也能写出第一篇日报',
    details: [
      '用 electron-builder 打出了第一个安装包。安装向导可以选目录，装完有桌面快捷方式，数据目录跟着系统走，不放在安装目录里。',
      '在实验室另一台电脑上从安装开始走了一遍：关联项目、填接口、检测数据源、生成日报，全程走通。',
      '换机才暴露出来的问题有两个：打包后数据目录的位置不对，图标在任务栏显示成了默认样式。都当场修掉，重新打了包。',
      '日报可以导出成 Markdown 文件，发给别人看的时候不用带着软件。'
    ],
    knowledge: {
      tags: ['打包', '安装包', 'electron-builder', '导出'],
      projects: ['FollowEveryday'],
      accomplishments: ['在实验室另一台电脑上装好每日迹，并成功生成第一篇日报', '打出第一个安装包，安装向导可选安装目录', '日报可以导出为 Markdown 文件'],
      problems: ['打包后数据目录的位置不对', '任务栏图标显示成默认样式'],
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
    files: [{ project: 'FollowEveryday', created: 5, modified: 6 }]
  },
  {
    offset: 15,
    template: 'review',
    summary: '没写代码的一天：读完两篇力控文献，课程设计底盘的主要零件建模完成。',
    details: [
      '没写代码的一天。课程设计这边，底盘框架、电机座和轮组的模型建好了。',
      '核对实物时发现电机座的孔位偏了一毫米。按手册重新量了一遍安装孔距，把模型改了过来。',
      '读完两篇机械臂力控论文。阻抗控制和导纳控制的区别以前一直很模糊，这次把各自适合的场景整理成了笔记。',
      '顺手和 Trae 聊了聊两种控制在日常工况下的差别，结论记进了文献笔记。'
    ],
    knowledge: {
      tags: ['文献阅读', 'SolidWorks', '机器人课程设计', '力控'],
      projects: ['文献笔记', '机器人课程设计'],
      accomplishments: ['读完两篇机械臂力控文献并整理笔记', '底盘框架、电机座、轮组建模完成', '电机座孔位按手册修正'],
      problems: ['电机座孔位与实物差一毫米，重查手册修正'],
      mood: '平静',
      energy: 'mid',
      goals: [
        { goalId: 'g-paper', progress: '读完两篇力控文献，理清阻抗与导纳控制的区别' },
        { goalId: 'g-robot', progress: '底盘框架、电机座、轮组建模完成' }
      ]
    },
    sessions: [
      { agent: 'custom', title: '阻抗控制和导纳控制分别适合什么场景', turns: 4 },
      { agent: 'custom', title: 'SolidWorks 里修改已有特征的孔位', turns: 2 }
    ],
    memories: 2,
    files: [
      { project: '机器人课程设计', created: 6, modified: 1 },
      { project: '文献笔记', created: 2 }
    ]
  }
]
