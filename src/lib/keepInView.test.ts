import { afterEach, describe, expect, it } from 'vitest'
import { keepInView } from './keepInView'

const root = document.documentElement

/** 做一個位於視窗內指定位置的元素（jsdom 視窗高 768） */
function elementAt(top: number, bottom: number) {
  const el = document.createElement('div')
  el.getBoundingClientRect = () => ({ top, bottom }) as DOMRect
  return el
}

afterEach(() => {
  root.scrollTop = 0
})

describe('keepInView', () => {
  it('在舒適範圍內不捲動', () => {
    root.scrollTop = 500
    keepInView(elementAt(300, 372), { top: 80, bottom: 160 })
    expect(root.scrollTop).toBe(500)
  })

  it('還露在視窗內但太靠近底部時，往下捲到留出邊距', () => {
    root.scrollTop = 500
    keepInView(elementAt(690, 762), { top: 80, bottom: 160 })
    expect(root.scrollTop).toBe(500 + 762 + 160 - 768)
  })

  it('太靠近頂部時往上捲', () => {
    root.scrollTop = 500
    keepInView(elementAt(30, 102), { top: 80, bottom: 160 })
    expect(root.scrollTop).toBe(450)
  })
})
