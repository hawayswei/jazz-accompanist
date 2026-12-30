// 桌面版用的 SVG：霞鶩文楷標題與閃爍燈號。顏色在深色與淺色背景都可辨識。
import { TITLES } from './titles'
import type { Title } from './titles'

const ACCENT = '#D97757'
const BAR = 12

export const LAMP = 14

/** 標題圖形；主標題較大，區塊標題左側有色條。 */
export function titleArt(title: Title, isMain = false) {
  const size = isMain ? 25 : 20
  const left = isMain ? 0 : BAR
  const { width: units, path } = TITLES[title]
  const width = Math.ceil(left + (units * size) / 1000) + 2
  const height = Math.round(size * 1.5)
  const bar = isMain ? '' : `<rect x="0" y="5" width="4" height="${height - 10}" rx="2" fill="${ACCENT}"/>`
  const source = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${bar}` +
    `<path transform="translate(${left} ${Math.round(size * 1.1)}) scale(${size / 1000})" fill="${ACCENT}" d="${path}"/></svg>`
  return { source, width, height }
}

/** 進行中是橘黃色慢閃（1.6 秒一次）；已完成是不閃的灰色。 */
export function lampSvg(isActive: boolean): string {
  const blink = isActive
    ? '<animate attributeName="opacity" values="1;0.2;1" dur="1.6s" repeatCount="indefinite"/>'
    : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${LAMP}" height="${LAMP}" viewBox="0 0 14 14">` +
    `<circle cx="7" cy="7" r="5" fill="${isActive ? '#E8912D' : '#8A8A8A'}">${blink}</circle></svg>`
}
