import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Machine, Report, Snapshot } from '../types'
import {
  NAMES, ago, findProject, judge, judgeOther, nextSteps, overall, pull, pullBlocker,
  readLocal, recentCommits, refreshBehind, stageOf, syncOnline, whichMachine,
} from './sync'
import type { Level, Run } from './sync'

const PANE = 'sync-panel'
const TITLE = '兩台電腦同步'
const LOCAL_MS = 30_000
const ONLINE_MS = 3 * 60_000

const snapshot = atom({ plugin: 'sync-panel', key: 'snapshot' } as const, null, { shape: 'snapshot-2' })
const isOpened = atom({ plugin: 'sync-panel', key: 'isOpened' } as const, false)
const note = atom({ plugin: 'sync-panel', key: 'note' } as const, '')

const COLORS: Record<Level, 'success' | 'inactive' | 'warning' | 'error'> = {
  ok: 'success', stale: 'inactive', warn: 'warning', bad: 'error',
}

let project: { cwd: string; root: string | null; me: Machine } | null = null
let online: { at: number; other: Report | null; mine: Report | null; problem: string } | null = null
let onlineAt: number | null = null
let queue: Promise<void> = Promise.resolve()

function runner($: EngineInterface): Run {
  return async (argv, options) => {
    try {
      return await $.process.run(argv, {
        ...options,
        // 背景執行時不跳出登入視窗；失敗會顯示在面板上。
        env: { GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' },
      })
    } catch (error) {
      return { exitCode: 1, stdout: '', stderr: String(error) }
    }
  }
}

async function locate($: EngineInterface) {
  const cwd = await $.session.cwd()
  if (project?.cwd !== cwd) {
    const root = await findProject(runner($), cwd)
    const me = root === null ? 'win' : await whichMachine(runner($), root)
    if (project?.root !== root) online = null
    project = { cwd, root, me }
  }
  return project
}

async function refreshNow($: EngineInterface, isForced: boolean) {
  const run = runner($)
  const { root, me } = await locate($)
  if (root === null) {
    await update($, snapshot, () => null)
    return
  }
  const now = await $.clock.now()
  if (isForced || online === null || now - online.at >= ONLINE_MS) {
    const got = await syncOnline(run, root, me, now)
    // 連不上時保留另一台上次的回報。
    online = got.isOnline
      ? { at: now, other: got.other, mine: got.mine, problem: got.problem }
      : { at: now, other: got.other ?? online?.other ?? null, mine: got.mine ?? online?.mine ?? null, problem: got.problem }
    if (got.isOnline) onlineAt = now
  }
  const { local, branch } = await readLocal(run, root, me, now)
  const other = online.other === null ? null : await refreshBehind(run, root, online.other)
  const commits = await recentCommits(run, root, me)
  const status = await $.fs.read(`${root}/docs/STATUS.md`).catch(() => '')
  const problem = online.problem
  await update($, snapshot, (): Snapshot => ({
    me, branch, local, other, commits, next: nextSteps(status), stage: stageOf(status), onlineAt, problem, now,
  }))
  if (!(await read($, isOpened))) {
    await update($, isOpened, () => true)
    void $.ui.open({ id: PANE, title: TITLE })
  }
}

// 一次只跑一個更新，避免定時更新和按鈕同時操作 Git。
function inTurn(work: () => Promise<void>) {
  const next = queue.then(work)
  queue = next.catch(() => {})
  return next
}
function refresh($: EngineInterface, isForced = false) {
  return inTurn(() => refreshNow($, isForced))
}

// 本機狀態一有變化就提早連線回報，最短間隔 1 分鐘。
async function tick($: EngineInterface) {
  await refresh($)
  const s = await read($, snapshot)
  const mine = online?.mine
  if (s === null || !online || !mine) return
  const isChanged = s.local.head !== mine.head || s.local.dirty !== mine.dirty ||
    s.local.ahead !== mine.ahead || s.local.behind !== mine.behind
  if (isChanged && s.now - online.at >= 60_000) await refresh($, true)
}

let warning = ''

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'sync', description: '打開兩台電腦的同步面板' })
    try {
      await refresh($)
      const s = await read($, snapshot)
      if (s !== null && s.local.behind > 0) {
        warning = `開啟此對話時，這台電腦（${NAMES[s.me]}）的 Git 狀態為「${judge(s.local).text}」。` +
          '修改專案檔案前，先執行 git fetch 與 git status 確認目前狀態；若仍落後或分岔，先提醒使用者處理，不要直接修改。'
      }
    } catch {
      // 面板會在下次定時更新時重試，不影響對話開啟。
    }
    $.clock.every(LOCAL_MS, () => { void tick($).catch(() => {}) })
    return next(e)
  })

  on('prompt.compose', async ($, e, next) => {
    const composed = await next(e)
    return warning === ''
      ? composed
      : { sections: [...composed.sections, { id: 'sync-panel:behind', text: warning, scope: 'session' as const }] }
  })

  on('command.run', { command: 'sync' }, async $ => {
    await refresh($, true)
    const s = await read($, snapshot)
    if (s === null) return { text: '這個資料夾不是 jazz-accompanist 專案。' }
    await $.ui.open({ id: PANE, title: TITLE })
    // 有些遠端畫面不支援面板，所以同時用文字回覆。
    return { text: overall(s).text }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const s = await read($, snapshot)
    if (s === null || e.props.hasSurvey) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const all = overall(s)
    return (
      <Box>
        <Text color={COLORS[all.level]} wrap="truncate-end">● {all.text}</Text>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const s = await read($, snapshot)
    if (s === null) return <Text dimColor>這個對話不在 jazz-accompanist 專案中。</Text>

    const message = await read($, note)
    const blocker = pullBlocker(s.local)
    const cards = (['win', 'mac'] as const).map(machine => {
      const isMe = machine === s.me
      const report = isMe ? s.local : s.other
      return {
        machine, isMe, report,
        verdict: isMe ? judge(s.local) : judgeOther(s.other, s.now),
      }
    })

    const onRefresh = async () => {
      await update($, note, () => '更新中…')
      try {
        await refresh($, true)
        await update($, note, () => '')
      } catch {
        await update($, note, () => '更新失敗，請稍後再試')
      }
    }
    const onPull = async () => {
      await update($, note, () => 'Pull 中…')
      let result = 'Pull 失敗，請稍後再試'
      try {
        await inTurn(async () => {
          const { root, me } = await locate($)
          if (root !== null) result = await pull(runner($), root, me, await $.clock.now())
        })
        await refresh($, true)
      } catch {
        // result 保留失敗訊息。
      }
      await update($, note, () => result)
    }

    return (
      <Box flexDirection="column" gap="md">
        {s.stage.now !== '' && (
          <Box flexDirection="column">
            <Text size="heading" weight="bold">現在：{s.stage.now}</Text>
            {s.stage.then !== '' && <Text dimColor>接著：{s.stage.then}</Text>}
          </Box>
        )}
        <Text>此對話與面板在 <Text weight="bold">{NAMES[s.me]}</Text> 上執行</Text>
        {cards.map(card => (
          <Box key={card.machine} flexDirection="column" borderStyle="round" paddingX={1}>
            <Text weight="semibold">{NAMES[card.machine]}{card.isMe ? '（這台）' : ''}</Text>
            <Text color={COLORS[card.verdict.level]}>● {card.verdict.text}</Text>
            {card.report !== null && (
              <Text dimColor size="footnote">
                commit {card.report.head.slice(0, 7)}｜未 commit {card.report.dirty}｜未 push {card.report.ahead}
              </Text>
            )}
            {card.report !== null && (
              <Text dimColor size="footnote">
                {card.isMe ? `分支 ${s.branch}｜檢查於${ago(s.local.at, s.now)}` : `最後回報：${ago(card.report.at, s.now)}`}
              </Text>
            )}
          </Box>
        ))}

        <Box flexDirection="column" gap="xs">
          <Box gap="sm">
            <Button key="refresh" label="重新整理" onPress={onRefresh} />
            {blocker === null && <Button key="pull" label="Pull" variant="primary" onPress={onPull} />}
          </Box>
          {s.local.behind > 0 && blocker !== null && <Text color="error">無法 Pull：{blocker}</Text>}
          {message !== '' && <Text>{message}</Text>}
          {s.problem !== '' && <Text color="warning">{s.problem}</Text>}
          <Text dimColor size="footnote">
            GitHub：{s.onlineAt === null ? '尚未連線' : `${ago(s.onlineAt, s.now)}更新`}
          </Text>
        </Box>

        <Box flexDirection="column">
          <Text weight="semibold">最近紀錄（main）</Text>
          {s.commits.map(commit => (
            <Box key={commit.id} flexDirection="column">
              <Text>{commit.subject}</Text>
              <Text dimColor size="footnote">{commit.id}｜{commit.from}｜{ago(commit.at, s.now)}</Text>
            </Box>
          ))}
        </Box>

        <Box flexDirection="column">
          <Text weight="semibold">下一步（STATUS.md）</Text>
          {s.next.length === 0 && <Text dimColor>沒有列出下一步</Text>}
          {s.next.map((step, i) => <Text key={`next-${i}`}>• {step}</Text>)}
        </Box>
      </Box>
    )
  })
}
