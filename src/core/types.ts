export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Item = { id: string; name: string; group: string; values: Record<string, InputValue>; note: string }
export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string }
export type PlotBlock = { x: number; y: number; width: number; height: number; label?: string; tone?: Tone }
export type PlotPath = { points: [number, number][]; tone?: Tone }
export type PlotLayout = { width: number; height: number; blocks?: PlotBlock[]; paths?: PlotPath[] }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack'; layout?: PlotLayout }
export type Result = { headline: string; summary: string; metrics: Metric[]; findings: Finding[]; plot: Plot }
export type Parameters = Record<string, InputValue>

export type Role = 'operator' | 'reviewer' | 'reader'
export type Snapshot = { id: string; at: string; scenario: string; parameters: Parameters; inputs: string[]; result: Result }
export type Handoff = { runId: string; at: string; note: string }

export type Ingredient = 'flour' | 'water'
export type ClaimSource = 'shift' | 'sync' | 'adjust'
export type ScoopClaim = { ticketId: string; kind: Ingredient; at: string; source: ClaimSource }

/** 一只已经落到盆里的勺；认领前它可能是粉，也可能是水，但不会两者都是。 */
export type BowlScoop = {
  id: string
  /** 秤或离线勺签上的编号；同步、重试都以此找回原来那一勺。 */
  ticketId: string
  mass: number
  claims: ScoopClaim[]
  /** 人工核清后以该口径为准；未核清时由已收到的勺签推断。 */
  resolvedKind?: Ingredient
  resolvedAt?: string
}

/** 同一只盆里同时加粉和水；待认领的勺只占一份重量，认领不改变盆重。 */
export type Bowl = {
  id: string
  targetFlour: number
  targetWater: number
  scoops: BowlScoop[]
  startedAt: string
  updatedAt: string
}

export type State = { items: Item[]; runs: Snapshot[]; handoffs: Handoff[]; role: Role; bowl: Bowl }
export type BowlResult = { bowl: Bowl; error?: string; notice?: string }
