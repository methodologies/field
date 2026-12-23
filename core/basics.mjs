import {createHash} from 'node:crypto'

export const digest = text => createHash('sha256').update(text).digest('hex')

// A day belongs to the person at the machine, so it follows local time.
export const today = (now = new Date()) =>
  [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-')

export const isDay = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false
  const time = Date.parse(value)
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
}

export const addDays = (day, count) =>
  new Date(Date.parse(day) + count * 86_400_000).toISOString().slice(0, 10)

export const isID = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,99}$/.test(value)

export const bare = text => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(Boolean)
export const idFrom = title => bare(title)
  .reduce((id, word) => id && id.length + word.length > 47 ? id : id ? `${id}-${word}` : word.slice(0, 48), '')

// The name a heading takes as a link target. The same rule as Atlas.
export const slug = heading => heading.toLowerCase()
  .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, '').replace(/\s/g, '-')

export const isText = value => typeof value === 'string' && value.trim() !== '' && value.isWellFormed() &&
  !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)

export const isLine = value => isText(value) && !/[\r\n]/.test(value)

// The name of a tool or an act, such as support_reply. It is too short to
// hold what somebody said.
export const isAct = value => typeof value === 'string' && /^[a-zA-Z0-9][\w.-]{0,59}$/.test(value)

export const plural = (count, one, many = one + 's') => `${count} ${count === 1 ? one : many}`

export const list = names => names.length < 2 ? names.join('') :
  names.slice(0, -1).join(', ') + ' and ' + names.at(-1)

const months = ['January','February','March','April','May','June','July','August','September','October','November','December']
export const dayInWords = (day, from) => {
  const [year, month, date] = day.split('-').map(Number)
  return `${date} ${months[month - 1]}${from?.startsWith(String(year)) ? '' : ' ' + year}`
}

// Something a person can act on. `at` names the place and `fix` says what
// to do about it. Every code is listed in docs/reference/faults.md.
export class FieldError extends Error {
  constructor(code, at, says, fix) {
    super(says)
    this.name = 'FieldError'
    Object.assign(this, {code, at, says, ...(fix ? {fix} : {})})
  }
}

export const stop = (code, at, says, fix) => { throw new FieldError(code, at, says, fix) }
