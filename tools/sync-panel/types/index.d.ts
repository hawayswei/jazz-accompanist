export type Machine = 'win' | 'mac'

/** 上傳到 GitHub 的全部內容：不含檔名、路徑、分支名稱或信箱。 */
export type Report = {
  v: 1
  machine: Machine
  at: number
  head: string
  dirty: number
  ahead: number
  behind: number
}

export type Commit = { id: string; subject: string; at: number; from: string }

export type Snapshot = {
  me: Machine
  branch: string
  local: Report
  other: Report | null
  commits: Commit[]
  next: string[]
  topics: Topic[]
  /** 最後一次成功連上 GitHub 的時間；null 表示還沒成功過。 */
  onlineAt: number | null
  /** 最近一次連線或回報的錯誤；空字串表示正常。 */
  problem: string
  now: number
}

/** 大尺度的事項；at 是開始或完成的時間。 */
export type Topic = { id: string; name: string; status: 'active' | 'done'; machine: string; at: number }

declare module 'claude-code' {
  interface PluginState {
    'sync-panel': {
      snapshot: Shaped<Snapshot | null>
      /** 正在改名的事項 id；空字串表示沒有。 */
      editing: string
      isDismissed: boolean
      note: string
    }
  }
}
