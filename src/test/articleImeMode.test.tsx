import { describe, it, expect, beforeEach } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '@/App'
import { ArticlePracticeRunner } from '@/components/ArticlePracticeRunner'
import { loadAllCharStats, loadSessions, loadSettings } from '@/lib/storage'

beforeEach(() => localStorage.clear())

function renderRunner(text: string) {
  render(<ArticlePracticeRunner text={text} mode="ime" onFinish={() => {}} />)
  return screen.getByLabelText<HTMLTextAreaElement>('文章輸入')
}

const status = (i: number) => screen.getByTestId(`cell-${i}`).dataset.status
/** 原字下方顯示的字（組字中或已送出） */
const typed = (i: number) => screen.getByTestId(`typed-${i}`).textContent
const isCurrent = (i: number) => screen.getByTestId(`cell-${i}`).dataset.current === 'true'

/** 等輸入框延後處理的送出內容跑完 */
const settle = () => act(() => new Promise(r => setTimeout(r, 10)))

/** 模擬輸入法組字：依序更新組字內容，最後以 committed 送出 */
function compose(input: HTMLTextAreaElement, steps: string[], committed: string) {
  fireEvent.compositionStart(input)
  for (const step of steps) fireEvent.input(input, { target: { value: step } })
  fireEvent.input(input, { target: { value: committed } })
  fireEvent.compositionEnd(input, { data: committed })
}

describe('ArticlePracticeRunner（自己的輸入法）', () => {
  it('直接輸入文字與標點，逐字前進', async () => {
    const user = userEvent.setup()
    renderRunner('我，好')
    await user.keyboard('我，')
    await waitFor(() => expect(isCurrent(2)).toBe(true))
    expect(status(0)).toBe('done')
    expect(status(1)).toBe('done')
    expect(screen.getByText('已輸入 2 / 3 字')).toBeInTheDocument()
  })

  it('組字中不判定，送出後才逐字比對，並清空輸入框', async () => {
    const input = renderRunner('你好嗎')
    fireEvent.compositionStart(input)
    fireEvent.input(input, { target: { value: 'ㄋㄧˇ' } })
    await settle()
    expect(isCurrent(0)).toBe(true)
    expect(status(0)).toBe('pending')

    fireEvent.input(input, { target: { value: '你好' } })
    fireEvent.compositionEnd(input, { data: '你好' })
    await waitFor(() => expect(isCurrent(2)).toBe(true))
    expect(status(0)).toBe('done')
    expect(status(1)).toBe('done')
    expect(input.value).toBe('')
  })

  it('組字送出後緊接著輸入標點，順序不顛倒', async () => {
    const input = renderRunner('你好，嗎')
    compose(input, ['ㄋㄧˇ'], '你好')
    fireEvent.input(input, { target: { value: '，' } })
    await waitFor(() => expect(isCurrent(3)).toBe(true))
    expect([0, 1, 2].map(status)).toEqual(['done', 'done', 'done'])
  })

  it('畫面還沒更新就再次送出，不會漏字', async () => {
    const input = renderRunner('你好嗎')
    await act(async () => {
      input.value = '你'
      input.dispatchEvent(new InputEvent('input', { bubbles: true }))
      await new Promise(r => setTimeout(r, 5))
      input.value = '好'
      input.dispatchEvent(new InputEvent('input', { bubbles: true }))
      await new Promise(r => setTimeout(r, 5))
    })
    expect(isCurrent(2)).toBe(true)
    expect([0, 1].map(status)).toEqual(['done', 'done'])
  })

  it('組字到一半失去焦點，未選完的內容不計', async () => {
    const input = renderRunner('你好')
    compose(input, ['ㄋ'], 'ㄋㄧ')
    fireEvent.blur(input)
    await settle()
    expect(isCurrent(0)).toBe(true)
    expect(screen.getByText('已輸入 0 / 2 字')).toBeInTheDocument()
    expect(input.value).toBe('')
    expect([0, 1].map(typed)).toEqual(['', ''])
  })

  it('組字內容逐字顯示在對應的原字下方，送出後留在原位', async () => {
    const input = renderRunner('天氣，好')
    fireEvent.compositionStart(input)
    fireEvent.input(input, { target: { value: '天器，' } })
    expect([0, 1, 2, 3].map(typed)).toEqual(['天', '器', '，', ''])
    expect([0, 1, 2].map(status)).toEqual(['pending', 'pending', 'pending'])

    fireEvent.compositionEnd(input, { data: '天器，' })
    // 送出處理前也不能閃一下消失
    expect([0, 1, 2].map(typed)).toEqual(['天', '器', '，'])
    await waitFor(() => expect(isCurrent(3)).toBe(true))
    expect([0, 1, 2, 3].map(typed)).toEqual(['天', '器', '，', ''])
    expect([0, 1, 2].map(status)).toEqual(['done', 'wrong', 'done'])
  })

  it('組字內容跳過空白與換行，對齊下一個要打的字', () => {
    const input = renderRunner('你 好\n嗎')
    fireEvent.compositionStart(input)
    fireEvent.input(input, { target: { value: '你好嗎' } })
    expect([typed(0), typed(2), typed(4)]).toEqual(['你', '好', '嗎'])
  })

  it('組字內容比剩下的文章長時，多出來的接在文末，不會看不到', () => {
    const input = renderRunner('好')
    fireEvent.compositionStart(input)
    fireEvent.input(input, { target: { value: 'ㄏㄠˇ' } })
    expect([0, 1, 2].map(typed)).toEqual(['ㄏ', 'ㄠ', 'ˇ'])
  })

  it('游標跟著輸入法移動', () => {
    const input = renderRunner('天氣好')
    const caretAt = () => screen.getByTestId('ime-caret').parentElement?.dataset.testid
    expect(caretAt()).toBe('typed-0')

    fireEvent.compositionStart(input)
    fireEvent.input(input, { target: { value: '天氣' } })
    expect(caretAt()).toBe('typed-2')

    input.setSelectionRange(1, 1)
    fireEvent.select(input)
    expect(caretAt()).toBe('typed-1')
  })

  it('組字送出後馬上開始下一段組字，新的內容不會被清掉', async () => {
    const input = renderRunner('你好嗎')
    compose(input, [], '你')
    fireEvent.compositionStart(input)
    fireEvent.input(input, { target: { value: '好' } })
    await waitFor(() => expect(isCurrent(1)).toBe(true))
    expect([0, 1, 2].map(typed)).toEqual(['你', '好', ''])
  })

  it('打錯標紅並顯示實際打的字，仍前進到下一字', async () => {
    const input = renderRunner('天氣好')
    compose(input, [], '天器')
    await waitFor(() => expect(isCurrent(2)).toBe(true))
    expect(status(1)).toBe('wrong')
    expect(screen.getByTestId('cell-1')).toHaveTextContent('氣器')
    expect(screen.getByText('錯誤 1 字')).toBeInTheDocument()
  })

  it('倒退鍵回上一字重打；組字中的倒退鍵交給輸入法', async () => {
    const input = renderRunner('天氣好')
    compose(input, [], '天器')
    await waitFor(() => expect(isCurrent(2)).toBe(true))

    fireEvent.compositionStart(input)
    fireEvent.input(input, { target: { value: 'ㄏ' } })
    fireEvent.keyDown(input, { key: 'Backspace' })
    expect(isCurrent(2)).toBe(true)
    fireEvent.input(input, { target: { value: '' } })
    fireEvent.compositionEnd(input, { data: '' })

    fireEvent.keyDown(input, { key: 'Backspace' })
    expect(isCurrent(1)).toBe(true)
    expect(status(1)).toBe('pending')
    compose(input, [], '氣')
    await waitFor(() => expect(status(1)).toBe('done'))
    expect(screen.getByText('錯誤 1 字')).toBeInTheDocument()
  })

  it('不接受貼上', async () => {
    const user = userEvent.setup()
    renderRunner('你好')
    await user.paste('你好')
    await settle()
    expect(isCurrent(0)).toBe(true)
  })

  it('最後一字打錯也會結算，錯誤計入正確率，但不寫入弱點字', async () => {
    const input = renderRunner('天氣，好')
    fireEvent.keyDown(input, { key: 'a' }) // 起算時間
    compose(input, [], '天氣，號')
    expect(await screen.findByText('完成練習')).toBeInTheDocument()
    expect(screen.getByText('75%')).toBeInTheDocument()
    expect(screen.getByText('錯字一覽')).toBeInTheDocument()

    const sessions = loadSessions()
    expect(sessions).toHaveLength(1)
    expect(sessions[0]).toMatchObject({ type: 'article', accuracy: 0.75, questionCount: 4 })
    expect(loadAllCharStats()).toEqual({})
  })
})

describe('文章練習頁：切換輸入方式', () => {
  function renderPage() {
    return render(
      <MemoryRouter initialEntries={['/practice/article']}>
        <App />
      </MemoryRouter>,
    )
  }

  async function startPasted(user: ReturnType<typeof userEvent.setup>, text: string) {
    await user.click(screen.getByPlaceholderText(/把要練的文字貼上來/))
    await user.paste(text)
    await user.click(screen.getByRole('button', { name: /開始練習/ }))
  }

  it('預設為網站轉碼', async () => {
    const user = userEvent.setup()
    renderPage()
    expect(screen.getByRole('radio', { name: /網站轉碼/ })).toBeChecked()
    await startPasted(user, '我們今天去公園散步聊天')
    expect(screen.getByLabelText('字根輸入')).toHaveFocus()
  })

  it('切換後記住選擇，並以自己的輸入法開始練習', async () => {
    const user = userEvent.setup()
    const { unmount } = renderPage()
    await user.click(screen.getByRole('radio', { name: /自己的輸入法/ }))
    expect(loadSettings().articleInputMode).toBe('ime')
    unmount()

    renderPage()
    expect(screen.getByRole('radio', { name: /自己的輸入法/ })).toBeChecked()
    await startPasted(user, '我們今天去公園散步聊天')
    expect(screen.getByLabelText('文章輸入')).toHaveFocus()
  })

  it('問號是要輸入的標點，不會被字根表快捷鍵攔截', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('radio', { name: /自己的輸入法/ }))
    await startPasted(user, '?我們今天去公園散步聊天')
    await user.keyboard('?')
    await waitFor(() => expect(status(0)).toBe('done'))
  })
})
