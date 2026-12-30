// 大尺度的事項標籤，存在 docs/TOPICS.json，跟著 Git 在兩台之間同步。
import type { Topic } from '../types'

export const TOPICS_FILE = 'docs/TOPICS.json'
const MAX_NAME = 30

export function parseTopics(raw: string): Topic[] {
  try {
    const list = JSON.parse(raw)?.topics
    if (!Array.isArray(list)) return []
    return list.flatMap((t): Topic[] =>
      typeof t?.id === 'string' && typeof t.name === 'string' && (t.status === 'active' || t.status === 'done')
        ? [{
            id: t.id,
            name: t.name,
            status: t.status,
            machine: typeof t.machine === 'string' ? t.machine : '',
            at: Date.parse(t.status === 'done' ? t.doneAt : t.startedAt) || 0,
          }]
        : [],
    )
  } catch {
    return []
  }
}

export const activeTopics = (topics: Topic[]) => topics.filter(t => t.status === 'active')
export const doneTopics = (topics: Topic[]) =>
  topics.filter(t => t.status === 'done').sort((a, b) => b.at - a.at).slice(0, 5)

export const cleanName = (name: string) => [...name.replace(/\s+/g, ' ').trim()].slice(0, MAX_NAME).join('')

/** 只改這個事項的名稱，並標記為使用者命名；其他內容原樣保留。找不到時回傳 null。 */
export function renameTopic(raw: string, id: string, name: string): string | null {
  const clean = cleanName(name)
  const data = JSON.parse(raw)
  const topic = data.topics?.find((t: { id?: unknown }) => t?.id === id)
  if (clean === '' || !topic) return null
  topic.name = clean
  topic.isRenamed = true
  return `${JSON.stringify(data, null, 2)}\n`
}
