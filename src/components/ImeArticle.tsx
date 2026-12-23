import { memo, useEffect, useLayoutEffect, useRef, useState, type Ref } from 'react'
import { ImeInput, NO_COMPOSITION } from '@/components/ImeInput'
import { nextTypable, type Cell } from '@/lib/articleSession'
import { keepInView } from '@/lib/keepInView'
import { cn } from '@/lib/utils'

/** 每行字數；字格固定寬，隱形輸入框才能和字格在同一處換行 */
const COLUMNS = 24
const CELL_WIDTH = 32
/** 原文列與輸入列同高同字級，上下緊貼 */
const ROW_HEIGHT = 36
const FONT_SIZE = 28
const LINE_GAP = 16
const LINE_PITCH = ROW_HEIGHT * 2 + LINE_GAP

interface Props {
  cells: Cell[]
  idx: number
  onStart: () => void
  onCommit: (text: string) => void
  onBackspace: () => void
}

/**
 * 「自己的輸入法」的上下對照排版：每行原文正下方就是輸入列。
 *
 * 組字內容由字格逐字顯示，不直接顯示輸入框的文字。輸入法的組字常夾雜半形字，
 * 字寬不一，直接顯示會越打越歪。輸入框隱形疊在同一位置，讓選字視窗跟著出現在那裡。
 */
export function ImeArticle({ cells, idx, onStart, onCommit, onBackspace }: Props) {
  const [composition, setComposition] = useState(NO_COMPOSITION)
  const [focused, setFocused] = useState(false)
  const [origin, setOrigin] = useState({ left: 0, top: 0 })
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const currentRef = useRef<HTMLDivElement>(null)

  useEffect(() => inputRef.current?.focus(), [])

  useLayoutEffect(() => {
    const cell = currentRef.current
    if (!cell) return
    setOrigin({ left: cell.offsetLeft, top: cell.offsetTop })
    // 避開上方導覽列與底部統計列，並露出下一行
    keepInView(cell, { top: 80, bottom: 160 })
  }, [idx])

  // 組字內容依序落在接下來要打的字格；超出文章的部分接在文末
  const composing = new Map<number, string>()
  const chars = Array.from(composition.text)
  let caretAt = idx
  let slot = idx
  for (let n = 0; n <= chars.length; n++) {
    if (n < chars.length) composing.set(slot, chars[n])
    if (n === composition.caret) caretAt = slot
    slot = nextTypable(cells, slot + 1)
  }
  const lastSlot = Math.max(caretAt, ...composing.keys())
  const overflow = Array.from({ length: Math.max(0, lastSlot - cells.length + 1) })

  return (
    <div
      onClick={() => inputRef.current?.focus()}
      className="paper-card px-7 py-8 select-none cursor-text"
    >
      <div
        className="relative mx-auto grid w-max font-serif"
        style={{
          gridTemplateColumns: `repeat(${COLUMNS}, ${CELL_WIDTH}px)`,
          rowGap: LINE_GAP,
          fontSize: FONT_SIZE,
          lineHeight: `${ROW_HEIGHT}px`,
          // 全站的 palt 會壓窄標點，這裡維持全形字寬，字格與輸入框才會對齊
          fontFeatureSettings: 'normal',
        }}
      >
        {cells.map((cell, i) => (
          <ImeCell
            key={i}
            index={i}
            cell={cell}
            composing={composing.get(i)}
            isCurrent={i === idx}
            hasCaret={focused && i === caretAt}
            cellRef={i === idx ? currentRef : undefined}
          />
        ))}
        {overflow.map((_, n) => {
          const i = cells.length + n
          return (
            <ImeCell
              key={i}
              index={i}
              composing={composing.get(i)}
              isCurrent={false}
              hasCaret={focused && i === caretAt}
            />
          )
        })}
        <ImeInput
          inputRef={inputRef}
          style={{
            left: (CELL_WIDTH - FONT_SIZE) / 2,
            // 文字在行高內垂直置中，往上移到剛好落在輸入列
            top: origin.top + ROW_HEIGHT * 1.5 - LINE_PITCH / 2,
            width: COLUMNS * CELL_WIDTH,
            height: LINE_PITCH * 2,
            textIndent: origin.left,
            fontSize: FONT_SIZE,
            lineHeight: `${LINE_PITCH}px`,
            letterSpacing: CELL_WIDTH - FONT_SIZE,
          }}
          onStart={onStart}
          onCompose={setComposition}
          onCommit={onCommit}
          onBackspace={onBackspace}
          onFocusChange={setFocused}
        />
      </div>
    </div>
  )
}

interface ImeCellProps {
  index: number
  /** 文末補的空格沒有對應的原字 */
  cell?: Cell
  composing?: string
  isCurrent: boolean
  hasCaret: boolean
  cellRef?: Ref<HTMLDivElement>
}

const ImeCell = memo(function ImeCell({
  index,
  cell,
  composing,
  isCurrent,
  hasCaret,
  cellRef,
}: ImeCellProps) {
  // 換行：佔滿一整列，讓下一段從行首開始
  if (cell?.char === '\n') return <div className="col-span-full" />

  const status = cell?.status
  const wrong = status === 'wrong'
  const committed = wrong ? cell?.typed : status === 'done' ? cell?.char : ''

  return (
    <div
      ref={cellRef}
      data-testid={`cell-${index}`}
      data-status={status}
      {...(isCurrent ? { 'data-current': 'true' } : {})}
      className="text-center"
    >
      <div
        className={cn(
          'rounded-sm',
          wrong && 'text-destructive',
          status === 'done' && 'text-muted-foreground/60',
          isCurrent && 'bg-vermilion/25',
        )}
        style={{ height: ROW_HEIGHT }}
      >
        {cell?.char}
      </div>
      <div
        data-testid={`typed-${index}`}
        className={cn(
          'relative border-b',
          composing
            ? 'border-vermilion text-foreground'
            : wrong
              ? 'text-destructive'
              : 'text-muted-foreground',
        )}
        style={{ height: ROW_HEIGHT }}
      >
        {composing ?? committed}
        {hasCaret && (
          <span
            data-testid="ime-caret"
            className="absolute inset-y-1 left-0 w-0.5 bg-vermilion caret-blink"
          />
        )}
      </div>
    </div>
  )
})
