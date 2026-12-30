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
    on('fs.read', () => ({ value: '## 目前階段\n- 現在：同步兩台電腦\n- 接著：安裝面板\n\n## 下一步\n- 測試項目\n' }))
    on('process.run', (_, e) => ({ value: answer(e.argv, URL, 1, version) }))
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    await $.session.start({ cwd: '/repo', surface: 'desktop', isInteractive: true })

    for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
      const ui = await $.ui.mount({ ...PANE, surface })
      expect(await ui.find({ type: 'Text', text: new RegExp(`此對話與面板在.*${name}`) })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: /需要 pull/ })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: /測試項目/ })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: /現在：同步兩台電腦/ })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: /接著：安裝面板/ })).toBeDefined()
      expect(await ui.find({ key: 'pull' })).toBeDefined()
      await ui.press({ key: 'refresh' })
      await ui.unmount()
    }
  })
}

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
