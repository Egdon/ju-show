import { all } from '../src/core/all'
import { makeLevel } from '../src/core/config'
import { modes, type Level } from '../src/core/types'
import { campaign, daily, dayKey } from '../src/campaign/director'
import { writeFileSync, mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
export function runLevels(limit = 200) {
  const rows = []
  for (const id of modes) {
    const m = all[id]
    const a = performance.now()
    let passed = 0,
      small = 0,
      big = 0,
      minSteps = Infinity,
      maxSteps = 0
    for (let n = 1; n <= limit; n++) {
      const result = m.verify(makeLevel(id, n))
      if (!result.ok || !result.steps || !(result.size > 0))
        throw Error(id + ' #' + n + ' ' + JSON.stringify(result))
      minSteps = Math.min(minSteps, result.steps)
      maxSteps = Math.max(maxSteps, result.steps)
      if (n === 1) small = result.size
      if (n === 2) big = result.size
      passed++
    }
    const ms = (performance.now() - a) / limit,
      ratio = big / small
    rows.push({
      id,
      passed,
      small,
      big,
      ratio: +ratio.toFixed(3),
      minSteps,
      maxSteps,
      meanMs: +ms.toFixed(3),
    })
  }
  return rows
}
export function checkMeta() {
  const lists = {
    campaign: Array.from({ length: 200 }, (_, i) => campaign(i + 1)),
    daily: Array.from({ length: 366 }, (_, i) => daily(dayKey(Date.UTC(2026, 0, 1 + i)))),
  }
  for (const list of Object.values(lists))
    for (const l of list) {
      const out = all[l.mode].verify(l)
      if (!out.ok) throw Error(l.mode + ' #' + l.stage + ' ' + l.seed + ' ' + out.reason)
    }
  return { campaign: lists.campaign.length, daily: lists.daily.length }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = runLevels()
  console.table(rows)
  for (const r of rows) if (r.ratio < 3 || r.ratio > 5.5 || r.meanMs >= 20) throw Error(r.id + ' budget')
  const checks = checkMeta()
  console.log('Passed', checks)
  mkdirSync('qa', { recursive: true })
  writeFileSync('qa/levels.json', JSON.stringify({ rows, checks }, null, 2) + '\n')
}
