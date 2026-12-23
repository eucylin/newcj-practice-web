import { isCorrectCode, shortestCode } from './codingJudge'

/** wrong 只出現在「自己的輸入法」模式：打錯但已前進 */
export type CellStatus = 'pending' | 'done' | 'skipped' | 'wrong'

export interface Cell {
  char: string
  /** 需要使用者輸入：網站轉碼＝查得到編碼的 CJK 字；自己的輸入法＝所有非空白字元 */
  typable: boolean
  status: CellStatus
  /** done＝使用者輸入的編碼；skipped＝最短碼；其他＝'' */
  code: string
  /** wrong 時使用者實際打的字 */
  typed?: string
}

export interface ArticleSessionState {
  cells: Cell[]
  /** 當前待輸入 cell；=== cells.length 即完成 */
  idx: number
  /** 當前字連續錯誤數 */
  strikes: number
  /** 已輸入字數（done + skipped + wrong） */
  typedCount: number
  /** 打錯過的字（去重保序） */
  errorChars: string[]
  totalAttempts: number
  totalErrors: number
}

export type SubmitOutcome = 'correct' | 'wrong' | 'skipped'

const MAX_STRIKES = 3

function isCJK(c: string): boolean {
  const cp = c.codePointAt(0) ?? 0
  return (cp >= 0x4e00 && cp <= 0x9fff) || (cp >= 0x3400 && cp <= 0x4dbf)
}

/** 回傳將第 i 個元素替換後的新陣列（lib 為 ES2020，無法用 Array.prototype.with） */
function replaceAt(cells: Cell[], i: number, cell: Cell): Cell[] {
  const next = [...cells]
  next[i] = cell
  return next
}

/** 從 from 起（含）找下一個可輸入 cell 的 index；找不到回傳 cells.length */
export function nextTypable(cells: Cell[], from: number): number {
  let i = from
  while (i < cells.length && !cells[i].typable) i++
  return i
}

function createSession(
  text: string,
  isTypable: (char: string) => boolean,
): ArticleSessionState {
  const cells: Cell[] = Array.from(text).map(char => ({
    char,
    typable: isTypable(char),
    status: 'pending',
    code: '',
  }))
  return {
    cells,
    idx: nextTypable(cells, 0),
    strikes: 0,
    typedCount: 0,
    errorChars: [],
    totalAttempts: 0,
    totalErrors: 0,
  }
}

/** 網站轉碼模式：只有查得到編碼的 CJK 字需要輸入 */
export function initSession(
  text: string,
  dict: Record<string, string[]>,
): ArticleSessionState {
  return createSession(text, c => isCJK(c) && (dict[c]?.length ?? 0) > 0)
}

const isBlank = (char: string) => /\s/.test(char)

/** 自己的輸入法模式：標點、數字、英文都要輸入，只略過空白與換行 */
export function initImeSession(text: string): ArticleSessionState {
  return createSession(text, c => !isBlank(c))
}

/** 自己的輸入法模式：逐字比對輸入法送出的文字，打錯也照樣前進 */
export function submitText(state: ArticleSessionState, text: string): ArticleSessionState {
  const cells = [...state.cells]
  const errorChars = [...state.errorChars]
  let { idx, typedCount, totalAttempts, totalErrors } = state

  for (const typed of text) {
    if (isBlank(typed)) continue
    if (idx >= cells.length) break
    const cell = cells[idx]
    const correct = typed === cell.char
    cells[idx] = correct ? { ...cell, status: 'done' } : { ...cell, status: 'wrong', typed }
    if (!correct) {
      totalErrors++
      if (!errorChars.includes(cell.char)) errorChars.push(cell.char)
    }
    totalAttempts++
    typedCount++
    idx = nextTypable(cells, idx + 1)
  }

  return { ...state, cells, idx, typedCount, errorChars, totalAttempts, totalErrors }
}

/** 自己的輸入法模式：倒退回上一個字重打；先前的錯誤仍保留在統計中 */
export function stepBack(state: ArticleSessionState): ArticleSessionState {
  let i = state.idx - 1
  while (i >= 0 && !state.cells[i].typable) i--
  if (i < 0) return state
  return {
    ...state,
    cells: replaceAt(state.cells, i, { ...state.cells[i], status: 'pending', typed: undefined }),
    idx: i,
    typedCount: state.typedCount - 1,
  }
}

export function submitCode(
  state: ArticleSessionState,
  input: string,
  dict: Record<string, string[]>,
): { state: ArticleSessionState; outcome: SubmitOutcome } {
  const cell = state.cells[state.idx]
  const validCodes = dict[cell.char] ?? []
  const correct = isCorrectCode(input, validCodes)

  if (correct) {
    const cells = replaceAt(state.cells, state.idx, {
      ...cell,
      status: 'done',
      code: input.toLowerCase(),
    })
    return {
      state: {
        ...state,
        cells,
        idx: nextTypable(cells, state.idx + 1),
        strikes: 0,
        typedCount: state.typedCount + 1,
        totalAttempts: state.totalAttempts + 1,
      },
      outcome: 'correct',
    }
  }

  const errorChars = state.errorChars.includes(cell.char)
    ? state.errorChars
    : [...state.errorChars, cell.char]
  const strikes = state.strikes + 1

  if (strikes >= MAX_STRIKES) {
    const cells = replaceAt(state.cells, state.idx, {
      ...cell,
      status: 'skipped',
      code: shortestCode(validCodes) ?? '',
    })
    return {
      state: {
        ...state,
        cells,
        idx: nextTypable(cells, state.idx + 1),
        strikes: 0,
        typedCount: state.typedCount + 1,
        errorChars,
        totalAttempts: state.totalAttempts + 1,
        totalErrors: state.totalErrors + 1,
      },
      outcome: 'skipped',
    }
  }

  return {
    state: {
      ...state,
      strikes,
      errorChars,
      totalAttempts: state.totalAttempts + 1,
      totalErrors: state.totalErrors + 1,
    },
    outcome: 'wrong',
  }
}
