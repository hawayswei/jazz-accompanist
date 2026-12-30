import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Machine, Report, Snapshot, Topic } from '../types'
import {
  NAMES, ago, findProject, judge, judgeOther, nextSteps, overall, pull, pullBlocker,
  readLocal, recentCommits, refreshBehind, syncOnline, whichMachine,
} from './sync'
import type { Level, Run } from './sync'
import { LAMP, lampSvg, titleArt } from './art'
import type { Title } from './titles'
import { TOPICS_FILE, activeTopics, doneTopics, parseTopics, renameTopic } from './topics'

const PANE = 'sync-panel'
const TITLE = 'jazz-accompanist狀態面板'
const LOCAL_MS = 30_000
const ONLINE_MS = 3 * 60_000

const snapshot = atom({ plugin: 'sync-panel', key: 'snapshot' } as const, null, { shape: 'snapshot-3' })
const editing = atom({ plugin: 'sync-panel', key: 'editing' } as const, '')
// 使用者手動關閉過；重新載入後仍記得，不再自動彈出。
const isDismissed = atom({ plugin: 'sync-panel', key: 'isDismissed' } as const, false)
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
  const topics = parseTopics(await $.fs.read(`${root}/${TOPICS_FILE}`).catch(() => ''))
  const problem = online.problem
  await update($, snapshot, (): Snapshot => ({
    me, branch, local, other, commits, next: nextSteps(status), topics, onlineAt, problem, now,
  }))
  if (!hasOpened && !(await read($, isDismissed))) {
    hasOpened = true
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

// 對已開啟的面板再次 open 只會更新標題，不會移到前面，所以先關閉再開啟。
async function showPane($: EngineInterface) {
  await update($, isDismissed, () => false)
  if ((await $.ui.panes()).some(pane => pane.id === PANE)) await $.ui.close({ id: PANE })
  const opened = await $.ui.open({ id: PANE, title: TITLE, focus: true })
  if (!opened.isPlaced) $.ui.toast(`無法顯示側欄：${opened.reason}`)
}

async function hidePane($: EngineInterface) {
  await update($, isDismissed, () => true)
  await $.ui.close({ id: PANE })
}

// 名稱寫回 docs/TOPICS.json；寫入前重新讀檔，避免蓋掉剛發生的修改。
async function saveName($: EngineInterface, id: string, name: string) {
  let result = '改名失敗，請稍後再試'
  try {
    await inTurn(async () => {
      const { root } = await locate($)
      if (root === null) return
      const path = `${root}/${TOPICS_FILE}`
      const next = renameTopic(await $.fs.read(path), id, name)
      if (next === null) {
        result = '名稱沒有變更'
        return
      }
      await $.fs.write(path, next)
      result = ''
    })
    await refresh($)
  } catch {
    // result 保留失敗訊息。
  }
  await update($, editing, () => '')
  await update($, note, () => result)
}

// 介面沒有雙擊事件，所以 0.6 秒內對同一事項連按兩次就視為雙擊。
let lastPress = { id: '', at: 0 }
async function pressName($: EngineInterface, id: string) {
  const at = await $.clock.now()
  const isDouble = lastPress.id === id && at - lastPress.at <= 600
  lastPress = isDouble ? { id: '', at: 0 } : { id, at }
  if (isDouble) await update($, editing, () => id)
}

let warning = ''
let hasOpened = false // 每次載入只自動打開一次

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
    await showPane($)
    // 有些遠端畫面不支援面板，所以同時用文字回覆。
    return { text: overall(s).text }
  })

  on('ui.close', async ($, e, next) => {
    if (e.id === PANE && e.origin.kind === 'person') await update($, isDismissed, () => true)
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId !== undefined) return next(e) // 只看主對話，不看子代理。
    void refresh($).catch(() => {})
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const s = await read($, snapshot)
    if (s === null || e.props.hasSurvey) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const all = overall(s)
    return (
      <Box flexWrap="wrap" gap="sm" alignItems="center">
        <Button key="show" label="開啟側欄" onPress={() => showPane($)} />
        <Button key="hide" label="隱藏" dimColor onPress={() => hidePane($)} />
        <Text color={COLORS[all.level]} wrap="truncate-end">● {all.text}</Text>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Input, Text } = $.ui.resolve(e)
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

    // 桌面版用 SVG 顯示不同字體與閃爍燈號；其他畫面改用一般文字。
    const editingId = await read($, editing)
    const active = activeTopics(s.topics)
    const done = doneTopics(s.topics)
    const latest = s.commits[0]
    const Svg = e.surface === 'desktop' ? $.ui.resolve(e).Svg : null
    const heading = (title: Title, isMain = false) => Svg
      ? <Svg {...titleArt(title, isMain)} alt={title} />
      : <Text size={isMain ? 'title' : 'heading'} weight="bold" color="claude">{title}</Text>
    const topicRow = (topic: Topic) => {
      const isActive = topic.status === 'active'
      const label = isActive ? '進行中' : '已完成'
      return (
        <Box key={`topic-${topic.id}`} flexDirection="column">
          {editingId === topic.id ? (
            <Box gap="sm" alignItems="center">
              <Input
                key={`name-${topic.id}`} label="名稱" value={topic.name} submitLabel="儲存" autoFocus
                onSubmit={value => { void saveName($, topic.id, value) }}
              />
              <Button key={`cancel-${topic.id}`} label="取消" dimColor onPress={() => update($, editing, () => '')} />
            </Box>
          ) : (
            <Box gap="sm" alignItems="center">
              {Svg
                ? <Svg source={lampSvg(isActive)} alt={label} width={LAMP} height={LAMP} isInteractive={isActive} />
                : <Text color={isActive ? 'warning' : 'inactive'}>●</Text>}
              <Button key={`topic-name-${topic.id}`} label={topic.name} plain onPress={() => pressName($, topic.id)} />
              <Button key={`rename-${topic.id}`} label="改名" dimColor onPress={() => update($, editing, () => topic.id)} />
            </Box>
          )}
          <Text dimColor size="footnote">
            {label}｜{topic.machine}｜{ago(topic.at, s.now)}{isActive ? '開始' : '完成'}
          </Text>
        </Box>
      )
    }

    return (
      <Box flexDirection="column" gap="lg">
        {heading(TITLE, true)}
        <Box flexDirection="column" gap="sm">
          {heading('兩台電腦')}
          <Text>此對話與面板在 <Text weight="bold">{NAMES[s.me]}</Text> 上執行</Text>
          {cards.map(card => (
            <Box key={card.machine} flexDirection="column" borderStyle="round" borderColor={COLORS[card.verdict.level]} paddingX={1}>
              <Box justifyContent="space-between" gap="sm">
                <Text weight="bold">{NAMES[card.machine]}{card.isMe ? '（這台）' : ''}</Text>
                {card.report !== null && (
                  <Text dimColor size="footnote">{ago(card.report.at, s.now)}{card.isMe ? '檢查' : '回報'}</Text>
                )}
              </Box>
              <Text color={COLORS[card.verdict.level]}>● {card.verdict.text}</Text>
              {card.report !== null && (
                <Text dimColor size="footnote">
                  <Text mono>{card.report.head.slice(0, 7)}</Text>｜未 commit {card.report.dirty}｜未 push {card.report.ahead}{card.isMe ? `｜分支 ${s.branch}` : ''}
                </Text>
              )}
            </Box>
          ))}
          <Box gap="sm" alignItems="center">
            <Button key="refresh" label="重新整理" onPress={onRefresh} />
            {blocker === null && <Button key="pull" label="Pull" variant="primary" onPress={onPull} />}
            <Text dimColor size="footnote">
              GitHub：{s.onlineAt === null ? '尚未連線' : `${ago(s.onlineAt, s.now)}更新`}
            </Text>
          </Box>
          {s.local.behind > 0 && blocker !== null && <Text color="error">無法 Pull：{blocker}</Text>}
          {message !== '' && <Text>{message}</Text>}
          {s.problem !== '' && <Text color="warning">{s.problem}</Text>}
        </Box>

        <Box flexDirection="column" gap="xs">
          {heading('正在進行')}
          {active.length === 0 && <Text dimColor>目前沒有進行中的事項</Text>}
          {active.map(topicRow)}
        </Box>

        <Box flexDirection="column" gap="xs">
          {heading('最近紀錄')}
          {done.length === 0 && <Text dimColor>還沒有完成的事項</Text>}
          {done.map(topicRow)}
          {latest !== undefined && (
            <Text dimColor size="footnote">最新 commit <Text mono>{latest.id}</Text>｜{latest.from}｜{ago(latest.at, s.now)}</Text>
          )}
        </Box>

        <Box flexDirection="column" gap="xs">
          {heading('下一步')}
          {s.next.length === 0 && <Text dimColor>沒有列出下一步</Text>}
          {s.next.map((step, i) => <Text key={`next-${i}`}>• {step}</Text>)}
        </Box>
      </Box>
    )
  })
}
