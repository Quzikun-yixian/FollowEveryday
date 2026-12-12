// 能力目录与意图过滤：只把日报「成果」里的具体操作归类，工具和产物仅供搜索。
// 一条新说法应先补到已有能力的匹配规则中。新增能力需有独立的检验标准和练习建议。
export const domains = {
  code: '软件工程',
  data: '数据工程',
  ai: 'AI 应用',
  design: '交互设计',
  mech: '机械结构设计',
  hardware: '硬件设计',
  control: '控制工程',
  ml: '机器学习',
  study: '研究表达',
  embedded: '嵌入式开发',
  media: '媒体制作',
  org: '组织与表达'
}

export type Domain = keyof typeof domains
export const domainIds = Object.keys(domains) as Domain[]

export interface Ability {
  id: string
  domain: Domain
  name: string
  aliases: string[]
  match: RegExp
  criterion: string
  challenge: string
  /** 推荐接着练习的能力，可以跨领域，不代表硬性前置条件。 */
  next?: string
}

export const abilities: Ability[] = [
  {
    id: 'tolerance', domain: 'mech', name: '尺寸链计算', aliases: ['公差分析', '公差叠加'],
    match: /(?:完成|核算|计算|分析|校验|复核|练习).{0,18}(?:尺寸链|公差叠加|公差分析|公差计算)/,
    criterion: '能从装配要求识别封闭环并校核累积偏差。',
    challenge: '用两组零件尺寸分别核算极限偏差，对照装配要求。', next: 'fit'
  },
  {
    id: 'fit', domain: 'mech', name: '配合公差选取', aliases: ['公差配合', '间隙配合', '公差调整'],
    match: /(?:完成|选择|选取|设计|复核|练习|标注|调整).{0,22}(?:公差配合|配合公差|形位公差|孔轴配合|尺寸公差|处公差|公差由)/,
    criterion: '能按装配功能选择配合方式并在图纸上准确标注。',
    challenge: '给同一装配的两个配合位置分别说明选取依据。'
  },
  {
    id: 'cam', domain: 'mech', name: '加工路径规划', aliases: ['CNC 加工', 'CAM', '数控编程'],
    match: /(?:完成|规划|验证|编写|优化|练习).{0,18}(?:CNC\s*加工|数控编程|加工路径|数控加工|刀路规划|刀路仿真)/i,
    criterion: '能按零件几何与加工顺序规划路径，并用仿真检查结果。',
    challenge: '对比两种路径方案的仿真结果，记录差异。'
  },
  {
    id: 'schematic', domain: 'hardware', name: '电路原理图绘制', aliases: ['原理图', 'EDA'],
    match: /(?:绘制|画完|完成|检查|复核|设计).{0,18}(?:电路原理图|原理图|电源电路)/,
    criterion: '能绘制电路连接，核对网络与器件引脚的一致性。',
    challenge: '从电源到信号路径逐项核对一张原理图。', next: 'pcb'
  },
  {
    id: 'pcb', domain: 'hardware', name: 'PCB 布局布线', aliases: ['PCB', '电路板设计'],
    match: /(?:绘制|调整|优化|完成|设计|检查).{0,16}PCB\s*(?:布局|布线|设计)/i,
    criterion: '能按功能放置元件并检查布线约束。', challenge: '核对布线规则检查结果，逐项记录修改依据。'
  },
  {
    id: 'pid', domain: 'control', name: 'PID 参数整定', aliases: ['PID 调参', '闭环控制'],
    match: /(?:整定|调整|优化|完成|验证|调试|练习).{0,16}PID(?:控制|参数|调参|整定|\s+参数)/i,
    criterion: '能根据响应曲线比较整定前后的误差和稳定时间。', challenge: '保持输入相同，记录两组参数的响应差异。'
  },
  {
    id: 'training', domain: 'ml', name: '模型训练与评估', aliases: ['机器学习', '交叉验证'],
    match: /(?:训练|评估|完成|验证|优化).{0,18}(?:分类模型|回归模型|神经网络|模型训练|交叉验证|分类器)/,
    criterion: '能区分训练集与验证集，并选择合理的评价指标。', challenge: '用同一份验证数据比较两个模型的误差。'
  },
  {
    id: 'driver', domain: 'embedded', name: '外设驱动开发', aliases: ['STM32', '单片机', 'UART', '串口', 'SPI', 'I2C', 'GPIO', 'DMA'],
    match: /(?:开发|编写|实现|调试|移植|完成|优化|验证|测试|修复|新建).{0,28}(?:外设|传感器|单片机|串口|UART|GPIO|I[2²]C|SPI|DMA|ADC|STM32|PWM).{0,16}(?:驱动|收发|读写|通信|采样|中断|传输|初始化|配置|自检)|(?:外设|传感器|串口|UART|GPIO|I[2²]C|SPI|STM32).{0,8}驱动.{0,8}(?:完成|通过|跑通|调通)/i,
    criterion: '能按接口时序配置外设，实现稳定读写，并处理超时和异常输入。',
    challenge: '给驱动加入超时与重试测试，比较正常和异常输入下的结果。', next: 'protocol'
  },
  {
    id: 'protocol', domain: 'embedded', name: '通信协议实现', aliases: ['Modbus', 'CAN', '协议解析', '帧校验'],
    match: /(?:实现|编写|调试|完成|测试|验证|优化).{0,24}(?:Modbus|CAN总线|CAN 总线|通信协议|串口协议|协议栈|帧解析|帧校验|通信帧)/i,
    criterion: '能从字节流解析消息并校验完整性，处理丢包和错误帧。',
    challenge: '用分段到达、缺字节和校验错误的帧测试解析器。', next: 'rtos'
  },
  {
    id: 'rtos', domain: 'embedded', name: '实时任务调度', aliases: ['FreeRTOS', 'RTOS', 'RT-Thread', '信号量'],
    match: /(?:实现|移植|调整|完成|优化|调试|配置|验证).{0,24}(?:RTOS|RT-Thread|实时任务|任务调度|任务优先级|中断优先级)/i,
    criterion: '能按响应时间安排任务和中断，验证高负载下的执行时序。',
    challenge: '记录峰值负载下的任务延迟，调整优先级并重复测量。', next: 'firmware'
  },
  {
    id: 'firmware', domain: 'embedded', name: '固件开发与调试', aliases: ['嵌入式开发', '固件烧录', 'MCU', '单片机', 'JTAG'],
    match: /(?:编写|开发|移植|调试|烧录|完成|实现|修复|验证|定位|优化|练习|归档).{0,24}(?:固件|(?:嵌入式(?:系统)?|单片机|MCU|STM32)\s*(?:开发|程序)|板级调试)|固件.{0,12}(?:烧录成功|调试完成|跑通|测试通过|校验通过)/i,
    criterion: '能在目标板上构建、烧录并运行固件，通过调试信息定位异常。',
    challenge: '为一次异常保留最小复现条件、日志和修改前后的验证结果。', next: 'power'
  },
  {
    id: 'power', domain: 'embedded', name: '低功耗优化', aliases: ['休眠唤醒', '待机功耗'],
    match: /(?:验证|实现|调试|完成|优化|测量).{0,20}(?:低功耗|休眠唤醒|待机功耗|休眠电流)/,
    criterion: '能在保持功能正常的条件下比较不同运行模式的功耗。',
    challenge: '在相同工作周期下对比优化前后的平均电流和唤醒时间。'
  },
  {
    id: 'architecture', domain: 'code', name: '应用架构设计', aliases: ['Electron', '进程通信', 'IPC'],
    match: /确定.{0,8}主进程.{0,10}分工|打通.{0,12}主进程.{0,12}调用|渲染层.{0,8}(降级|切换)|实现.{0,8}(进程通信|IPC)|拆分.{0,6}模块/i,
    criterion: '能划分界面与底层服务的职责，并为不同运行环境定义调用边界。',
    challenge: '给同一项功能换一个数据源，检查界面能否保持不变。', next: 'test'
  },
  {
    id: 'debug', domain: 'code', name: '故障定位与修复', aliases: ['调试', '排错', 'Bug'],
    match: /修复.{1,35}(问题|异常|导致|错误|崩溃|漏洞|bug)|修掉.{1,25}问题|定位.{1,12}(故障|原因|异常)|引用方式由.+改为|预设切换不再覆盖/i,
    criterion: '能复现异常、缩小排查范围，并验证修复是否生效。',
    challenge: '用修复前会失败的输入写一个回归用例，记录预期和实际结果。', next: 'test'
  },
  {
    id: 'test', domain: 'code', name: '软件测试', aliases: ['自动化测试', '端到端', '回归测试'],
    match: /(跑通|通过|执行|编写|补充|完成|补齐).{0,10}(端到端|自动化|回归|单元|集成)测试|换设备.{0,5}走查|在.{0,10}电脑上装好.+成功/,
    criterion: '能设计可复现的用例，比较预期结果与实际行为。',
    challenge: '选一个关键流程，分别用正常、空白和异常输入跑一遍。', next: 'release'
  },
  {
    id: 'release', domain: 'code', name: '构建与部署', aliases: ['打包', '安装包', '发布', 'electron-builder'],
    match: /打出.{0,8}安装包|打包(完成|成功|发布)|部署(为|到|成功|完成)|内联成单个|完成.{0,8}(打包|部署)|(?:构建|生成|打好).{0,8}安装包|安装包.{0,10}打好/,
    criterion: '能把源码构建成可分发的产物，并在目标环境验证运行结果。',
    challenge: '在一台没有开发环境的设备上安装或打开产物，记录可复现的步骤。'
  },
  {
    id: 'performance', domain: 'code', name: '性能优化', aliases: ['耗时', '性能调优', '加速'],
    match: /(?:文件夹|耗时|延迟|用时|响应时间).{0,18}从.{1,8}(?:毫秒|秒|ms).{0,8}到.{1,8}(?:毫秒|秒|ms)|(?:优化|改进).{1,20}(?:耗时降低|提速|加快).{0,6}%|(?:优化|改进).{1,20}(?:查询|性能).{0,16}(?:解决|提速|降低)/i,
    criterion: '能用相同输入对照优化前后的耗时，并确认输出仍然一致。',
    challenge: '在相同环境下分别运行五次，比较中位耗时，并检查结果有无遗漏。', next: 'test'
  },
  {
    id: 'collect', domain: 'data', name: '多源数据采集', aliases: ['采集器', '文件采集', '会话采集', 'jsonl'],
    match: /(写出|补充|接入|实现|完成).{0,48}采集器|采集接入|读取.{0,10}(目录|会话元信息)|自动找到.{0,10}会话记录|采集失败时给出/,
    criterion: '能从不同格式和路径提取记录，处理缺失、重复与读取失败。',
    challenge: '选两种格式采集同一天的记录，用人工清单检查遗漏和重复。', next: 'storage'
  },
  {
    id: 'storage', domain: 'data', name: '数据持久化', aliases: ['SQLite', 'JSON', '本地存储'],
    match: /保存为本机|写入改为|数据库.{0,28}只读打开|实现.{0,10}(原子写入|本地存储)|完成.{0,8}数据迁移/,
    criterion: '能设计可靠的读写流程，避免中途退出或文件占用损坏数据。',
    challenge: '在写入中断和文件被占用两种情况下，验证旧数据仍可读。', next: 'model'
  },
  {
    id: 'model', domain: 'data', name: '数据建模与校验', aliases: ['知识库', '技能树结构', '去重', '索引'],
    match: /确定.{0,8}树结构|操作逐条校验|重复的.{1,8}可以合并|标签索引、成果摘录与搜索|搜索同时匹配|建立.{0,6}(索引|数据模型)|完成.{0,6}(去重|数据清洗)/,
    criterion: '能明确实体的唯一标识、层级关系和约束，识别重复与非法输入。',
    challenge: '用重名、循环引用和缺失上级三种输入验证模型。', next: 'visual'
  },
  {
    id: 'inference', domain: 'ai', name: '模型接口集成', aliases: ['OpenAI', '流式输出', 'API'],
    match: /接入.{0,16}(模型|兼容接口)|改为流式输出|加入.{0,10}接口预设与连接测试|实现.{0,10}(流式输出|模型调用)/i,
    criterion: '能接入模型接口，处理连接失败、流式响应与用户取消。',
    challenge: '模拟响应超时和中途取消，确认界面能恢复且不会误保存。', next: 'prompt'
  },
  {
    id: 'prompt', domain: 'ai', name: '提示词设计', aliases: ['防幻觉', 'Prompt', '事实约束', '模板设计'],
    match: /整理成事实库|作为.{0,8}事实库|系统提示(第一版|改为)|模板取消固定|按天组织.{0,6}材料|用自定义要求生成|(?:编写|调整|改写|优化|完成).{0,8}提示词|提示词.{0,4}(改为|加入|增加)/,
    criterion: '能把输入范围和输出要求写清楚，并用相同素材对比生成结果。',
    challenge: '给两版提示词同一份未完成的任务记录，检查哪一版会误报完成。', next: 'extract'
  },
  {
    id: 'extract', domain: 'ai', name: '结构化输出设计', aliases: ['知识提取', '目标识别', '信息抽取'],
    match: /自动提取.{1,20}(标签|成果|字段)|识别日报里|AI 每次只提交.{0,6}操作|实现.{0,8}结构化(提取|抽取)/,
    criterion: '能把文本转换成有固定字段的记录，并检查抽取结果与原文是否一致。',
    challenge: '手工标注五条原文，逐项找出抽取结果里的漏项和多余项。', next: 'model'
  },
  {
    id: 'flow', domain: 'design', name: '交互流程设计', aliases: ['UI', '界面设计', '交互原型'],
    match: /可以打开并切换页面|支持编辑与删除|支持提示词覆盖与恢复|可一键启用|悬停高亮|实现.{0,8}(交互|页面切换)|(?:完成|设计|制作|改进|优化|绘制|练习).{0,18}(?:交互原型|交互流程|交互设计|页面原型|用户流程|交互稿)|UI\s*改版完成/i,
    criterion: '能把一个任务拆成可操作的步骤，并提供反馈、撤销或恢复入口。',
    challenge: '请一位新用户独立完成操作，观察他在哪一步停顿并修改流程。', next: 'visual'
  },
  {
    id: 'visual', domain: 'design', name: '数据可视化', aliases: ['热力图', '径向布局', '图表'],
    match: /热力图上线|改为.{0,8}径向布局|(?:绘制|实现|完成).{0,10}(热力图|图表|可视化)/,
    criterion: '能把数据的大小、时间或层级映射到可读的视觉元素。',
    challenge: '把输入量扩大五倍，检查文字是否重叠、关键趋势是否仍可读。'
  },
  {
    id: 'cad', domain: 'mech', name: '零件三维建模', aliases: ['SolidWorks', 'CAD', '三维建模', 'STEP'],
    match: /(?:零件|轮组|框架|底盘|电机座).{0,16}建模完成|(?:完成|建立|修改|新增).{0,14}(?:零件|底盘|机械|STEP).{0,6}(?:模型|建模)|孔位按.{0,6}修正/i,
    criterion: '能从图纸或手册提取尺寸，建立可修改的零件模型并校核关键孔位。',
    challenge: '改变一个关键尺寸并重建模型，检查关联的孔位是否保持对齐。', next: 'assembly'
  },
  {
    id: 'assembly', domain: 'mech', name: '装配与干涉校核', aliases: ['SolidWorks', '装配体', '干涉检查'],
    match: /装配体完成配合|干涉检查发现|排除.{0,10}干涉误报|完成.{0,10}(装配配合|干涉检查|底盘装配)|干涉方案|最小间隙约/,
    criterion: '能约束零件的相对运动，区分实际干涉与接触面误报。',
    challenge: '在两个极限位置重复检查，记录每一处碰撞的处理结果。'
  },
  {
    id: 'sizing', domain: 'mech', name: '传动选型计算', aliases: ['减速比', '减速器'],
    match: /减速器选型计算完成|(?:核算|计算|确定).{0,8}(减速比|传动比)|完成.{0,6}减速器选型/,
    criterion: '能根据输入转速和负载需求计算传动比并解释选型依据。',
    challenge: '改变负载条件，比较两档传动比下的转速与扭矩。', next: 'cad'
  },
  {
    id: 'review', domain: 'study', name: '文献归纳', aliases: ['文献阅读', '综述'],
    match: /读完.{0,12}文献.{0,8}(整理|笔记|对比)|文献笔记.{0,12}综述|(?:写完|完成|整理).{0,12}(文献笔记|综述提纲|文献对比)/,
    criterion: '能提取研究问题、方法与局限，按同一组维度比较多篇文献。',
    challenge: '用一张表比较两篇论文的实验条件，标出不能直接比较的结果。', next: 'writing'
  },
  {
    id: 'writing', domain: 'study', name: '技术写作', aliases: ['脚本', '实验记录', '周报'],
    match: /帖子初稿|脚本写好|整理了.{0,12}汇报|(?:写完|完成|撰写).{0,14}(技术文档|实验报告|实验记录|实验说明|讨论部分)/,
    criterion: '能围绕读者关心的问题组织材料，用证据支持结论。',
    challenge: '选一项成果，写清问题、尝试、验证结果和仍未解决的限制。', next: 'present'
  },
  {
    id: 'present', domain: 'study', name: '方案陈述', aliases: ['答辩', '演示', '汇报'],
    match: /向.{1,8}演示.{1,15}收集反馈|理清答辩叙述|完成.{0,8}(答辩|方案汇报|现场演示)/,
    criterion: '能向听众讲清问题、方案和验证过程，并收集具体反馈。',
    challenge: '做一次三分钟演示，把听众追问最多的一点补进材料。'
  }
]

export const abilityById = new Map(abilities.map((a) => [a.id, a]))

const NEGATED_OR_UNFINISHED =
  /尚未|还没|未能|未完成|没有(?:完成|实现|修复|部署|通过)|没能|没做|未通过|未实现|未部署|无法完成|失败(?!时给出)|未成功|待实车验证|未提最终确认|属调整尝试|属尝试性/
const PURE_PLAN =
  /^(?:计划|打算|明天|将要|拟于|待完成|比赛准备|项目启动|会议纪要)|(?:明天|将要|拟于|待完成|计划|打算).{0,10}(?:做|去|完成|部署|实现|开发|开始|尝试|修复|整理|验证)|讨论如何/
const AMBIGUOUS_INTENT = /尝试|讨论|需要|准备|建议|考虑|希望/
const COMPLETED_ACTION =
  /完成|实现|修复|通过|解决|验证|部署|跑通|烧录|建成|打通|定型|定稿|写好|整理|补齐|汇报|发布|优化|改进|提速|核算|查明|确认|读通|撰写/

/** 过滤未完成、失败或纯意向句子；包含完成动词且未被否定的成果句（如「多轮尝试后修复了…」）不再误杀 */
export function isIntent(text: string): boolean {
  const s = text.trim()
  if (!s) return true
  if (NEGATED_OR_UNFINISHED.test(s)) return true
  if (PURE_PLAN.test(s)) return true
  if (AMBIGUOUS_INTENT.test(s) && !COMPLETED_ACTION.test(s)) return true
  return false
}
