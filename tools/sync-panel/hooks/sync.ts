// Git 查詢與狀態判斷。不依賴 Claude 介面，方便用真的 Git repo 測試。
import type { Commit, Machine, Report, Snapshot } from '../types'

export type RunResult = { exitCode: number; stdout: string; stderr: string }
export type Run = (
  argv: string[],
  options: { cwd: string; stdin?: string; timeoutMs: number },
) => Promise<RunResult>

export type Level = 'ok' | 'stale' | 'warn' | 'bad'
export type Verdict = { level: Level; text: string }

export const NAMES: Record<Machine, string> = { win: 'Windows', mac: 'Mac' }
export const STALE_MS = 10 * 60_000
const HEARTBEAT_MS = 5 * 60_000
const CHANGE_GAP_MS = 60_000
const REPO = /[/:]hawayswei\/jazz-accompanist(\.git)?\/?$/i
const SEP = '\x1f'

const otherOf = (me: Machine): Machine => (me === 'win' ? 'mac' : 'win')
const refOf = (machine: Machine) => `refs/sync/${machine}`

async function git(run: Run, cwd: string, args: string[], stdin?: string) {
  return run(['git', '--no-optional-locks', ...args], {
    cwd,
    timeoutMs: 25_000,
    ...(stdin === undefined ? {} : { stdin }),
  })
}

async function text(run: Run, cwd: string, args: string[]) {
  const ran = await git(run, cwd, args)
  return ran.exitCode === 0 ? ran.stdout.trim() : null
}

/** 目前資料夾屬於這個專案時回傳根目錄；用遠端網址判斷，與資料夾名稱無關。 */
export async function findProject(run: Run, cwd: string): Promise<string | null> {
  const url = await text(run, cwd, ['config', '--get', 'remote.origin.url'])
  if (url === null || !REPO.test(url)) return null
  return text(run, cwd, ['rev-parse', '--show-toplevel'])
}

export async function whichMachine(run: Run, root: string): Promise<Machine> {
  const version = await text(run, root, ['version'])
  return version?.includes('windows') ? 'win' : 'mac'
}

export async function readLocal(run: Run, root: string, me: Machine, now: number) {
  const status = await text(run, root, ['status', '--porcelain=v2', '--branch'])
  if (status === null) throw new Error('無法讀取 Git 狀態')
  const lines = status.split('\n').filter(line => line !== '')
  const field = (name: string) =>
    lines.find(line => line.startsWith(`# branch.${name} `))?.slice(name.length + 10) ?? ''

  let [ahead, behind] = [0, 0]
  const counts = /^\+(\d+) -(\d+)$/.exec(field('ab'))
  if (counts) {
    ahead = Number(counts[1])
    behind = Number(counts[2])
  } else {
    // 還沒有對應的遠端分支：只計算 main 上沒有的 commit。
    ahead = Number((await text(run, root, ['rev-list', '--count', 'origin/main..HEAD'])) ?? 0)
  }
  const local: Report = {
    v: 1,
    machine: me,
    at: now,
    head: field('oid').slice(0, 12),
    dirty: lines.filter(line => !line.startsWith('#')).length,
    ahead,
    behind,
  }
  return { local, branch: field('head') }
}

export function parseReport(raw: string, machine: Machine): Report | null {
  try {
    const r = JSON.parse(raw)
    const isCount = (n: unknown) => Number.isInteger(n) && (n as number) >= 0
    const isValid =
      r?.v === 1 &&
      r.machine === machine &&
      isCount(r.at) &&
      [r.dirty, r.ahead, r.behind].every(isCount) &&
      typeof r.head === 'string' &&
      /^[0-9a-f]{7,40}$/.test(r.head)
    if (!isValid) return null
    const { at, head, dirty, ahead, behind } = r
    return { v: 1, machine, at, head, dirty, ahead, behind }
  } catch {
    return null
  }
}

async function readReport(run: Run, root: string, machine: Machine, oid: string) {
  let raw = await text(run, root, ['show', '-s', '--format=%B', oid])
  if (raw === null) {
    await git(run, root, [
      '-c', 'gc.auto=0', '-c', 'maintenance.auto=false',
      'fetch', '--quiet', '--no-tags', '--no-write-fetch-head', 'origin', refOf(machine),
    ])
    raw = await text(run, root, ['show', '-s', '--format=%B', oid])
  }
  return raw === null ? null : parseReport(raw, machine)
}

/** 另一台回報後 GitHub 可能又有新 commit，所以重新計算它落後多少。 */
export async function refreshBehind(run: Run, root: string, report: Report): Promise<Report> {
  if (report.ahead > 0) return report
  const isOnMain = await git(run, root, ['merge-base', '--is-ancestor', report.head, 'origin/main'])
  if (isOnMain.exitCode !== 0) return report
  const count = await text(run, root, ['rev-list', '--count', `${report.head}..origin/main`])
  return count === null ? report : { ...report, behind: Number(count) }
}

const isSame = (a: Report, b: Report) =>
  a.head === b.head && a.dirty === b.dirty && a.ahead === b.ahead && a.behind === b.behind

/** 是否該回報：狀態改變（至少間隔 1 分鐘），或距離上次已滿 5 分鐘。 */
export function shouldPublish(local: Report, published: Report | null): boolean {
  if (published === null) return true
  const age = local.at - published.at
  if (age < 0) return true
  return isSame(local, published) ? age >= HEARTBEAT_MS : age >= CHANGE_GAP_MS
}

async function publish(run: Run, root: string, local: Report) {
  // GitHub 只接受指向 commit 的位置，所以把狀態寫在一個沒有檔案、沒有父節點的 commit 訊息裡。
  const tree = await git(run, root, ['hash-object', '-t', 'tree', '-w', '--stdin'], '')
  if (tree.exitCode !== 0) return false
  const made = await git(
    run, root,
    ['-c', 'user.name=sync-panel', '-c', 'user.email=sync-panel@example.invalid', 'commit-tree', tree.stdout.trim()],
    JSON.stringify(local),
  )
  if (made.exitCode !== 0) return false
  // 只覆蓋這台自己的狀態位置，不會碰到任何分支。
  const ref = `+${made.stdout.trim()}:${refOf(local.machine)}`
  return (await git(run, root, ['push', '--quiet', 'origin', ref])).exitCode === 0
}

export type Online = { other: Report | null; mine: Report | null; problem: string; isOnline: boolean }

/** 連線到 GitHub：更新 main、讀另一台的回報、需要時上傳這台的狀態。 */
export async function syncOnline(run: Run, root: string, me: Machine, now: number): Promise<Online> {
  const listed = await git(run, root, ['ls-remote', 'origin', 'refs/heads/*', 'refs/sync/*'])
  if (listed.exitCode !== 0) {
    return { other: null, mine: null, problem: '無法連線到 GitHub', isOnline: false }
  }
  const refs = new Map(
    listed.stdout.trim().split('\n').map(line => {
      const [oid = '', name = ''] = line.split('\t')
      return [name.trim(), oid] as const
    }),
  )
  let problem = ''
  const fetched = await git(run, root, ['fetch', '--quiet', 'origin'])
  if (fetched.exitCode !== 0) problem = '無法取得 GitHub 更新'

  const reportOf = async (machine: Machine) => {
    const oid = refs.get(refOf(machine))
    return oid === undefined ? null : readReport(run, root, machine, oid)
  }
  const other = await reportOf(otherOf(me))
  let mine = await reportOf(me)
  const { local } = await readLocal(run, root, me, now)
  if (problem === '' && shouldPublish(local, mine)) {
    if (await publish(run, root, local)) mine = local
    else problem = '這台的狀態回報失敗，請確認已登入 GitHub'
  }
  return { other, mine, problem, isOnline: problem !== '無法取得 GitHub 更新' }
}

const MADE_HERE = /^(commit|cherry-pick|revert)\b|\((pick|reword|squash|fixup|continue)\)/

/** 最近 3 個 commit。來源由這台的 reflog 判斷，clone 之前的紀錄無法得知。 */
export async function recentCommits(run: Run, root: string, me: Machine): Promise<Commit[]> {
  const log = await text(run, root, ['log', '-3', `--format=%H${SEP}%s${SEP}%ct${SEP}%ce`, 'origin/main'])
  if (!log) return []
  const reflog = await text(run, root, [
    'log', '-g', '--all', '-n', '500', '--date=unix', `--format=%H${SEP}%gs${SEP}%gd`,
  ])
  const here = new Set<string>()
  let since = Infinity
  for (const line of reflog?.split('\n') ?? []) {
    const [id = '', what = '', when = ''] = line.split(SEP)
    if (MADE_HERE.test(what)) here.add(id)
    const at = Number(/@\{(\d+)\}/.exec(when)?.[1] ?? NaN)
    if (at < since) since = at
  }
  return log.split('\n').map(line => {
    const [id = '', subject = '', ct = '0', email = ''] = line.split(SEP)
    const from = here.has(id)
      ? NAMES[me]
      : email === 'noreply@github.com'
        ? 'GitHub'
        : Number(ct) > since
          ? NAMES[otherOf(me)]
          : '未知'
    return { id: id.slice(0, 7), subject, at: Number(ct) * 1000, from }
  })
}

function bullets(markdown: string, title: string): string[] {
  const lines = markdown.split(/\r?\n/)
  const start = lines.findIndex(line => line.startsWith('## ') && line.slice(3).trim() === title)
  if (start < 0) return []
  const rest = lines.slice(start + 1)
  const end = rest.findIndex(line => /^##?\s/.test(line))
  return (end < 0 ? rest : rest.slice(0, end))
    .filter(line => /^[-*]\s+/.test(line))
    .map(line => line.replace(/^[-*]\s+/, '').replace(/[`*]/g, ''))
}

export const nextSteps = (markdown: string) => bullets(markdown, '下一步')

export function stageOf(markdown: string) {
  const lines = bullets(markdown, '目前階段')
  const pick = (label: string) =>
    lines.find(line => line.startsWith(`${label}：`))?.slice(label.length + 1).trim() ?? ''
  return { now: pick('現在'), then: pick('接著') }
}

export function ago(at: number, now: number): string {
  const minutes = Math.floor(Math.max(0, now - at) / 60_000)
  if (minutes < 1) return '剛剛'
  if (minutes < 60) return `${minutes} 分鐘前`
  if (minutes < 1440) return `${Math.floor(minutes / 60)} 小時前`
  return `${Math.floor(minutes / 1440)} 天前`
}

/** 單一電腦的狀態，不考慮回報是否過時。 */
export function judge(r: Report): Verdict {
  if (r.ahead > 0 && r.behind > 0) return { level: 'bad', text: `已分岔：${r.ahead} 個未 push、${r.behind} 個未 pull` }
  if (r.behind > 0 && r.dirty > 0) return { level: 'bad', text: `需要 pull，但有 ${r.dirty} 個檔案未 commit` }
  if (r.behind > 0) return { level: 'warn', text: `需要 pull（落後 ${r.behind} 個 commit）` }
  const pending = [
    r.dirty > 0 ? `${r.dirty} 個檔案未 commit` : '',
    r.ahead > 0 ? `${r.ahead} 個 commit 未 push` : '',
  ].filter(part => part !== '')
  if (pending.length > 0) return { level: 'warn', text: pending.join('、') }
  return { level: 'ok', text: '已同步' }
}

/** 另一台：回報過時但當時有未上傳內容，仍保留提醒。 */
export function judgeOther(r: Report | null, now: number): Verdict {
  if (r === null) return { level: 'stale', text: '尚未回報' }
  const verdict = judge(r)
  const isStale = now - r.at > STALE_MS
  return isStale && verdict.level === 'ok'
    ? { level: 'stale', text: '最後回報時已同步' }
    : isStale
      ? { ...verdict, text: `最後回報：${verdict.text}` }
      : verdict
}

const RANK: Record<Level, number> = { ok: 0, stale: 1, warn: 2, bad: 3 }

export function overall(s: Snapshot): Verdict {
  const mine = judge(s.local)
  const theirs = judgeOther(s.other, s.now)
  const other = NAMES[otherOf(s.me)]
  const isOffline = s.onlineAt === null || s.now - s.onlineAt > STALE_MS
  let level = RANK[mine.level] >= RANK[theirs.level] ? mine.level : theirs.level
  if (level === 'ok' && (isOffline || s.problem !== '')) level = 'stale'
  const seen = s.other === null ? '' : `（${ago(s.other.at, s.now)}）`
  const text = `此對話在 ${NAMES[s.me]}｜${NAMES[s.me]}：${mine.text}｜${other}：${theirs.text}${seen}`
  return { level, text: s.problem === '' ? text : `${text}｜${s.problem}` }
}

/** 不能安全 pull 的原因；null 表示可以。 */
export function pullBlocker(local: Report): string | null {
  if (local.behind === 0) return '沒有需要 pull 的更新'
  if (local.ahead > 0) return '兩邊已分岔，請在對話中請 Claude 協助合併'
  if (local.dirty > 0) return '有檔案未 commit，請先處理再 pull'
  return null
}

export async function pull(run: Run, root: string, me: Machine, now: number): Promise<string> {
  const fetched = await git(run, root, ['fetch', '--quiet', 'origin'])
  if (fetched.exitCode !== 0) return 'Pull 失敗：無法連線到 GitHub'
  const { local } = await readLocal(run, root, me, now)
  const blocker = pullBlocker(local)
  if (blocker !== null) return `沒有執行 Pull：${blocker}`
  const merged = await git(run, root, ['merge', '--ff-only', '--quiet', '@{upstream}'])
  return merged.exitCode === 0
    ? `Pull 完成，更新了 ${local.behind} 個 commit`
    : 'Pull 失敗：無法安全快轉，檔案沒有變更'
}
