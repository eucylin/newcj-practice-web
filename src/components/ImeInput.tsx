import { useEffect, useRef, type CSSProperties, type RefObject } from 'react'

export interface Composition {
  /** 組字中、還沒送出的內容 */
  text: string
  /** 游標在第幾個字之前 */
  caret: number
}

export const NO_COMPOSITION: Composition = { text: '', caret: 0 }

interface Props {
  inputRef: RefObject<HTMLTextAreaElement>
  /** 位置與字距；決定選字視窗出現在哪裡 */
  style: CSSProperties
  /** 開始按鍵或組字 */
  onStart: () => void
  /** 組字內容或游標有變動 */
  onCompose: (composition: Composition) => void
  /** 輸入法送出文字（可能一次多個字） */
  onCommit: (text: string) => void
  /** 沒有組字內容時按下倒退鍵 */
  onBackspace: () => void
  onFocusChange: (focused: boolean) => void
}

/** 輸入法處理中的按鍵，瀏覽器一律回報這個 keyCode */
const IME_KEY_CODE = 229

function readComposition(el: HTMLTextAreaElement): Composition {
  return {
    text: el.value,
    caret: Array.from(el.value.slice(0, el.selectionStart)).length,
  }
}

/**
 * 接收使用者自己輸入法的隱形輸入框，組字內容由外層顯示。
 *
 * 送出的文字延到下一個 task 才往外傳：組字到一半切走焦點時，瀏覽器會先把未選完的
 * 內容當成送出（compositionend），緊接著才 blur，延後處理才來得及捨棄。
 */
export function ImeInput({
  inputRef,
  style,
  onStart,
  onCompose,
  onCommit,
  onBackspace,
  onFocusChange,
}: Props) {
  const composing = useRef(false)
  const pending = useRef('')
  const timer = useRef<ReturnType<typeof setTimeout>>()

  function discardPending() {
    clearTimeout(timer.current)
    pending.current = ''
  }
  useEffect(() => discardPending, [])

  function takeValue(el: HTMLTextAreaElement) {
    pending.current += el.value
    el.value = ''
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const committed = pending.current
      pending.current = ''
      if (committed) onCommit(committed)
      // 和送出同時更新，字才不會閃一下；此時可能已經開始下一段組字
      onCompose(composing.current ? readComposition(el) : NO_COMPOSITION)
    }, 0)
  }

  return (
    <textarea
      ref={inputRef}
      aria-label="文章輸入"
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="off"
      spellCheck={false}
      className="pointer-events-none absolute resize-none overflow-hidden break-all border-0 p-0 opacity-0 outline-none"
      style={{ lineBreak: 'anywhere', ...style }}
      onKeyDown={e => {
        const handledByIme = composing.current || e.keyCode === IME_KEY_CODE
        if (e.ctrlKey || e.metaKey || e.altKey) return
        if (e.key === 'Enter' && !handledByIme) {
          e.preventDefault()
          return
        }
        if (handledByIme || e.key.length === 1) onStart()
        if (e.key === 'Backspace' && !handledByIme) onBackspace()
      }}
      onCompositionStart={() => {
        composing.current = true
        onStart()
      }}
      onInput={e => {
        if (composing.current) onCompose(readComposition(e.currentTarget))
        else takeValue(e.currentTarget)
      }}
      onSelect={e => {
        if (composing.current) onCompose(readComposition(e.currentTarget))
      }}
      onCompositionEnd={e => {
        composing.current = false
        takeValue(e.currentTarget)
      }}
      onFocus={() => onFocusChange(true)}
      onBlur={e => {
        composing.current = false
        e.currentTarget.value = ''
        discardPending()
        onCompose(NO_COMPOSITION)
        onFocusChange(false)
      }}
      onPaste={e => e.preventDefault()}
      onDrop={e => e.preventDefault()}
    />
  )
}
