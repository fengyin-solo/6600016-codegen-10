<template>
  <div v-if="store.rhythmState.active || store.isPlaying" class="bg-gray-900 rounded-xl p-4">
    <div class="flex items-center justify-between mb-3">
      <div class="flex items-center gap-3">
        <h3 class="text-amber-300 font-bold">节奏提示</h3>
        <div class="flex items-center gap-1.5">
          <span class="w-2.5 h-2.5 rounded-full transition-colors duration-150"
            :class="beatPulse ? 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]' : 'bg-red-900'"></span>
          <span class="text-xs text-gray-400">节拍</span>
        </div>
      </div>
      <button @click="store.stopPlayback()" class="text-red-400 text-sm hover:underline">停止</button>
    </div>

    <div class="mb-3">
      <div class="flex justify-between text-xs text-gray-400 mb-1">
        <span>播放进度</span>
        <span>{{ totalProgressPct }}% · {{ formatMs(store.rhythmState.elapsedDuration) }} / {{ formatMs(store.rhythmState.totalDuration) }}</span>
      </div>
      <div class="h-2 bg-gray-800 rounded-full overflow-hidden">
        <div class="h-full bg-gradient-to-r from-amber-500 to-amber-400 rounded-full transition-all duration-75 ease-linear"
          :style="{ width: `${totalProgressPct}%` }"></div>
      </div>
    </div>

    <div v-if="currentCharCode" class="mb-4 flex items-center gap-4">
      <div class="relative">
        <div class="text-6xl font-bold text-amber-400 w-20 text-center">{{ store.rhythmState.currentChar }}</div>
        <div v-if="isActiveSymbolType" class="absolute -bottom-2 left-0 right-0 h-1 rounded-full overflow-hidden bg-gray-800">
          <div class="h-full bg-amber-400 transition-all duration-75 ease-linear"
            :style="{ width: `${currentEventProgressPct}%` }"></div>
        </div>
      </div>
      <div class="flex flex-col gap-1">
        <div class="text-lg font-mono text-green-400 tracking-widest">{{ currentCharCode }}</div>
        <div class="text-sm text-gray-400">{{ currentCharLabel }}</div>
      </div>
    </div>

    <div ref="eventsContainer"
      class="flex items-center gap-1 mb-4 min-h-[64px] overflow-x-auto py-3 px-2 rounded-lg bg-gray-950/50 scroll-smooth">
      <template v-for="(evt, idx) in store.rhythmState.events" :key="idx">
        <div v-if="evt.type === 'dot' || evt.type === 'dash'"
          ref="eventRefs"
          :data-idx="idx"
          class="relative flex items-center justify-center rounded transition-all duration-200 flex-shrink-0 overflow-hidden"
          :class="symbolClasses(evt, idx)"
          :style="symbolStyle(evt, idx)">
          <div class="absolute inset-0 origin-left transition-transform duration-75 ease-linear"
            :class="fillClass(evt)"
            :style="{ transform: `scaleX(${isCurrentEvent(idx) ? store.rhythmState.currentEventProgress : (isPastEvent(idx) ? 1 : 0)})` }"></div>
          <span class="relative z-10 font-bold text-lg">{{ evt.type === 'dot' ? '·' : '—' }}</span>
          <span v-if="isCurrentEvent(idx)"
            class="absolute -top-6 left-1/2 -translate-x-1/2 text-xs whitespace-nowrap z-20"
            :class="evt.type === 'dot' ? 'text-amber-300' : 'text-amber-200'">
            {{ evt.type === 'dot' ? '点' : '划' }} · {{ remainingMs }}ms
          </span>
          <span v-else-if="isPastEvent(idx) && showPastLabels"
            class="absolute -top-5 text-[10px] text-gray-500 whitespace-nowrap">
            {{ evt.type === 'dot' ? '点' : '划' }}
          </span>
        </div>
        <div v-else-if="evt.type === 'charGap'"
          ref="eventRefs"
          :data-idx="idx"
          class="flex items-center justify-center rounded flex-shrink-0 relative overflow-hidden"
          :class="gapClasses(idx)"
          :style="{ width: `${evt.duration * unitPx}px`, height: '24px' }">
          <div class="absolute inset-0 origin-left transition-transform duration-75 ease-linear bg-blue-500/40"
            :style="{ transform: `scaleX(${isCurrentEvent(idx) ? store.rhythmState.currentEventProgress : (isPastEvent(idx) ? 1 : 0)})` }"></div>
          <span v-if="isCurrentEvent(idx)"
            class="absolute -top-6 left-1/2 -translate-x-1/2 text-xs text-blue-300 whitespace-nowrap z-10">
            符间隔 · {{ remainingMs }}ms
          </span>
          <span v-if="isCurrentEvent(idx) || (isPastEvent(idx) && evt.duration >= 3)"
            class="relative z-10 text-[10px]"
            :class="isCurrentEvent(idx) ? 'text-blue-200' : 'text-blue-500/70'">
            {{ evt.duration }}
          </span>
        </div>
        <div v-else-if="evt.type === 'wordGap'"
          ref="eventRefs"
          :data-idx="idx"
          class="flex items-center justify-center rounded flex-shrink-0 relative overflow-hidden border border-dashed"
          :class="wordGapClasses(idx)"
          :style="{ width: `${evt.duration * unitPx}px`, height: '24px' }">
          <div class="absolute inset-0 origin-left transition-transform duration-75 ease-linear bg-purple-500/30"
            :style="{ transform: `scaleX(${isCurrentEvent(idx) ? store.rhythmState.currentEventProgress : (isPastEvent(idx) ? 1 : 0)})` }"></div>
          <span v-if="isCurrentEvent(idx)"
            class="absolute -top-6 left-1/2 -translate-x-1/2 text-xs text-purple-300 whitespace-nowrap z-10">
            词间隔 · {{ remainingMs }}ms
          </span>
          <span v-if="isCurrentEvent(idx) || isPastEvent(idx)"
            class="relative z-10 text-[10px]"
            :class="isCurrentEvent(idx) ? 'text-purple-200' : 'text-purple-500/70'">
            ⏸
          </span>
        </div>
      </template>
      <div v-if="store.rhythmState.events.length === 0" class="text-gray-600 text-sm italic mx-auto">
        暂无节奏数据
      </div>
    </div>

    <div class="grid grid-cols-4 gap-2 text-center text-xs mb-3">
      <div class="bg-gray-800 rounded p-2">
        <div class="text-amber-400 font-bold text-sm">·</div>
        <div class="text-gray-400">点 = 1单位</div>
        <div class="text-amber-200">{{ dotMs }}ms</div>
      </div>
      <div class="bg-gray-800 rounded p-2">
        <div class="text-amber-400 font-bold text-sm">—</div>
        <div class="text-gray-400">划 = 3单位</div>
        <div class="text-amber-200">{{ dashMs }}ms</div>
      </div>
      <div class="bg-gray-800 rounded p-2">
        <div class="text-blue-400 font-bold text-sm">↔</div>
        <div class="text-gray-400">符号间 = 1单位</div>
        <div class="text-blue-200">{{ dotMs }}ms</div>
      </div>
      <div class="bg-gray-800 rounded p-2">
        <div class="text-purple-400 font-bold text-sm">⏸</div>
        <div class="text-gray-400">字符间 = 3单位</div>
        <div class="text-purple-200">{{ charGapMs }}ms</div>
      </div>
    </div>

    <div v-if="store.rhythmState.currentSymbolType" class="text-center">
      <div class="inline-flex items-center gap-2 px-4 py-2 rounded-full"
        :class="statusBadgeClass">
        <span class="w-3 h-3 rounded-full"
          :class="[statusDotClass, beatPulse ? 'animate-pulse scale-125' : '']"
          :style="{ transition: 'transform 150ms' }"></span>
        <span class="text-sm font-medium">{{ statusLabel }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, nextTick, onUnmounted } from 'vue'
import { useMorseStore } from '../store/morse'
import { MORSE_TABLE } from '../utils/morse-code'
import type { RhythmEvent } from '../types'

const store = useMorseStore()
const unitPx = 18
const showPastLabels = false

const eventsContainer = ref<HTMLDivElement | null>(null)
const eventRefs = ref<HTMLElement[]>([])

const beatPulse = ref(false)
let beatTimer: number | null = null

watch(() => store.rhythmState.active, (active) => {
  if (active) {
    startBeatPulse()
  } else {
    stopBeatPulse()
  }
})

watch(() => store.rhythmState.currentEventIndex, (idx) => {
  if (idx >= 0) {
    triggerBeat()
    nextTick(() => scrollToEvent(idx))
  }
})

onUnmounted(() => {
  stopBeatPulse()
})

function startBeatPulse() {
  stopBeatPulse()
  const interval = Math.max(80, store.rhythmState.dotDuration)
  beatTimer = window.setInterval(() => {
    beatPulse.value = !beatPulse.value
  }, interval)
}

function stopBeatPulse() {
  if (beatTimer) {
    clearInterval(beatTimer)
    beatTimer = null
  }
  beatPulse.value = false
}

function triggerBeat() {
  beatPulse.value = true
  setTimeout(() => { beatPulse.value = false }, 150)
}

function scrollToEvent(idx: number) {
  const container = eventsContainer.value
  if (!container) return
  const target = container.querySelector(`[data-idx="${idx}"]`) as HTMLElement | null
  if (!target) return
  const containerRect = container.getBoundingClientRect()
  const targetRect = target.getBoundingClientRect()
  const offset = (targetRect.left - containerRect.left) + target.offsetWidth / 2
  const scrollPos = container.scrollLeft + offset - container.offsetWidth / 2
  container.scrollTo({ left: scrollPos, behavior: 'smooth' })
}

const currentCharCode = computed(() => {
  const ch = store.rhythmState.currentChar
  return ch ? MORSE_TABLE[ch] || '' : ''
})

const currentCharLabel = computed(() => {
  const ch = store.rhythmState.currentChar
  if (!ch) return ''
  const code = MORSE_TABLE[ch] || ''
  return code.split('').map(s => s === '.' ? '点' : '划').join(' ')
})

const dotMs = computed(() => Math.round(store.rhythmState.dotDuration))
const dashMs = computed(() => Math.round(store.rhythmState.dotDuration * 3))
const charGapMs = computed(() => Math.round(store.rhythmState.dotDuration * 3))

const totalProgressPct = computed(() => {
  const total = store.rhythmState.totalDuration
  if (total <= 0) return 0
  return Math.min(100, Math.round((store.rhythmState.elapsedDuration / total) * 100))
})

const currentEventProgressPct = computed(() => {
  return Math.round(store.rhythmState.currentEventProgress * 100)
})

const remainingMs = computed(() => {
  return Math.round(store.rhythmState.currentEventRemaining)
})

const isActiveSymbolType = computed(() => {
  const t = store.rhythmState.currentSymbolType
  return t === 'dot' || t === 'dash'
})

function isCurrentEvent(idx: number): boolean {
  return store.rhythmState.currentEventIndex === idx
}

function isPastEvent(idx: number): boolean {
  return store.rhythmState.currentEventIndex >= 0 && idx < store.rhythmState.currentEventIndex
}

function isFutureEvent(idx: number): boolean {
  return store.rhythmState.currentEventIndex >= 0 && idx > store.rhythmState.currentEventIndex
}

function fillClass(evt: RhythmEvent): string {
  if (evt.type === 'dot') return 'bg-amber-400/60'
  if (evt.type === 'dash') return 'bg-amber-500/60'
  return ''
}

function symbolClasses(evt: RhythmEvent, idx: number): Record<string, boolean> {
  const current = isCurrentEvent(idx)
  const past = isPastEvent(idx)
  return {
    'bg-amber-500 text-black shadow-[0_0_12px_rgba(245,158,11,0.6)] ring-2 ring-amber-300': current && evt.type === 'dot',
    'bg-amber-600 text-black shadow-[0_0_12px_rgba(217,119,6,0.6)] ring-2 ring-amber-400': current && evt.type === 'dash',
    'bg-amber-800/70 text-amber-200/80': past && evt.type === 'dot',
    'bg-amber-900/70 text-amber-200/80': past && evt.type === 'dash',
    'bg-gray-700/60 text-gray-500': isFutureEvent(idx) && evt.type === 'dot',
    'bg-gray-600/60 text-gray-500': isFutureEvent(idx) && evt.type === 'dash',
    'bg-gray-700 text-gray-300': !current && !past && store.rhythmState.currentEventIndex < 0 && evt.type === 'dot',
    'bg-gray-600 text-gray-300': !current && !past && store.rhythmState.currentEventIndex < 0 && evt.type === 'dash',
  }
}

function symbolStyle(evt: RhythmEvent, idx: number): Record<string, string> {
  const opacity = isFutureEvent(idx) ? '0.55' : '1'
  return {
    width: `${evt.duration * unitPx}px`,
    height: '36px',
    opacity,
  }
}

function gapClasses(idx: number): Record<string, boolean> {
  const current = isCurrentEvent(idx)
  const past = isPastEvent(idx)
  return {
    'bg-blue-900/60 ring-2 ring-blue-400 shadow-[0_0_10px_rgba(59,130,246,0.5)]': current,
    'bg-blue-950/70': past,
    'bg-gray-800/60': isFutureEvent(idx),
    'bg-gray-800': !current && !past && store.rhythmState.currentEventIndex < 0,
  }
}

function wordGapClasses(idx: number): Record<string, boolean> {
  const current = isCurrentEvent(idx)
  const past = isPastEvent(idx)
  return {
    'bg-purple-900/40 border-purple-400 ring-2 ring-purple-400 shadow-[0_0_10px_rgba(168,85,247,0.5)]': current,
    'bg-purple-950/50 border-purple-800/60': past,
    'bg-gray-800/40 border-gray-700/40': isFutureEvent(idx),
    'bg-gray-700 border-gray-600': !current && !past && store.rhythmState.currentEventIndex < 0,
  }
}

const statusBadgeClass = computed(() => {
  const t = store.rhythmState.currentSymbolType
  if (t === 'dot') return 'bg-amber-500/20 text-amber-300'
  if (t === 'dash') return 'bg-amber-600/20 text-amber-300'
  if (t === 'charGap') return 'bg-blue-500/20 text-blue-300'
  if (t === 'wordGap') return 'bg-purple-500/20 text-purple-300'
  return 'bg-gray-700 text-gray-400'
})

const statusDotClass = computed(() => {
  const t = store.rhythmState.currentSymbolType
  if (t === 'dot') return 'bg-amber-400'
  if (t === 'dash') return 'bg-amber-500'
  if (t === 'charGap') return 'bg-blue-400'
  if (t === 'wordGap') return 'bg-purple-400'
  return 'bg-gray-500'
})

const statusLabel = computed(() => {
  const t = store.rhythmState.currentSymbolType
  const remain = remainingMs.value
  if (t === 'dot') return `正在播放：点 · 剩余 ${remain}ms（${dotMs.value}ms）`
  if (t === 'dash') return `正在播放：划 · 剩余 ${remain}ms（${dashMs.value}ms）`
  if (t === 'charGap') return `字符间隔 · 剩余 ${remain}ms（${charGapMs.value}ms）`
  if (t === 'wordGap') return `单词间隔 · 剩余 ${remain}ms（${Math.round(store.rhythmState.dotDuration * 7)}ms）`
  return ''
})

function formatMs(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`
  return `${(ms / 1000).toFixed(1)}s`
}
</script>
