import { useEffect, useRef, useState, type RefObject } from 'react'
import { cn } from '@/lib/utils'

interface Props {
  inputRef: RefObject<HTMLInputElement>
  /** 輸入框左上角相對於字格容器的位置 */
  left: number
  top: number
  /** 開始按鍵或組字 */
  onStart: () => void
  /** 輸入法送出文字（可能一次多個字） */
  onCommit: (text: string) => void
  /** 沒有組字內容時按下倒退鍵 */
  onBackspace: () => void
}

/** 輸入法處理中的按鍵，瀏覽器一律回報這個 keyCode */
const IME_KEY_CODE = 229

/**
 * 接收使用者自己輸入法的輸入框，疊在當前字下方，讓組字內容與選字視窗跟著游標。
 *
 * 送出的文字延到下一個 task 才往外傳：組字到一半切走焦點時，瀏覽器會先把未選完的
 * 內容當成送出（compositionend），緊接著才 blur，延後處理才來得及捨棄。
 */
export function ImeInput({ inputRef, left, top, onStart, onCommit, onBackspace }: Props) {
  const [length, setLength] = useState(0)
  const composing = useRef(false)
  const pending = useRef('')
  const timer = useRef<ReturnType<typeof setTimeout>>()

  function discardPending() {
    clearTimeout(timer.current)
    pending.current = ''
  }
  useEffect(() => discardPending, [])

  function takeValue(el: HTMLInputElement) {
    const text = el.value
    el.value = ''
    setLength(0)
    if (!text) return
    pending.current += text
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const committed = pending.current
      pending.current = ''
      onCommit(committed)
    }, 0)
  }

  const width = `${Math.max(4, length + 1)}em`

  return (
    <input
      ref={inputRef}
      type="text"
      aria-label="文章輸入"
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="off"
      spellCheck={false}
      data-free-typing
      className={cn(
        'absolute z-10 h-5 max-w-full rounded-sm bg-transparent p-0 text-center text-sm leading-5 text-foreground caret-vermilion outline-none',
        // 組字內容比字格寬時會蓋到後面的字，墊底色加框才讀得清楚
        length > 4 && 'bg-card ring-1 ring-vermilion',
      )}
      style={{
        top,
        left: `min(${left}px, calc(100% - ${width}))`,
        width,
      }}
      onKeyDown={e => {
        const handledByIme = composing.current || e.keyCode === IME_KEY_CODE
        if (e.ctrlKey || e.metaKey || e.altKey) return
        if (handledByIme || e.key.length === 1) onStart()
        if (e.key === 'Backspace' && !handledByIme) onBackspace()
      }}
      onCompositionStart={() => {
        composing.current = true
        onStart()
      }}
      onInput={e => {
        if (composing.current) setLength(Array.from(e.currentTarget.value).length)
        else takeValue(e.currentTarget)
      }}
      onCompositionEnd={e => {
        composing.current = false
        takeValue(e.currentTarget)
      }}
      onBlur={e => {
        composing.current = false
        e.currentTarget.value = ''
        setLength(0)
        discardPending()
      }}
      onPaste={e => e.preventDefault()}
      onDrop={e => e.preventDefault()}
    />
  )
}
