import { detectEarlyReset, looksLikeChatGptUsage, mergeQuotaTransfer, parseQuotaText } from './quota.mjs'

const byId = (id) => document.getElementById(id)
const localServer = location.origin === 'http://127.0.0.1:4786'
const periods = { short: '5 小時額度', week: '每週額度' }
const groupNames = { main: '', gemini: 'Gemini 模型', partner: 'Claude 與 GPT 模型' }
const dateFormat = new Intl.DateTimeFormat('zh-TW', {
  timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
})
const storageKey = 'ai-quota-dashboard-v1'
const defaultAccount = { id: 'primary', alias: 'Google 主帳號', membership: 'family' }
let state
try {
  state = JSON.parse(localStorage.getItem(storageKey)) ?? {}
} catch {
  state = {}
}
state.accounts ??= [defaultAccount]
state.selected ??= 'primary'
state.snapshots ??= {}
state.events ??= []
state.seen ??= []
let live = { error: '正在連線', readings: {}, events: [] }
let imported = {}
let capture = null
let importing = false
let importCard
let readingFields = []

function saveState() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state))
  } catch {
    byId('alerts').prepend(element('p', 'notice warning', '瀏覽器無法儲存資料，請確認本機儲存空間。'))
  }
}

function element(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

function link(text, href) {
  const node = element('a', '', text)
  node.href = href
  node.target = '_blank'
  node.rel = 'noopener'
  return node
}

function button(text, handler) {
  const node = element('button', 'secondary', text)
  node.type = 'button'
  node.addEventListener('click', handler)
  return node
}

function formatDate(timestamp) {
  return dateFormat.format(timestamp)
}

function inputDate(timestamp) {
  return new Date(timestamp + 8 * 60 * 60 * 1000).toISOString().slice(0, 16)
}

function parseDate(input) {
  return input ? Date.parse(input + '+08:00') : null
}

function getCards() {
  const account = state.accounts.find(({ id }) => id === state.selected) ?? defaultAccount
  const family = account.membership === 'family'
  return {
    google: [
      { key: account.id + '-gemini', name: 'Gemini App', mode: 'gemini', groups: ['main'], scope: account.alias,
        href: 'https://gemini.google.com/app', linkText: '開啟 Gemini' },
      { key: family ? 'family-antigravity' : account.id + '-antigravity', name: 'Antigravity',
        mode: 'antigravity', groups: ['gemini', 'partner'], scope: family ? '家庭共用' : account.alias,
        href: 'https://antigravity.google/docs/plans/#baseline-quota', linkText: '官方用量說明' }
    ],
    openai: [
      { key: 'codex', name: 'Codex 與 ChatGPT 工作', mode: 'codex', groups: ['main'], scope: 'ChatGPT Plus 共用額度',
        href: 'https://chatgpt.com/codex/settings/usage', linkText: '官方用量頁' },
      { key: 'tasks', name: 'ChatGPT 排程', mode: 'tasks', href: 'https://chatgpt.com/schedules',
        linkText: '開啟排程管理' }
    ]
  }
}

function snapshot(card) {
  return state.snapshots[card.key] ?? imported[card.key]
}

function lookup(card, group, period) {
  const saved = snapshot(card)?.groups?.[group]?.[period]
  const realtime = card.key === 'codex' && live.readings[period]
  if (realtime && (!saved || live.observedAt >= saved.observedAt)) {
    return { ...realtime, observedAt: live.observedAt, source: 'live' }
  }
  return saved
}

function changeTick() {
  const now = Date.now()
  for (const node of document.querySelectorAll('[data-reset]')) {
    const difference = Number(node.dataset.reset) - now
    if (difference <= 0) {
      node.textContent = '預計重置時間已到 · 待確認'
      continue
    }
    const seconds = Math.ceil(difference / 1000)
    const days = Math.floor(seconds / 86400)
    const hours = Math.floor(seconds / 3600) % 24
    const mins = Math.floor(seconds / 60) % 60
    const clock = [hours, mins, seconds % 60].map((n) => String(n).padStart(2, '0')).join(':')
    node.textContent = days ? `${days} 天 ${clock}` : clock
  }
}

function quotaRow(label, reading) {
  const row = element('div', 'quota')
  const header = element('div', 'quota-line')
  const remaining = reading?.remaining ?? null
  const low = remaining !== null && remaining <= 10 ? 'low' : ''
  const historical = reading && (reading.source !== 'live' || live.error)
  header.append(
    element('span', '', label),
    element('strong', low, remaining === null ? '—' : (historical ? '上次 ' : '') + remaining + '%')
  )
  const progress = element('progress', remaining === null ? 'empty' : low)
  progress.max = 100
  progress.value = remaining ?? 0
  progress.setAttribute('aria-label', remaining === null ? label + '未讀取' : label + '剩餘百分比')
  const line = element('div', 'quota-time')
  if (reading?.resetsAt) {
    const countdown = element('span', 'countdown')
    countdown.dataset.reset = reading.resetsAt
    line.append(countdown, element('span', '', (reading.source === 'live' ? '' : '約 ') + formatDate(reading.resetsAt)))
  } else {
    line.append(element('span', '', remaining === 100 ? '來源顯示滿額 · 未提供重置時間' : '尚無重置時間'))
  }
  row.append(header, progress, line)
  return row
}

function cardView(card) {
  const section = element('article', 'card')
  const header = element('header', 'card-header')
  header.append(element('h3', '', card.name), button(card.mode === 'tasks' ? '更新數量' : '匯入／更新', () => openImport(card)))
  section.append(header)
  const footer = element('div', 'card-footer')
  if (card.mode === 'tasks') {
    const tasks = snapshot(card)
    section.append(element('p', 'scope', tasks
      ? `啟用中的排程 ${tasks.count} / 5 · 剩餘 ${5 - tasks.count} 個名額`
      : '啟用上限 5 個 · 尚未記錄目前數量'))
    footer.append(element('div', '', '名額會在任務完成、暫停或刪除時釋放。'))
    if (tasks) footer.append(element('div', '', '手動記錄 · ' + formatDate(tasks.observedAt)))
  } else {
    const readings = []
    for (const group of card.groups) {
      const groupElement = element('div', 'group')
      if (groupNames[group]) groupElement.append(element('h4', '', groupNames[group]))
      for (const [period, label] of Object.entries(periods)) {
        const reading = lookup(card, group, period)
        if (reading) readings.push(reading)
        groupElement.append(quotaRow(label, reading))
      }
      section.append(groupElement)
    }
    const last = readings.sort((a, b) => b.observedAt - a.observedAt)[0]
    const sources = {
      live: live.error ? '上次成功讀取' : 'Codex 官方用量',
      snapshot: '上次匯入的截圖', manual: '上次手動記錄', file: '上次截圖 · 重置時間依檔案時間估算',
      transfer: '上次匯入的 Codex 讀值'
    }
    const summary = last ? `${sources[last.source]} · ${formatDate(last.observedAt)}` : '尚未匯入'
    footer.append(element('div', '', `${card.scope} · ${summary}`))
    if (readings.some((reading) => reading.source !== last.source || reading.observedAt !== last.observedAt)) {
      footer.append(element('div', '', '部分欄位使用較早的讀值。'))
    }
  }
  footer.append(link(card.linkText, card.href))
  section.append(footer)
  return section
}

function render() {
  const cards = getCards()
  const accounts = byId('account')
  accounts.replaceChildren(...state.accounts.map(({ alias, id }) => new Option(alias, id)))
  accounts.value = state.selected
  byId('google-cards').replaceChildren(...cards.google.map(cardView))
  byId('openai-cards').replaceChildren(...cards.openai.map(cardView))
  const alerts = []
  const codexStatus = live.error
    ? `Codex 自動同步 · ${live.error}。可先從用量頁匯入，或在 Windows 終端機執行 codex login 後重試。`
    : `Codex 已連線 · 每 ${live.pollMs / 1000} 秒查詢，最近讀取 ${formatDate(live.observedAt)}。`
  if (localServer) {
    alerts.push(element('p', live.error ? 'notice warning' : 'notice', codexStatus))
  } else {
    const notice = element('p', 'notice', '額度檔匯入後會儲存在此瀏覽器。需要最新讀值時，請從 ')
    notice.append(link('Windows 本機版', 'http://127.0.0.1:4786/'), document.createTextNode(' 匯出，再回到此頁匯入。'))
    alerts.push(notice)
  }
  const events = [...state.events, ...live.events.map((event) => ({
    ...event, label: 'Codex 與 ChatGPT 工作 · ' + periods[event.period]
  }))].sort((a, b) => b.observedAt - a.observedAt)
  if (events.length && Date.now() - events[0].observedAt < 86400_000) {
    alerts.push(element('p', 'notice', '偵測到可能提前重置 · ' + events[0].label))
  }
  byId('alerts').replaceChildren(...alerts)
  byId('events').replaceChildren(...(events.length
    ? events.slice(0, 20).map((event) => {
      const movement = Number.isFinite(event.from) && Number.isFinite(event.to) ? ` · ${event.from}% → ${event.to}%` : ''
      return element('li', '', `${formatDate(event.observedAt)} · ${event.label}${movement}`)
    })
    : [element('li', '', '目前沒有提前重置紀錄')]))
  const rules = live.rules
  byId('rules-status').textContent = rules?.checkedAt
    ? `上次查核 ${formatDate(rules.checkedAt)} · 每 6 小時查閱官方來源`
    : localServer ? '等待首次官方來源查核。' : '官方規則更新可在 Windows 本機版和 Codex 聊天查看。'
  byId('rules-events').replaceChildren(...(rules?.changes.length
    ? rules.changes.slice(0, 20).map((event) => {
      const item = element('li', '', `${formatDate(event.observedAt)} · ${event.label} `)
      item.append(link('官方來源', event.url))
      return item
    })
    : localServer ? [element('li', '', '目前沒有已確認的官方規則變更')] : []))
  changeTick()
}

function notify(event, title = 'AI 額度可能提前重置') {
  if (state.seen.includes(event.id)) return
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, { body: event.label, tag: event.id })
      state.seen = [...state.seen.slice(-199), event.id]
    } catch {
      // The history remains visible in browsers without desktop notifications.
    }
  }
}

function receiveStatus(next) {
  if (live.observedAt > next.observedAt && !next.error) return
  for (const event of next.events) {
    if (Date.now() - event.observedAt < 86400_000) notify({ ...event, label: 'Codex 與 ChatGPT 工作 · ' + periods[event.period] })
  }
  for (const event of next.rules?.changes ?? []) {
    if (Date.now() - event.observedAt < 86400_000) notify(event, 'AI 官方額度規則更新')
  }
  saveState()
  live = next
  render()
}

async function syncCodex(force = false) {
  const sync = byId('sync')
  if (sync.disabled) return
  sync.disabled = true
  try {
    const response = await fetch('/api/codex', { method: force ? 'POST' : 'GET' })
    if (!response.ok) throw new Error()
    receiveStatus(await response.json())
  } catch {
    live.error = '本機服務沒有回應'
  } finally {
    sync.disabled = false
    render()
  }
}

function field(label, type, id) {
  const wrapper = element('div')
  const caption = element('label', '', label)
  caption.htmlFor = id
  const input = element('input')
  input.id = id
  input.type = type
  wrapper.append(caption, input)
  return { wrapper, input }
}

function openImport(card) {
  importCard = card
  readingFields = []
  capture = null
  importing = false
  byId('import-form').reset()
  byId('import-title').textContent = card.name + ' · 更新讀值'
  byId('import-status').textContent = card.mode === 'tasks' ? '' : '請核對讀值與台北時間後儲存。'
  byId('image-fields').hidden = card.mode === 'tasks'
  byId('captured').value = inputDate(Date.now())
  const inputs = byId('reading-inputs')
  inputs.replaceChildren()
  if (card.mode === 'tasks') {
    const count = field('目前啟用的排程數（0–5）', 'number', 'task-count')
    Object.assign(count.input, { min: 0, max: 5, step: 1, required: true, value: snapshot(card)?.count ?? '' })
    inputs.append(count.wrapper)
  } else {
    const next = Object.keys(periods)
    for (const group of card.groups) {
      const groupElement = element('fieldset')
      if (groupNames[group]) groupElement.append(element('legend', '', groupNames[group]))
      for (const period of next) {
        const prefix = `${group}-${period}`
        const amount = field(periods[period] + '剩餘 %', 'number', prefix + '-amount')
        Object.assign(amount.input, { min: 0, max: 100, step: 1, placeholder: '例如 98' })
        const reset = field('重置時間（可空白）', 'datetime-local', prefix + '-reset')
        const row = element('div', 'input-row')
        row.append(amount.wrapper, reset.wrapper)
        groupElement.append(row)
        readingFields.push({ group, period, amount: amount.input, reset: reset.input })
      }
      inputs.append(groupElement)
    }
  }
  byId('import-dialog').showModal()
}

async function parseImport() {
  if (importing) return
  const card = importCard
  const status = byId('import-status')
  const parser = byId('parse')
  importing = true
  parser.disabled = true
  try {
    if (!byId('captured').reportValidity()) return
    let text = byId('source-text').value.trim()
    const image = capture ?? byId('capture').files[0]
    if (!text && image) {
      status.textContent = '正在本機辨識截圖…'
      const response = await fetch('/api/ocr', { method: 'POST', body: image, headers: { 'Content-Type': image.type || 'image/png' } })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error)
      text = data.text
      if (card !== importCard || !byId('import-dialog').open) return
      byId('source-text').value = text
    }
    if (!text) throw new Error(localServer ? '請先選擇截圖或貼上用量文字。' : '請先貼上用量文字。')
    const groups = parseQuotaText(text, card.mode, parseDate(byId('captured').value))
    let found = 0
    for (const { group, period, amount, reset } of readingFields) {
      const reading = groups[group]?.[period]
      if (!reading) continue
      if (reading.remaining !== null) {
        amount.value = reading.remaining
        found++
      }
      if (reading.resetsAt) {
        reset.value = inputDate(reading.resetsAt)
        found++
      }
    }
    status.textContent = found ? `已填入 ${found} 個欄位。請對照來源，補齊其他欄位後再儲存。`
      : '沒有找到可填入的額度，請改用手動輸入。'
    if (card.mode === 'gemini' && looksLikeChatGptUsage(text)) {
      status.textContent += ' 這張圖的欄位與 ChatGPT 用量頁相符，請確認來源 App 後再儲存。'
    }
  } catch (error) {
    status.textContent = error.message
  } finally {
    importing = false
    parser.disabled = false
  }
}

function saveImport(event) {
  event.preventDefault()
  if (importing) return
  const card = importCard
  const observedAt = parseDate(byId('captured').value)
  const status = byId('import-status')
  if (observedAt > Date.now() + 60_000) {
    status.textContent = '讀取時間需在現在或之前。'
    return
  }
  if (card.mode === 'tasks') {
    state.snapshots.tasks = { count: byId('task-count').valueAsNumber, observedAt }
  } else {
    const groups = structuredClone(snapshot(card)?.groups ?? {})
    const source = byId('source-text').value.trim() || capture || byId('capture').files[0] ? 'snapshot' : 'manual'
    let saved = 0
    let skipped = 0
    for (const { group, period, amount, reset } of readingFields) {
      if (amount.value === '' && !reset.value) continue
      const previous = lookup(card, group, period)
      if (previous && observedAt < previous.observedAt && previous.source !== 'live') {
        skipped++
        continue
      }
      const next = { remaining: amount.value === '' ? null : amount.valueAsNumber,
        resetsAt: parseDate(reset.value), observedAt, source }
      groups[group] ??= {}
      groups[group][period] = next
      saved++
      if (detectEarlyReset(previous, next, period)) {
        const label = [card.name, card.scope, groupNames[group], periods[period]].filter(Boolean).join(' · ')
        const event = {
          id: `${card.key}-${group}-${period}-${observedAt}`, label, observedAt,
          from: previous.remaining, to: next.remaining, previousResetAt: previous.resetsAt
        }
        state.events = [event, ...state.events.filter(({ id }) => id !== event.id)].slice(0, 50)
        notify(event)
      }
    }
    if (!saved) {
      status.textContent = skipped ? '已有更新的讀值，請使用較新的截圖。' : '請至少輸入一個額度或重置時間。'
      return
    }
    state.snapshots[card.key] = { groups }
  }
  saveState()
  byId('import-dialog').close()
  render()
}

byId('account').addEventListener('change', (event) => {
  state.selected = event.target.value
  saveState()
  render()
})
byId('add-account').addEventListener('click', () => {
  byId('account-form').reset()
  byId('account-dialog').showModal()
})
byId('account-form').addEventListener('submit', (event) => {
  event.preventDefault()
  const alias = byId('alias').value.trim()
  if (!alias) return
  const id = crypto.randomUUID()
  state.accounts.push({ id, alias, membership: byId('membership').value })
  state.selected = id
  saveState()
  byId('account-dialog').close()
  render()
})
for (const node of document.querySelectorAll('[data-close]')) {
  node.addEventListener('click', () => byId(node.dataset.close).close())
}
byId('capture').addEventListener('change', () => {
  capture = null
  byId('source-text').value = ''
})
byId('import-dialog').addEventListener('paste', (event) => {
  const image = [...(event.clipboardData?.files ?? [])].find((file) => file.type.startsWith('image/'))
  if (!localServer || !image || importCard.mode === 'tasks') return
  event.preventDefault()
  capture = image
  byId('source-text').value = ''
  void parseImport()
})
byId('parse').addEventListener('click', () => void parseImport())
byId('import-form').addEventListener('submit', saveImport)
byId('sync').addEventListener('click', () => void syncCodex(true))
byId('import-quotas').addEventListener('click', () => byId('quota-file').click())
byId('quota-file').addEventListener('change', async (event) => {
  const input = event.currentTarget
  const file = input.files[0]
  if (!file) return
  const status = byId('transfer-status')
  try {
    if (file.size > 1_000_000) throw new Error('額度檔需小於 1 MB。')
    const transfer = JSON.parse(await file.text())
    const result = mergeQuotaTransfer(state, transfer)
    state.accounts = result.accounts
    state.snapshots = result.snapshots
    saveState()
    render()
    status.textContent = result.count ? `已更新 ${result.count} 筆讀值。` : '目前已有相同或較新的讀值。'
  } catch (error) {
    status.textContent = error instanceof SyntaxError ? '此檔案不是有效的 JSON 額度檔。' : error.message
  } finally {
    input.value = ''
  }
})
byId('notifications').addEventListener('click', async () => {
  const permission = 'Notification' in window ? await Notification.requestPermission() : 'unsupported'
  byId('notifications').textContent = permission === 'granted' ? '桌面通知已啟用' : '請在瀏覽器允許通知'
})
if ('Notification' in window && Notification.permission === 'granted') byId('notifications').textContent = '桌面通知已啟用'

if (localServer) {
  fetch('/api/snapshots').then((response) => response.json()).then((snapshot) => {
    imported = snapshot
    render()
  }).catch(() => {})
  void syncCodex()
  const updates = new EventSource('/api/updates')
  updates.onmessage = (event) => receiveStatus(JSON.parse(event.data))
  updates.onerror = () => {
    live.error = '即時連線中斷，正在重新連線'
    render()
  }
  window.addEventListener('focus', () => void syncCodex())
} else {
  byId('sync').hidden = true
  byId('file-fields').hidden = true
  byId('reset-description').textContent = '匯入新讀值時會比較是否可能提前重置。實際重置原因以官方說明為準。'
}
render()
setInterval(changeTick, 1000)
