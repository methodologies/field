import {digest, idFrom, isDay, isID, isLine, isText, list} from './basics.mjs'

// An entry is a JSON object between two lines of three hyphens, a title
// and a text. Nothing here reads another file.

export const folders = {notes: 'note', understanding: 'claim', choices: 'choice', promises: 'promise', people: 'group', channels: 'channel', library: 'report'}
export const found = ['held', 'wrong', 'changed', 'helped', 'unclear']
export const ways = ['for', 'against', 'limits']
export const headings = {
  options: 'Options', expect: 'Expectation', wrong: 'Wrong if', remark: 'Remark'
}
const looked = /^Looked again on (\d{4}-\d{2}-\d{2})$/

// Duplicate names in JSON are silent losses. Find them.
export function parseObject(text) {
  const value = JSON.parse(text)
  const stack = []
  for (const token of text.matchAll(/"(?:\\[^]|[^"\\])*"|[{}]/g)) {
    if (token[0] === '{') stack.push(new Set())
    else if (token[0] === '}') stack.pop()
    else if (/^\s*:/.test(text.slice(token.index + token[0].length))) {
      const name = JSON.parse(token[0])
      if (stack.at(-1).has(name)) throw Error(`“${name}” appears twice.`)
      stack.at(-1).add(name)
    }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Expected an object in braces.')
  return value
}

export function parseEntry(source) {
  const text = source.replace(/^\ufeff/, '')
  const opened = /^---\r?\n([^]*?)\r?\n---\r?\n/.exec(text)
  let head = {}
  if (opened) {
    try { head = parseObject(opened[1]) }
    catch (error) { throw Error('The part between the hyphens is not readable JSON. ' + error.message) }
  } else if (/^---/.test(text)) throw Error('The part that opens with three hyphens has no closing line.')
  const rest = text.slice(opened?.[0].length ?? 0)
  const start = rest.search(/\S/)
  const body = start < 0 ? '' : rest.slice(start)
  const first = /^# +(.+?) *(?:\r?\n|$)/.exec(body)
  if (!first) throw Error('A title is missing. The text begins with “# ” and the title.')
  return {head, title: first[1].trim(), text: body.slice(first[0].length).replace(/^(?:[ \t]*\r?\n)+/, '').trimEnd(), body}
}

export const editionOf = entry => digest(entry.body)

export function formatEntry({head = {}, title, text = ''}) {
  const start = Object.keys(head).length ? `---\n${JSON.stringify(head, null, 2)}\n---\n` : ''
  return `${start}# ${title}\n${text.trim() ? '\n' + text.trim() + '\n' : ''}`
}

// Sections by their second-level headings. A heading inside a fenced
// block belongs to the block.
export function sections(text) {
  const parts = [{heading: null, level: 0, text: ''}]
  let fence
  for (const line of text.split(/\r?\n/)) {
    const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
    if (mark && !fence) fence = mark
    else if (mark && mark[0] === fence?.[0] && mark.length >= fence.length && !line.trim().slice(mark.length)) fence = undefined
    const heading = !fence && /^(#{1,3}) +(.+?)(?: +#+)? *$/.exec(line)
    if (heading) parts.push({heading: heading[2].trim(), level: heading[1].length, text: ''})
    else parts.at(-1).text += line + '\n'
  }
  return parts.map(part => ({...part, text: part.text.trim()}))
}

// The parts of a choice that the tools read. Anything an author put under
// a heading of their own is kept in `more`.
export function readChoice(entry) {
  const parts = sections(entry.text)
  const result = {about: parts[0].text, options: [], looks: [], more: []}
  const names = {[headings.expect]: 'expect', [headings.wrong]: 'wrong'}
  let within
  for (const {heading, level, text} of parts.slice(1)) {
    if (level === 2) {
      // Everything under a later look belongs to it, whatever its headings.
      const later = result.looks.at(-1)
      if (later && !looked.test(heading)) { later.text = [later.text, `## ${heading}\n\n${text}`.trim()].filter(Boolean).join('\n\n'); continue }
      within = heading === headings.options ? 'options' : names[heading] ?? (looked.test(heading) ? 'look' : 'more')
      if (within === 'look') result.looks.push({on: looked.exec(heading)[1], text})
      else if (within === 'more') result.more.push({heading, text})
      else if (within !== 'options') result[within] = text
      else if (text) result.before = text
    } else if (level === 3 && within === 'options') result.options.push({title: heading, text})
    else {
      const below = `${'#'.repeat(level)} ${heading}\n\n${text}`.trim(), join = before => [before, below].filter(Boolean).join('\n\n')
      if (within === 'look' || within === 'more') { const last = result[within === 'look' ? 'looks' : 'more'].at(-1); last.text = join(last.text) }
      else if (within) result[within] = join(result[within])
      else result.about = join(result.about)
    }
  }
  return result
}

// Someone’s words may hold a heading like ours, so words that do are kept
// in a fenced block and only the heading outside it begins the remark.
export function readNote(entry) {
  const quoted = /^(~{3,})text\n[^]*?\n\1$/m.exec(entry.text), from = quoted?.index === 0 ? quoted[0].length : 0
  const at = entry.text.slice(from).search(new RegExp(`^## ${headings.remark}\\s*$`, 'm'))
  if (at < 0) return {words: entry.text}
  return {words: entry.text.slice(0, from + at).trimEnd(), remark: entry.text.slice(from + at).replace(/^.*\n?/, '').trim()}
}

// The first words of a choice are everything it said on the day we chose.
export function sealOf({head, body}) {
  const later = body.search(/^## Looked again on \d{4}-\d{2}-\d{2} *$/m)
  const words = (later < 0 ? body : body.slice(0, later)).trimEnd()
  const facts = ['for', 'decides', 'stands', 'chosen', 'took', 'said', ...(head.by ? ['by'] : [])].map(name => [name, head[name] ?? null])
  return digest(JSON.stringify([facts, words]))
}

// What each member may hold. `day`, `line` and `text` are values. A list
// names the kinds of address it may hold.
const line = {of: 'line'}, day = {of: 'day'}, flag = {of: 'true'}
const to = kinds => ({of: 'address', kinds})
const ground = {of: 'object', members: {
  to: {...to(Object.keys(folders).filter(folder => !['people', 'channels'].includes(folder))), required: true},
  why: {of: 'text'}, way: {of: 'one', from: ways}, title: line, edition: {of: 'digest'}, gone: flag
}}
const aside = {of: 'object', members: {on: {...day, required: true}, by: {of: 'one', from: ['agent', 'person']}, why: {of: 'text', required: true}, edition: {of: 'digest'}}}
const each = item => ({of: 'list', item})
const people = each(to(['people'])), channels = each({of: 'id'})
// Who did it. `said` holds the words of a person. A press on a page has none
// and says “person”.
const by = {of: 'one', from: ['agent', 'person']}

export const shapes = {
  note: {
    how: {of: 'one', from: ['told', 'published', 'seen'], required: true},
    on: {...day, required: true}, from: {...line, required: true},
    channel: {of: 'id', required: true}, source: line, happened: day, shown: line, people, under: each(to(['promises'])),
    bears: each({of: 'object', members: {to: {...to(['understanding', 'choices']), required: true}, why: {of: 'text'}, aside}})
  },
  // The numbered place the project keeps for something someone told us, and
  // what is left of anything that was taken back.
  place: {
    how: {of: 'one', from: ['told', 'published', 'seen'], required: true}, under: each(to(['promises'])),
    bears: each({of: 'object', members: {to: {...to(['understanding', 'choices']), required: true}, aside}}),
    corrected: day, taken: day
  },
  // The words themselves, in the private store.
  told: {
    on: {...day, required: true}, from: {...line, required: true},
    channel: {of: 'id', required: true}, source: line, happened: day, shown: line, people, corrected: day
  },
  choice: {
    for: {...line, required: true}, people, channels, decides: {...line, required: true}, due: day,
    serves: each({of: 'object', members: {to: {...to(['choices']), required: true}, aside}}),
    follows: to(['choices']), under: each(to(['promises'])), stands: each(ground),
    chosen: day, by, took: line, said: {of: 'text'}, look: day, started: day, ended: day, settled: day,
    looks: each({of: 'object', members: {
      on: {...day, required: true}, found: {...each({of: 'one', from: found}), required: true},
      by, said: {of: 'text'}, next: day, stands: each(ground)
    }}),
    read: {of: 'object', members: {on: {...day, required: true}, by, stands: each(ground)}},
    struck: each(day), seal: {of: 'digest'}
  },
  promise: {
    for: {...line, required: true}, people, channels, on: {...day, required: true}, by, said: {of: 'text'}, due: day, standing: flag,
    holder: line, changes: each({of: 'object', members: {on: {...day, required: true}, by, said: {of: 'text'}}}), kept: day, released: day, endedBy: by, struck: each(day)
  },
  // A group of people. Choices, promises and notes name their groups. A
  // claim has the form of the Atlas, so the group names its claims.
  group: {claims: each(to(['understanding']))},
  // A page for a channel. `said` holds the words of the person who approved
  // it, because it says what agents may do there.
  channel: {under: each(to(['promises'])), guide: {of: 'id'}, on: {...day, required: true}, said: {of: 'text', required: true}}
}

const expects = {
  line: 'one line of text', id: 'a name of lower-case letters, digits and hyphens', text: 'some text', day: 'a date written YYYY-MM-DD', true: 'true, or nothing at all',
  digest: 'a SHA-256 digest of 64 characters', list: 'a list in square brackets', object: 'an object in braces'
}

// Reads one address without looking for what it names.
export function parseAddress(value) {
  const [folder, id, page, more] = typeof value === 'string' ? value.split('/') : []
  if (more !== undefined || !Object.hasOwn(folders, folder) || !isID(id)) return null
  if (page !== undefined && (!['library', 'understanding'].includes(folder) || !isID(page))) return null
  return {folder, id, ...(page === undefined ? {} : {page})}
}

function checkValue(value, shape, name, report) {
  const wrong = expected => report('wrong-value', `“${name}” holds ${JSON.stringify(value)?.slice(0, 60)}. Expected ${expected}.`)
  if (shape.of === 'line') return isLine(value) || wrong(expects.line)
  if (shape.of === 'id') return isID(value) || wrong(expects.id)
  if (shape.of === 'text') return isText(value) || wrong(expects.text)
  if (shape.of === 'day') return isDay(value) || wrong(expects.day)
  if (shape.of === 'true') return value === true || wrong(expects.true)
  if (shape.of === 'digest') return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value) || wrong(expects.digest)
  if (shape.of === 'one') return shape.from.includes(value) || wrong(`one of ${list(shape.from.map(v => `“${v}”`))}`)
  if (shape.of === 'address') {
    const address = parseAddress(value)
    return address && shape.kinds.includes(address.folder) || wrong(`an address such as ${shape.kinds[0]}/name`)
  }
  if (shape.of === 'list') {
    if (!Array.isArray(value) || !value.length) return wrong(expects.list + ' with something in it')
    const seen = new Set()
    value.forEach((item, n) => {
      checkValue(item, shape.item, `${name}[${n}]`, report)
      const key = typeof item === 'object' && item ? item.to : item
      if (key !== undefined && seen.has(key)) report('repeated', `“${name}” names ${key} twice.`)
      seen.add(key)
    })
    return true
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return wrong(expects.object)
  checkMembers(value, shape.members, name + '.', report)
}

function checkMembers(value, members, prefix, report) {
  for (const name of Object.keys(value)) if (!Object.hasOwn(members, name))
    report('unknown-member', `“${prefix}${name}” is not a member here. Known members are ${list(Object.keys(members))}.`)
  for (const [name, shape] of Object.entries(members)) {
    if (value[name] === undefined) {
      if (shape.required) report('missing-member', `“${prefix}${name}” is missing.`)
    } else checkValue(value[name], shape, prefix + name, report)
  }
}

// A member whose value has the wrong form is reported, and then read as if
// it were not there, so that one mistake never takes the rest with it.
export const usable = (shape, head) => Object.fromEntries(Object.entries(head).filter(([name, value]) => {
  let fine = true
  if (Object.hasOwn(shapes[shape], name)) checkValue(value, shapes[shape][name], name, code => { if (code !== 'repeated' && code !== 'unknown-member') fine = false })
  return fine
}))

export const order = kind => Object.keys(shapes[kind])
export const arrange = (head, kind) => Object.fromEntries(order(kind)
  .filter(name => head[name] !== undefined).map(name => [name, head[name]]))

// Everything wrong with one entry on its own.
export function faultsIn(shape, entry) {
  const faults = []
  const report = (code, says) => faults.push({code, says})
  checkMembers(entry.head, shapes[shape], '', report)
  if (entry.title.length > 200) report('long-title', 'The title has more than 200 characters.')
  const parts = sections(entry.text)
  if (parts.some(part => part.level === 1)) report('second-title', 'The text holds a second first-level heading.')
  const {head} = entry
  const before = (a, b) => isDay(head[a]) && isDay(head[b]) && head[a] < head[b]
  if (shape === 'note') {
    if (head.how === 'published' && !head.source) report('missing-member', '“source” is missing. Something published says where it was read.')
    if (head.how === 'told') report('private-in-project', 'The words of something someone told us are in the project folder.')
    if (head.how === 'seen' && before('on', 'happened')) report('out-of-order', 'It reached us before the day it concerns.')
  }
  if (shape === 'promise') {
    if (head.standing && head.due) report('wrong-value', 'A standing promise has no due date. It holds until they release us.')
    if (head.standing && head.kept) report('wrong-value', 'A standing promise is never finished. It can only be released.')
    if (head.kept && head.released) report('wrong-value', 'A promise is either kept or released.')
    if (before('kept', 'on') || before('released', 'on')) report('out-of-order', 'It ended before it was made.')
  }
  if (shape === 'choice') {
    const read = readChoice(entry)
    const titles = read.options.map(option => option.title)
    if (new Set(titles).size < titles.length) report('repeated', 'Two options have the same title.')
    if (read.options.length === 1) report('one-option', 'Only one option is given. Say what else we could do, or leave out “Options”.')
    for (const ground of Array.isArray(head.stands) ? head.stands : []) if (ground && typeof ground === 'object')
      for (const name of ['why', 'title', 'edition']) if (ground[name] === undefined)
        report('missing-member', `“stands” does not give ${name === 'why' ? 'the reason for' : name === 'title' ? 'the title of' : 'the edition of'} ${ground.to}.`)
    if (head.chosen) {
      if (!head.seal) report('missing-member', '“seal” is missing from a choice that has been made.')
      else if (head.seal !== sealOf(entry)) report('first-words-changed', 'The first words of this choice are not the ones we chose with.')
      if (titles.length && !titles.includes(head.took)) report('no-such-option', `“took” names no option under “${headings.options}”.`)
      if (!titles.length && head.took) report('no-such-option', '“took” names an option and the choice gives none.')
      if (!head.look && !head.settled) report('missing-member', '“look” is missing. A choice we have made has a day to look again, or is settled.')
    } else for (const name of ['by', 'took', 'look', 'started', 'ended', 'settled', 'looks', 'read', 'seal'])
      if (head[name] !== undefined) report('too-early', `“${name}” belongs to a choice that has been made. “chosen” is missing.`)
    if (before('started', 'chosen')) report('out-of-order', 'It started before it was chosen.')
    if (head.ended && !head.started) report('too-early', 'It ended and never started.')
    if (before('ended', 'started')) report('out-of-order', 'It ended before it started.')
    const days = (Array.isArray(head.looks) ? head.looks : []).map(look => look?.on)
    if (JSON.stringify(days) !== JSON.stringify(read.looks.map(look => look.on)))
      report('looks-differ', 'The later looks named at the top and in the text are not the same.')
    if (days.some((day, n) => n && day < days[n - 1])) report('out-of-order', 'The later looks are not in the order of their days.')
  }
  return faults
}

export const suggestID = title => idFrom(title) || 'entry'
