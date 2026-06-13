import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { MORSE_TABLE, REVERSE_TABLE, textToMorse, morseToText } from '../utils/morse-code'
import type { TrainMode, HistoryEntry, RhythmState, RhythmSymbolType, RhythmEvent } from '../types'

export const useMorseStore = defineStore('morse', () => {
  const inputText = ref('')
  const morseOutput = ref('')
  const decodedText = ref('')
  const wpm = ref(15)
  const frequency = ref(700)
  const volume = ref(0.6)
  const trainMode = ref<TrainMode>('charToCode')
  const history = ref<HistoryEntry[]>([])
  const quizChar = ref('')
  const userAnswer = ref('')
  const score = ref({ correct: 0, total: 0 })
  const isPlaying = ref(false)

  const rhythmState = ref<RhythmState>({
    active: false,
    currentChar: '',
    currentSymbolIndex: -1,
    currentSymbolType: null,
    events: [],
    dotDuration: 80,
    currentEventIndex: -1,
    currentEventProgress: 0,
    totalDuration: 0,
    elapsedDuration: 0,
    currentEventRemaining: 0,
  })

  let audioCtx: AudioContext | null = null
  let currentOscillator: OscillatorNode | null = null
  let playAborted = false
  let progressTimer: number | null = null
  let eventStartTime = 0

  const dotDuration = computed(() => 1200 / wpm.value)

  function getAudioCtx(): AudioContext {
    if (!audioCtx) audioCtx = new AudioContext()
    return audioCtx
  }

  function playTone(duration: number): Promise<void> {
    return new Promise(resolve => {
      if (playAborted) { resolve(); return }
      const ctx = getAudioCtx()
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = frequency.value
      gain.gain.value = volume.value
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start()
      currentOscillator = osc
      setTimeout(() => { osc.stop(); currentOscillator = null; resolve() }, duration)
    })
  }

  function buildRhythmEvents(text: string): RhythmEvent[] {
    const events: RhythmEvent[] = []
    const upper = text.toUpperCase()
    for (let ci = 0; ci < upper.length; ci++) {
      const ch = upper[ci]
      if (ch === ' ') {
        events.push({ type: 'wordGap', duration: 7, char: ' ', symbolIndex: -1 })
        continue
      }
      const code = MORSE_TABLE[ch]
      if (!code) continue
      for (let si = 0; si < code.length; si++) {
        const sym = code[si]
        events.push({
          type: sym === '.' ? 'dot' : 'dash',
          duration: sym === '.' ? 1 : 3,
          char: ch,
          symbolIndex: si,
        })
        if (si < code.length - 1) {
          events.push({ type: 'charGap', duration: 1, char: ch, symbolIndex: si })
        }
      }
      if (ci < upper.length - 1 && upper[ci + 1] !== ' ') {
        events.push({ type: 'charGap', duration: 3, char: ch, symbolIndex: -1 })
      }
    }
    return events
  }

  function startProgressTracking(eventDurationMs: number, eventIndex: number, totalElapsedBefore: number, totalDuration: number) {
    if (progressTimer) {
      clearInterval(progressTimer)
      progressTimer = null
    }
    eventStartTime = performance.now()
    const tick = () => {
      const elapsed = performance.now() - eventStartTime
      const progress = Math.min(elapsed / eventDurationMs, 1)
      rhythmState.value.currentEventProgress = progress
      rhythmState.value.currentEventRemaining = Math.max(0, eventDurationMs - elapsed)
      rhythmState.value.elapsedDuration = totalElapsedBefore + elapsed
      rhythmState.value.currentEventIndex = eventIndex
    }
    tick()
    progressTimer = window.setInterval(tick, 16)
  }

  function stopProgressTracking() {
    if (progressTimer) {
      clearInterval(progressTimer)
      progressTimer = null
    }
  }

  function computeTotalDuration(events: RhythmEvent[], dd: number): number {
    return events.reduce((sum, e) => sum + e.duration * dd, 0)
  }

  async function playMorse(morse: string, text?: string) {
    if (isPlaying.value) return
    isPlaying.value = true
    playAborted = false
    const dd = dotDuration.value

    const sourceText = text || inputText.value || ''
    const events = buildRhythmEvents(sourceText)
    const totalDur = computeTotalDuration(events, dd)
    rhythmState.value = {
      active: true,
      currentChar: '',
      currentSymbolIndex: -1,
      currentSymbolType: null,
      events,
      dotDuration: dd,
      currentEventIndex: -1,
      currentEventProgress: 0,
      totalDuration: totalDur,
      elapsedDuration: 0,
      currentEventRemaining: 0,
    }

    let elapsedBeforeEvent = 0

    if (events.length === 0) {
      for (const token of morse.split(' ')) {
        if (playAborted) break
        if (token === '/') { await sleep(dd * 7); continue }
        for (const sym of token) {
          if (playAborted) break
          await playTone(sym === '.' ? dd : dd * 3)
          await sleep(dd)
        }
        await sleep(dd * 2)
      }
    } else {
      for (let i = 0; i < events.length; i++) {
        if (playAborted) break
        const evt = events[i]
        const evtMs = evt.duration * dd

        if (evt.type === 'dot' || evt.type === 'dash') {
          rhythmState.value.currentChar = evt.char
          rhythmState.value.currentSymbolIndex = evt.symbolIndex
          rhythmState.value.currentSymbolType = evt.type
          startProgressTracking(evtMs, i, elapsedBeforeEvent, totalDur)
          await playTone(evtMs)
        } else if (evt.type === 'charGap') {
          rhythmState.value.currentSymbolType = 'charGap'
          startProgressTracking(evtMs, i, elapsedBeforeEvent, totalDur)
          await sleep(evtMs)
        } else if (evt.type === 'wordGap') {
          rhythmState.value.currentSymbolType = 'wordGap'
          rhythmState.value.currentChar = ''
          rhythmState.value.currentSymbolIndex = -1
          startProgressTracking(evtMs, i, elapsedBeforeEvent, totalDur)
          await sleep(evtMs)
        }
        stopProgressTracking()
        elapsedBeforeEvent += evtMs
      }
    }

    stopProgressTracking()
    rhythmState.value.active = false
    rhythmState.value.currentChar = ''
    rhythmState.value.currentSymbolIndex = -1
    rhythmState.value.currentSymbolType = null
    rhythmState.value.currentEventIndex = -1
    rhythmState.value.currentEventProgress = 0
    rhythmState.value.elapsedDuration = totalDur
    rhythmState.value.currentEventRemaining = 0
    isPlaying.value = false
  }

  function stopPlayback() {
    playAborted = true
    stopProgressTracking()
    if (currentOscillator) {
      currentOscillator.stop()
      currentOscillator = null
    }
    isPlaying.value = false
    rhythmState.value.active = false
    rhythmState.value.currentChar = ''
    rhythmState.value.currentSymbolIndex = -1
    rhythmState.value.currentSymbolType = null
    rhythmState.value.currentEventIndex = -1
    rhythmState.value.currentEventProgress = 0
    rhythmState.value.currentEventRemaining = 0
  }

  function sleep(ms: number): Promise<void> {
    return new Promise(r => setTimeout(r, ms))
  }

  function encode() {
    morseOutput.value = textToMorse(inputText.value)
  }

  function decode() {
    decodedText.value = morseToText(inputText.value)
  }

  function generateQuiz() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
    quizChar.value = chars[Math.floor(Math.random() * chars.length)]
    userAnswer.value = ''
  }

  function checkAnswer() {
    const correct = userAnswer.value.trim() === MORSE_TABLE[quizChar.value]
    score.value.total++
    if (correct) score.value.correct++
    history.value.unshift({
      id: Date.now(), input: quizChar.value, output: userAnswer.value,
      correct, timestamp: Date.now()
    })
    generateQuiz()
  }

  function resetScore() {
    score.value = { correct: 0, total: 0 }
    history.value = []
  }

  return {
    inputText, morseOutput, decodedText, wpm, frequency, volume,
    trainMode, history, quizChar, userAnswer, score, isPlaying,
    dotDuration, rhythmState, encode, decode, playMorse, stopPlayback, playTone,
    generateQuiz, checkAnswer, resetScore
  }
})
