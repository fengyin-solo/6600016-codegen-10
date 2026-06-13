export interface MorseSymbol {
  char: string
  code: string
}

export type TrainMode = 'charToCode' | 'codeToChar' | 'audioToChar' | 'typingToCode'

export interface HistoryEntry {
  id: number
  input: string
  output: string
  correct: boolean
  timestamp: number
}

export type RhythmSymbolType = 'dot' | 'dash' | 'charGap' | 'wordGap'

export interface RhythmEvent {
  type: RhythmSymbolType
  duration: number
  char: string
  symbolIndex: number
}

export interface RhythmState {
  active: boolean
  currentChar: string
  currentSymbolIndex: number
  currentSymbolType: RhythmSymbolType | null
  events: RhythmEvent[]
  dotDuration: number
  currentEventIndex: number
  currentEventProgress: number
  totalDuration: number
  elapsedDuration: number
  currentEventRemaining: number
}
