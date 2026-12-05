<script setup lang="ts">
import { computed, ref } from 'vue'
import { numberLabel } from '../core/workspace'
import { deriveBowl, ingredientLabel, scoopHasClaimConflict, scoopPossibilities, amountLabel } from '../domain/bowl'
import type { BowlScoop, Ingredient } from '../core/types'
import { useWorkspace, workspace } from '../store'

const app = useWorkspace()
const view = computed(() => deriveBowl(app.state.bowl))
const flourDraft = ref('')
const waterDraft = ref('')
const ticketDraft = ref('')
const massDraft = ref('')
const syncTicket = ref('')
const syncKind = ref<Ingredient>('flour')
const targetFlourDraft = ref(String(app.state.bowl.targetFlour))
const targetWaterDraft = ref(String(app.state.bowl.targetWater))
const error = ref('')
const notice = ref('')

const statusText = computed(() => ({
  complete: '已配齐',
  conflict: '勺签不一致，保留两种可能',
  over: '已超配方',
  unclaimed: '有勺待认领',
  open: '称量中',
}[view.value.status]))
const statusTone = computed(() => view.value.status === 'complete' ? 'good' : view.value.status === 'open' ? 'neutral' : 'warn')

const claimSourceLabel: Record<string, string> = { shift: '当班认领', sync: '离线勺签', adjust: '手工添加' }

function report(result: { error?: string; notice?: string }) {
  error.value = result.error ?? ''
  notice.value = result.notice ?? ''
}
function add(kind: Ingredient, raw: string) {
  report(workspace.addKnown(kind, Number(raw)))
  if (!error.value) { if (kind === 'flour') flourDraft.value = ''; else waterDraft.value = '' }
}
function land() {
  report(workspace.landScoop({ ticketId: ticketDraft.value, mass: Number(massDraft.value) }))
  if (!error.value) { ticketDraft.value = ''; massDraft.value = '' }
}
function claim(scoop: BowlScoop, kind: Ingredient) {
  report(workspace.claimScoop(scoop.id, kind))
}
function hasShiftClaim(scoop: BowlScoop) {
  return scoop.claims.some(entry => entry.source === 'shift')
}
function sync() {
  report(workspace.syncTicket(syncTicket.value, syncKind.value))
  if (!error.value) syncTicket.value = ''
}
function resolve(scoop: BowlScoop, kind: Ingredient) {
  report(workspace.resolveScoop(scoop.id, kind))
}
function updateTargets() {
  report(workspace.updateTargets(Number(targetFlourDraft.value), Number(targetWaterDraft.value)))
}
function reset() {
  report(workspace.resetBowl())
  targetFlourDraft.value = String(app.state.bowl.targetFlour)
  targetWaterDraft.value = String(app.state.bowl.targetWater)
}
function possibilities(scoop: BowlScoop) {
  return scoopPossibilities(scoop).map(kind => ingredientLabel[kind]).join(' 或 ')
}
</script>

<template>
  <section class="panel bowl-panel" data-testid="bowl">
    <div class="bowl-head">
      <h2>同一盆称量</h2>
      <StatusPill :tone="statusTone">{{ statusText }}</StatusPill>
    </div>
    <p>粉和水都加进这一盆。配方现为粉 {{ numberLabel(view.bowl.targetFlour) }} g、水 {{ numberLabel(view.bowl.targetWater) }} g；换班重开沿用已加的量。</p>

    <dl class="bowl-figures">
      <div><dt>已定粉</dt><dd>{{ amountLabel(view.flour) }}</dd></div>
      <div><dt>已定水</dt><dd>{{ amountLabel(view.water) }}</dd></div>
      <div><dt>待认领勺</dt><dd>{{ amountLabel(view.pendingMass) }}</dd></div>
      <div><dt>盆重</dt><dd>{{ amountLabel(view.flour + view.water + view.pendingMass) }}</dd></div>
    </dl>

    <div class="bowl-safe" data-testid="safe-add">
      <p>还能放心加粉 <strong>{{ amountLabel(view.safeFlour) }}</strong>，加水 <strong>{{ amountLabel(view.safeWater) }}</strong>。
        <small v-if="view.pending.length">按最坏情况预留：待认领的 {{ numberLabel(view.pendingMass) }} g 可能整勺是粉，也可能整勺是水，两种可能下都不会超量。认领后再把这勺记入粉或水，可加量会自动放开。</small>
      </p>
    </div>
    <p v-if="view.status === 'over'" class="feedback" role="alert">已经超出配方，先核对盆里的勺再继续称。</p>

    <div class="form-grid compact">
      <label class="field"><span>添粉 <small>g</small></span>
        <input v-model="flourDraft" type="number" min="0" step="0.1" :placeholder="'最多 ' + amountLabel(view.safeFlour)" data-testid="add-flour" />
      </label>
      <label class="field"><span>添水 <small>g</small></span>
        <input v-model="waterDraft" type="number" min="0" step="0.1" :placeholder="'最多 ' + amountLabel(view.safeWater)" data-testid="add-water" />
      </label>
    </div>
    <div class="actions action-row">
      <AppButton primary :disabled="app.state.role === 'reader' || !flourDraft" @click="add('flour', flourDraft)">加入面粉</AppButton>
      <AppButton :disabled="app.state.role === 'reader' || !waterDraft" @click="add('water', waterDraft)">加入水</AppButton>
    </div>

    <div class="bowl-block">
      <h3>断网时先落勺</h3>
      <p><small>勺已落盆但只知道整勺全是粉或全是水时，先记编号和勺重；认领前仍可继续称。</small></p>
      <div class="form-grid compact">
        <label class="field"><span>勺签编号</span><input v-model="ticketDraft" data-testid="ticket-id" placeholder="例如 T-001" /></label>
        <label class="field"><span>勺重 <small>g</small></span><input v-model="massDraft" type="number" min="0" step="0.1" data-testid="scoop-mass" /></label>
      </div>
      <div class="actions action-row"><AppButton :disabled="app.state.role === 'reader' || !ticketDraft || !massDraft" @click="land">记入未知勺</AppButton></div>
    </div>

    <div class="bowl-block">
      <h3>离线勺签同步</h3>
      <p><small>只认领编号对应的原来那一勺，不另入盆；同一勺签重试不会重复入盆。晚到的勺签与当班认领不同时保留两种可能，核清前不算配齐。</small></p>
      <div class="form-grid compact">
        <label class="field"><span>要同步的勺签</span><input v-model="syncTicket" data-testid="sync-ticket" placeholder="原勺编号" /></label>
        <label class="field"><span>勺签写明</span><select v-model="syncKind" data-testid="sync-kind"><option value="flour">粉</option><option value="water">水</option></select></label>
      </div>
      <div class="actions action-row"><AppButton :disabled="app.state.role === 'reader' || !syncTicket" @click="sync">同步勺签</AppButton></div>
    </div>

    <div class="bowl-block">
      <h3>盆里各勺 <small>{{ view.bowl.scoops.length }} 只</small></h3>
      <p v-if="!view.bowl.scoops.length" class="empty">盆还是空的。</p>
      <ul v-else class="scoop-list">
        <li v-for="scoop in view.bowl.scoops" :key="scoop.id" :data-testid="'scoop-' + scoop.ticketId">
          <div class="scoop-copy">
            <strong>{{ scoop.ticketId }} · {{ amountLabel(scoop.mass) }}</strong>
            <small v-if="scoop.resolvedKind">已核清为{{ ingredientLabel[scoop.resolvedKind] }}</small>
            <small v-else-if="scoopHasClaimConflict(scoop)">可能为 {{ possibilities(scoop) }}，待人工核清</small>
            <small v-else-if="scoop.claims.length">勺签为{{ ingredientLabel[scoop.claims[0].kind] }}</small>
            <small v-else>尚未认领：可能为粉 或 水</small>
            <small v-for="claim in scoop.claims" :key="claim.source + claim.at">{{ claimSourceLabel[claim.source] ?? claim.source }}：{{ ingredientLabel[claim.kind] }}</small>
          </div>
          <div class="scoop-actions">
            <AppButton v-if="!scoop.resolvedKind && !hasShiftClaim(scoop)" :disabled="app.state.role === 'reader'" @click="claim(scoop, 'flour')">当班认领为粉</AppButton>
            <AppButton v-if="!scoop.resolvedKind && !hasShiftClaim(scoop)" :disabled="app.state.role === 'reader'" @click="claim(scoop, 'water')">当班认领为水</AppButton>
            <AppButton v-if="!scoop.resolvedKind" :disabled="app.state.role === 'reader'" @click="resolve(scoop, 'flour')">核清为粉</AppButton>
            <AppButton v-if="!scoop.resolvedKind" :disabled="app.state.role === 'reader'" @click="resolve(scoop, 'water')">核清为水</AppButton>
          </div>
        </li>
      </ul>
    </div>

    <p v-if="error" class="feedback" role="alert">{{ error }}</p>
    <p v-if="notice" class="notice" role="status">{{ notice }}</p>

    <div class="bowl-block">
      <h3>配方与下盆</h3>
      <p><small>配方按粉 100 g、水 30 g 默认开盆；空盆时可改配方。换班重开不重置，接着已加的量算。</small></p>
      <div class="form-grid compact">
        <label class="field"><span>配方粉 <small>g</small></span><input v-model="targetFlourDraft" type="number" min="0" step="0.1" data-testid="target-flour" /></label>
        <label class="field"><span>配方水 <small>g</small></span><input v-model="targetWaterDraft" type="number" min="0" step="0.1" data-testid="target-water" /></label>
      </div>
      <div class="actions action-row">
        <AppButton :disabled="app.state.role === 'reader'" @click="updateTargets">更新配方</AppButton>
        <AppButton :disabled="app.state.role === 'reader'" @click="reset">换一只新盆</AppButton>
      </div>
    </div>

    <div class="bowl-foot">
      <small>配方粉 {{ numberLabel(view.bowl.targetFlour) }} g、水 {{ numberLabel(view.bowl.targetWater) }} g；状态自动存入当前站点，换班重开接着已加的量。</small>
    </div>
  </section>
</template>
