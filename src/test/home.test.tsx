import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Home from '@/pages/Home'
import About from '@/pages/About'
import { CHANGELOG } from '@/data/changelog'

function renderHome() {
  return render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>,
  )
}

describe('CHANGELOG 資料', () => {
  it('日期格式為 YYYY-MM-DD，由新到舊且不重複', () => {
    const dates = CHANGELOG.map(e => e.date)
    dates.forEach(d => expect(d).toMatch(/^\d{4}-\d{2}-\d{2}$/))
    expect(dates).toEqual([...new Set(dates)].sort().reverse())
  })

  it('每個日期至少有一項變更', () => {
    CHANGELOG.forEach(e => expect(e.changes.length).toBeGreaterThan(0))
  })
})

describe('首頁', () => {
  it('更新紀錄只列出最近五個日期', () => {
    renderHome()
    const section = screen.getByRole('region', { name: '更新紀錄' })
    const shown = [...section.querySelectorAll('time')].map(t => t.dateTime)
    expect(shown).toEqual(CHANGELOG.slice(0, 5).map(e => e.date))
    expect(within(section).getByText(CHANGELOG[0].changes[0])).toBeInTheDocument()
  })

  it('標頭使用新的介紹文字，不再出現英文字樣', () => {
    const { container } = renderHome()
    expect(container).not.toHaveTextContent('DA XIN CANGJIE')
    expect(container).toHaveTextContent(
      '以教育部常用字與日常文章提供練習大新倉頡的環境。 按下 ? 隨時呼叫字根表速查。',
    )
  })
})

describe('關於本站', () => {
  it('不再顯示網站簡介段落', () => {
    const { container } = render(<About />)
    expect(container).not.toHaveTextContent('不會上傳到任何伺服器')
  })
})
