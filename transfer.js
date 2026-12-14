import { compile } from './index.js'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export function convertPreset(obj, name = 'Tavern 预设') {
  if (!Array.isArray(obj?.prompts)) return null
  const order = obj.prompt_order?.[0]?.order ?? []
  const disabled = new Set(order.filter(o => o?.enabled === false).map(o => o.identifier))
  const messages = []
  obj.prompts.forEach((p, i) => {
    if (!p || p.marker || p.enabled === false || disabled.has(p.identifier)) return
    if (typeof p.content !== 'string' || !p.content.trim()) return
    const role = ['system', 'user', 'assistant'].includes(p.role) ? p.role : 'system'
    const entry = { role, content: p.content, order: (Number.isFinite(p.injection_order) ? p.injection_order : 100) * 1000 + i }
    if (p.injection_position === 1) entry.depth = Number.isInteger(p.injection_depth) && p.injection_depth >= 0 ? p.injection_depth : 0
    else entry.at = 'prefix'
    messages.push(entry)
  })
  const regexes = []
  for (const s of obj.extensions?.regex_scripts ?? []) {
    if (!s || s.disabled || s.promptOnly !== true || typeof s.findRegex !== 'string' || !s.findRegex.trim()) continue
    const targets = Array.isArray(s.placement) ? s.placement : []
    const placement = targets.includes(1) && targets.includes(2) ? 'both' : targets.includes(1) ? 'user' : targets.includes(2) ? 'assistant' : null
    if (!placement) continue
    const rule = { find: s.findRegex, replace: typeof s.replaceString === 'string' ? s.replaceString : '', placement, enabled: true }
    if (Number.isInteger(s.minDepth) && s.minDepth > 0) rule.minDepth = s.minDepth
    regexes.push(rule)
  }
  if (!messages.length && !regexes.length) throw Error('Preset has no usable prompts or outbound regex scripts')
  return { name, messages, regexes }
}

export function transfer(mode, data, name = 'imported') {
  if (mode === 'import') {
    if (Array.isArray(data?.rules)) {
      const rows = data.rules.filter(r => r?.enabled !== false)
      if (rows.some(r => !['system','last_user'].includes(r?.target) || typeof r?.content?.content !== 'string')) throw Error('Unsupported rule target or missing content')
      const title = typeof data.description === 'string' && data.description.trim() ? data.description.trim() : name
      return compile({ plans: [{ name: title, messages: rows.map((r,i) => ({ role: r.content.role, content: r.content.content, order: i+1, at: r.target === 'system' ? 'prefix' : 'end' })) }] })
    }
    const preset = convertPreset(data, name)
    if (preset) return compile({ plans: [preset] })
    const messages = Array.isArray(data) ? data : data?.messages
    if (Array.isArray(messages)) return compile({ plans: [{ name, messages }] })
    if (!Array.isArray(data?.plans)) throw Error('Expected messages or plans')
    return compile({ plans: data.plans, active: data.active, enabled: false })
  }
  if (mode !== 'export' || !Array.isArray(data?.plans)) throw Error('Expected export and a config object')
  const p = compile(data).plans.find(x => x.name === name)
  if (!p) throw Error('Unknown plan')
  return { messages: p.messages.map(({role, content, at, depth}) => ({role, content, ...(at === 'end' ? {at} : {}), ...(depth != null ? {depth} : {})})) }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [, , mode, file, name] = process.argv
  const data = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  console.log(JSON.stringify(transfer(mode, data, name), null, 2))
}
