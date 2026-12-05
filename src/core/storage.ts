import { createBowl } from '../domain/bowl'
import { meta } from './workspace'
import type { Bowl, BowlScoop, ScoopClaim, State } from './types'

const key = meta.slug + ':workspace:v1'

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function normalizeScoop(raw: unknown): BowlScoop | undefined {
  if (!raw || typeof raw !== 'object') return
  const data = raw as Partial<BowlScoop>
  if (typeof data.id !== 'string' || typeof data.ticketId !== 'string') return
  if (!isNumber(data.mass) || data.mass <= 0) return
  const claims = Array.isArray(data.claims)
    ? data.claims.filter((claim): claim is ScoopClaim => Boolean(claim)
      && typeof claim === 'object'
      && typeof claim.kind === 'string'
      && ['flour', 'water'].includes(claim.kind)
      && typeof claim.at === 'string')
      .map(claim => ({
        ticketId: typeof claim.ticketId === 'string' ? claim.ticketId : data.ticketId as string,
        kind: claim.kind,
        at: claim.at,
        source: ['shift', 'sync', 'adjust'].includes(claim.source) ? claim.source : 'shift',
      }))
    : []
  const resolvedKind = data.resolvedKind === 'flour' || data.resolvedKind === 'water' ? data.resolvedKind : undefined
  return {
    id: data.id,
    ticketId: data.ticketId,
    mass: data.mass,
    claims,
    resolvedKind,
    resolvedAt: resolvedKind && typeof data.resolvedAt === 'string' ? data.resolvedAt : undefined,
  }
}

function normalizeBowl(raw: unknown): Bowl {
  if (!raw || typeof raw !== 'object') return createBowl()
  const data = raw as Partial<Bowl>
  const scoops = Array.isArray(data.scoops)
    ? data.scoops.map(normalizeScoop).filter((scoop): scoop is BowlScoop => Boolean(scoop))
    : []
  const targetFlour = isNumber(data.targetFlour) && data.targetFlour >= 0 ? data.targetFlour : 100
  const targetWater = isNumber(data.targetWater) && data.targetWater >= 0 ? data.targetWater : 30
  return {
    id: typeof data.id === 'string' ? data.id : createBowl().id,
    targetFlour,
    targetWater,
    scoops,
    startedAt: typeof data.startedAt === 'string' ? data.startedAt : new Date().toISOString(),
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
  }
}

export function readState(): State | undefined {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (!data || !Array.isArray(data.items) || !Array.isArray(data.runs) || !Array.isArray(data.handoffs)) return
    if (!['operator', 'reviewer', 'reader'].includes(data.role)) return
    return { items: data.items, runs: data.runs, handoffs: data.handoffs, role: data.role, bowl: normalizeBowl(data.bowl) }
  } catch {
    return undefined
  }
}

export function writeState(state: State) {
  try {
    localStorage.setItem(key, JSON.stringify(state))
    return ''
  } catch {
    return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。'
  }
}
