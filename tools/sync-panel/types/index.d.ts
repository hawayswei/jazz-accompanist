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
  /** STATUS.md「目前階段」的兩句短語；沒寫時為空字串。 */
  stage: { now: string; then: string }
  /** 最後一次成功連上 GitHub 的時間；null 表示還沒成功過。 */
  onlineAt: number | null
  /** 最近一次連線或回報的錯誤；空字串表示正常。 */
  problem: string
  now: number
}

declare module 'claude-code' {
  interface PluginState {
    'sync-panel': {
      snapshot: Shaped<Snapshot | null>
      isOpened: boolean
      note: string
    }
  }
}
