import type { Bowl, BowlResult, BowlScoop, ClaimSource, Ingredient, Plot, Result, ScoopClaim } from '../core/types'

export const EPS = 1e-6
export const ingredientLabel: Record<Ingredient, string> = { flour: '粉', water: '水' }

/** 盆里已定的粉水是否已经越过配方；保守可加量归零时用于提示。 */
export function isOver(flour: number, water: number, bowl: Bowl) {
  return flour > Math.max(0, bowl.targetFlour) + EPS || water > Math.max(0, bowl.targetWater) + EPS
}

let sequence = 0
function makeId(prefix: string) {
  const random = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID().slice(0, 8)
    : String(++sequence)
  return prefix + '-' + random
}

export function createBowl(targetFlour = 100, targetWater = 30, at = new Date().toISOString()): Bowl {
  return { id: makeId('bowl'), targetFlour, targetWater, scoops: [], startedAt: at, updatedAt: at }
}

function touch(bowl: Bowl, at: string): Bowl {
  return { ...bowl, updatedAt: at }
}

/** 未核清的勺可能是什么：人工核清优先，其次按已收到的勺签推断。 */
export function scoopPossibilities(scoop: BowlScoop): Ingredient[] {
  if (scoop.resolvedKind) return [scoop.resolvedKind]
  const kinds = [...new Set(scoop.claims.map(claim => claim.kind))]
  return kinds.length ? kinds : ['flour', 'water']
}

export function scoopHasClaimConflict(scoop: BowlScoop) {
  if (scoop.resolvedKind) return false
  return new Set(scoop.claims.map(claim => claim.kind)).size > 1
}

export type BowlView = {
  bowl: Bowl
  flour: number
  water: number
  pendingMass: number
  pending: BowlScoop[]
  conflicts: BowlScoop[]
  safeFlour: number
  safeWater: number
  complete: boolean
  status: 'complete' | 'conflict' | 'over' | 'unclaimed' | 'open'
}

/**
 * 盆里同时有已认领的粉水，和尚未认领的勺。
 * 待认领勺只占一份重量：最坏情况整勺都可能是粉，也可能都是水。
 * 因此可放心加的量按最坏情况扣减，加完在任何可能下都不会超配方。
 */
export function deriveBowl(bowl: Bowl): BowlView {
  let flour = 0
  let water = 0
  let pendingMass = 0
  const pending: BowlScoop[] = []
  const conflicts: BowlScoop[] = []

  for (const scoop of bowl.scoops) {
    if (scoop.resolvedKind === 'flour') flour += scoop.mass
    else if (scoop.resolvedKind === 'water') water += scoop.mass
    else {
      const possibilities = scoopPossibilities(scoop)
      if (possibilities.length > 1) {
        pending.push(scoop)
        pendingMass += scoop.mass
        if (scoopHasClaimConflict(scoop)) conflicts.push(scoop)
      } else if (possibilities[0] === 'flour') flour += scoop.mass
      else water += scoop.mass
    }
  }

  const targetFlour = Math.max(0, bowl.targetFlour)
  const targetWater = Math.max(0, bowl.targetWater)
  const safeFlour = Math.max(0, targetFlour - flour - pendingMass)
  const safeWater = Math.max(0, targetWater - water - pendingMass)
  const over = isOver(flour, water, bowl)
  const complete = pending.length === 0 && !over && Math.abs(flour - targetFlour) <= EPS && Math.abs(water - targetWater) <= EPS

  const status: BowlView['status'] = complete ? 'complete'
    : conflicts.length ? 'conflict'
      : over ? 'over'
        : pending.length ? 'unclaimed'
          : 'open'

  return {
    bowl,
    flour,
    water,
    pendingMass,
    pending,
    conflicts,
    safeFlour,
    safeWater,
    complete,
    status,
  }
}

function appendClaim(bowl: Bowl, scoopId: string, kind: Ingredient, source: ClaimSource, at: string) {
  return bowl.scoops.map(scoop => scoop.id === scoopId
    ? { ...scoop, claims: [...scoop.claims, { ticketId: scoop.ticketId, kind, source, at } satisfies ScoopClaim] }
    : scoop)
}

/** 秤上记下一勺但还没认领：只入盆一次，整勺只可能是粉或水之一。 */
export function landScoop(bowl: Bowl, mass: number, ticketId: string, at: string): BowlResult {
  const id = ticketId.trim()
  if (!id) return { bowl, error: '请填写勺签编号。' }
  if (!Number.isFinite(mass) || mass <= 0) return { bowl, error: '勺重需要填写大于 0 的克数。' }
  const existing = bowl.scoops.find(scoop => scoop.ticketId === id)
  if (existing) return { bowl, notice: '这勺已在盆里（勺签 ' + id + '），没有重复入盆。' }
  const scoop: BowlScoop = { id: makeId('scoop'), ticketId: id, mass, claims: [] }
  return { bowl: touch({ ...bowl, scoops: [...bowl.scoops, scoop] }, at), notice: '已记入未知勺 ' + id + '。' }
}

export function addKnown(bowl: Bowl, kind: Ingredient, mass: number, at: string): BowlResult {
  if (!Number.isFinite(mass) || mass <= 0) return { bowl, error: '请填写大于 0 的' + (kind === 'flour' ? '面粉' : '水') + '重量。' }
  const view = deriveBowl(bowl)
  const safe = kind === 'flour' ? view.safeFlour : view.safeWater
  if (mass > safe + EPS) {
    return {
      bowl,
      error: '现在最多只能放心加' + ingredientLabel[kind] + ' ' + trim(safe) + ' g'
        + (view.pending.length ? '（还有 ' + view.pending.length + ' 只待认领勺，两种可能都要留量）。' : '。'),
    }
  }
  const ticketId = makeId('add')
  const scoop: BowlScoop = {
    id: makeId('scoop'),
    ticketId,
    mass,
    claims: [{ ticketId, kind, source: 'adjust', at }],
    resolvedKind: kind,
    resolvedAt: at,
  }
  return { bowl: touch({ ...bowl, scoops: [...bowl.scoops, scoop] }, at), notice: '已加' + ingredientLabel[kind] + ' ' + trim(mass) + ' g。' }
}

/** 当班的人现场认领原来那一勺；只加标签，不改变盆重。 */
export function claimScoop(bowl: Bowl, scoopId: string, kind: Ingredient, at: string): BowlResult {
  const scoop = bowl.scoops.find(item => item.id === scoopId)
  if (!scoop) return { bowl, error: '这只勺已不在盆里。' }
  if (scoop.resolvedKind) return { bowl, notice: '这只勺已核清为' + ingredientLabel[scoop.resolvedKind] + '，当班认领未改动盆重。' }
  if (scoop.claims.some(claim => claim.source === 'shift' && claim.kind === kind)) {
    return { bowl, notice: '当班认领已记录，未重复入盆。' }
  }
  const next = touch({ ...bowl, scoops: appendClaim(bowl, scoop.id, kind, 'shift', at) }, at)
  return {
    bowl: next,
    notice: scoopHasClaimConflict(next.scoops.find(item => item.id === scoop.id)!) ? '当班认领为' + ingredientLabel[kind] + '，与已有勺签不一致，先保留两种可能。' : '当班认领为' + ingredientLabel[kind] + '。',
  }
}

/**
 * 离线勺签同步回来：只认领编号对应的原来那一勺。
 * 找不到原勺就不入盆；同一勺签重试不重复入盆、不改变盆重。
 */
export function syncTicket(bowl: Bowl, ticketId: string, kind: Ingredient, at: string): BowlResult {
  const id = ticketId.trim()
  if (!id) return { bowl, error: '请填写要同步的勺签编号。' }
  const scoop = bowl.scoops.find(item => item.ticketId === id)
  if (!scoop) return { bowl, error: '盆里没有勺签 ' + id + ' 对应的那一勺，未入盆。' }
  if (scoop.resolvedKind) return { bowl, notice: '勺签 ' + id + ' 对应的勺已核清为' + ingredientLabel[scoop.resolvedKind] + '，同步未改动盆重。' }
  if (scoop.claims.some(claim => claim.source === 'sync' && claim.kind === kind)) {
    return { bowl, notice: '勺签 ' + id + ' 已同步为' + ingredientLabel[kind] + '，重试未重复入盆。' }
  }
  const next = touch({ ...bowl, scoops: appendClaim(bowl, scoop.id, kind, 'sync', at) }, at)
  const updated = next.scoops.find(item => item.id === scoop.id)!
  return {
    bowl: next,
    notice: scoopHasClaimConflict(updated)
      ? '晚到的勺签说是' + ingredientLabel[kind] + '，与当班认领不同，先保留两种可能。'
      : '勺签 ' + id + ' 已同步为' + ingredientLabel[kind] + '。',
  }
}

/** 人工核清后才确定这勺到底是什么；核清前不把盆标成配齐。 */
export function resolveScoop(bowl: Bowl, scoopId: string, kind: Ingredient, at: string): BowlResult {
  const scoop = bowl.scoops.find(item => item.id === scoopId)
  if (!scoop) return { bowl, error: '这只勺已不在盆里。' }
  if (scoop.resolvedKind === kind) return { bowl, notice: '这只勺已核清为' + ingredientLabel[kind] + '。' }
  const next = touch({ ...bowl, scoops: bowl.scoops.map(item => item.id === scoop.id
    ? { ...item, resolvedKind: kind, resolvedAt: at }
    : item) }, at)
  return { bowl: next, notice: '已人工核清为' + ingredientLabel[kind] + '，盆重未改。' }
}

export function updateTargets(bowl: Bowl, targetFlour: number, targetWater: number, at: string): BowlResult {
  if (!Number.isFinite(targetFlour) || targetFlour < 0 || !Number.isFinite(targetWater) || targetWater < 0) {
    return { bowl, error: '配方粉量和水重须为非负数值。' }
  }
  const view = deriveBowl(bowl)
  if (targetFlour < view.flour - EPS) return { bowl, error: '配方粉量 ' + trim(targetFlour) + ' g 低于已入盆的 ' + trim(view.flour) + ' g。' }
  if (targetWater < view.water - EPS) return { bowl, error: '配方水重 ' + trim(targetWater) + ' g 低于已入盆的 ' + trim(view.water) + ' g。' }
  return { bowl: touch({ ...bowl, targetFlour, targetWater }, at), notice: '配方已更新为粉 ' + trim(targetFlour) + ' g、水 ' + trim(targetWater) + ' g。' }
}

export function resetBowl(bowl: Bowl, at: string): Bowl {
  return { ...createBowl(bowl.targetFlour, bowl.targetWater, at), startedAt: at }
}

export function trim(value: number) {
  return Number(value.toFixed(2))
}

export function amountLabel(value: number) {
  return trim(value) + ' g'
}

/** 把同盆称量状态翻成可复核的结果，交接页与首页都复用同一口径。 */
export function bowlResult(view: BowlView): Result {
  const headline = view.status === 'complete' ? '这盆已配齐'
    : view.status === 'over' ? '已超配方，先核对入盆量'
      : view.status === 'conflict' ? '晚到勺签与当班认领不同'
        : view.status === 'unclaimed' ? '有勺待认领，仍可继续称'
          : '称量进行中'
  const pendingNote = view.pending.length
    ? `待认领 ${view.pending.length} 勺共 ${amountLabel(view.pendingMass)}，整勺只可能全是粉或全是水，已按最坏情况扣减。`
    : '没有待认领的勺。'
  const findings = view.bowl.scoops.map((scoop): Result['findings'][number] => {
    const possibilities = scoopPossibilities(scoop)
    return {
      id: scoop.id,
      title: scoop.ticketId + ' · ' + amountLabel(scoop.mass),
      value: scoop.resolvedKind ? ingredientLabel[scoop.resolvedKind] : possibilities.map(kind => ingredientLabel[kind]).join(' 或 '),
      detail: scoop.resolvedKind ? '已人工核清，盆重不变' : scoop.claims.length ? '勺签已写明，尚未人工核清' : '尚未认领',
      tone: scoop.resolvedKind ? 'good' : 'warn',
    }
  })
  const plot: Plot = {
    title: '同盆配比',
    unit: 'g',
    variant: 'range',
    marks: [
      { label: '粉', value: view.flour, limit: view.bowl.targetFlour, group: '粉' },
      { label: '水', value: view.water, limit: view.bowl.targetWater, group: '水' },
      ...(view.pendingMass ? [{ label: '待认领', value: view.pendingMass, group: '未定' }] : []),
    ],
  }
  return {
    headline,
    summary: `配方粉 ${amountLabel(view.bowl.targetFlour)}、水 ${amountLabel(view.bowl.targetWater)}；已定粉 ${amountLabel(view.flour)}、水 ${amountLabel(view.water)}。${pendingNote}`,
    metrics: [
      { label: '可放心加粉', value: amountLabel(view.safeFlour), detail: view.safeFlour > 0 ? '两种可能下都不超量' : '先核清待认领的勺' },
      { label: '可放心加水', value: amountLabel(view.safeWater), detail: view.safeWater > 0 ? '两种可能下都不超量' : '先核清待认领的勺' },
      { label: '待认领', value: amountLabel(view.pendingMass), detail: view.pending.length + ' 勺，认领不改变盆重' },
      { label: '配齐', value: view.complete ? '是' : '否', detail: view.complete ? '粉水都到配方量' : '未核清前不标配齐' },
    ],
    findings,
    plot,
  }
}
