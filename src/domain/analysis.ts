import type { Finding, Item, Parameters, Result } from '../core/types'

const grams = (value: number) => `${Number(value.toFixed(1))} g`

export function evaluate(items: Item[], p: Parameters): Result {
  const oldRatio = Number(p.oldHydration) / 100
  const newRatio = Number(p.newHydration) / 100
  const inoculation = Number(p.inoculation) / 100
  const available = Number(p.mature)
  const reserve = Number(p.reserve)
  const ready = items.filter(item => p.scope === '含机动加炉' || item.values.status === '已排程')
  const amount = (item: Item) => Number(item.values.portions) * Number(item.values.batches)
  const demand = ready.reduce((sum, item) => sum + amount(item), 0)
  const plot: Result['plot'] = { title: '明日用种去向', unit: 'g', variant: 'stack', marks: [] }
  if (![oldRatio, newRatio, inoculation, available, reserve, demand].every(value => Number.isFinite(value) && value >= 0) || inoculation > 1) {
    return { headline: '请复核称量参数', summary: '含水率、熟种湿重和备用量须非负，接种比例在 0–100% 之间。', metrics: [], findings: [], plot }
  }
  const total = demand + reserve
  if (total <= 0) {
    return { headline: '暂无续养需求', summary: '纳入至少一炉用种或填写下班备用量。', metrics: [], findings: [], plot }
  }

  const totalFlour = total / (1 + newRatio)
  const seedFlour = totalFlour * inoculation
  const seedWater = seedFlour * oldRatio
  const seedMass = seedFlour + seedWater
  const addedFlour = totalFlour - seedFlour
  const addedWater = totalFlour * newRatio - seedWater
  const shortage = Math.max(0, seedMass - available)
  const hydrationConflict = addedWater < -1e-8
  const zeroSeed = seedMass === 0
  const findings: Finding[] = [
    { id: 'retained', title: '称现有熟种', value: grams(seedMass), detail: `其中面粉 ${grams(seedFlour)}，水 ${grams(seedWater)}。台面现有 ${grams(available)}。`, tone: shortage || zeroSeed ? 'warn' : 'good' },
    { id: 'flour', title: '添新面粉', value: grams(addedFlour), detail: `目标总面粉 ${grams(totalFlour)}，先扣除留种中的粉。`, tone: 'neutral' },
    { id: 'water', title: '添新水', value: hydrationConflict ? '无可行添加量' : grams(Math.max(0, addedWater)), detail: hydrationConflict ? `留种带入的水已超目标 ${grams(-addedWater)}，检查缩小接种比例或调整目标含水率。` : '目标总水扣除留种中的水。', tone: hydrationConflict ? 'warn' : 'neutral' },
    ...ready.map((item): Finding => ({ id: item.id, title: item.name, value: grams(amount(item)), detail: `每炉 ${grams(Number(item.values.portions))}，共 ${item.values.batches} 炉。`, tone: 'neutral' })),
  ]

  return {
    headline: hydrationConflict ? '留种水分超过目标' : zeroSeed ? '请设置有效留种比例' : shortage > 1e-8 ? '熟种库存不足' : '续养称量可交接',
    summary: shortage > 1e-8 ? `缺 ${grams(shortage)} 熟种才能按当前配比称量。目标含明日各炉和交班备用。`
      : `本轮纳入 ${ready.length} 笔炉次，预计配出 ${grams(total)}，其中备用 ${grams(reserve)}。称量显示精确到 0.1 g。`,
    metrics: [
      { label: '预计配成', value: grams(total), detail: `炉次取用 ${grams(demand)}，备用 ${grams(reserve)}` },
      { label: '留种湿重', value: grams(seedMass), detail: shortage > 1e-8 ? `需补称 ${grams(shortage)}` : `库存余 ${grams(Math.max(0, available - seedMass))}` },
      { label: '新添面粉', value: grams(addedFlour), detail: '已扣除旧种面粉' },
      { label: '新添水', value: hydrationConflict ? '需回改' : grams(Math.max(0, addedWater)), detail: '已扣除旧种水分' },
    ],
    findings,
    plot: { ...plot, marks: [...ready.map(item => ({ label: item.name, value: amount(item), group: item.group })), { label: '下班备用', value: reserve, group: '交接' }] },
  }
}
