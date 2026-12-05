import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { addKnown, claimScoop, createBowl, deriveBowl, landScoop, resetBowl, resolveScoop, syncTicket, updateTargets } from '../domain/bowl'
import { readState, writeState } from './storage'
import { evaluate } from '../domain/analysis'
import { validateFields } from './validation'
import type { Bowl, BowlResult, Item, Parameters, Role, Snapshot, State } from './types'

export type BowlFeedback = { error?: string; notice?: string }

export function createWorkspace() {
  let current: State = readState() ?? { items: structuredClone(seedRecords), runs: [], handoffs: [], role: 'operator', bowl: createBowl() }
  const observers = new Set<() => void>()

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      for (const refresh of observers) refresh()
    }
    return error
  }

  /** 秤上操作与演算都落在同一条持久化状态上，换班重开照旧接着已加的量。 */
  function applyBowl(result: BowlResult): BowlFeedback {
    if (result.error) return { error: result.error }
    const writeError = commit({ ...current, bowl: result.bowl })
    return writeError ? { error: writeError } : { notice: result.notice }
  }

  function bowlState() {
    return deriveBowl(current.bowl)
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) { return commit({ ...current, role }) },
    bowl() { return bowlState() },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      if (!item.id) return commit({ ...current, items: [...current.items, { ...item, id: crypto.randomUUID() }] })
      return commit({ ...current, items: current.items.map(existing => existing.id === item.id ? item : existing) })
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      return commit({ ...current, items: current.items.filter(item => item.id !== id) })
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const items = current.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        const run: Snapshot = {
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          scenario,
          parameters: { ...parameters },
          inputs: items.map(item => item.name + ' · ' + item.id),
          result: evaluate(items, parameters),
        }
        return commit({ ...current, runs: [run, ...current.runs] })
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      if (!current.runs.some(run => run.id === runId)) return '这份演算记录已经不存在。'
      if (current.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...current.handoffs]
      return commit({ ...current, handoffs })
    },
    landScoop(input: { ticketId: string; mass: number }) {
      if (current.role === 'reader') return { error: '访客仅可查看称量情况。' }
      return applyBowl(landScoop(current.bowl, Number(input.mass), input.ticketId, new Date().toISOString()))
    },
    addKnown(kind: 'flour' | 'water', mass: number) {
      if (current.role === 'reader') return { error: '访客仅可查看称量情况。' }
      return applyBowl(addKnown(current.bowl, kind, Number(mass), new Date().toISOString()))
    },
    claimScoop(scoopId: string, kind: 'flour' | 'water') {
      if (current.role === 'reader') return { error: '访客仅可查看称量情况。' }
      return applyBowl(claimScoop(current.bowl, scoopId, kind, new Date().toISOString()))
    },
    syncTicket(ticketId: string, kind: 'flour' | 'water') {
      if (current.role === 'reader') return { error: '访客仅可查看称量情况。' }
      return applyBowl(syncTicket(current.bowl, ticketId, kind, new Date().toISOString()))
    },
    resolveScoop(scoopId: string, kind: 'flour' | 'water') {
      if (current.role === 'reader') return { error: '访客仅可查看称量情况。' }
      return applyBowl(resolveScoop(current.bowl, scoopId, kind, new Date().toISOString()))
    },
    updateTargets(targetFlour: number, targetWater: number) {
      if (current.role === 'reader') return { error: '访客仅可查看称量情况。' }
      return applyBowl(updateTargets(current.bowl, Number(targetFlour), Number(targetWater), new Date().toISOString()))
    },
    resetBowl() {
      if (current.role === 'reader') return { error: '访客仅可查看称量情况。' }
      return applyBowl({ bowl: resetBowl(current.bowl, new Date().toISOString()), notice: '已换一只新盆，配方沿用。' })
    },
  }
}

export const workspace = createWorkspace()
