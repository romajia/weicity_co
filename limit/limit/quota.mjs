const minute = 60_000
export const duration = { short: 300 * minute, week: 10_080 * minute }

export function mergeQuotaTransfer(state, transfer) {
  if (transfer?.format !== 'ai-quota-transfer-v1' || !Array.isArray(transfer.accounts)
    || !transfer.snapshots || typeof transfer.snapshots !== 'object') {
    throw new Error('請選擇由本機額度儀表板匯出的 JSON 檔案。')
  }
  const accounts = new Map(state.accounts.map((account) => [account.id, account]))
  for (const account of transfer.accounts) {
    if (!account || typeof account.id !== 'string' || !/^[\w-]{1,64}$/u.test(account.id)
      || typeof account.alias !== 'string' || !account.alias.trim() || account.alias.length > 40
      || !['family', 'individual'].includes(account.membership)) continue
    if (!accounts.has(account.id)) {
      accounts.set(account.id, { id: account.id, alias: account.alias, membership: account.membership })
    }
  }
  const allowed = new Map([['codex', ['main']], ['family-antigravity', ['gemini', 'partner']]])
  for (const { id, membership } of accounts.values()) {
    allowed.set(id + '-gemini', ['main'])
    if (membership === 'individual') allowed.set(id + '-antigravity', ['gemini', 'partner'])
  }
  const snapshots = structuredClone(state.snapshots)
  const validTime = (value) => Number.isFinite(value) && value > 0 && value <= Date.now() + minute
  let count = 0
  for (const [id, names] of allowed) {
    for (const group of names) {
      for (const period of Object.keys(duration)) {
        const item = transfer.snapshots[id]?.groups?.[group]?.[period]
        if (!item || !validTime(item.observedAt)
          || (item.remaining !== null && (!Number.isInteger(item.remaining) || item.remaining < 0 || item.remaining > 100))
          || (item.resetsAt !== null && (!Number.isFinite(item.resetsAt) || item.resetsAt <= 0))
          || !['file', 'snapshot', 'manual', 'transfer'].includes(item.source)) continue
        const current = snapshots[id]?.groups?.[group]?.[period]
        if (current && current.observedAt >= item.observedAt) continue
        snapshots[id] ??= { groups: {} }
        snapshots[id].groups[group] ??= {}
        snapshots[id].groups[group][period] = {
          remaining: item.remaining, resetsAt: item.resetsAt, observedAt: item.observedAt, source: item.source
        }
        count++
      }
    }
  }
  const tasks = transfer.snapshots.tasks
  if (validTime(tasks?.observedAt) && Number.isInteger(tasks.count) && tasks.count >= 0 && tasks.count <= 5
    && (!snapshots.tasks || tasks.observedAt > snapshots.tasks.observedAt)) {
    snapshots.tasks = { count: tasks.count, observedAt: tasks.observedAt }
    count++
  }
  return { accounts: [...accounts.values()], snapshots, count }
}

export function looksLikeChatGptUsage(text) {
  const compact = text.normalize('NFKC').replace(/\s+/gu, '')
  return /代理式用量限制|agenticusage(?:limits?|allowance)/iu.test(compact)
    && /使用量限制重[設置]|usagelimitresets?/iu.test(compact)
}

export function countdownMs(text) {
  const units = {
    天: 1440, 日: 1440, 小時: 60, 分鐘: 1, 分: 1, 秒: 1 / 60,
    days: 1440, day: 1440, hours: 60, hour: 60, hrs: 60, hr: 60,
    minutes: 1, minute: 1, mins: 1, min: 1, seconds: 1 / 60, second: 1 / 60
  }
  const matches = [...text.toLowerCase().matchAll(/(\d+)\s*(days?|hours?|hrs?|minutes?|mins?|seconds?|小時|分鐘|天|日|分|秒)/gu)]
  return matches.length ? matches.reduce((total, [, value, unit]) => total + Number(value) * units[unit] * minute, 0) : null
}

function geminiResetAt(line, observedAt, window) {
  const match = line.match(/重[設置]時間\s*:\s*(?:(\d{1,2})\s*月\s*(\d{1,2})\s*日\s*)?(上午|下午)?\s*(\d{1,2})\s*:\s*(\d{2})/u)
  if (!match || !Number.isFinite(observedAt)) return null
  const [, month, day, period, hour, minutes] = match
  const offset = 480 * minute
  const local = new Date(observedAt + offset)
  const monthIndex = month ? Number(month) - 1 : local.getUTCMonth()
  const date = day ? Number(day) : local.getUTCDate()
  const hours = period ? Number(hour) % 12 + (period === '下午' ? 12 : 0) : Number(hour)
  if (monthIndex < 0 || monthIndex > 11 || date < 1 || Number(minutes) > 59
    || (period ? Number(hour) < 1 || Number(hour) > 12 : hours > 23)) return null
  const year = local.getUTCFullYear() + (month && monthIndex < local.getUTCMonth() ? 1 : 0)
  const reset = new Date(Date.UTC(year, monthIndex, date, hours, Number(minutes)))
  if (reset.getUTCDate() !== date) return null
  let timestamp = reset.getTime() - offset
  if (!month && timestamp < observedAt) timestamp += 1440 * minute
  return timestamp >= observedAt && timestamp <= observedAt + duration[window] + minute ? timestamp : null
}

export function parseQuotaText(text, mode, observedAt) {
  const groups = {}
  let group = mode === 'antigravity' ? null : 'main'
  let window = null
  let afterPlanLimits = false
  const separatedPercentages = []
  for (const raw of text.normalize('NFKC').split(/\r?\n/u)) {
    const line = raw.trim()
      .replace(/(?<=\p{Script=Han})\s+(?=\p{Script=Han})/gu, '')
      .replace(/weekiy/giu, 'weekly')
    if (!line) continue
    if (mode === 'codex' && /允許.*重置次數|allow.*(?:credits|resets)/iu.test(line)) afterPlanLimits = true
    if (afterPlanLimits) {
      const separated = line.match(/^剩餘\s*(\d{1,3})\s*%$/u)
      if (separated && Number(separated[1]) <= 100) separatedPercentages.push(Number(separated[1]))
      continue
    }
    if (mode === 'antigravity' && /Claude.*GPT|Claude\s*(?:和|與)|GPT\s*模型/iu.test(line)) {
      group = 'partner'
      window = null
      continue
    }
    if (mode === 'antigravity' && /Gemini\s*(?:Models?|模型)/iu.test(line)) {
      group = 'gemini'
      window = null
      continue
    }
    if (!group) continue
    if (/Weekly\s*(?:Usage\s*)?Limit|每\s*[週周]\s*(?:用量上限|上限|(?:使用|用量)?限制)/iu.test(line)) window = 'week'
    if (/(?:Five|5)[\s-]*Hours?\s*(?:Usage\s*)?Limit|5\s*小時\s*(?:用量上限|上限|(?:使用|用量)?限制)/iu.test(line)) window = 'short'
    if (mode === 'gemini' && /^(?:目前用量|current\s+usage)/iu.test(line)) window = 'short'
    if (!window) continue
    groups[group] ??= {}
    const reading = groups[group][window] ??= { remaining: null, resetsAt: null }
    const percent = line.match(/(\d{1,3})\s*%/u)
    if (percent && Number(percent[1]) <= 100 && !/允許|不超過|超過|at most|less than/iu.test(line)) {
      const used = /\bused\s*\d|\d\s*%\s*used\b|已\s*(?:使)?用\s*\d/iu.test(line)
      reading.remaining = used ? 100 - Number(percent[1]) : Number(percent[1])
    }
    const absolute = mode === 'gemini' ? geminiResetAt(line, observedAt, window) : null
    if (absolute !== null) {
      reading.resetsAt = absolute
    } else if (!/重[設置]時間\s*:/u.test(line)) {
      const time = /重[設置]|恢復|刷新|refre[s5]h|resets?/iu.test(line) ? countdownMs(line) : null
      if (time !== null && time <= duration[window] + minute) reading.resetsAt = observedAt + time
    }
  }
  const knownWindows = Object.values(groups.main ?? {})
  if (separatedPercentages.length === 2 && knownWindows.length === 2 && knownWindows.every((reading) => reading.remaining === null)) {
    for (const [index, reading] of knownWindows.entries()) reading.remaining = separatedPercentages[index]
  }
  return groups
}

export function detectEarlyReset(previous, next, window) {
  if (!previous || next.remaining === null || previous.remaining === null) return false
  if (!previous.resetsAt || next.observedAt <= previous.observedAt) return false
  // Relative timers can be rounded to hours. Leave room around the stated deadline.
  const tolerance = previous.source === 'live' ? 2 * minute : 65 * minute
  if (next.observedAt + tolerance >= previous.resetsAt) return false
  const deadlineMoved = next.resetsAt && next.resetsAt > previous.resetsAt + tolerance
  const refilled = next.remaining === 100 && previous.remaining < 100
  const substantialIncrease = next.remaining - previous.remaining >= 5
  return (refilled || (deadlineMoved && substantialIncrease))
    && next.observedAt - previous.observedAt < duration[window]
}

export function readCodexWindows(result) {
  const bucket = result?.rateLimitsByLimitId?.codex ?? result?.rateLimits
  if (!bucket || (bucket.limitId && bucket.limitId !== 'codex')) return {}
  const windows = {}
  for (const window of [bucket.primary, bucket.secondary]) {
    const key = { 300: 'short', 10080: 'week' }[window?.windowDurationMins]
    if (!key || !Number.isFinite(window.usedPercent)) continue
    windows[key] = {
      remaining: Math.round(Math.min(100, Math.max(0, 100 - window.usedPercent))),
      resetsAt: Number.isFinite(window.resetsAt) && window.resetsAt > 0 ? window.resetsAt * 1000 : null
    }
  }
  return windows
}
