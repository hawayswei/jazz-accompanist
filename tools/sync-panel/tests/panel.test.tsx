import { expect, mock, test } from 'claude-code/testing'

const PANE = {
  plugin: 'sync-panel', component: 'Pane', requestId: 'sync-panel',
  props: {
    title: '兩台電腦同步', isFocused: false, bodyColumns: 40, placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 }, view: {},
  },
} as const

const NOW = 1_800_000_000_000
const HEAD = 'a'.repeat(40)
const mac = { v: 1, machine: 'mac', at: NOW - 180_000, head: HEAD.slice(0, 12), dirty: 2, ahead: 0, behind: 0 }

// 以固定輸出代替 Git；{ behind } 決定這台落後幾個 commit。
function answer(argv: readonly string[], url: string, behind: number, version: string) {
  const line = argv.join(' ')
  const ok = (stdout: string) => ({ exitCode: 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false })
  if (line.includes('remote.origin.url')) return ok(url)
  if (line.includes('--show-toplevel')) return ok('/repo')
  if (line.endsWith(' version')) return ok(version)
  if (line.includes('ls-remote')) return ok(`${HEAD}\trefs/heads/main\n${'b'.repeat(40)}\trefs/sync/mac\n${'c'.repeat(40)}\trefs/sync/win`)
  if (line.includes('show -s')) {
    const isMac = line.includes('b'.repeat(40))
    return ok(JSON.stringify(isMac ? mac : { ...mac, machine: 'win', at: NOW, dirty: 0, behind }))
  }
  if (line.includes('status --porcelain')) return ok(`# branch.oid ${HEAD}\n# branch.head main\n# branch.ab +0 -${behind}`)
  if (line.includes('rev-list')) return ok('0')
  if (line.includes(' log -3')) return ok(`${HEAD}\x1f測試 commit\x1f${NOW / 1000 - 60}\x1ft@example.invalid`)
  return ok('')
}

const URL = 'https://github.com/hawayswei/jazz-accompanist.git'

for (const [name, version] of [['Windows', 'git version 2.53.0.windows.3'], ['Mac', 'git version 2.50.1 (Apple Git-155)']] as const) {
  test(`面板標示在 ${name} 上執行，各種畫面都能顯示`, async ($, on) => {
    mock.clock(on, { now: NOW })
    on('command.register', () => ({ value: { command: 'sync' } }))
    on('ui.open', () => ({ value: { isPlaced: true } }))
    on('session.cwd', () => ({ value: '/repo' }))
    on('fs.read', () => ({ value: '## 下一步\n- 測試項目\n' }))
    on('process.run', (_, e) => ({ value: answer(e.argv, URL, 1, version) }))
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    await $.session.start({ cwd: '/repo', surface: 'desktop', isInteractive: true })

    for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
      const ui = await $.ui.mount({ ...PANE, surface })
      expect(await ui.find({ type: 'Text', text: new RegExp(`此對話與面板在.*${name}`) })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: /需要 pull/ })).toBeDefined()
      if (surface === 'desktop') {
        expect(await ui.find({ type: 'Svg' })).toBeDefined()
      } else {
        expect(await ui.find({ type: 'Text', text: /jazz-accompanist狀態面板/ })).toBeDefined()
      }
      expect(await ui.find({ type: 'Text', text: /測試項目/ })).toBeDefined()
      expect(await ui.find({ key: 'pull' })).toBeDefined()
      await ui.press({ key: 'refresh' })
      await ui.unmount()
    }
  })
}

const TOPICS = JSON.stringify({
  extra: '保留',
  topics: [
    { id: 'a', name: '面板設計', status: 'active', machine: 'Windows', startedAt: '2027-01-15T00:00:00Z', doneAt: null },
    { id: 'b', name: '環境建置', status: 'done', machine: 'Mac', startedAt: '2027-01-14T00:00:00Z', doneAt: '2027-01-14T05:00:00Z' },
  ],
})

test('事項可以雙擊改名，完成後仍保留名稱', async ($, on) => {
  let file = TOPICS
  const clock = mock.clock(on, { now: NOW })
  on('command.register', () => ({ value: { command: 'sync' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.cwd', () => ({ value: '/repo' }))
  on('fs.read', (_, e) => ({ value: e.path.endsWith('TOPICS.json') ? file : '' }))
  on('fs.write', (_, e) => { file = e.text; return { value: undefined } })
  on('process.run', (_, e) => ({ value: answer(e.argv, URL, 0, 'git version 2.53.0.windows.3') }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/repo', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ key: 'topic-name-a' }))?.text).toBe('面板設計')
  // 間隔太久的兩次點擊不算雙擊。
  await ui.press({ key: 'topic-name-a' })
  await clock.advance(1000)
  await ui.press({ key: 'topic-name-a' })
  expect(await ui.find({ key: 'name-a' })).toBeUndefined()
  await ui.press({ key: 'topic-name-a' })
  expect(await ui.find({ key: 'name-a' })).toBeDefined()
  await ui.input({ key: 'name-a', text: '  我的 面板  ' })
  expect((await ui.find({ key: 'topic-name-a' }))?.text).toBe('我的 面板')
  const saved = JSON.parse(file)
  expect(saved.topics[0].isRenamed).toBe(true)
  expect(saved.extra).toBe('保留')
  expect(saved.topics[1].name).toBe('環境建置')

  // 移到「最近紀錄」後名稱不變，也能繼續改名。
  saved.topics[0] = { ...saved.topics[0], status: 'done', doneAt: '2027-01-15T06:00:00Z' }
  file = JSON.stringify(saved)
  await ui.press({ key: 'refresh' })
  expect((await ui.find({ key: 'topic-name-a' }))?.text).toBe('我的 面板')
  expect(await ui.find({ type: 'Text', text: /目前沒有進行中的事項/ })).toBeDefined()
  await ui.press({ key: 'rename-a' })
  await ui.input({ key: 'name-a', text: '   ' })
  expect((await ui.find({ key: 'topic-name-a' }))?.text).toBe('我的 面板')
  await ui.unmount()
})

for (const [name, isDismissed, expected] of [['載入時自動打開面板', false, 1], ['手動關閉過就不再自動打開', true, 0]] as const) {
  test(name, async ($, on) => {
    let opened = 0
    mock.clock(on, { now: NOW })
    on('state.get', (_, e, next) => e.key === 'isDismissed' ? { value: { value: isDismissed, version: 1 } } : next(e))
    on('command.register', () => ({ value: { command: 'sync' } }))
    on('ui.open', () => { opened += 1; return { value: { isPlaced: true } } })
    on('session.cwd', () => ({ value: '/repo' }))
    on('fs.read', () => ({ value: '' }))
    on('process.run', (_, e) => ({ value: answer(e.argv, URL, 0, 'git version 2.53.0.windows.3') }))
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    await $.session.start({ cwd: '/repo', surface: 'desktop', isInteractive: true })
    expect(opened).toBe(expected)
  })
}

test('摘要列的按鈕能把側欄叫到前面，也能隱藏', async ($, on) => {
  const calls: string[] = []
  let isOpen = false
  mock.clock(on, { now: NOW })
  on('command.register', () => ({ value: { command: 'sync' } }))
  on('ui.open', () => { calls.push('open'); isOpen = true; return { value: { isPlaced: true } } })
  on('ui.close', () => { calls.push('close'); isOpen = false; return { value: undefined } })
  on('ui.panes', () => ({
    value: isOpen ? [{ id: 'sync-panel', title: '', isShown: false, isFocused: false, isPlaced: true }] : [],
  }))
  on('session.cwd', () => ({ value: '/repo' }))
  on('fs.read', () => ({ value: '' }))
  on('process.run', (_, e) => ({ value: answer(e.argv, URL, 0, 'git version 2.53.0.windows.3') }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/repo', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({
    plugin: 'sync-panel', component: 'AbovePrompt', surface: 'desktop', props: { hasSurvey: false },
  } as never) as { press: (at: { key: string }) => Promise<unknown>; unmount: () => Promise<void> }
  await ui.press({ key: 'show' })
  expect(calls.join()).toBe('open,close,open')
  await ui.press({ key: 'hide' })
  expect(calls.join()).toBe('open,close,open,close')
  await ui.press({ key: 'show' })
  expect(calls.join()).toBe('open,close,open,close,open')
  await ui.unmount()
})

test('其他專案不顯示內容', async ($, on) => {
  let opened = 0
  mock.clock(on, { now: NOW })
  on('command.register', () => ({ value: { command: 'sync' } }))
  on('ui.open', () => { opened += 1; return { value: { isPlaced: true } } })
  on('session.cwd', () => ({ value: '/other' }))
  on('process.run', (_, e) => ({ value: answer(e.argv, 'https://github.com/someone/else.git', 0, '') }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/other', surface: 'desktop', isInteractive: true })
  expect(opened).toBe(0)
})
