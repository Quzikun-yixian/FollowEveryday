// 运行 npm run test:web-skills，不启动 Electron 或访问本地用户数据。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildDemo } from '../src/renderer/src/mock/data'
import { abilities, abilityById } from '../src/renderer/src/mock/skillCatalog'
import { specialties } from '../src/renderer/src/mock/skillDiscovery'
import { history } from '../src/renderer/src/mock/practiceHistory'
import { indexTree, project, viewOf } from '../src/renderer/src/pages/skillTree/web/projection'
import {
  derive, growthFor, moveSkill, regrowSkillTree, setReportSource, updateSkill
} from '../src/renderer/src/mock/skills.web'
import { placeMarkers } from '../src/renderer/src/pages/skillTree/web/canopy'
import { buildModel } from '../src/renderer/src/pages/skillTree/web/treeModel'
import { addDays, fmtDate } from '../src/renderer/src/util'

const daily = buildDemo().reports.filter((r) => r.knowledge)
function report(day: number, accomplishments: string[]) {
  return {
    ...daily[0], id: 'r-' + day, date: fmtDate(addDays(new Date(2026, 0, 1), day)),
    knowledge: { ...daily[0].knowledge!, tags: ['比赛', 'Trae', 'SQLite', 'SolidWorks', '力控', '打包'], accomplishments }
  }
}

test('标签、项目、意向、失败和周报本身不产生练习', () => {
  const r = report(0, ['项目启动', '比赛准备', '讨论如何完成打包', '明天部署到服务器', '打包失败了', '尚未完成干涉检查', '会议纪要'])
  const weekly = { ...report(1, ['打出第一个安装包']), template: 'weekly' as const }
  assert.deepEqual(derive([r, weekly]).nodes.map((n) => n.depth), [0])
})

test('同义成果合并，引用准确原句，区分成果条数和练习日期，不重复通知', () => {
  const texts = ['参加了会议', '打出第一个安装包', 'Web 演示版部署为公开链接', '修复页面崩溃问题']
  const r = report(0, texts)
  const copy = { ...r, id: 'again', createdAt: r.createdAt + 1 }
  const another = report(1, ['完成打包'])
  const input = [another, copy, r]
  const tree = derive(input)
  const release = tree.nodes.find((n) => n.id === 'release')!
  assert.equal(release.xp, 2)
  assert.equal(release.born, r.date)
  assert.deepEqual(release.evidence.map((e) => e.text), [texts[1], texts[2], '完成打包'])
  assert.equal(tree.nodes.find((n) => n.id === 'code')?.xp, 2)
  assert.equal(tree.log.length, 2)
  assert.deepEqual(tree.log[0].grown, ['release'])
  assert.deepEqual(growthFor(copy, input), { sprouted: 0, grown: 0, summary: '' })
  assert.equal(growthFor(another, input).grown, 1)
})

test('能力建议没有死链或环，示例的每条证据都能追溯到对应日报成果', () => {
  assert.equal(abilityById.size, abilities.length)
  for (const a of abilities) {
    const visited = new Set([a.id])
    let next = a.next
    while (next) {
      assert.ok(!visited.has(next) && abilityById.has(next))
      visited.add(next)
      next = abilityById.get(next)!.next
    }
  }
  const tree = derive(daily)
  for (const n of tree.nodes) {
    if (n.depth !== 3) continue
    assert.equal(n.xp, new Set(n.evidence.map((e) => e.date)).size)
    for (const e of n.evidence) {
      const r = daily.find((r) => r.id === e.reportId)!
      assert.ok(r.knowledge?.accomplishments.includes(e.text))
      assert.equal(e.date, r.date)
    }
  }
  const assembly = tree.nodes.find((n) => n.id === 'assembly')!
  assert.equal(assembly.xp, 1)
  assert.ok(assembly.evidence.some((e) => e.text.includes('复查通过')))
})

test('100 天、每天重复生成且新增无关标签，结构和网格规模保持稳定', () => {
  const reports = Array.from({ length: 100 }, (_, i) => {
    const r = report(i, [...daily[i % daily.length].knowledge!.accomplishments, '新活动 ' + i])
    r.knowledge.tags.push('随意标签' + i)
    return [r, { ...r, id: r.id + '-copy' }]
  }).flat()
  const base = derive(daily)
  const tree = derive(reports)
  assert.equal(tree.log.length, 100)
  assert.deepEqual(tree.nodes.map((n) => n.id), base.nodes.map((n) => n.id))
  assert.deepEqual(tree.nodes, derive([...reports].reverse()).nodes)
  assert.equal(tree.nodes.filter((n) => !n.parentId).length, base.nodes.filter((n) => !n.parentId).length)
  assert.ok(!tree.nodes.some((n) => n.id === 'embedded'))
  assert.ok(tree.nodes.every((n) => n.xp <= 100))
  const index = indexTree(tree)
  const model = buildModel(index)
  assert.equal(model.anchors.size, index.nodes.filter((n) => n.node.depth < 3).length)
  assert.equal(model.group.children.length, 1 + index.roots.length + 2 * index.nodes.filter((n) => n.node.depth === 2).length)
  assert.ok(![...model.anchors.values()].some((p) => !Number.isFinite(p.length())))
})

test('拥挤视角下的标签避让与边界', () => {
  for (const [w, h] of [[230, 325], [296, 480], [820, 650]]) {
    for (const n of [1, 2, 3, 4, 5, 6]) {
      for (const y of [-500, 0, h / 2, h, h + 500]) {
        const markers = placeMarkers(Array.from({ length: n }, (_, i) => ({ id: String(i), x: w / 2, y })), w, h, true)
        for (const p of markers) {
          assert.ok(p.top >= 18 && p.top + 18 <= h && p.left >= 0 && p.left + p.width <= w)
          for (const q of markers) if (p !== q) assert.ok(Math.abs(q.left - p.left) >= p.width || Math.abs(q.top - p.top) >= 36)
        }
      }
    }
  }
})

test('改名、换组、修剪后同步更新汇总，重新培育可以恢复', async () => {
  const r = report(0, ['打出第一个安装包'])
  setReportSource(() => [r])
  await assert.rejects(moveSkill('release', 'debug'))
  await updateSkill('release', { name: '软件发布' })
  const moved = await moveSkill('release', 'data')
  assert.equal(moved.nodes.length, 4)
  assert.equal(moved.nodes.find((n) => n.id === 'data')?.xp, 1)
  assert.ok(moved.log[0].summary.includes('软件发布'))
  const regroup = await moveSkill('release', 'data', '数据发布')
  const skill = regroup.nodes.find((n) => n.id === 'release')!
  assert.equal(regroup.nodes.find((n) => n.id === skill.parentId)!.name, '数据发布')
  assert.deepEqual(skill.evidence, moved.nodes.find((n) => n.id === 'release')!.evidence)
  await assert.rejects(updateSkill('release', { name: '错误修改', destination: { domain: 'code', direction: '  ' } }))
  assert.equal(derive([r]).nodes.find((n) => n.id === 'release')!.name, '软件发布')
  const archived = await updateSkill('release', { archived: true })
  assert.deepEqual(archived.log, [])
  assert.deepEqual(archived.nodes.map((n) => n.depth), [0])
  const reset = await regrowSkillTree()
  assert.equal(reset.nodes.find((n) => n.id === 'release')?.domainId, 'code')
})

test('20 天交互后转做 180 天嵌入式，旧枝暂歇，回到设计时原处累计', () => {
  const check = (n: number) => {
    const tree = derive(history('switch', n), true)
    assert.equal(tree.log.length, n)
    return indexTree(tree)
  }
  const early = check(20)
  assert.deepEqual(early.roots.map((r) => r.id), ['design'])
  const later = check(200)
  const past = later.byId.get('design')!
  assert.equal(past.quiet, true)
  assert.equal(past.recent, 0)
  assert.equal(past.node.xp, 20)
  assert.equal(later.roots[0].id, 'embedded')
  assert.equal(later.roots[0].node.xp, 180)
  assert.equal(later.roots[0].recent, 30)
  const again = check(201).byId.get('design')!
  assert.equal(again.node.xp, 21)
  assert.equal(again.quiet, false)
  assert.equal(again.node.born, early.roots[0].node.born)
})

test('新领域从实际动作归纳，单日重复不成枝，跨日后回填第一次证据', () => {
  const a = report(1, ['音乐制作：完成人声混音练习', '比赛：完成提交材料'])
  const b = report(2, ['音乐制作：练习人声混音'])
  const copy = { ...a, id: 'duplicate' }
  assert.equal(indexTree(derive([a, copy])).roots.length, 0)
  const t = derive([a, copy, b, report(3, b.knowledge.accomplishments)])
  assert.equal(t.nodes.length, 4)
  assert.equal(t.nodes.find((n) => n.depth === 1)?.name, '音乐制作')
  const skill = t.nodes.find((n) => n.depth === 3)!
  assert.equal(skill.name, '人声混音')
  assert.equal(skill.born, a.date)
  assert.equal(skill.xp, 3)
  assert.equal(growthFor(b, [a, b]).grown, 1)
  const fromContext = [report(1, ['完成陶艺拉坯练习']), report(2, ['练习陶艺拉坯'])]
  fromContext.forEach((r) => { r.knowledge.tags = ['陶艺'] })
  assert.deepEqual(derive(fromContext).nodes.filter((n) => n.depth % 2).map((n) => n.name), ['陶艺', '拉坯'])
})

test('365 天同一领域可继续积累，多个专项引用原记录，所有技能可翻页', () => {
  const t = derive(history('specialize', 365), true)
  const index = indexTree(t)
  assert.equal(index.roots.length, 1)
  assert.ok(index.roots[0].children.length > 1)
  const driver = index.byId.get('driver')!.node
  assert.equal(driver.xp, 365)
  const parts = specialties(driver.evidence)
  assert.equal(parts.size, 4)
  assert.equal(parts.get('串口收发')?.days.size, 146)
  assert.equal(parts.get('I²C 读写')?.days.size, 73)
  const model = buildModel(index)
  assert.equal(model.attachments.size, 1)
  assert.equal(model.anchors.size, index.roots[0].children.length + 1)
  assert.equal(model.anchors.has(driver.id), false)
  const observed = new Set<string>()
  function visit(id: string | null) {
    const view = viewOf(index, id, 0)
    assert.equal(view.pages, 1)
    for (const key of view.ids) {
      assert.ok(!observed.has(key))
      observed.add(key)
      if (index.byId.get(key)!.node.depth < 3) visit(key)
    }
  }
  visit(null)
  assert.equal(observed.size, index.nodes.length)
})

test('任意数量的领域、方向和技能不分页全量同屏展示，2D 自动扩半径，一级和二级均保留在模型中', () => {
  const lines = Array.from({ length: 10 }, (_, i) => '领域' + i + '｜声音处理｜完成音频剪辑')
  for (let i = 0; i < 12; i++) lines.push('领域0｜方向' + i + '｜完成调音练习', '领域0｜声音处理｜完成音频剪辑' + i)
  const t = derive([0, 1, 2].map((i) => report(i, lines)), true)
  const index = indexTree(t)
  assert.equal(index.roots.length, 10)
  const rootView = viewOf(index, null, 0)
  assert.equal(rootView.pages, 1)
  assert.equal(rootView.ids.length, 10)
  const model = buildModel(index)
  assert.equal(model.attachments.size, 10)
  assert.equal(model.anchors.size, index.nodes.filter((n) => n.node.depth < 3).length)
  const layout = project(t, index, rootView)
  assert.equal(layout.nodes.length, index.nodes.length)
  assert.ok(layout.rings[0] > 102, '超过 6 个领域时 2D 布局半径应自动扩大')
  const labels = new Set<string>()
  for (const item of [index.trunk, ...index.nodes]) {
    if (item.node.depth === 3) continue
    const view = viewOf(index, item.id, 0)
    assert.equal(view.pages, 1)
    for (const id of view.ids) {
      assert.ok(layout.byId.has(id))
      assert.equal(model.anchors.has(id), item.node.depth < 2)
      labels.add(id)
    }
  }
  assert.equal(labels.size, index.nodes.length)
})

test('盆栽系统：可将一级领域剪下移入盆栽独立展示并生成 3D 盆栽，移回主树后完整恢复', async () => {
  const recentReport = (offset: number, accomplishments: string[]) => ({
    ...daily[0], id: 'pot-' + offset, date: fmtDate(addDays(new Date(), -offset)),
    knowledge: { ...daily[0].knowledge!, accomplishments }
  })
  const days = [
    recentReport(2, ['完成尺寸链计算', '打出第一个安装包']),
    recentReport(1, ['完成配合公差选取', '修复页面崩溃问题']),
    recentReport(0, ['完成尺寸链计算', '完成打包'])
  ]
  setReportSource(() => days)
  const potted = await updateSkill('mech', { potted: true })
  assert.deepEqual(potted.pottedDomains, ['mech'])
  const mainIdx = indexTree(potted, null)
  assert.deepEqual(mainIdx.roots.map((r) => r.id), ['code'])
  assert.deepEqual(mainIdx.pottedRoots.map((r) => r.id), ['mech'])
  const potIdx = indexTree(potted, 'mech')
  assert.equal(potIdx.bonsai, true)
  assert.deepEqual(potIdx.roots.map((r) => r.id), ['mech'])
  const bonsaiModel = buildModel(potIdx)
  assert.ok(bonsaiModel.anchors.has('mech'))
  assert.ok(![...bonsaiModel.anchors.values()].some((p) => !Number.isFinite(p.length())))
  const back = await updateSkill('mech', { potted: false })
  assert.deepEqual(back.pottedDomains, [])
  assert.equal(indexTree(back, null).roots.length, 2)
  await regrowSkillTree()
})

test('主干唯一，领域三天、方向两天、技能一天。未达到上级门槛的证据继续保留', () => {
  const days = [
    report(0, ['完成尺寸链计算']), report(1, ['完成配合公差选取']),
    report(2, ['规划 CNC 加工路径']), report(3, ['完成加工路径仿真'])
  ]
  const early = indexTree(derive(days.slice(0, 2), true))
  assert.equal(early.byId.size, 5)
  assert.equal(early.roots.length, 0)
  const index = indexTree(derive(days.slice(0, 3), true))
  assert.equal([...index.byId.values()].filter((n) => !n.parentId).length, 1)
  assert.equal(index.trunk.node.depth, 0)
  assert.deepEqual(viewOf(index, null, 0).ids, ['mech'])
  const view = viewOf(index, 'mech', 0)
  assert.equal(view.ids.length, 1)
  assert.equal(index.byId.get(view.ids[0])!.node.name, '公差')
  const skills = viewOf(index, view.ids[0], 0)
  assert.deepEqual(skills.ids.sort(), ['fit', 'tolerance'])
  assert.equal(index.byId.get('tolerance')!.node.emerged, days[2].date)
  assert.equal(index.byId.get('cam')!.visible, false)
  const grown = indexTree(derive(days, true))
  assert.equal(viewOf(grown, 'mech', 0).ids.length, 2)
  assert.equal(grown.byId.get('cam')!.node.evidence.length, 2)
  for (const n of grown.nodes) assert.equal(grown.byId.get(n.parentId!)!.node.depth, n.node.depth - 1)
})

test('黄叶与枯萎边界、分枝可恢复、按成枝时间从下向上排布', () => {
  function season(days: number) { return indexTree(derive(history('season', days), true)) }
  assert.equal(season(32).byId.get('mech')!.node.state, 'active')
  assert.equal(season(33).byId.get('mech')!.node.state, 'yellow')
  const past = season(92)
  assert.equal(past.byId.get('mech')!.node.state, 'yellow')
  assert.equal(past.roots[0].id, 'embedded')
  const before = buildModel(past)
  assert.ok(before.attachments.get('mech')!.y < before.attachments.get('embedded')!.y)
  const gone = season(93)
  assert.equal(gone.offTree.find((n) => n.id === 'mech')?.node.state, 'withered')
  assert.equal(gone.byId.get('tolerance')!.node.evidence.length, 3)
  assert.equal(buildModel(gone).anchors.has('mech'), false)
  const back = season(94)
  assert.equal(back.byId.get('mech')!.node.state, 'active')
  assert.equal(back.byId.get('tolerance')!.node.evidence.length, 4)
  assert.deepEqual(buildModel(back).attachments.get('mech'), before.attachments.get('mech'))
})

test('练习更频繁、方向更多时，同一领域的叶片数增加', () => {
  function count(days: number) {
    const model = buildModel(indexTree(derive(history('specialize', days), true)))
    return model.group.children.reduce((n, m) => n + ('count' in m ? Number(m.count) : 0), 0)
  }
  assert.ok(count(3) < count(12))
  assert.ok(count(12) < count(365))
})

test('即使没有新日报，时间也会推进。内容充足的枝保留，稀疏方向可单独隐去', () => {
  const records = Array.from({ length: 6 }, (_, i) => report(i,
    i < 2 ? ['完成尺寸链计算', '规划 CNC 加工路径'] : ['完成尺寸链计算']))
  const index = indexTree(derive(records, true, report(100, []).date))
  const field = index.byId.get('mech')!
  assert.equal(field.node.state, 'yellow')
  assert.equal(field.node.xp, 6)
  assert.equal(field.children.length, 1)
  assert.equal(index.byId.get('cam')!.node.state, 'withered')
  assert.equal(index.byId.get('tolerance')!.node.state, 'yellow')
  const restored = indexTree(derive([...records, report(101, ['规划 CNC 加工路径'])], true))
  assert.equal(restored.byId.get('mech')!.children.length, 2)
  assert.equal(restored.byId.get('cam')!.node.xp, 3)
  assert.equal(restored.byId.get('tolerance')!.node.state, 'yellow')
})

test('已完成成果包含尝试/讨论/需要/建议/考虑等词时不误杀', () => {
  const r = report(0, [
    '经多轮尝试后修复了页面崩溃问题',
    '优化了 SQLite 查询，解决了需要全表扫描的问题',
    '按导师建议完成了方案汇报',
    '完成了论文讨论部分的撰写，整理了文献对比',
    '考虑边界条件后补齐了单元测试'
  ])
  const ids = new Set(derive([r], true).nodes.filter((n) => n.depth === 3).map((n) => n.id))
  for (const id of ['debug', 'performance', 'present', 'review', 'test']) {
    assert.ok(ids.has(id), 'expected recognized skill: ' + id)
  }
})

test('自定义领域保留原始大小写与空格，中间领域枯萎不导致其余领域左右跳边', async () => {
  const r = report(0, ['打出第一个安装包'])
  setReportSource(() => [r])
  const moved = await updateSkill('release', { destination: { domain: 'field/c++开发', fieldName: 'C++ 开发', direction: '构建系统' } })
  assert.equal(moved.nodes.find((n) => n.id === 'field/c++开发')?.name, 'C++ 开发')
  await regrowSkillTree()

  const fourDays = [
    report(0, ['完成尺寸链计算', '完成配合公差选取', '打出第一个安装包', '编写 STM32 的 UART 驱动，完成收发测试', '绘制了设置页的交互原型']),
    report(1, ['完成尺寸链计算', '完成配合公差选取', '打出第一个安装包', '编写 STM32 的 UART 驱动，完成收发测试', '绘制了设置页的交互原型']),
    report(2, ['完成尺寸链计算', '完成配合公差选取', '打出第一个安装包', '编写 STM32 的 UART 驱动，完成收发测试', '绘制了设置页的交互原型']),
    report(50, ['打出第一个安装包', '编写 STM32 的 UART 驱动，完成收发测试', '绘制了设置页的交互原型']),
    report(95, ['打出第一个安装包', '编写 STM32 的 UART 驱动，完成收发测试', '绘制了设置页的交互原型'])
  ]
  const before = buildModel(indexTree(derive(fourDays.slice(0, 3), true)))
  const after = buildModel(indexTree(derive(fourDays, true)))
  assert.equal(after.anchors.has('mech'), false)
  for (const id of ['code', 'embedded', 'design']) {
    assert.equal(Math.sign(before.anchors.get(id)!.x), Math.sign(after.anchors.get(id)!.x), id + ' should stay on same side')
  }
})
