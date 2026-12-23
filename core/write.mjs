import {randomBytes} from 'node:crypto'
import {cp, mkdir, mkdtemp, open, readFile, rename, rm, stat, unlink, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {dirname, isAbsolute, join, posix, relative, resolve} from 'node:path'
import {markdownHeadingIds, openAtlas, readSource} from '@methodologies/atlas'
import {addDays, bare, dayInWords, digest, FieldError, idFrom, isAct, isDay, isID, list, plural, slug, stop} from './basics.mjs'
import {accountOf, pressed} from './account.mjs'
import {mayBearOn, plain} from './ask.mjs'
import {linkFaults} from './check.mjs'
import {arrange, editionOf, faultsIn, folders, formatEntry, found, headings, parseAddress, parseEntry, readChoice, readNote, sealOf, suggestID, ways} from './entry.mjs'
import {headingsOf, needsText, needsTitle, questionsIn} from './plain.mjs'
import {everythingIn, removePrivate, runsOf, sharedRun, sharedRuns, writePrivate} from './private.mjs'
import {tracesOf, traceText} from './traces.mjs'
import {findProject, kept, nameOf, openProject} from './project.mjs'
import {channel as channelOf, channels as channelsOf, listenFor} from './channels.mjs'

// Every act works out the exact files it would write and what follows from
// them, and changes nothing. `save` writes them.
//
// An act: {act, address, says, notes, files}
// A file: {place: 'project' | 'private', path, text, was}
// `text` is null for a file to remove. `was` is the digest of the file it
// replaces, or null.

const paragraph = text => String(text ?? '').replace(/\r\n?/g, '\n').trim()
const kindNames = {note: 'a note', claim: 'a claim', choice: 'a choice', promise: 'a promise', group: 'a group of people', channel: 'a channel', report: 'a report', page: 'a page'}

function reached(project, address, ...kinds) {
  const entry = project.get(address)
  if (!entry) stop('no-such-entry', String(address), `There is no ${address} in this project.`, 'Look for it by its words first.')
  if (kinds.length && !kinds.includes(entry.kind)) stop('wrong-kind', address, `${address} is ${kindNames[entry.kind]}. This needs ${list(kinds.map(kind => kindNames[kind])).replace(' and ', ' or ')}.`)
  return entry
}

// An address stays for good, also in the entries that name it. So it never
// holds a run of private words, and the address of something that was removed
// is not given to anything else.
const spells = (project, id) => { const words = id.replaceAll('-', ' '); return [...project.told.values()].some(({title, text}) => sharedRun(runsOf(bare(`${title} ${text}`).join(' ')), words)) }
const quiet = (project, id, instead) => spells(project, id) ? instead : id
function freeID(project, folder, given) {
  if (!isID(given)) stop('bad-name', given, `“${given}” cannot be a name. Use up to 100 lower-case letters, digits and hyphens.`)
  const wanted = quiet(project, given, folders[folder])
  let id = wanted.slice(0, 95).replace(/-+$/, '')
  for (let n = 2; project.get(`${folder}/${id}`) || project.names?.has(`${folder}/${id}`) || project.days[`${folder}/${id}`]; n++) id = `${wanted.slice(0, 95).replace(/-+$/, '')}-${n}`
  return id
}

const projectFile = (project, path, text, {anyway = false} = {}) => {
  const {source, damaged, address} = project.get(project.paths.get(path)) ?? {}
  if (damaged && !anyway) stop('unreadable', address, 'A part of this entry cannot be read, and writing it again would lose that part.', 'Run a check, mend the file, then try again.')
  return {place: 'project', path, text, was: source === undefined ? null : digest(source)}
}

// Checks what would be written as if it were already there.
function sound(project, act) {
  const entries = new Map(project.entries), written = []
  const own = act.files.filter(({place, path, text}) => place === 'private' && path.startsWith('notes/') && text !== null).flatMap(({path, text}) => { try { return faultsIn('told', parseEntry(text)).map(fault => ({...fault, at: `${path} (private words)`})) } catch (error) { return [{code: 'unreadable', at: `${path} (private words)`, says: error.message}] } })
  for (const {place, path, text} of act.files) if (place === 'project' && /^(notes|choices|promises|people|channels)\//.test(path)) {
    const [folder, name] = path.split('/'), kind = folders[folder], id = name.slice(0, -3), address = `${folder}/${id}`
    if (text === null) { entries.delete(address); continue }
    let entry
    try { entry = parseEntry(text) } catch (error) { stop('wrong-value', address, error.message) }
    const told = kind === 'note' && entry.head.how === 'told'
    const next = {...entry, address, kind, id, path, source: text, edition: editionOf(entry), ...(told ? {private: true} : {})}
    entries.set(address, next)
    written.push([told || entry.head.taken ? 'place' : kind, next])
  }
  const view = {...project, entries, get: address => entries.get(address), all: (...kinds) => [...entries.values()].filter(entry => kinds.includes(entry.kind))}
  const account = accountOf(view)
  const faults = own.concat(written.flatMap(([shape, entry]) => [...faultsIn(shape, entry).map(fault => ({...fault, at: entry.address})), ...linkFaults(entry, view, account)]))
  if (faults.length) {
    const error = new FieldError(faults[0].code, faults[0].at, faults.map(fault => fault.says).join(' '))
    error.faults = faults
    throw error
  }
  return act
}

// `held` is what an entry already says. A person may have quoted it.
function repeats(project, texts, held = '') {
  const notes = [], ours = runsOf(held)
  for (const told of project.all('note')) if (told.words) {
    const runs = runsOf(told.words.title + '\n' + told.words.text).difference(ours)
    const shared = runs.size && texts.filter(Boolean).map(text => sharedRun(runs, text)).find(Boolean)
    if (shared) notes.push(`These words repeat something private from ${told.address}: “${shared}”. They would stay in the project if that is taken back.`)
  }
  return notes
}

// Some entries have no place for the days on which they were written and
// changed, so one file holds those days for the whole project. A record that
// repeats the words behind `runs` loses them.
const dated = (project, ...marks) => datedWithout(project, new Set(), marks)
function datedWithout(project, runs, marks) {
  if (!marks.length && !runs.size) return []
  if (project.faults.some(fault => fault.at === 'days.json')) return marks.length ? stop('unreadable', 'days.json', 'days.json cannot be read, and writing it again would lose what it holds.', 'Mend it or put it back from Git.') : []
  const days = structuredClone(project.days)
  for (const [address, what, more] of marks) {
    const own = days[address] ?? {}
    if (what === 'read') days[address] = {...own, read: {on: project.on, ...more}}
    else if (what === 'removed') days[address] = {...own, removed: [...own.removed ?? [], {on: project.on, ...more}]}
    else if (what === 'written' && !own.written) days[address] = {...own, written: project.on}
    // A person approves each change to a channel, so each of them counts.
    else if (address.startsWith('channels/') || own.written !== project.on && own.changed?.at(-1) !== project.on) days[address] = {...own, changed: [...own.changed ?? [], project.on]}
  }
  if (runs.size) for (const [address, own] of Object.entries(days)) {
    if (!project.get(address) && sharedRun(runs, address.replace(/[/-]/g, ' '))) delete days[address]
    else if (own.removed?.some(({said}) => said && sharedRun(runs, said))) days[address] = {...own, removed: own.removed.map(({said, ...act}) => said && !sharedRun(runs, said) ? {...act, said} : act)}
  }
  const rows = Object.entries(days).sort(([a], [b]) => a.localeCompare(b)).map(([at, own]) => `  ${JSON.stringify(at)}: ${JSON.stringify(own)}`), text = `{\n${rows.join(',\n')}\n}\n`
  return text === project.daysSource || !rows.length && project.daysSource === undefined ? [] : [{place: 'project', path: 'days.json', text, was: project.daysSource === undefined ? null : digest(project.daysSource)}]
}

// Notes

const placeText = ({corrected, taken, times = 1}) => taken ? `Someone told us this and took it back on ${dayInWords(taken)}. Their words are gone.` :
  'Someone told us this. Their words are kept outside the project, and they can take them back.' +
  (corrected ? ` They corrected them on ${dayInWords(corrected)}.${times > 1 ? ` That was correction ${times}.` : ''}` : '')

function asItCame(words, remark) {
  const text = paragraph(words)
  // A first-level heading in what reached us would read as a second title.
  const fence = '~'.repeat(Math.max(3, ...[...text.matchAll(/^ {0,3}(~{3,})/gm)].map(([, run]) => run.length + 1)))
  const quoted = new RegExp(`^# |^## ${headings.remark}\\s*$`, 'm').test(text) ? `${fence}text\n${text}\n${fence}` : text
  return quoted + (paragraph(remark) ? `\n\n## ${headings.remark}\n\n${paragraph(remark)}` : '')
}

// The address of a message says whether it was kept before. Two passages of
// one page are two notes, so there the words count as well.
const placeKey = source => digest(source.trim()), pageKey = source => digest(`page\n${source.trim()}`), passageKey = ({source, words}) => digest(`${source.trim()}\n${words.trim().replace(/\s+/g, ' ')}`)
const keysOf = given => given.how === 'told' ? [placeKey(given.source)] : [pageKey(given.source), passageKey(given)]
function onlyOnce(project, given, own) {
  if (!given.source?.trim()) return
  const told = given.how === 'told', same = project.all('note').find(entry => {
    const held = entry.words ?? entry
    return entry.address !== own && !entry.head.taken && held.head.source?.trim() === given.source.trim() && (entry.head.how === 'told') === told && (told || readNote(held).words.trim() === given.words.trim())
  })?.address
  if (same) stop('repeated', same, `${same} already holds ${told ? 'a message from this address' : 'these words from this address'}.`, told ? 'If the person corrected it, use correct. If this is another message in the same place, add to the address what sets it apart, such as #2.' : 'If the page says something else now, give its words as they are now.')
  if (project.takenLost) stop('unreadable', 'taken.json (private store)', 'The list of messages that were taken back cannot be read, so Field cannot tell whether this is one of them.', 'Put the file back from a backup of this machine. Remove it only if there is none.')
  if ([placeKey(given.source), told ? pageKey(given.source) : passageKey(given)].some(key => project.taken.has(key))) stop('taken', 'source', 'This was taken back or withdrawn. It is not kept again.', 'Leave it where it is.')
}

const firstWords = words => {
  const first = paragraph(words).split(/[\n\u2028\u2029]/).map(line => line.replace(/^[#>*\-\s]+/, '')).find(line => /[\p{L}\p{N}]/u.test(line)) ?? 'Without words'
  const sentence = /^.{12,90}?[.!?](?=\s|$)/.exec(first)?.[0] ?? first
  return (sentence.length <= 90 ? sentence : sentence.slice(0, sentence.lastIndexOf(' ', 88) > 40 ? sentence.lastIndexOf(' ', 88) : 88) + ' …').replace(/[.]$/, '')
}

export async function note(project, account, {how, words, title, from, channel, source, happened, shown, under = [], bears = [], remark, id, promises = [], people = []}) {
  if (!['told', 'published', 'seen'].includes(how)) stop('missing', 'how', 'Say how this reached us. Someone told us, it was published, or we saw it ourselves.')
  if (!paragraph(words)) stop('missing', 'words', 'There are no words to keep.')
  if (!paragraph(from)) stop('missing', 'from', how === 'seen' ? 'Say how it was watched or counted.' : 'Say who or what this came from, by its part in things and never by name.')
  if (!paragraph(channel)) stop('missing', 'channel', 'Name the channel it came by, such as support, conversations or reading.', '“guide topics” lists them.')
  const route = await channelOf(channel, project)
  onlyOnce(project, {how, source, words: asItCame(words)})
  if (happened && !isDay(happened)) stop('wrong-value', 'happened', `${happened} is not a date written YYYY-MM-DD.`)
  needsTitle('title', title)
  const files = [], notes = [], told = how === 'told', heading = paragraph(title) || firstWords(words)
  const made = []
  for (const given of promises) {
    const act = await promise({...project, told: told ? new Map([...project.told, ['', {title: heading, text: words}]]) : project.told, get: at => project.get(at) ?? files.find(file => file.path === at + '.md')}, account, {...given, ...(given.said || given.channels ? {} : route.own ? {channels: [channel]} : {}), for: given.for ?? (told ? stop('missing', 'promises', 'Say in “for” to whom this was promised, in words that give nobody away. A promise is kept in the project folder.') : from)})
    if (told) { const runs = new Set([heading, words, from].flatMap(text => [...runsOf(text)])), shared = sharedRun(runs, [given.title, given.text, given.for, given.said].filter(Boolean).join('\n')); if (shared) notes.push(`${act.address} repeats their own words: “${shared}”. It is kept in the project folder and stays there if they take them back.`) }
    files.push(...act.files)
    made.push(act.address)
  }
  binding(project, account, under)
  for (const address of people) reached(project, address, 'group')
  const binds = [...new Set([...under, ...made, ...route.under.filter(to => ['owed', 'standing'].includes(account.stateOf(project.get(to) ?? {})))])]
  const targets = bears.map(({to, why}) => { reached(project, to, 'claim', 'choice'); return {to, ...(paragraph(why) ? {why: paragraph(why)} : {})} })
  const facts = {on: project.on, from: paragraph(from), channel, source: source || undefined, happened: happened || undefined, shown: paragraph(shown) || undefined, people: people.length ? people : undefined}
  let address
  if (told) {
    if (!project.field.private) stop('no-store', 'field.json', 'This project has no private store yet.', 'Add “private” with a name of its own to field.json.')
    const numbers = [...[...project.names].filter(name => name.startsWith('notes/')).map(name => name.slice(6)), ...project.toldSources.keys()].map(id => /^\d+$/.test(id) ? Number(id) : 0)
    const number = Math.max(0, ...numbers) + 1
    address = `notes/${number}`
    if (targets.some(target => target.why)) notes.push('The reasons why it may affect these are left out of the project, where they could give the words away.')
    files.push({place: 'private', path: `notes/${number}.md`, was: null, text: formatEntry({head: arrange(facts, 'told'), title: heading, text: asItCame(words, remark)})})
    files.push(projectFile(project, `notes/${number}.md`, formatEntry({title: kept.title, text: placeText({}),
      head: arrange({how, under: binds.length ? binds : undefined, bears: targets.length ? targets.map(({to}) => ({to})) : undefined}, 'place')})))
    notes.push(`The person can correct this or ask for it back. Its number is ${number}.`)
    if (!binds.length) notes.push('It is closed until our promise about it is written down. Nothing may use it before then.')
    notes.push(...(await tracesOf(project, [{at: address, runs: runsOf(`${heading}\n${words}`)}])).map(trace => traceText(project, trace)))
  } else {
    const name = freeID(project, 'notes', id ?? suggestID(heading))
    address = `notes/${name}`
    files.push(projectFile(project, `notes/${name}.md`, formatEntry({title: heading, text: asItCame(words, remark),
      head: arrange({how, ...facts, under: binds.length ? binds : undefined, bears: targets.length ? targets : undefined}, 'note')})))
    notes.push(...repeats(project, [words, heading, remark, from, source, shown, ...targets.map(target => target.why)]))
  }
  const suggested = mayBearOn(project, account, `${heading}\n${words}`, {except: targets.map(target => target.to)})
  // Words that match are a poor guide to what matters. When nobody has said
  // which entries this may affect, whoever wrote it is shown the signs we listen for.
  return sound(project, {act: 'note', address, files, notes, suggested, listen: targets.length ? [] : listenFor(project, account), says: `“${heading}”`})
}

// Our own description of a note can be put right. The words never change
// here, whoever said them.
export async function describe(project, account, address, {title, from, channel, source, happened, shown, remark}) {
  const entry = reached(project, address, 'note'), held = entry.private ? entry.words : entry
  if (entry.head.taken) stop('taken', address, 'This was taken back.')
  if (!held) stop('words-elsewhere', address, 'The words are not in this machine’s private store.')
  if (happened && !isDay(happened)) stop('wrong-value', 'happened', `${happened} is not a date written YYYY-MM-DD.`)
  if (channel !== undefined) await channelOf(channel, project)
  if (source !== undefined && source.trim() !== held.head.source?.trim()) onlyOnce(project, {how: entry.head.how, source, words: readNote(held).words}, address)
  needsTitle('title', title)
  const using = [...new Set(account.rests(address).map(use => use.from))], cited = using.filter(at => project.get(at)?.kind === 'claim')
  if (paragraph(title) && !entry.private && paragraph(title) !== entry.title && cited.length) stop('wrong-value', 'title', `${list(cited)} ${cited.length === 1 ? 'cites' : 'cite'} it by its title.`, 'Leave the title as it is.')
  const given = {from, channel, source, happened, shown}, head = {...held.head}
  for (const [name, value] of Object.entries(given)) if (value !== undefined) head[name] = paragraph(value) || undefined
  const {words, remark: before} = readNote(held), said = remark === undefined ? before : paragraph(remark), text = words + (said ? `\n\n## ${headings.remark}\n\n${said}` : '')
  const next = formatEntry({head: arrange(head, entry.private ? 'told' : 'note'), title: paragraph(title) || held.title, text}), moved = []
  // A note came under the promises of the channel it was filed under.
  if (channel !== undefined && channel !== held.head.channel) {
    const live = names => names.filter(to => ['owed', 'standing'].includes(account.stateOf(project.get(to) ?? {}))), before = await channelOf(held.head.channel, project).then(route => live(route.under), () => []), now = live((await channelOf(channel, project)).under), has = entry.head.under ?? []
    const old = has.filter(to => before.includes(to) && !now.includes(to)), fresh = now.filter(to => !has.includes(to))
    if (old.length) moved.push(`It is still under ${list(old)}, which came with ${held.head.channel}.`)
    if (fresh.length) moved.push(`The page of ${channel} names ${list(fresh)}, and this note is not under ${fresh.length === 1 ? 'it' : 'them'}.`)
    if (moved.length) moved.push('Change that with put_under.')
  }
  return sound(project, {act: 'note', hidden: true, address, says: 'Our description of it changes, and the words stay.', notes: entry.private ? [moved.join(' ')].filter(Boolean) : [...[moved.join(' ')].filter(Boolean), ...repeats(project, [title, remark, from, source, shown]), ...(using.length && (remark !== undefined || title) ? [`${list(using)} ${using.length === 1 ? 'uses' : 'use'} it and will come back to be read again.`] : [])],
    files: [entry.private ? {place: 'private', path: `notes/${entry.id}.md`, was: digest(entry.words.source), text: next} : projectFile(project, entry.path, next)]})
}

export async function correct(project, account, address, {words, title, remark, strike = []}) {
  const entry = reached(project, address, 'note')
  if (!entry.private) stop('not-theirs', address, 'Only someone who told us something can correct it.', 'If a page now says something else, keep what it says now as a new note.')
  if (entry.head.taken) stop('taken', address, 'This was taken back.')
  if (!entry.words) stop('words-elsewhere', address, 'The words are not in this machine’s private store.')
  if (!paragraph(words)) stop('missing', 'words', 'There are no words to keep.')
  needsTitle('title', title)
  if (remark === undefined && readNote(entry.words).remark) stop('missing', 'remark', 'This note has a remark of ours about the old words.', 'Read it, then give “remark” as it should read now. An empty one leaves it out.')
  const times = entry.head.corrected ? Number(/correction (\d+)\./.exec(entry.text)?.[1] ?? 1) + 1 : 1
  // A corrected note is offered again, so an earlier reason to set it aside goes.
  const place = {...entry.head, bears: entry.head.bears?.map(({to}) => ({to})), corrected: project.on}, using = [...new Set(account.rests(address).map(use => use.from))]
  const struck = await strikeOut(project, strike, entry, `the words of ${address} were corrected`), runs = runsOf(entry.words.title + '\n' + entry.words.text)
  // Nobody can look for the old words once they are gone.
  const act = sound(project, {act: 'correct', address, says: 'Their new words replace the old ones, which are removed.',
    notes: [...(using.length ? [`${list(using)} ${using.length === 1 ? 'uses' : 'use'} it and will come back to be read again.`] : []), ...struck.notes],
    files: [...struck.files, ...datedWithout(project, runs, struck.marks),
      {place: 'private', path: `notes/${entry.id}.md`, was: digest(entry.words.source), text: formatEntry({head: arrange({...entry.words.head, corrected: project.on}, 'told'), title: paragraph(title) || firstWords(words),
        text: asItCame(words, remark)})},
      projectFile(project, entry.path, formatEntry({head: arrange(place, 'place'), title: kept.title, text: placeText({...place, times})}))
    ]})
  act.notes.push(...(await tracesOf(project, [{at: address, runs}], act.files)).map(trace => traceText(project, trace)))
  return act
}

// Takes a passage that retells someone’s words out of an entry of ours. The
// person who took them back comes before the rule that first words stay, so
// a choice that was made gets a new seal and says on which day. Words that
// somebody decided or promised in are taken out and never replaced. The page
// of a channel stays with the person who approves it.
const retells = new Set(['for', 'decides', 'holder', 'from', 'shown', 'why', 'title', 'took', 'said', 'uncertainty'])
async function strikeOut(project, strikes, note, because) {
  const files = new Map(), marks = [], notes = [], renamed = new Map(), says = `[Taken out on ${dayInWords(project.on)}, because ${because}.]`, brief = '[taken out]'
  for (const {from, words, instead} of strikes) {
    const entry = reached(project, from, 'claim', 'choice', 'promise', 'group', 'channel', 'note', 'page')
    if (entry.private) stop('wrong-kind', from, 'These are somebody’s own words. Only an entry of ours is changed this way.')
    if (entry.kind === 'channel') stop('wrong-kind', from, 'A person approves every word of the page of a channel, so nothing is taken out of it here.', 'Ask them for a new text, and write it with channel.')
    if (!paragraph(words)) stop('missing', 'strike', `Give the passage of ${from} that retells it.`)
    if (/(^|\s)#{1,6}\s/.test(paragraph(words))) stop('wrong-value', 'strike', 'The passage holds a heading.', 'Give the sentences under it, and leave the heading out.')
    const fixed = entry.kind === 'promise' || entry.head?.chosen
    if (fixed && note.head.how === 'seen') stop('wrong-value', 'strike', `${note.address} is a count of our own, so nobody’s words are retold in ${from}.`, 'Look at the choice again, or change the promise.')
    if (instead !== undefined && fixed) stop('wrong-value', 'strike', `${from} keeps the words it was ${entry.kind === 'promise' ? 'made' : 'decided'} in. A passage can be taken out of it and not replaced.`, 'Leave out “instead”.')
    const source = files.get(entry.path)?.text ?? await readFile(join(project.root, entry.path), 'utf8')
    const passage = new RegExp(paragraph(words).split(/\s+/).map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'), 'g')
    let count = 0, text
    const out = (value, mark = says) => value.replace(passage, () => { count++; return instead === undefined ? mark : paragraph(instead) })
    // A title keeps a short mark, and two options that become alike get a number.
    const options = new Map(), used = new Set()
    const prose = text => text.split('\n').some(line => /^#{2,6} /.test(line)) ? text.split(/^(#{2,6} .*)$/m).map((part, n) => {
      if (n % 2 === 0) return out(part)
      if (part.startsWith('## ') && (Object.values(headings).includes(part.slice(3).trim()) || /^## (?:Looked again|Changed|Kept|Released) on \d/.test(part))) return part
      let next = out(part, brief)
      if (part.startsWith('### ')) { for (let k = 2; used.has(next); k++) next = `${out(part, brief)} ${k}`; used.add(next); options.set(part.slice(4).trim(), next.slice(4).trim()) }
      return next
    }).join('') : out(text)
    // A member that would be left empty keeps the mark.
    const filled = (value, mark) => { const next = out(value, mark); return next.trim() || !value.trim() ? next : mark }
    const within = (value, name) => typeof value === 'string' ? name === 'took' ? options.get(value) ?? value : retells.has(name) ? filled(value, name === 'said' || name === 'why' || name === 'uncertainty' ? says : brief) : value : Array.isArray(value) ? value.map(item => within(item, name)) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, within(item, key)])) : value
    if (['note', 'choice', 'promise', 'group'].includes(entry.kind)) {
      const now = parseEntry(source), {words: theirs, remark} = entry.kind === 'note' ? readNote(now) : {}
      if (now.head.chosen && now.head.seal !== sealOf(now)) stop('first-words-changed', from, 'The first words of this choice were changed before.', 'Put back what Git holds, then take the passage out.')
      const next = {title: filled(now.title, brief), text: entry.kind === 'note' ? theirs + (remark ? `\n\n## ${headings.remark}\n\n${out(remark)}` : '') : prose(now.text), head: {...within(now.head), ...(fixed ? {struck: [...new Set([...now.head.struck ?? [], project.on])]} : {})}}
      text = formatEntry({...next, head: arrange(next.head, entry.kind)})
      if (now.head.chosen) text = formatEntry({...next, head: arrange({...next.head, seal: sealOf(parseEntry(text))}, entry.kind)})
      if (next.title !== now.title) renamed.set(from, slug(next.title))
      if (entry.kind === 'choice' && !fixed && readChoice(now).expect && !expects(readChoice(next).expect)) notes.push(`${from} no longer says what we expect. Write that again before anybody decides.`)
    } else {
      const opened = entry.kind === 'claim' ? /^---\r?\n([^]*?)\r?\n---\r?\n/.exec(source) : undefined
      const head = opened && within(JSON.parse(opened[1]))
      if (head?.uncertainty === says && instead !== undefined) delete head.uncertainty
      text = (opened ? `---\n${JSON.stringify(head)}\n---\n` : '') + source.slice(opened?.[0].length ?? 0).split(/^(#{1,6} .*)$/m).map((part, n) => out(part, n % 2 ? brief : says)).join('')
    }
    // The title of a page is kept with its report.
    if (entry.kind === 'page') {
      const path = `library/items/${entry.owner.slice(8)}.json`, held = files.get(path)?.text ?? await readFile(join(project.root, path), 'utf8'), item = JSON.parse(held), before = count
      item.pages = item.pages.map(page => page.id === entry.id ? {...page, title: filled(page.title, brief)} : page)
      if (count > before) files.set(path, {place: 'project', path, text: JSON.stringify(item, null, 2) + '\n', was: files.get(path)?.was ?? digest(held)})
    }
    if (!count) stop('no-such-passage', from, `${from} does not hold these words: “${paragraph(words)}”.`, 'Copy the passage as read shows it.')
    if (!fixed && entry.kind !== 'note') marks.push([entry.owner ?? from, 'changed'])
    files.set(entry.path, {place: 'project', path: entry.path, text, was: files.get(entry.path)?.was ?? digest(source)})
  }
  // A claim cites a section by its title, so a title that changed is changed
  // there as well. The claim then comes back to be read again.
  for (const claim of project.all('claim')) if (claim.sources.some(source => source.section && renamed.has(source.to))) {
    const held = files.get(claim.path)?.text ?? await readFile(join(project.root, claim.path), 'utf8'), [whole, json] = /^---\r?\n([^]*?)\r?\n---/.exec(held), head = JSON.parse(json)
    head.sources = head.sources.map((source, n) => claim.sources[n]?.section && renamed.has(claim.sources[n].to) ? {...source, uri: `${source.uri.split('#')[0]}#${renamed.get(claim.sources[n].to)}`} : source)
    files.set(claim.path, {place: 'project', path: claim.path, text: held.replace(whole, () => `---\n${JSON.stringify(head)}\n---`), was: files.get(claim.path)?.was ?? digest(held)})
  }
  const act = {address: strikes[0]?.from, files: [...files.values()]}
  sound(project, act)
  if (act.files.some(file => file.path.startsWith(project.folder + '/'))) await validClaims(project, act)
  return {files: act.files, marks, notes}
}

export async function takeBack(project, account, address, {strike = []} = {}) {
  const entry = reached(project, address, 'note'), theirs = entry.private
  // On this machine the words can still be there, although another machine
  // has taken the note back already.
  const held = theirs ? project.toldSources.get(entry.id) : undefined, over = entry.head.taken && held === undefined, own = theirs ? project.told.get(entry.id) : over ? undefined : entry
  const struck = await strikeOut(project, strike, entry, theirs ? `the words of ${address} were taken back` : `${address} was withdrawn`), notes = [...struck.notes], from = [...new Set(strike.map(({from}) => from))]
  for (const {from, words} of strike) if (project.get(from).kind === 'promise' || project.get(from).head?.chosen) {
    if (!own) notes.push(`The words of ${address} are not here, so Field cannot compare “${paragraph(words)}” with them. Take it out of ${from} only if it retells what the person said.`)
    else if (!bare(words).some(word => word.length > 3 && bare(`${own.title} ${own.text}`).includes(word))) notes.push(`“${paragraph(words)}” in ${from} shares no word with this note. Take it out only if it retells what the person said.`)
  }
  if (over) {
    if (!struck.files.length) stop('taken', address, `This was already ${theirs ? 'taken back' : 'withdrawn'}.`, 'Give in “strike” any passage of ours that still retells it.')
    return {act: 'take-back', address, notes, says: `The passages are taken out of ${list(from)}.`, files: [...struck.files, ...dated(project, ...struck.marks)]}
  }
  const runs = theirs && own ? runsOf(`${own.title}\n${own.text}`) : new Set()
  const using = [...new Set(account.rests(address).map(use => use.from))]
  const promises = (entry.head.under ?? []).filter(to => project.get(to) && ['owed', 'standing'].includes(account.stateOf(project.get(to))))
  if (using.length) notes.push(`${list(using)} ${using.length === 1 ? 'uses it. It stays' : 'use it. They stay'}, marked as having lost that support, and will come back to be read again.`)
  if (promises.length) notes.push(`Our promise still stands: ${list(promises)}.`)
  if (from.length) notes.push(`The passages are taken out of ${list(from)}.`)
  // The name we gave something published or counted is in the project.
  if (!theirs) { const named = [...project.entries.values()].filter(other => other.address !== address && everythingIn(other).includes(JSON.stringify(entry.title).slice(1, -1))).map(other => other.address); notes.push(`Our title for it stays in its address${named.length ? ` and in ${list(named)}` : ''}.`) }
  const unread = [...new Set(using.flatMap(at => [at, ...account.rests(at).map(use => use.from)]))].filter(at => !from.includes(at))
  if (theirs && !own) notes.push('The words cannot be read here, so nobody has looked for them in the project. Take this back again where they are, and Field looks for them there.')
  else if (unread.length && theirs) notes.push(`Field finds words that were repeated and not a story that was retold. Read ${list(unread)} for one before you go on, and give each passage in “strike”.`)
  notes.push(theirs ? 'Field cannot reach backups of this machine, or what an agent wrote in its own log when it read this.' :
    'This was kept in the project folder, so Git and any other copy of the folder still hold it.')
  // A digest of its address keeps the same message from coming in again.
  const source = own?.head.source, knows = source && project.store && !project.takenLost
  if (!knows && !(theirs && held === undefined)) notes.push(`Field will not notice if the same message comes in again, because ${!own ? 'its address could not be read' : !source ? 'the note gave no address' : !project.store ? 'this project has no private store' : 'the list of messages that were taken back cannot be read'}.`)
  const head = {how: entry.head.how, under: entry.head.under, corrected: entry.head.corrected, taken: entry.head.taken ?? project.on}
  const act = {act: 'take-back', address, notes, says: theirs && held === undefined ? 'The words are not on this machine, so they are not removed yet. Take this back again on the machine that holds them.' : theirs ? 'The words, our title and our remarks are removed for good.' : 'The words and our remarks are removed.', files: [
    ...(theirs ? [{place: 'private', path: `notes/${entry.id}.md`, text: null, was: held === undefined ? null : digest(held)}] : []),
    ...(knows ? [{place: 'private', path: 'taken.json', was: project.takenSource === undefined ? null : digest(project.takenSource), text: JSON.stringify([...new Set([...project.taken, ...keysOf({how: entry.head.how, source, words: readNote(own).words})])].sort(), null, 2) + '\n'}] : []),
    projectFile(project, entry.path, formatEntry({head: arrange(head, 'place'), title: kept.taken, text: theirs ? placeText(head) : `This was withdrawn on ${dayInWords(project.on)}. The words are gone.`}), {anyway: true}), ...struck.files, ...datedWithout(project, runs, struck.marks)
  ]}
  // What is still there once everything above is written.
  act.notes.unshift(...(await tracesOf(project, [{at: address, runs}], act.files)).map(trace => traceText(project, trace)))
  return act
}

// Offers and promises that bind

const noteShape = entry => entry.private ? 'place' : entry.kind

const withClaims = (project, group, change) => {
  const claims = change(group.head.claims ?? [])
  return projectFile(project, group.path, formatEntry({...group, head: arrange({...group.head, claims: claims.length ? claims : undefined}, 'group')}))
}

// When an entry is removed, what was offered to it is offered no longer.
async function letGo(project, address, notes) {
  const offered = project.all('note').filter(entry => entry.head.bears?.some(link => link.to === address))
  if (offered.length) notes.push(`${list(offered.map(entry => entry.address))} no longer ${offered.length === 1 ? 'waits' : 'wait'} beside it.`)
  const files = offered.map(entry => {
    const bears = entry.head.bears.filter(link => link.to !== address)
    return projectFile(project, entry.path, formatEntry({...entry, head: arrange({...entry.head, bears: bears.length ? bears : undefined}, noteShape(entry))}))
  })
  // What a choice is part of and what it replaces are no first words, so a
  // choice that was made can let go of them.
  for (const entry of project.all('choice')) if (entry.head.follows === address || entry.head.serves?.some(link => link.to === address)) {
    const serves = entry.head.serves?.filter(link => link.to !== address)
    notes.push(`${entry.address} no longer names it.`)
    files.push(rewrite(project, entry, {...entry.head, serves: serves?.length ? serves : undefined, follows: entry.head.follows === address ? undefined : entry.head.follows}))
  }
  for (const group of project.all('group')) if (group.head.claims?.includes(address)) files.push(withClaims(project, group, claims => claims.filter(at => at !== address)))
  for (const item of project.all('report')) if (item.links.some(link => link.to === address)) {
    const {links, ...kept} = JSON.parse(await readFile(join(project.root, item.path), 'utf8')), left = links.filter(link => link.to !== address)
    notes.push(`${item.address} no longer links to it.`)
    files.push(await projectRaw(project, item.path, JSON.stringify({...kept, ...(left.length ? {links: left} : {})}, null, 2) + '\n'))
  }
  return files
}

export function bears(project, account, from, to, why) {
  const entry = reached(project, from, 'note')
  reached(project, to, 'claim', 'choice')
  if (entry.head.taken) stop('taken', from, 'This was taken back.')
  if (entry.head.bears?.some(link => link.to === to)) stop('repeated', from, `It already says that it may affect ${to}.`)
  const link = {to, ...(paragraph(why) && !entry.private ? {why: paragraph(why)} : {})}
  return sound(project, {act: 'bears', address: from, says: `“${nameOf(entry)}” may affect ${to}.`,
    notes: paragraph(why) && entry.private ? ['The reason is left out of the project, where it could give the words away.'] : repeats(project, [why]),
    files: [projectFile(project, entry.path, formatEntry({...entry, head: arrange({...entry.head, bears: [...entry.head.bears ?? [], link]}, noteShape(entry))}))]})
}

export function setAside(project, account, from, to, why, {person} = {}) {
  const entry = reached(project, from, 'note', 'choice'), name = entry.kind === 'note' ? 'bears' : 'serves'
  const link = entry.head[name]?.find(link => link.to === to)
  if (!link) stop('no-offer', from, `It does not say that it may affect ${to}.`)
  if (!paragraph(why)) stop('missing', 'why', 'Say why it changes nothing here. The next person will want to know.')
  // The place of a told note is in the project, and so is this reason.
  const shared = entry.private ? repeats(project, [why]) : []
  if (shared.length) stop('repeats-private-words', from, shared[0], 'Give the reason without retelling it.')
  const head = {...entry.head, [name]: entry.head[name].map(item => item === link ? {...item, aside: {on: project.on, by: person ? 'person' : 'agent', why: paragraph(why), edition: entry.edition}} : item)}
  return sound(project, {act: 'aside', address: from, says: `“${nameOf(entry)}” changes nothing about ${to}.`, notes: repeats(project, [why]),
    files: [projectFile(project, entry.path, formatEntry({...entry, head: arrange(head, noteShape(entry))}))]})
}

// Nothing new comes under a promise that is over.
const binding = (project, account, promises) => { for (const to of promises) { const state = account.stateOf(reached(project, to, 'promise')); if (state === 'kept' || state === 'released') stop('repeated', to, `This promise was ${state} on ${dayInWords(project.get(to).head[state])}, so nothing new comes under it.`) } }

export function under(project, account, address, promises, {mistake = false} = {}) {
  const entry = reached(project, address, 'note', 'choice')
  if (mistake) {
    const left = (entry.head.under ?? []).filter(to => !promises.includes(to)), never = promises.filter(to => !entry.head.under?.includes(to)), using = account.rests(address).map(use => use.from)
    if (never.length) stop('wrong-value', address, `${address} is not under ${list(never)}.`)
    if (!left.length && entry.private && using.length) stop('closed', address, `${list([...new Set(using)])} ${new Set(using).size === 1 ? 'uses' : 'use'} it, and nothing would be promised about it any more.`, 'Put it under the right promise first.')
    return sound(project, {act: 'under', address, notes: !left.length && entry.private ? ['It is closed until our promise about it is written down.'] : [], says: `${list(promises)} no longer ${promises.length === 1 ? 'binds' : 'bind'} it. It was put there by mistake.`,
      files: [projectFile(project, entry.path, formatEntry({...entry, head: arrange({...entry.head, under: left.length ? left : undefined}, noteShape(entry))}))]})
  }
  binding(project, account, promises)
  return sound(project, {act: 'under', address, notes: [], says: `${list(promises)} ${promises.length === 1 ? 'binds' : 'bind'} this and everything that uses it.`,
    files: [projectFile(project, entry.path, formatEntry({...entry, head: arrange({...entry.head, under: [...new Set([...entry.head.under ?? [], ...promises])]}, noteShape(entry))}))]})
}

// Choices

// Two entries that are based on each other bring each other back for ever.
const leansOn = (account, from, on, seen = new Set()) => from === on || !seen.has(from) && (seen.add(from), account.grounds(from).some(ground => ground.to && leansOn(account, ground.to, on, seen)))
const noLoop = (account, to, own) => { if (own && leansOn(account, to, own)) stop('loop', to, `${to} is already based on ${own}, so each would bring the other back for ever.`, 'Name what that one is based on instead.') }

function groundFor(project, account, {to, why, way}, before, own) {
  const target = reached(project, to)
  if (target.kind === 'group') stop('wrong-kind', to, 'A group of people supports nothing by itself.', 'Name the claim about them, and give the group in “people”.')
  if (account.isClosed(target)) stop('closed', to, `Nothing has been promised about ${to} yet, so nothing may use it.`, 'Write down our promise about it first.')
  if (target.head?.taken) stop('taken', to, `${to} was ${target.head.how === 'told' ? 'taken back' : 'withdrawn'}.`, before ? `Leave ${to} out with “drop”.` : undefined)
  if (!before) noLoop(account, target.address, own)
  const reason = paragraph(why) || before?.why
  if (!reason) stop('missing', to, `Give the part that ${to} plays here.`)
  if (way && !ways.includes(way)) stop('wrong-value', to, `“${way}” is not a direction. Use for, against or limits.`)
  return {to, why: reason, ...((way ?? before?.way ?? 'for') === 'for' ? {} : {way: way ?? before.way}), title: target.title, edition: target.edition}
}

export const unsaid = 'Nobody wrote down what we expected before this was decided.'
const choiceText = ({about, before, options, expect, wrong, more = []}) => [
  paragraph(about),
  options.length ? [`## ${headings.options}`, paragraph(before), ...options.flatMap(({title, text}) => [`### ${title}`, paragraph(text)])].filter(Boolean).join('\n\n') : '',
  ...more.map(({heading, text}) => `## ${heading}\n\n${text}`.trim()),
  paragraph(expect) ? `## ${headings.expect}\n\n${paragraph(expect)}` : '',
  paragraph(wrong) ? `## ${headings.wrong}\n\n${paragraph(wrong)}` : ''
].filter(Boolean).join('\n\n')

const expects = text => { const seen = plain(paragraph(text).replace(/<!--[^]*?-->/g, '').replace(/\[(?:Taken out on [^\]]*|taken out)\]/g, '')).replace(/\s+/g, ' ').trim(); return /[\p{L}\p{N}]/u.test(seen) && seen !== unsaid }

export async function choose(project, account, {person, ...input}) {
  const {address, reread} = input, onlyRead = reread && Object.entries(input).every(([name, value]) => ['address', 'reread'].includes(name) || value === undefined), prior = address ? reached(project, address, 'choice') : undefined
  if (prior?.head.chosen) stop('already-chosen', address, 'This choice has been made, and its first words stay.', 'Look at it again, or make a new choice that replaces it.')
  if (input.remove) {
    if (!prior) stop('missing', 'choice', 'Say which open choice to remove.')
    const using = [...new Set(account.rests(address).map(use => use.from))]
    if (using.length) stop('wrong-value', address, `${list(using)} ${using.length === 1 ? 'is' : 'are'} based on it. Change ${using.length === 1 ? 'that' : 'those'} first.`)
    neverSent(project, address, 'Decide it instead, so that the record keeps its reason.')
    const notes = []
    return letGo(project, address, notes).then(files => sound(project, {act: 'choose', address, says: 'The open choice is removed.', notes, files: [{...projectFile(project, prior.path), text: null}, ...files, ...dated(project, [address, 'removed', {by: 'agent'}])]}))
  }
  const before = prior ? {...prior.head, title: prior.title, ...readChoice(prior)} : {options: []}
  const next = {...before, ...Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined))}
  for (const [name, says] of [['title', 'Say what would be done, beginning with a verb.'], ['for', 'Say whom this concerns, by their part in things.'], ['decides', 'Say who decides, by role.']])
    if (!paragraph(next[name])) stop('missing', name, says)
  // A new text replaces the whole of the old one, with any section in it.
  const gone = input.about === undefined ? [] : (before.more ?? []).filter(({heading}) => !input.about.includes(`## ${heading}`)).map(({heading}) => heading)
  if (input.about !== undefined) next.more = []
  const stands = new Map((before.stands ?? []).map(ground => [ground.to, ground]))
  for (const to of input.drop ?? []) if (!stands.delete(to)) stop('no-such-entry', to, `It is not based on ${to}.`)
  if (reread) for (const [to, ground] of stands) {
    if (!project.get(to)) stop('no-such-entry', to, `“${ground.title}” is no longer in this project.`, `Leave ${to} out with “drop”.`)
    stands.set(to, groundFor(project, account, {to}, ground))
  }
  for (const ground of input.grounds ?? []) stands.set(ground.to, groundFor(project, account, ground, stands.get(ground.to), address))
  const serves = input.serves?.map(to => { reached(project, to, 'choice'); return before.serves?.find(link => link.to === to) ?? {to} }) ?? before.serves
  binding(project, account, (input.under ?? []).filter(to => !before.under?.includes(to)))
  for (const to of input.people ?? []) reached(project, to, 'group')
  await named(project, input.channels)
  if (paragraph(input.expect) && !expects(input.expect)) stop('wrong-value', 'expect', 'This states no expectation.', 'Say which result you expect, and for whom. A guess is fine.')
  needsTitle('title', input.title)
  needsTitle('options', input.options?.map(option => option.title) ?? [])
  for (const name of ['about', 'wrong']) needsText(name, input[name])
  needsText('options', input.options?.map(option => option.text) ?? [])
  const head = {for: paragraph(next.for), people: next.people?.length ? next.people : undefined, channels: next.channels?.length ? next.channels : undefined, decides: paragraph(next.decides), due: next.due || undefined, serves: serves?.length ? serves : undefined, follows: next.follows || undefined,
    under: next.under?.length ? next.under : undefined, stands: stands.size ? [...stands.values()] : undefined}
  const title = paragraph(next.title), rewritten = ['about', 'options', 'expect', 'wrong'].some(name => input[name] !== undefined)
  const text = prior && !rewritten ? prior.text : choiceText(next), id = prior?.id ?? freeID(project, 'choices', input.id ?? suggestID(title))
  const entry = {head: arrange(head, 'choice'), title, text}, read = readChoice(entry), notes = []
  for (const name of ['expect', 'wrong']) if (input[name] !== undefined && (read[name] ?? '') !== paragraph(input[name])) stop('wrong-value', name, `“${name}” does not read back as it was given. It holds a second-level heading, or a fence before it is not closed.`)
  if (input.options && JSON.stringify(read.options.map(option => option.title)) !== JSON.stringify(input.options.map(option => paragraph(option.title)))) stop('wrong-value', 'options', 'The options do not read back as they were given. An option has one line as its title, and its text has no heading above the fourth level.')
  if (!readChoice({text: text + '\n\n## Looked again on 2000-01-01\n\nx'}).looks.length) stop('wrong-value', 'wrong', 'A fence in the text is not closed.')
  if (gone.length) notes.push(`${list(gone.map(heading => `“${heading}”`))} went with the old text. Give ${gone.length === 1 ? 'that section' : 'those sections'} in “about” to keep ${gone.length === 1 ? 'it' : 'them'}.`)
  if (!stands.size) notes.push('It does not say what it is based on yet.')
  if (!read.expect) notes.push('It does not say what we expect. That has to be written before the choice is made.')
  else if (!read.wrong) notes.push('It does not give a sign that we are wrong.')
  notes.push(...nameless(project, head))
  notes.push(...repeats(project, [title + '\n' + text, JSON.stringify(head)]))
  const suggested = prior ? [] : mayBearOn(project, account, title + '\n' + text, {except: [...stands.keys(), `choices/${id}`]}).filter(({address}) => address.startsWith('understanding/'))
  return sound(project, {act: 'choose', address: `choices/${id}`, notes, suggested, says: prior ? `The open choice “${title}” changes.` : `“${title}” is open.`,
    files: [projectFile(project, `choices/${id}.md`, formatEntry(entry)), ...dated(project, [`choices/${id}`, ...(!prior ? ['written'] : onlyRead ? ['read', {by: person ? 'person' : 'agent'}] : ['changed'])])]})
}

const rewrite = (project, entry, head, text = entry.text) => projectFile(project, entry.path, formatEntry({title: entry.title, text, head: arrange(head, entry.kind)}))

export function decide(project, account, address, {option, look, settle, without, said}) {
  const entry = reached(project, address, 'choice')
  if (entry.head.chosen) stop('already-chosen', address, 'This choice has been made.', 'Look at it again instead.')
  const read = readChoice(entry), notes = []
  let took
  if (read.options.length) {
    const wanted = paragraph(option).toLowerCase()
    took = read.options.find(({title}, n) => title.toLowerCase() === wanted || String(n + 1) === wanted)?.title ??
      stop('no-such-option', address, wanted ? `No option is called “${option}”.` : 'Name the option we take.', `The options are ${list(read.options.map(({title}, n) => `${n + 1}. ${title}`))}.`)
  } else if (paragraph(option)) stop('no-such-option', address, 'This choice names no options. It is a choice between doing this and leaving things as they are.')
  let {text} = entry
  if (!read.expect || !expects(read.expect)) {
    if (!without) stop('no-expectation', address, 'Nobody has written what we expect. After today it can never be written honestly.', 'Whoever decides says what they expect. Call choose with this choice and “expect”, and decide after that.')
    if (!paragraph(said)) stop('no-expectation', address, 'Only a person decides without an expectation.', 'Give their words in “said”, or write what you expect with choose and decide after that.')
    text = `${text}\n\n## ${headings.expect}\n\n${unsaid}`.trim()
    notes.push('The choice will say for good that nobody wrote down what we expected.')
  } else if (!read.wrong) notes.push('It does not give a sign that we are wrong.')
  const moved = account.lostSupport(entry)
  if (moved.length) stop('moved', address, `Something it is based on no longer reads as it did: ${list(moved.map(ground => ground.to))}.`, 'Read it, then renew the open choice with “reread”.')
  if (settle ? look : !look) stop('missing', 'look', 'Say when to look again, or that there is nothing to look for.')
  if (look && (!isDay(look) || look <= project.on)) stop('wrong-value', 'look', `${look} is not a later day written YYYY-MM-DD.`)
  const waits = account.offersTo(address).filter(offer => offer.waits)
  if (waits.length) notes.push(`${plural(waits.length, 'new thing may affect', 'new things may affect')} this and nobody has used ${waits.length === 1 ? 'it' : 'them'} or set ${waits.length === 1 ? 'it' : 'them'} aside: ${list(waits.map(offer => offer.from))}.`)
  if (!entry.head.stands?.length) notes.push('It does not say what it is based on.')
  if (!paragraph(said)) notes.push(`It says that an agent decided this${/\bagents?\b/i.test(entry.head.decides) ? '' : `, in place of ${lowerFirst(entry.head.decides)}`}.`)
  const head = {...entry.head, chosen: project.on, took, ...(paragraph(said) ? {said: paragraph(said)} : {by: 'agent'}), ...(settle ? {settled: project.on} : {look})}
  notes.push(...repeats(project, [said]))
  const seal = sealOf(parseEntry(formatEntry({head: arrange(head, 'choice'), title: entry.title, text})))
  return sound(project, {act: 'decide', address, notes, says: took ? `We took “${took}”. The first words stay from now on.` : 'We are doing this. The first words stay from now on.',
    files: [rewrite(project, entry, {...head, seal}, text)]})
}

export function start(project, account, address) {
  const entry = reached(project, address, 'choice')
  if (!entry.head.chosen) stop('too-early', address, 'Nothing starts before it is chosen.')
  if (entry.head.started) stop('repeated', address, `It started on ${dayInWords(entry.head.started)}.`)
  return sound(project, {act: 'start', address, says: 'It is in use from today.', files: [rewrite(project, entry, {...entry.head, started: project.on})],
    notes: [...(readChoice(entry).expect === unsaid ? ['Nothing was written about what we expect.'] : []), ...(entry.head.look ? [] : ['It has no day to look again.'])]})
}

// Nobody has looked yet, and someone who decides wants to do so another day.
export function putOff(project, account, address, day) {
  const entry = reached(project, address, 'choice')
  if (!entry.head.chosen) stop('too-early', address, 'This choice is still open. Give it another day to decide by with “due”.')
  if (!isDay(day) || day <= project.on) stop('wrong-value', 'day', day ? `${day} is not a later day written YYYY-MM-DD.` : 'Say on which day to look.')
  if (entry.head.settled) stop('repeated', address, `It was settled on ${dayInWords(entry.head.settled)}, so it has no next look.`, 'When something new comes, look at it again and give the next day there.')
  const head = {...entry.head, look: day}
  return sound(project, {act: 'put-off', address, says: `The next look is on ${dayInWords(day)}.`, notes: [], files: [rewrite(project, entry, head)]})
}

export function end(project, account, address) {
  const entry = reached(project, address, 'choice')
  if (!entry.head.started) stop('too-early', address, 'It never started.')
  if (entry.head.ended) stop('repeated', address, `It ended on ${dayInWords(entry.head.ended)}.`)
  const owed = (entry.head.under ?? []).filter(to => account.stateOf(project.get(to)) === 'owed')
  return sound(project, {act: 'end', address, says: 'It is no longer in use.', files: [rewrite(project, entry, {...entry.head, ended: project.on})],
    notes: [...(owed.length ? [`We still owe ${list(owed)}.`] : []), ...(entry.head.settled ? [] : ['Look at it again to record the result.'])]})
}

export function look(project, account, address, {found: finds = [], text, next, settle, grounds = [], said, person}) {
  const entry = reached(project, address, 'choice')
  if (!entry.head.chosen) stop('too-early', address, 'This choice is still open. A later look belongs to a choice we have made.')
  if (!finds.length || finds.some(find => !found.includes(find))) stop('missing', 'found', `Say what we found. Use one or more of ${list(found)}.`)
  if (!paragraph(text)) stop('missing', 'text', 'Say what happened and what it means for this choice.')
  if (settle ? next : !next) stop('missing', 'next', 'Say when to look again, or that there is nothing more to look for.')
  if (next && (!isDay(next) || next <= project.on)) stop('wrong-value', 'next', `${next} is not a later day written YYYY-MM-DD.`)
  const now = account.grounds(address), taken = grounds.map(ground => groundFor(project, account, ground, now.find(old => old.to === ground.to), address))
  // A look reads everything again, so it renews whatever has moved.
  const renewed = renewal(now.filter(ground => !taken.some(({to}) => to === ground.to)))
  const stands = [...taken, ...renewed], head = {...entry.head}
  head.looks = [...entry.head.looks ?? [], {on: project.on, found: finds, ...(paragraph(said) ? {said: paragraph(said)} : {by: person ? 'person' : 'agent'}), ...(next ? {next} : {}), ...(stands.length ? {stands} : {})}]
  delete head.settled
  // This look read those again, whatever an earlier reading of the day says.
  if (head.read) { const left = (head.read.stands ?? []).filter(({to}) => !stands.some(ground => ground.to === to)); head.read = {...head.read, stands: left.length ? left : undefined} }
  if (settle) { delete head.look; head.settled = project.on } else head.look = next
  const waits = account.offersTo(address).filter(offer => offer.waits && !taken.some(({to}) => to === offer.from))
  if (readChoice({text: `${entry.text}\n\n## Looked again on ${project.on}\n\n${paragraph(text)}\n\n## Looked again on 2000-01-01\n\nx`}).looks.length !== head.looks.length + 1) stop('wrong-value', 'text', 'A fence in the text is not closed, or it holds a heading like that of a later look.')
  return sound(project, {act: 'look', address, says: settle ? 'There is nothing more to look for.' : `The next look is on ${dayInWords(next)}.`,
    notes: [...(waits.length ? [`Still waiting to be used or set aside: ${list(waits.map(offer => offer.from))}.`] : []), ...repeats(project, [text, said, JSON.stringify(taken)])],
    files: [rewrite(project, entry, head, `${entry.text}\n\n## Looked again on ${project.on}\n\n${paragraph(text)}`)]})
}

// Something under a choice was reworded or changed, someone read it, and the
// choice stands as it was. It records the reading and finds nothing.
const renewal = grounds => grounds.filter(ground => ground.moved).map(({to, entry}) => entry ? {to, title: entry.title, edition: entry.edition} : {to, gone: true})
export function reread(project, account, address, {person} = {}) {
  const entry = reached(project, address, 'choice'), now = account.grounds(address)
  if (!now.some(ground => ground.moved)) stop('repeated', address, 'Nothing it is based on has changed since it was last read.')
  if (!entry.head.chosen) return choose(project, account, {address, reread: true, person})
  // It counts from today for everything it names, so each has the wording that
  // was read last, also when a later look read it.
  const stands = new Map((entry.head.read?.stands ?? []).map(ground => { const {title, edition, gone} = now.find(({to}) => to === ground.to) ?? ground; return [ground.to, {to: ground.to, ...(gone ? {gone} : {title, edition})}] }))
  for (const ground of renewal(now)) stands.set(ground.to, ground)
  return sound(project, {act: 'reread', address, says: 'It was read against what it is based on, and stays as it is.', notes: [], files: [rewrite(project, entry, {...entry.head, read: {on: project.on, by: person ? 'person' : 'agent', stands: [...stands.values()]}})]})
}

// One press by someone who looked again on the day it was due and says that
// it went as we expected. The next look comes after as long again.
export function held(project, account, address) {
  const entry = reached(project, address, 'choice'), {head} = entry
  if (!head.chosen || head.settled || head.look > project.on) stop('too-early', address, 'This choice is not due to be looked at.')
  const last = head.looks?.at(-1)?.on ?? head.chosen, wait = Math.max(14, Math.round((Date.parse(head.look) - Date.parse(last)) / 86_400_000))
  return look(project, account, address, {found: ['held'], person: true, text: `${pressed} Nobody described the result.`, next: addDays(project.on, wait)})
}

// Promises

// Every choice and promise concerns somebody. Whoever writes one is shown
// the groups that the project has.
const named = async (project, channels) => { for (const name of channels ?? []) await channelOf(name, project) }
const nameless = (project, head) => head.people?.length ? [] : [`It names no group of people. ${project.all('group').length ? `The groups are ${list(project.all('group').map(entry => entry.address))}.` : 'None has an entry yet.'} Give it in “people”, or add a group with the tool people.`]

const allowed = (project, channels) => Boolean(channels?.length && channels.every(name => project.get(`channels/${name}`)))
const lowerFirst = text => /^[A-Z][a-z]/.test(text) ? text[0].toLowerCase() + text.slice(1) : text
// A record of what went out keeps the name of the choice or the promise it
// was for, so that entry stays.
const neverSent = (project, address, fix) => { const names = [...project.sent].filter(([, rows]) => rows.some(row => row.for === address)).map(([name]) => name); if (names.length) stop('wrong-value', address, `The record of what went out through ${list(names)} names it.`, fix) }

export async function promise(project, account, {title, for: whom, people, channels, said, due, standing, holder, text, id, address, why, remove, person}) {
  for (const to of people ?? []) reached(project, to, 'group')
  await named(project, channels)
  if (address) return mendPromise(project, account, address, {title, for: whom, people, channels, said, due, standing, holder, text, id, why, remove})
  if (!paragraph(title)) stop('missing', 'title', 'State the promise.')
  if (!paragraph(whom)) stop('missing', 'for', 'Say to whom, by their part in things and never by name.')
  if (due && !isDay(due)) stop('wrong-value', 'due', `${due} is not a date written YYYY-MM-DD.`)
  if (due && standing) stop('wrong-value', 'due', 'A standing promise has no due date. It holds until they release us.')
  needsTitle('title', title)
  needsText('text', text)
  const name = freeID(project, 'promises', id ?? suggestID(title))
  // An agent makes a promise only where the page of a channel lets it.
  if (!paragraph(said) && !person && !allowed(project, channels)) stop('no-channel', 'channels', 'An agent makes a promise only through a channel whose own page allows it.', 'Name that channel in “channels”. When a person made the promise, give their words in “said”.')
  const head = {for: paragraph(whom), people: people?.length ? people : undefined, channels: channels?.length ? channels : undefined, on: project.on, ...(paragraph(said) ? {said: paragraph(said)} : {by: person ? 'person' : 'agent'}), due: due || undefined, standing: standing ? true : undefined, holder: paragraph(holder) || undefined}
  return sound(project, {act: 'promise', address: `promises/${name}`, says: standing ? 'This holds until they release us.' : due ? `We owe this by ${dayInWords(due)}.` : 'We owe this, with no day given.',
    notes: [...(due && due < project.on ? ['That day has passed.'] : []), ...nameless(project, head), ...repeats(project, [title, text, whom, holder, said])],
    files: [projectFile(project, `promises/${name}.md`, formatEntry({head: arrange(head, 'promise'), title: paragraph(title), text: paragraph(text)}))]})
}

// A promise that was written down wrongly, or whose terms they agreed to
// change. What was different is said in the entry. A person changes what a
// person promised.
function mendPromise(project, account, address, {title, for: whom, people, channels, said, due, standing, holder, text, id, why, remove}) {
  const entry = reached(project, address, 'promise'), state = account.stateOf(entry), own = entry.head.by === 'agent' && !entry.head.changes?.some(change => change.said)
  if (id !== undefined) stop('wrong-value', 'id', 'An entry keeps its name.', 'Leave out “id”.')
  if (state === 'kept' || state === 'released') stop('repeated', address, `This promise was ${state} on ${dayInWords(entry.head[state])}.`)
  if (remove) {
    const under = project.all('note', 'choice').filter(other => other.head.under?.includes(address)).map(other => other.address)
    if (under.length) stop('wrong-value', address, `${list(under)} ${under.length === 1 ? 'is' : 'are'} under it. A promise that covers something was made.`, 'Record that they released us instead.')
    const pages = project.all('channel').filter(page => page.head.under?.includes(address)).map(page => page.address)
    if (pages.length) stop('wrong-value', address, `${list(pages)} ${pages.length === 1 ? 'says' : 'say'} that what comes in is told under it.`, 'The person who approves that page changes it first.')
    neverSent(project, address, 'Record how it ended instead.')
    if (!own && !paragraph(said)) stop('missing', 'said', 'A person made this promise, so a person says that it was never made.', 'Give their words in “said”.')
    const using = [...new Set(account.rests(address).map(use => use.from))], notes = using.length ? [`${list(using)} ${using.length === 1 ? 'is' : 'are'} based on it and will come back to be read again.`] : []
    return letGo(project, address, notes).then(files => sound(project, {act: 'promise', address, says: 'It was never made, and is removed.', notes, files: [{...projectFile(project, entry.path), text: null}, ...files, ...dated(project, [address, 'removed', paragraph(said) ? {by: 'person', said: quote(project, said)} : {by: 'agent'}])]}))
  }
  // The groups say where we file it. They are no part of its terms.
  if ([title, whom, channels, said, due, standing, holder, text, why].every(given => given === undefined)) {
    if (!people) stop('missing', 'promise', 'Give what changes.')
    return sound(project, {act: 'promise', address, says: 'It names other groups.', notes: [], files: [rewrite(project, entry, {...entry.head, people: people.length ? people : undefined})]})
  }
  if (!paragraph(why)) stop('missing', 'why', 'Say what was written down wrongly, or what they agreed to.')
  if (!paragraph(said)) {
    if (!own) stop('missing', 'said', 'A person made or changed this promise, so a person changes it.', 'Give the words in which they changed it in “said”.')
    if (!allowed(project, [...new Set([...entry.head.channels ?? [], ...channels ?? []])])) stop('no-channel', 'channels', 'An agent changes a promise only through a channel whose own page allows it.', 'Give the words of a person in “said”.')
  }
  for (const [name, value] of Object.entries({title, for: whom})) if (value !== undefined && !paragraph(value)) stop('missing', name, 'A promise always has this.')
  needsTitle('title', title)
  needsText('text', text)
  needsText('why', why)
  if (due && !isDay(due)) stop('wrong-value', 'due', `${due} is not a date written YYYY-MM-DD.`)
  if (due && standing) stop('wrong-value', 'due', 'A standing promise has no due date. It holds until they release us.')
  const {changes = [], ...before} = entry.head, next = {...before}
  if (whom) next.for = paragraph(whom)
  if (people) next.people = people.length ? people : undefined
  if (channels) next.channels = channels.length ? channels : undefined
  if (holder !== undefined) next.holder = paragraph(holder) || undefined
  if (standing !== undefined) next.standing = standing || undefined
  if (due !== undefined) next.due = due || undefined
  if (due) next.standing = undefined
  if (standing) next.due = undefined
  const heading = paragraph(title) || entry.title, own_ = text === undefined ? entry.text : [paragraph(paragraph(text).replace(/^## Changed on \d{4}-\d{2}-\d{2}[^]*/m, '')), entry.text.match(/^## Changed on [^]*/m)?.[0]].filter(Boolean).join('\n\n')
  if (heading === entry.title && own_ === entry.text && JSON.stringify(arrange(next, 'promise')) === JSON.stringify(arrange(before, 'promise'))) stop('repeated', address, 'It reads like this already.', 'Give what changes.')
  const head = {...next, changes: [...changes, {on: project.on, ...(paragraph(said) ? {said: paragraph(said)} : {by: 'agent'})}]}
  return sound(project, {act: 'promise', address, says: `“${heading}” reads as they agreed.`, notes: repeats(project, [title, text, why, whom, holder, said]),
    files: [projectFile(project, entry.path, formatEntry({head: arrange(head, 'promise'), title: heading, text: [own_, `## Changed on ${project.on}\n\n${paragraph(why)}`].filter(Boolean).join('\n\n')}))]})
}

function finish(project, account, address, text, word, person) {
  const entry = reached(project, address, 'promise'), state = account.stateOf(entry)
  if (state === 'kept' || state === 'released') stop('repeated', address, `This promise was ${state} on ${dayInWords(entry.head[state])}.`)
  if (word === 'kept' && state === 'standing') stop('wrong-value', address, 'A standing promise is never finished. Only they can release us from it.')
  if (!paragraph(text)) stop('missing', 'text', word === 'kept' ? 'Say what we sent or did.' : 'Say how they released us.')
  needsText('text', text)
  const pages = project.all('channel').filter(page => page.head.under?.includes(address)).map(page => page.address)
  return sound(project, {act: word, address, says: word === 'kept' ? 'We kept this promise.' : 'They released us from this promise.', notes: [...(pages.length ? [`${list(pages)} still ${pages.length === 1 ? 'names' : 'name'} it. What comes in there is not covered by it any more. The person who approves the page changes that.`] : []), ...repeats(project, [text])],
    files: [rewrite(project, entry, {...entry.head, [word]: project.on, endedBy: person ? 'person' : 'agent'}, `${entry.text}\n\n## ${word === 'kept' ? 'Kept' : 'Released'} on ${project.on}\n\n${paragraph(text)}`)]})
}
export const keep = (project, account, address, text, {person} = {}) => finish(project, account, address, text, 'kept', person)
export const release = (project, account, address, text) => finish(project, account, address, text, 'released')

// People. A group has one entry. It never stands for one person.

export async function people(project, account, {people: address, title, text, add = [], drop = [], remove, id}) {
  const prior = address ? reached(project, address, 'group') : undefined
  if (!prior && remove) stop('missing', 'people', 'Name the group to remove.')
  if (!prior && !paragraph(title)) stop('missing', 'title', 'Give the plain name of the group, by its part in things.')
  needsTitle('title', title)
  needsText('text', text)
  const own = prior?.address ?? `people/${freeID(project, 'people', id ?? suggestID(title))}`, files = [], notes = []
  // Everything but a claim names its groups itself.
  const change = (at, joins) => {
    const entry = reached(project, at, 'claim', 'choice', 'promise', 'note'), told = entry.private
    if (entry.head?.taken) stop('taken', at, `${at} was taken back.`)
    if (told && !entry.words) stop('words-elsewhere', at, 'The words are not in this machine’s private store.')
    if (entry.kind === 'claim') return
    const held = told ? entry.words : entry, left = (held.head.people ?? []).filter(to => to !== own), next = joins ? [...left, own] : left, head = {...held.head, people: next.length ? next : undefined}
    files.push(told ? {place: 'private', path: `notes/${entry.id}.md`, was: digest(entry.words.source), text: formatEntry({...held, head: arrange(head, 'told')})} : rewrite(project, entry, head))
  }
  if (remove) {
    const {claims, choices, promises} = account.around(own), named = project.all('note').filter(entry => (entry.words ?? entry).head?.people?.includes(own))
    for (const entry of [...choices, ...promises, ...named]) change(entry.address, false)
    if (claims.length + choices.length + promises.length) notes.push(`${list([...claims, ...choices, ...promises].map(entry => entry.address))} no longer ${claims.length + choices.length + promises.length === 1 ? 'names' : 'name'} it.`)
    const links = await letGo(project, own, notes)
    return sound(project, {act: 'people', hidden: true, address: own, says: 'The group is removed.', notes, files: [{...projectFile(project, prior.path), text: null}, ...files, ...links, ...dated(project, [own, 'removed', {by: 'agent'}])]})
  }
  const both = add.filter(at => drop.includes(at))
  if (both.length) stop('wrong-value', 'drop', `${list(both)} ${both.length === 1 ? 'is' : 'are'} both added and dropped.`)
  for (const at of add) change(at, true)
  for (const at of drop) change(at, false)
  const claims = [...new Set([...prior?.head.claims ?? [], ...add.filter(at => reached(project, at).kind === 'claim')])].filter(at => !drop.includes(at))
  const words = {title: paragraph(title) || prior.title, text: text === undefined ? prior?.text ?? '' : paragraph(text)}
  if (!words.text) notes.push('It does not say what part these people play. One or two sentences are enough.')
  notes.push(...repeats(project, [words.title, words.text]))
  return sound(project, {act: 'people', hidden: true, address: own, says: `“${words.title}”`, notes,
    files: [projectFile(project, `${own}.md`, formatEntry({head: arrange({claims: claims.length ? claims : undefined}, 'group'), ...words})), ...files, ...(prior && title === undefined && text === undefined ? [] : dated(project, [own, prior ? 'changed' : 'written']))]})
}

// Channels. The page of a channel says which tools an agent may use there
// and how much, so a person approves every change to it. A draft is only
// shown, so it needs no approval.

const quote = (project, said) => { const [shared] = repeats(project, [said]); if (shared) stop('repeats-private-words', 'said', shared, 'Leave that part of their words out.'); return paragraph(said) }

export async function channel(project, account, {channel: name, title, text, guide, under, said, remove, draft}) {
  if (!isID(name)) stop('bad-name', String(name), `“${name}” cannot be the name of a channel. Use lower-case letters, digits and hyphens.`)
  const address = `channels/${name}`, prior = project.get(address), notes = []
  if (!paragraph(said) && !draft) stop('missing', 'said', 'The page of a channel says what agents may do there, so a person approves it. Give the words they approved it in.', 'Show them the page with “preview”. To suggest a change, open a choice.')
  if (remove) {
    if (!prior) stop('no-such-entry', address, `This project has no page of its own for ${name}.`)
    const {notes: heard, closed, choices, promises} = account.through(name), known = (await channelsOf()).some(channel => channel.name === name), using = heard.length + closed + choices.length + promises.length, out = project.sent.has(name) || project.sentSources.has(name)
    if (!known && (using || out)) stop('wrong-value', address, using ? `${plural(using, 'entry names', 'entries name')} this channel.` : 'Things went out through this channel, and the record names it.', 'Write on the page that nothing goes out there any more.')
    const links = await letGo(project, address, notes)
    return sound(project, {act: 'channel', address, says: 'The page of the channel is removed.', notes: ['Nothing goes out there any more.', ...notes], files: [{...projectFile(project, prior.path), text: null}, ...links, ...dated(project, [address, 'removed', {by: 'person', said: quote(project, said)}])]})
  }
  if (!prior && !paragraph(title)) stop('missing', 'title', 'Give the plain name of the channel.')
  needsTitle('title', title)
  needsText('text', text)
  binding(project, account, under ?? [])
  if (guide) { const all = (await channelsOf()).map(({name}) => name); if (!all.includes(guide)) stop('no-such-channel', 'guide', `Field has no general guide called ${guide}.`, `It has ${list(all)}.`) }
  const words = {title: paragraph(title) || prior.title, text: text === undefined ? prior?.text ?? '' : paragraph(text)}, binds = under ?? prior?.head.under
  const shared = repeats(project, [words.title, words.text, said], prior && everythingIn(prior))
  if (shared.length) stop('repeats-private-words', address, shared[0], 'Say it in other words, without retelling it.')
  const head = {under: binds?.length ? binds : undefined, guide: (guide ?? prior?.head.guide) || undefined, on: project.on, said: paragraph(said) || 'Not approved yet.'}
  if (!words.text) notes.push('It does not say what comes through it, or which tools an agent may use there.')
  if (!binds?.length) notes.push('It names no promise. What people tell us here stays closed until a promise covers it.')
  const act = sound(project, {act: 'channel', address, says: `“${words.title}”`, notes, files: [projectFile(project, `${address}.md`, formatEntry({head: arrange(head, 'channel'), ...words})), ...dated(project, [address, prior ? 'changed' : 'written'])]})
  if (!paragraph(said)) Object.assign(act, {notes: [...notes, 'A person has to approve this before it is kept.'], files: [{...act.files[0], text: formatEntry({head: arrange({...head, on: undefined, said: undefined}, 'channel'), ...words})}]})
  return act
}

// One thing that went out. The tool that did it, or the agent that used the
// tool, says so. The message itself stays where it was sent.
export async function sent(project, account, {channel: name, did, count = 1, for: purpose}) {
  const {own} = await channelOf(name, project), notes = [], path = `sent/${name}.json`
  if (!isAct(did)) stop('wrong-value', 'did', 'Name the tool or the act in one word, such as support_reply. It takes up to 60 letters, digits, hyphens, dots and underscores.', 'Leave out what the message said and who received it.')
  if (repeats(project, [did.replace(/[_.-]+/g, ' ')]).length) stop('repeats-private-words', 'did', 'This repeats something private.', 'Give the name of the tool.')
  if (!Number.isInteger(count) || count < 1 || count > 1_000_000) stop('wrong-value', 'count', '“count” is a whole number from 1 to 1,000,000.')
  if (purpose) reached(project, purpose, 'choice', 'promise')
  if (project.faults.some(fault => fault.at === path)) stop('unreadable', path, 'This file cannot be read, and writing it again would lose what it holds.', 'Mend it or put it back from Git.')
  const rows = structuredClone(project.sent.get(name) ?? []), same = rows.find(row => row.on === project.on && row.did === did && row.for === purpose)
  if (same) same.count += count; else rows.push({on: project.on, did, count, ...(purpose ? {for: purpose} : {})})
  if (!own) notes.push(`This project has no page of its own for ${name}, so nothing should go out there. Open a choice that suggests one.`)
  if (purpose && account.stateOf(project.get(purpose)) === 'open') notes.push(`${purpose} is still open. Decide it before anything more goes out for it.`)
  const today = rows.filter(row => row.on === project.on && row.did === did).reduce((sum, row) => sum + row.count, 0), source = project.sentSources.get(name)
  return {act: 'sent', address: `channels/${name}`, says: `${did} went out ${today === 1 ? 'once' : `${today} times`} today.`, notes, files: [{place: 'project', path, text: `[\n${rows.map(row => '  ' + JSON.stringify(row)).join(',\n')}\n]\n`, was: source === undefined ? null : digest(source)}]}
}

// Claims. They live in an Atlas, and Field writes them there in the
// Atlas’s own form.

async function citation(project, account, {to, uri, title, role}, own) {
  const inside = to && !/^https?:/i.test(to) ? project.paths.get(relative(project.root, resolve(project.product, to.split('#')[0])).split('\\').join('/')) : undefined
  const target = to && parseAddress(to) ? reached(project, to) : inside && !to.includes('#') ? reached(project, inside) : undefined
  let path
  if (target) {
    if (account.isClosed(target)) stop('closed', to, `Nothing has been promised about ${to} yet, so nothing may use it.`, 'Write down our promise about it first.')
    if (target.head?.taken) stop('taken', to, `${to} was ${target.head.how === 'told' ? 'taken back' : 'withdrawn'}.`)
    if (target.kind === 'group') stop('wrong-kind', to, 'A group of people supports nothing by itself.', 'Give the group in “people”.')
    noLoop(account, target.address, own)
    if (target.kind === 'report') stop('wrong-kind', to, `Cite the page of the report that the claim is based on, such as ${to}/${target.pages[0]?.id}.`)
    path = posix.relative(project.folder, target.path) + (['note', 'choice', 'promise'].includes(target.kind) && markdownHeadingIds(target.source)[0] ? '#' + markdownHeadingIds(target.source)[0] : '')
  } else {
    const given = uri ?? to
    if (!given) stop('missing', 'stands', 'Each thing a claim is based on is an address in this project, a file of the product or a web address.')
    if (/^https?:/i.test(given)) return {uri: given, title: title ?? given, ...(role ? {role} : {role: 'evidence'})}
    const [file, section] = given.split('#'), place = isAbsolute(file) ? file : resolve(project.product, file)
    path = relative(join(project.root, project.folder), place).split('\\').join('/') + (section ? '#' + section : '')
  }
  const seen = await readSource(project.view, {uri: path}, {allowedRoots: [project.product]})
  if (seen.status !== 'ready' || !seen.cited) stop('no-such-file', to ?? uri, `${to ?? uri} could not be read. ${seen.message}`, 'Name an entry of this project, or a file inside the product’s own folder.')
  return {uri: path, title: title ?? (target ? target.private ? 'Someone told us' : nameOf(target) : path), role: role ?? 'evidence', sha256: seen.cited.sha256}
}

const pointFile = ({head, title, text}) => `---\n${JSON.stringify(head)}\n---\n# ${title}\n\n${paragraph(text)}\n`

export async function explain(project, account, {claim, title, text, stands, limits, under: parent, tree, read, remove, id, people}) {
  if (!project.view || project.view.status !== 'ready') stop('atlas', project.folder, 'The claims cannot be read, so none can be written.', 'Run a check to see why.')
  const {atlas} = project.view, prior = claim ? reached(project, claim, 'claim') : undefined, files = [], notes = []
  if (prior?.facet) {
    if (!read || [title, text, stands, limits, parent, tree, remove, people].some(Boolean)) stop('wrong-kind', claim, 'This relates claims in two parts. Field records here only that it was read again, with “read”.', 'Change it with the Atlas’s own commands, through “field atlas”.')
    const source = await readFile(join(project.root, prior.path), 'utf8'), [whole, json] = /^---\r?\n([^]*?)\r?\n---/.exec(source), head = JSON.parse(json)
    for (const cited of head.sources ?? []) if (!/^[a-z][\w+.-]*:/i.test(cited.uri)) {
      const seen = await readSource(project.view, {uri: cited.uri}, {allowedRoots: [project.product]})
      if (seen.status !== 'ready' || !seen.cited) stop('no-such-file', cited.uri, `${cited.title ?? cited.uri} can no longer be read.`, 'Correct it with the Atlas’s own commands, through “field atlas”.')
      cited.sha256 = seen.cited.sha256
    }
    return validClaims(project, {act: 'explain', address: claim, says: 'It was read against its sources again.', notes: [], files: [{place: 'project', path: prior.path, was: prior.edition, text: source.replace(whole, () => `---\n${JSON.stringify(head)}\n---`)}]})
  }
  const inAtlas = path => posix.join(project.folder, path), treeOf = id => atlas.trees.find(tree => tree.id === id)
  const treeFile = ({path, ...value}, children) => projectTree(project, inAtlas(path), {id: value.id, title: value.title, scope: value.scope, base: value.base, children})
  const without = (children, id) => children.flatMap(node => node.point === id ? [] : [{...node, ...(node.children ? {children: without(node.children, id)} : {})}]).map(({children, ...node}) => ({...node, ...(children?.length ? {children} : {})}))
  const within = (children, parent, node) => children.map(item => item.point === parent ? {...item, children: [...item.children ?? [], node]} : item.children ? {...item, children: within(item.children, parent, node)} : item)
  const nodeOf = (children, id) => { for (const node of children) { if (node.point === id) return node; const deep = nodeOf(node.children ?? [], id); if (deep) return deep } }

  if (remove) {
    if (!prior) stop('missing', 'claim', 'Say which claim to remove.')
    const own = treeOf(prior.tree)
    if (own.base === prior.id) stop('wrong-value', claim, `This claim is the top of “${own.title}”. Rewrite it instead.`)
    if (prior.children.length || prior.facets.length) stop('wrong-value', claim, `${list([...prior.children, ...prior.facets])} would lose the claim above ${prior.children.length + prior.facets.length === 1 ? 'it' : 'them'}. Move or remove ${prior.children.length + prior.facets.length === 1 ? 'it' : 'them'} first.`)
    const using = account.rests(claim).map(use => use.from).filter(from => project.get(from)?.kind === 'choice'), mentioned = account.mentions(claim).filter(from => project.get(from)?.kind === 'claim')
    if (mentioned.length) stop('wrong-value', claim, `The text of ${list(mentioned)} links to it. Change that first.`)
    if (using.length) notes.push(`${list([...new Set(using)])} used it and will come back to be read again.`)
    files.push({place: 'project', path: prior.path, text: null, was: prior.edition}, treeFile(own, without(own.children, prior.id)), ...await letGo(project, claim, notes), ...dated(project, [claim, 'removed', {by: 'agent'}]))
    return validClaims(project, {act: 'explain', address: claim, says: 'The claim is removed.', notes, files})
  }

  const name = prior?.id ?? freeID(project, 'understanding', id ?? suggestID(paragraph(title) || 'claim')), address = `understanding/${name}`
  if (!prior && (!paragraph(title) || !paragraph(text))) stop('missing', 'title', 'A new claim has a title that states it in one sentence, and an explanation.')
  needsTitle('title', title, tree?.title)
  needsText('text', text)
  needsText('limits', limits)
  needsText('tree', tree?.scope)
  const record = prior ? atlas.points.find(point => point.id === prior.id) : {id: name}
  const old = new Map((record.sources ?? []).map(source => [source.uri, source])), sources = []
  for (const given of stands ?? []) {
    const made = await citation(project, account, given, address), before = old.get(made.uri)
    sources.push(before && !read ? {...before, ...(given.title ? {title: given.title} : {})} : made)
  }
  if (!stands) for (const source of record.sources ?? []) {
    if (!read || /^https?:/i.test(source.uri)) { sources.push(source); continue }
    const at = project.get(project.paths.get(posix.join(project.folder, decodeURIComponent(source.uri.split('#')[0]))))
    if (at && ['note', 'choice', 'promise'].includes(at.kind) && !at.head.taken) { const made = await citation(project, account, {to: at.address, title: source.title, role: source.role}); sources.push({...source, uri: made.uri, sha256: made.sha256}); continue }
    const seen = await readSource(project.view, {uri: source.uri}, {allowedRoots: [project.product]})
    if (seen.status !== 'ready' || !seen.cited) stop('no-such-file', source.uri, `${source.title ?? source.uri} can no longer be read, so the claim cannot be read against it.`, 'Give the claim’s other support in “stands”.')
    sources.push({...source, sha256: seen.cited.sha256})
  }
  if (new Set(sources.map(source => source.uri)).size < sources.length) stop('repeated', address, 'It names the same support twice.')
  const wanted = limits === undefined ? record.uncertainty : paragraph(limits) || undefined
  const head = {id: name, ...(record.type ? {type: record.type} : {}), ...(record.status ? {status: record.status} : {}), ...(record.observedAt ? {observedAt: record.observedAt} : {}), ...(sources.length ? {sources} : {}), ...(wanted ? {uncertainty: wanted} : {})}

  let home = prior?.path
  if (prior && tree) {
    const own = treeOf(prior.tree)
    if (own.base !== prior.id) stop('wrong-value', 'tree', `The title and the scope of a part are changed on its top claim, understanding/${own.base}.`)
    if (parent) stop('wrong-value', 'under', 'The top of a part stays at the top.')
    if (!paragraph(tree.scope) || !paragraph(tree.title)) stop('missing', 'tree', 'Give the part its title and its scope.')
    files.push(treeFile({...own, title: paragraph(tree.title), scope: paragraph(tree.scope)}, own.children))
  }
  if (!prior || parent) {
    const above = parent ? reached(project, parent, 'claim') : undefined
    if (above?.facet) stop('wrong-kind', parent, 'A claim goes under another claim.')
    if (!prior && !above && !tree?.title) stop('missing', 'under', 'Say which claim this one helps to explain, or give a new part a title and a scope.')
    if (prior) {
      if (above.tree !== prior.tree) stop('wrong-value', parent, 'A claim moves within its own part. For another part, write it there and remove it here.')
      if (above.address === claim || prior.children.includes(parent) || project.get(parent).parents.includes(claim)) stop('loop', claim, 'A claim cannot go under itself.')
      if (treeOf(prior.tree).base === prior.id) stop('wrong-value', claim, `This claim is the top of “${treeOf(prior.tree).title}”, so it stays at the top.`)
    }
    if (above) {
      const own = treeOf(above.tree), moving = prior ? nodeOf(own.children, prior.id) : {point: name}, left = prior ? without(own.children, prior.id) : own.children
      files.push(treeFile(own, above.id === own.base ? [...left, moving] : within(left, above.id, moving)))
      home ??= inAtlas(posix.join(posix.dirname(own.path), 'points', `${name}.md`))
    } else {
      const named = quiet(project, idFrom(tree.title), '')
      let own = tree.id ?? (named || 'part')
      if (!tree.id && !named) for (let n = 2; treeOf(own); n++) own = `part-${n}`
      if (treeOf(own)) stop('repeated', own, `There is already a part called ${own}. Put the claim under one of its claims.`)
      if (!paragraph(tree.scope)) stop('missing', 'tree', 'Say in a sentence what the new part covers.')
      home = inAtlas(`trees/${own}/points/${name}.md`)
      const list = JSON.parse(await readFile(join(project.root, project.folder, 'atlas.json'), 'utf8'))
      files.push({place: 'project', path: inAtlas(`trees/${own}/tree.json`), was: null, text: JSON.stringify({id: own, title: paragraph(tree.title), scope: paragraph(tree.scope), base: name, children: []}, null, 2) + '\n'},
        await projectRaw(project, inAtlas('atlas.json'), JSON.stringify({...list, trees: [...list.trees, `trees/${own}`]}, null, 2) + '\n'))
    }
  }
  const words = {title: paragraph(title) || prior.heading, text: text === undefined ? record.body : text}
  files.unshift({place: 'project', path: home, was: prior?.edition ?? null, text: pointFile({head, ...words})})
  if (!sources.length) notes.push('It does not say what it is based on.')
  if (people) {
    for (const to of people) reached(project, to, 'group')
    for (const group of project.all('group')) if (people.includes(group.address) !== Boolean(group.head.claims?.includes(address))) files.push(withClaims(project, group, claims => people.includes(group.address) ? [...claims, address] : claims.filter(at => at !== address)))
  }
  const same = prior && digest(files[0].text) === prior.edition, behind = prior && !read ? prior.sources.filter(source => source.status === 'changed' && sources.some(kept => kept.uri === source.uri)) : []
  if (behind.length && !same) notes.push(`${list(behind.map(source => source.to ?? source.uri))} changed after this claim was last read against ${behind.length === 1 ? 'it' : 'them'}, so the claim still counts as unread. Call explain with “read” once you have read ${behind.length === 1 ? 'it' : 'them'}.`)
  const using = prior && !same ? account.rests(address).map(use => use.from).filter(from => project.get(from)?.kind === 'choice' && account.stateOf(project.get(from)) !== 'settled') : []
  if (using.length) notes.push(`${list([...new Set(using)])} ${new Set(using).size === 1 ? 'uses' : 'use'} this claim and will come back to be read again.`)
  const binds = [...new Set(sources.flatMap(source => { const to = project.paths.get(posix.join(project.folder, source.uri.split('#')[0])); return to ? account.binding(to).promises.map(promise => promise.to) : [] }))]
  if (binds.length) notes.push(`It is bound by ${list(binds)}.`)
  notes.push(...repeats(project, [words.title + '\n' + words.text, wanted, tree?.title, tree?.scope, ...sources.map(source => source.title)]))
  if (!prior || [title, text, limits, stands, parent, tree].some(given => given !== undefined)) files.push(...dated(project, [address, prior ? 'changed' : 'written']))
  else if (read) files.push(...dated(project, [address, 'read', {by: 'agent'}]))
  return validClaims(project, {act: 'explain', address, says: `“${words.title}”`, notes, files})
}

const projectRaw = async (project, path, text) => ({place: 'project', path, text, was: await readFile(join(project.root, path), 'utf8').then(digest)})
const projectTree = (project, path, value) => ({place: 'project', path, text: JSON.stringify(value, null, 2) + '\n', was: project.view.files.find(file => posix.join(project.folder, file.path) === path)?.sha256 ?? null})

// Reads the Atlas as it would be. A new part of it needs a folder that is
// not there yet, so that one is tried on a copy.
async function asItWouldBe(project, act) {
  const root = join(project.root, project.folder), files = act.files.filter(file => file.path.startsWith(project.folder + '/')).map(file => [posix.relative(project.folder, file.path), file.text])
  if (!files.some(([path]) => path === 'atlas.json')) return openAtlas(root, {overrides: new Map(files)})
  const copy = await mkdtemp(join(tmpdir(), 'field-'))
  try {
    await cp(root, copy, {recursive: true})
    for (const [path, text] of files) { await mkdir(dirname(join(copy, path)), {recursive: true}); await writeFile(join(copy, path), text) }
    return await openAtlas(copy)
  } finally { await rm(copy, {recursive: true, force: true}) }
}

async function validClaims(project, act) {
  const view = await asItWouldBe(project, act)
  if (view.status !== 'ready') {
    const error = new FieldError('atlas', act.address, view.diagnostics.map(issue => `${issue.path}: ${issue.message}`).join(' '))
    error.faults = view.diagnostics.map(issue => ({code: 'atlas', at: issue.path, says: issue.message}))
    throw error
  }
  return act
}

// Reports

export async function report(project, account, {change = false, id, title, type, columns, properties, tags, pages, links, remove}) {
  const index = await readFile(join(project.root, 'library', 'index.json'), 'utf8').then(JSON.parse, () => ({types: {}})), files = []
  const prior = change ? project.get(`library/${id}`) ?? stop('no-such-entry', `library/${id}`, `There is no library/${id} in this project.`, 'Look for it by its words first.') : undefined
  if (prior && prior.kind !== 'report') stop('wrong-kind', prior.address, `This is one page of ${prior.owner}.`, `Name the report, and give the page in “pages” with its id, ${prior.id}.`)
  if (remove) {
    if (!prior) stop('missing', 'report', 'Say which report to remove.')
    const using = [...new Set([...account.rests(prior.address).map(use => use.from), ...project.all('report').filter(item => item.links.some(link => link.to === prior.address || link.to.startsWith(prior.address + '/'))).map(item => item.address)])]
    if (using.length) stop('wrong-value', prior.address, `${list(using)} ${using.length === 1 ? 'relies on it or links' : 'rely on it or link'} to it. Change ${using.length === 1 ? 'that' : 'those'} first.`)
    return {act: 'report', address: prior.address, says: 'The report and its pages are removed.', notes: ['Git keeps it.'], files: [
      {place: 'project', path: prior.path, text: null, was: await readFile(join(project.root, prior.path), 'utf8').then(digest)}, ...prior.pages.map(page => ({place: 'project', path: page.path, text: null, was: page.edition})), ...dated(project, [prior.address, 'removed', {by: 'agent'}])]}
  }
  const name = prior?.id ?? freeID(project, 'library', id ?? suggestID(paragraph(title) || 'report'))
  const kind = type ?? prior?.type
  if (!paragraph(title) && !prior) stop('missing', 'title', 'Give the report a title.')
  if (!kind) stop('missing', 'type', 'Say what type of report this is.', `This Library has ${list(Object.keys(index.types)) || 'no types yet'}.`)
  if (!Object.hasOwn(index.types, kind) || columns) {
    if (!columns) stop('wrong-value', 'type', `This Library has no type “${kind}”. It has ${list(Object.keys(index.types)) || 'none yet'}.`, 'To add a type, give its columns, each “text”, “number” or “date”.')
    const text = JSON.stringify({...index, types: {...index.types, [kind]: {...index.types[kind], ...columns}}}, null, 2) + '\n'
    files.push(project.library.items.size || Object.keys(index.types).length ? await projectRaw(project, 'library/index.json', text) : {place: 'project', path: 'library/index.json', text, was: await readFile(join(project.root, 'library', 'index.json'), 'utf8').then(digest, () => null)})
  }
  const known = {...index.types[kind], ...columns}
  for (const [column, holds] of Object.entries(index.types[kind] ?? {})) if (known[column] !== holds) stop('wrong-value', 'columns', `The column “${column}” of ${kind} already holds a ${holds}.`, 'Give the new column another name.')
  // An empty value takes the old one out.
  const values = Object.fromEntries(Object.entries({...prior?.properties, ...properties}).filter(([, value]) => value !== ''))
  for (const [column, value] of Object.entries(values)) if (!known[column]) stop('unknown-member', column, `${kind} has no column “${column}”. It has ${list(Object.keys(known)) || 'none'}.`, properties?.[column] === undefined ? `Take the old value out with an empty “${column}”.` : undefined)
    else if (known[column] === 'number' ? !Number.isFinite(value) : known[column] === 'date' ? !isDay(value) : typeof value !== 'string') stop('wrong-value', column, `“${column}” holds ${known[column] === 'date' ? 'a date written YYYY-MM-DD' : `a ${known[column]}`}.`)
  needsTitle('title', title)
  needsTitle('pages', (pages ?? []).flatMap(page => [page.title, ...headingsOf(page.text)]))
  const asking = (pages ?? []).map(page => [page.title ?? page.id, questionsIn(page.text)]).filter(([, asked]) => asked.length)
  const taken = new Set(), leaving = (pages ?? []).filter(page => page.remove).map(({id}) => prior?.pages.find(page => page.id === id) ?? stop('no-such-entry', 'pages', `This report has no page “${id}”.`))
  for (const {id: page} of leaving) {
    const at = `${prior.address}/${page}`, using = [...new Set(account.rests(at).map(use => use.from))], below = prior.pages.filter(other => other.parent === page && !leaving.some(({id}) => id === other.id)).map(other => other.id)
    if (using.length) stop('wrong-value', at, `${list(using)} ${using.length === 1 ? 'is' : 'are'} based on it. Change ${using.length === 1 ? 'that' : 'those'} first.`)
    if (below.length) stop('wrong-value', at, `${list(below)} ${below.length === 1 ? 'belongs' : 'belong'} under it. Remove ${below.length === 1 ? 'that page' : 'those pages'} as well, or give ${below.length === 1 ? 'it' : 'them'} another place.`)
  }
  files.push(...leaving.map(page => ({place: 'project', path: page.path, text: null, was: page.edition})))
  const twice = (pages ?? []).map(page => page.id).find((id, n, ids) => id && ids.indexOf(id) !== n)
  if (twice) stop('repeated', 'pages', `Two pages have the id “${twice}”.`)
  for (const {path} of pages ?? []) if (path) {
    if (!path.endsWith('.md')) stop('wrong-value', 'pages', `“${path}” is no page in Markdown.`)
    const holder = project.get(project.paths.get(posix.normalize(path)))
    if (holder?.owner && holder.owner !== prior?.address) stop('repeated', 'pages', `${holder.owner} already holds ${path}.`)
  }
  const listed = (pages ?? []).filter(page => !page.remove).map(({id, title, text, path, parent}, n) => {
    let page = (id && quiet(project, id, 'page')) ?? quiet(project, suggestID(title ?? 'report'), 'page')
    if (!id) for (let k = 2, wanted = page; prior?.pages.some(old => old.id === page) || taken.has(page); k++) page = `${wanted}-${k}`
    taken.add(page)
    const before = prior?.pages.find(old => old.id === page), at = path ?? before?.path ?? `library/pages/${name}/${page}.md`
    if (!isID(page)) stop('bad-name', 'pages', `“${page}” cannot be a name. Use up to 100 lower-case letters, digits and hyphens.`)
    if (posix.normalize(at) !== at || !at.startsWith('library/') || at.startsWith('library/items/')) stop('wrong-value', 'pages', `The path “${at}” is outside library/.`)
    if (!paragraph(title) && !before) stop('missing', 'pages', `Page ${n + 1} has no title.`)
    if (text !== undefined) files.push({place: 'project', path: at, text: paragraph(text) + '\n', was: before ? before.edition : null})
    else if (!path && !before) stop('missing', 'pages', `Page “${title}” has neither text nor a path.`)
    if (before && path && before.path !== at && !(pages ?? []).some(other => other.path === before.path)) files.push({place: 'project', path: before.path, text: null, was: before.edition})
    return {id: page, title: paragraph(title) || before.title, path: at, ...(parent ?? before?.parent ? {parent: parent ?? before.parent} : {})}
  })
  for (const {title, path} of listed) if (!files.some(file => file.path === path) && !await stat(join(project.root, path)).then(info => info.isFile(), () => false)) stop('no-such-file', 'pages', `The file ${path} for “${title}” is not there.`)
  const all = prior ? [...prior.pages.filter(page => !leaving.includes(page)).map(({id, title, path, parent}) => listed.find(page => page.id === id) ?? {id, title, path, ...(parent ? {parent} : {})}), ...listed.filter(page => !prior.pages.some(old => old.id === page.id))] : listed
  if (!all.length) stop('missing', 'pages', 'A report has at least one page.')
  for (const [n, {title, parent}] of all.entries()) if (parent && !all.slice(0, n).some(page => page.id === parent)) stop('wrong-value', 'pages', `“${title}” belongs under “${parent}”, and no page before it has that id.`)
  for (const link of links ?? prior?.links ?? []) reached(project, link.to)
  const item = {title: paragraph(title) || prior.title, type: kind, ...(Object.keys(values).length ? {properties: values} : {}),
    ...((tags ?? prior?.tags)?.length ? {tags: tags ?? prior.tags} : {}), pages: all, ...((links ?? prior?.links)?.length ? {links: links ?? prior.links} : {})}
  const using = prior ? [...new Set(account.rests(prior.address).map(use => use.from))] : []
  files.push({place: 'project', path: `library/items/${name}.json`, text: JSON.stringify(item, null, 2) + '\n', was: prior ? await readFile(join(project.root, prior.path), 'utf8').then(digest) : null})
  files.push(...dated(project, [`library/${name}`, prior ? 'changed' : 'written']))
  return {act: 'report', address: `library/${name}`, says: `“${item.title}”`, files,
    notes: [...asking.map(([name, asked]) => `“${name}” asks ${plural(asked.length, 'question')}, the first being “${asked[0]}” Say what is so instead.`), ...repeats(project, [JSON.stringify(item), ...(pages ?? []).map(page => page.text ?? '')]), ...(using.length ? [`${list(using)} ${using.length === 1 ? 'uses' : 'use'} it and may have to be read again.`] : [])]}
}

// Writing

const about = project => `The private words of a Field project.\n\nProject: ${project.title}\nKept for: ${project.product}\n\nPeople told us these things and can take them back.\nHave an agent take a note back through Field, so that everything that relied on it is marked.\n`
const placeOf = (project, file) => join(file.place === 'private' ? project.store : project.root, ...file.path.split('/'))
const read = path => readFile(path, 'utf8').catch(error => { if (['ENOENT', 'ENOTDIR'].includes(error.code)) return null; throw error })

// Records one thing that went out, from the first read to the last write. For
// a tool that calls Field from its own code.
export async function recordSent(dir, given, {env} = {}) {
  const root = await findProject(dir)
  return locked({root}, async () => { const project = await openProject(root, {env}), act = await sent(project, accountOf(project), given); await save(project, act, {held: true}); return act })
}

export async function locked(project, work) {
  const path = join(project.root, '.writing')
  for (let n = 0; ; n++) {
    try { await (await open(path, 'wx')).close(); break }
    catch (error) {
      if (error.code !== 'EEXIST') throw error
      const age = await stat(path).then(info => Date.now() - info.mtimeMs, () => 0)
      // Only one at a time may clear a lock that was left, and it looks again first.
      if (age > 30_000 && await mkdir(path + '-clearing').then(() => true, () => false)) {
        try { if (await stat(path).then(info => Date.now() - info.mtimeMs, () => 0) > 30_000) await unlink(path).catch(() => {}) } finally { await rm(path + '-clearing', {recursive: true, force: true}) }
      } else if (n > 200) stop('busy', project.root, 'Something else is writing to this project.', 'Try again in a moment.')
      else await new Promise(done => setTimeout(done, 50))
    }
  }
  try { return await work() } finally { await rm(path, {force: true}) }
}

// Returns what was there before, so that the act can be undone while
// nothing else has touched the files.
export async function save(project, act, {held = false} = {}) {
  return (held ? work => work() : work => locked(project, work))(async () => {
    const before = []
    for (const file of act.files) {
      const text = await read(placeOf(project, file))
      if ((text === null ? null : digest(text)) !== file.was) stop('changed', act.address, 'Something changed since this was read.', 'Read it again, then write.')
      before.push({...file, text, was: file.text === null ? null : digest(file.text)})
    }
    // Private words arrive first and leave first, so that a break in the
    // middle never leaves them where they should not be.
    const put = async () => {
    for (const file of act.files.filter(file => file.place === 'private')) {
      if (file.text === null) await removePrivate(project.store, file.path)
      else await writePrivate(project.store, file.path, file.text, about(project))
    }
    for (const file of act.files.filter(file => file.place === 'project')) {
      const path = placeOf(project, file)
      if (file.text === null) { await rm(path, {force: true}); continue }
      await mkdir(dirname(path), {recursive: true})
      const temporary = join(dirname(path), `.${randomBytes(6).toString('hex')}.writing`)
      try { await writeFile(temporary, file.text, {flag: 'wx'}); await rename(temporary, path) }
      finally { await rm(temporary, {force: true}) }
    }
    }
    try { await put() } catch (error) {
      for (const {place, path, text} of before) if (place === 'project') await (text === null ? rm(placeOf(project, {place, path}), {force: true}) : writeFile(placeOf(project, {place, path}), text)).catch(() => {})
        else if (text !== null) await writePrivate(project.store, path, text, about(project)).catch(() => {})
        else await removePrivate(project.store, path).catch(() => {})
      throw error
    }
    return {act: 'undo', address: act.address, says: 'It is as it was.', notes: [], files: before}
  })
}
