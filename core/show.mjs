import {dayInWords, list, plural, slug} from './basics.mjs'
import {readNote} from './entry.mjs'
import {sentBy} from './channels.mjs'
import {factsOf, nameOf, places} from './project.mjs'

// Every line an agent or a person reads as plain text. The commands and
// the MCP server print the same words.

const width = 78
export const wrap = (text, indent = 0, first = indent) => String(text).split('\n').map((line, n) => {
  const rows = []
  let row = ' '.repeat(n ? indent : first)
  for (const word of line.split(' ')) {
    if (row.trim() && row.length + word.length + 1 > width) { rows.push(row); row = ' '.repeat(indent) }
    row += (row.trim() ? ' ' : '') + word
  }
  return [...rows, row].join('\n')
}).join('\n')

const titled = (entry, indent = 2) => wrap(nameOf(entry), indent + 2, indent) + '\n' + ' '.repeat(indent + 2) + entry.address
export const lower = text => /^(?:[A-Z][a-z]|A )/.test(text) && !/^(?:[A-Z][\w’']+ )+[A-Z]/.test(text) ? text[0].toLowerCase() + text.slice(1) : text
export const upper = text => text ? text[0].toUpperCase() + text.slice(1) : ''
export const findings = {held: 'It went as expected', wrong: 'We were wrong', changed: 'The world changed', helped: 'We helped to change it', unclear: 'It is not clear yet'}
const moves = {gone: 'is gone', taken: 'was taken back', corrected: 'was corrected by the person who said it', looked: 'has a new result', changed: 'has changed'}
const placeOf = ground => ground.to ?? ground.uri.replace(/^(\.\.\/)+/, '')
export const movedName = ground => ground.moved === 'taken' ? 'Something it is based on' : ground.entry ? nameOf(ground.entry) : ground.title ?? placeOf(ground)
export const movedWords = (ground, on) => (ground.moved === 'taken' && ground.entry?.head.how !== 'told' ? 'was withdrawn' : moves[ground.moved]) + (ground.since && !['gone', 'taken'].includes(ground.moved) ? ` since ${dayInWords(ground.since, on)}` : '')
export const reached = {told: 'Someone told us', published: 'Published', seen: 'Seen or counted by us'}

export function stateInWords(entry, account, on) {
  const {head = {}} = entry, state = account.stateOf(entry), day = name => head[name] ? dayInWords(head[name], on) : ''
  if (entry.kind === 'choice') return {
    open: head.due ? `open, to be decided by ${day('due')}` : 'open', settled: `settled on ${day('settled')}`, chosen: `chosen on ${day('chosen')}`,
    running: `chosen on ${day('chosen')}, in use since ${day('started')}`, ended: `chosen on ${day('chosen')}, ended on ${day('ended')}`
  }[state]
  if (entry.kind === 'promise') return {owed: head.due ? `owed by ${day('due')}` : 'owed, with no day given', standing: 'holds until they release us', kept: `kept on ${day('kept')}`, released: `released on ${day('released')}`}[state]
  if (entry.kind === 'note') return {told: 'told to us', published: 'published', seen: 'seen or counted by us', taken: `${head.how === 'told' ? 'taken back' : 'withdrawn'} on ${day('taken')}`, closed: 'closed, because nothing has been promised about it'}[state]
  return entry.facet ? 'related to a claim in another part' : ''
}

export function whyHere(reason, entry, now) {
  const late = reason.day && reason.day < now, on = undefined
  if (reason.because === 'owed') return `Owed to ${lower(entry.head.for)}, ${reason.day ? `${late ? 'since' : 'by'} ${dayInWords(reason.day, on)}` : 'with no day given'}.`
  if (reason.because === 'decide') return `${upper(entry.head.decides)} decides this ${late ? '. It was due on' : 'by'} ${dayInWords(reason.day, on)}.`.replace(' .', '.')
  if (reason.because === 'look') return `To be looked at again ${late ? 'since' : 'on'} ${dayInWords(reason.day, on)}.`
  if (reason.because === 'moved') return reason.grounds.map(ground => `${movedName(ground)}${movedName(ground) === placeOf(ground) ? '' : ` (${placeOf(ground)})`} ${movedWords(ground, on)}.`).join(' ') + (reason.resting?.length ? ` ${list(reason.resting)} ${reason.resting.length === 1 ? 'uses' : 'use'} it.` : '')
  if (reason.because === 'closed') return 'Nothing has been promised about this, so nothing may use it.'
  return `New: ${reason.offers.map(offer => `${nameOf(offer.entry)} (${offer.from}${offer.day ? ', ' + dayInWords(offer.day, on) : ''})${offer.why ? '. ' + offer.why : ''}`).join('; ')}.`
}

export function missed(unseen) {
  const parts = []
  if (unseen.claims) parts.push('The claims cannot be read, so this page cannot say which of them changed. A check says why.')
  if (unseen.faults) parts.push(`The files have ${plural(unseen.faults, 'fault')}, so something may be missing here. A check lists ${unseen.faults === 1 ? 'it' : 'them'}.`)
  if (unseen.unstamped) parts.push(`${plural(unseen.unstamped, 'source has', 'sources have')} no stamp, so a change to ${unseen.unstamped === 1 ? 'it' : 'them'} would pass unseen.`)
  if (unseen.elsewhere) parts.push(`The words and the days of ${plural(unseen.elsewhere, 'note')} are not on this machine, so Activity leaves ${unseen.elsewhere === 1 ? 'it' : 'them'} out.`)
  return parts
}

export function notSeen({unseen, later}, asOf) {
  const parts = [...(asOf ? [`This project’s clock stands still at ${dayInWords(asOf)}, so read every day against that one.`] : [])]
  if (later.length) parts.push(`${plural(later.length, 'promise has', 'promises have')} a later day.`)
  if (unseen.outside) parts.push(`It did not open ${unseen.outside === 1 ? 'the web address that a claim cites' : `the ${unseen.outside} web addresses that claims cite`}.`)
  return [...parts, ...missed(unseen)].join(' ')
}

export const today = (project, needed) => [
  `${project.title} · ${dayInWords(project.on)}`, ...(project.about ? [wrap(project.about)] : []), '',
  ...(needed.rows.length ? [`${plural(needed.rows.length, 'entry needs', 'entries need')} someone.`, ...needed.rows.flatMap(({entry, why}) => ['', titled(entry), ...why.map(reason => wrap(whyHere(reason, entry, needed.on), 4))])] : ['Nothing needs anyone today.']),
  '', wrap(notSeen(needed, project.still))
].join('\n')

// A reader of plain text may quote it anywhere, so every day has its year.
const live = (project, account) => to => ['owed', 'standing'].includes(account.stateOf(project.get(to) ?? {}))

// What a promise covers. What people told us is counted and not listed, so
// that a promise made to one person never gathers what they said.
export function coveredBy(project, address) {
  const under = project.all('note', 'choice').filter(other => other.head.under?.includes(address))
  return {told: under.filter(other => other.private).length, others: under.filter(other => !other.private)}
}
// What somebody in a group told us is a number, so that a page about a group
// never becomes a page about one of them.
export const alsoClosed = count => count ? `${plural(count, 'note is', 'notes are')} closed until a promise covers ${count === 1 ? 'it' : 'them'}, and not counted here.` : ''
export const heardFrom = (told, others = 0) => told ? `${plural(told, 'thing')} they told us. They are not listed together.` : others ? 'Nobody in this group has told us anything.' : 'Nothing from them yet.'
export const toldUnder = count => `${plural(count, 'thing', 'things')} someone told us. Each of them names this promise, and they are not listed together.`

// What a later look found stands above what it says.
const withFindings = ({head, text}) => { let n = 0; return text.replace(/^## Looked again on \d{4}-\d{2}-\d{2} *$/gm, heading => { const look = head.looks?.[n++]; return look ? `${heading}\n\n${look.found.map(find => findings[find]).join('. ')}.${look.said ? ` A person said, “${look.said}”` : look.by ? ` ${look.by === 'agent' ? 'An agent' : 'A person'} found this.` : ''}` : heading }) }

const by = facts => facts.by === 'agent' ? ', by an agent' : facts.by || facts.said ? ', by a person' : ''
export function whole(entry, project, account, {words = false} = {}) {
  const on = undefined, state = stateInWords(entry, account), out = [[entry.address, state].filter(Boolean).join(' · ')]
  const {promises, closed} = account.binding(entry.address), binds = promises.filter(({to}) => live(project, account)(to))
  if (binds.length) out.push('', 'Bound by', ...binds.map(({to, via}) => wrap(`${project.get(to).title} (${to})${via.length ? `, through ${via.at(-1)}` : ''}`, 4, 2)))
  for (const address of closed) out.push('', wrap(address === entry.address ? 'Closed. Our promise about this is not written down, so nothing may use it yet.' : `It is based on ${address}, and nothing has been promised about that.`))
  if (entry.kind === 'report') out.push('', `# ${entry.title}`, '', [entry.type, ...entry.tags].join(' · '), ...Object.entries(entry.properties).map(([name, value]) => `${name}: ${value}`), '', 'Pages', ...entry.pages.map(page => { const under = page.parent ? '  ' : ''; return `${under}  ${page.title}\n${under}    ${entry.address}/${page.id}` }))
  else {
    const shut = account.isClosed(entry) && !words, facts = {...(shut ? {} : entry.words?.head), ...entry.head}, day = value => value && dayInWords(value, on)
    const rows = entry.kind === 'note' ? [['From', facts.from], ['Channel', facts.channel], ['Received', day(facts.on)], ['Happened', day(facts.happened)], ['Address', facts.source], ['Already shown', facts.shown], ['Corrected', day(facts.corrected)]] :
      entry.kind === 'choice' ? [['For', facts.for], ['Role that decides', facts.decides], ['Chosen', facts.chosen && `${day(facts.chosen)}${by(facts)}`], ['Option', facts.took], ['Their words', facts.said && `“${facts.said}”`], ['In use since', day(facts.started)], ['Ended', day(facts.ended)], ['Settled', day(facts.settled)], ['A passage was taken out', facts.struck && list(facts.struck.map(day))], ['Read again', facts.read && `${day(facts.read.on)}${by(facts.read)}`], ['Look again', day(facts.look)], ['Channels', facts.channels && list(facts.channels)], ['Part of', facts.serves && list(facts.serves.map(link => link.to))], ['Replaces', facts.follows]] :
      entry.kind === 'group' ? [] : entry.kind === 'channel' ? [['Approved', `${day(facts.on)}, with the words “${facts.said}”`]] : entry.kind === 'promise' ? [['To', facts.for], ['Made', `${day(facts.on)}${by(facts)}`], ['Their words', facts.said && `“${facts.said}”`], ...(facts.changes ?? []).map(change => ['Changed', `${day(change.on)}${by(change)}${change.said ? `, with the words “${change.said}”` : ''}`]), ['Ended', facts.endedBy && `Recorded by ${facts.endedBy === 'agent' ? 'an agent' : 'a person'}`], ['A passage was taken out', facts.struck && list(facts.struck.map(day))], ['Channels', facts.channels && list(facts.channels)], ['Contact held by', facts.holder]] : entry.owner ? [['Part of', `${project.get(entry.owner).title} (${entry.owner})`]] : []
    out.push('', ...rows.filter(([, value]) => value).map(([name, value]) => wrap(`${name}: ${value}`, 2, 0)))
    out.push('', shut ? 'The words are not shown until our promise about them is written down. Ask for them with “words” only to settle that.' :
      entry.kind === 'page' ? entry.text.trim() : `# ${nameOf(entry)}\n\n${entry.kind === 'choice' ? withFindings(entry) : entry.words?.text ?? entry.text}`)
    if (entry.limits) out.push('', wrap(`Not known: ${entry.limits}`))
  }
  const groups = account.groupsOf(entry.address)
  if (groups.length) out.push('', 'People', ...groups.map(group => wrap(`${group.title} (${group.address})`, 4, 2)))
  if (entry.kind === 'group') {
    const {claims, choices, promises, notes, told, closed} = account.around(entry.address), rows = (name, list) => list.length ? ['', name, ...list.map(other => wrap(`${nameOf(other)} (${other.address})${stateInWords(other, account) ? `, ${stateInWords(other, account)}` : ''}`, 4, 2))] : []
    out.push(...rows('Understanding', claims), ...rows('Choices', choices), ...rows('Promises', promises), '', 'From them', ...notes.map(other => wrap(`${nameOf(other)} (${other.address})`, 4, 2)), wrap(heardFrom(told, notes.length), 2), ...(closed ? [wrap(alsoClosed(closed), 2)] : []))
  }
  if (entry.kind === 'channel') {
    const {notes, closed, choices, promises} = account.through(entry.id), rows = (name, list) => list.length ? ['', name, ...list.map(other => wrap(`${nameOf(other)} (${other.address})`, 4, 2))] : []
    out.push('', 'Went out', ...wentOut(project, entry.id), ...rows('Choices carried out through it', choices), ...rows('Promises made through it', promises), '', wrap(`${plural(notes.length, 'note')} came through it.${closed ? ' ' + alsoClosed(closed) : ''}`))
  }
  const grounds = account.grounds(entry.address)
  if (grounds.length) out.push('', 'Based on', ...grounds.map(ground => wrap(`${{against: '−', limits: '·'}[ground.way] ?? '+'} ${ground.entry ? nameOf(ground.entry) : ground.title ?? ground.uri} (${ground.to ?? ground.uri})${ground.why ? '. ' + ground.why : ''}`, 4, 2) + (ground.moved ? `\n    It ${movedWords(ground, on)}.` : '')))
  const waits = account.offersTo(entry.address).filter(offer => offer.waits)
  if (waits.length) out.push('', 'New, to be used or set aside', ...waits.map(offer => wrap(`${nameOf(project.get(offer.from))} (${offer.from})${offer.why ? '. ' + offer.why : ''}`, 4, 2)))
  const serving = entry.kind === 'choice' ? account.serving(entry.address) : []
  if (serving.length) out.push('', 'Smaller choices', ...serving.map(other => wrap(`${other.title} (${other.address}), ${stateInWords(other, account)}`, 4, 2)))
  const uses = [...new Map(account.rests(entry.address).map(use => [use.from, use])).values()]
  if (uses.length) out.push('', 'Used by', ...uses.map(use => wrap(`${project.get(use.from).title} (${use.from})${use.why ? '. ' + use.why : ''}`, 4, 2)))
  if (entry.kind === 'promise') { const {told, others} = coveredBy(project, entry.address); if (told || others.length) out.push('', 'Covers', ...others.map(other => wrap(`${nameOf(other)} (${other.address})`, 4, 2)), ...(told ? [wrap(`${toldUnder(told)}`, 4, 2)] : [])) }
  if (entry.kind === 'note' && entry.head.bears) out.push('', 'May affect', ...entry.head.bears.map(link => wrap(`${project.get(link.to)?.title ?? 'gone'} (${link.to})${link.aside ? `. Set aside on ${dayInWords(link.aside.on, on)}${by(link.aside)}. ${link.aside.why}` : link.why ? '. ' + link.why : ''}`, 4, 2)))
  return out.join('\n')
}

// What went out through a channel lately, for the agent that is about to use
// it again.
export const wentOut = (project, name) => { const rows = sentBy(project, name); return project.faults.some(({at}) => at === `sent/${name}.json`) ? ['  The record of this channel cannot be read, so the numbers are not known. Mend it before anything more goes out.'] : rows.length ? rows.map(({did, today, week, all, last}) => `  ${did}: ${today} today, ${week} in seven days, ${all} in all, the last on ${dayInWords(last)}`) : ['  Nothing yet.'] }

export function answers(found, project, account) {
  const out = [], alive = live(project, account)
  for (const {place, total, hits} of found.groups) {
    out.push(`${places[place]}${total > hits.length ? ` · ${hits.length} of ${total}` : ''}`, '')
    for (const hit of hits) {
      out.push(wrap(hit.report && hit.report !== hit.title ? `${hit.report} · ${hit.title}` : hit.title, 4, 2), '    ' + [hit.address, ...(['open', 'settled', 'owed', 'kept', 'released', 'taken'].includes(hit.state) ? [hit.state] : [])].join(' · '))
      if (hit.extract) out.push(wrap(hit.extract, 4))
      const binds = hit.promises.filter(alive)
      if (binds.length) out.push(wrap(`Bound by ${list(binds)}.`, 4))
      if (hit.closed) out.push('    Closed. Nothing has been promised about it yet.')
      out.push('')
    }
  }
  const binding = [...new Set(found.groups.flatMap(group => group.hits.flatMap(hit => hit.promises)))].filter(alive)
  if (binding.length) out.push('The promises that bind these', '', ...binding.map(to => wrap(`${project.get(to).title} (${to})`, 4, 2)), '')
  if (!found.groups.length) out.push('Nothing here holds these words.', '')
  if (found.groups.length) out.push('These are passages. read gives the whole of an entry, with its limits.', '')
  out.push(wrap(`Searched ${plural(found.searched, 'entry', 'entries')} for the words themselves.${found.unmatched.length && found.groups.length ? ` None has ${list(found.unmatched.map(term => `“${term}”`))}.` : ''} The same thing can be written in other words, and nothing can be found that nobody wrote down.`))
  return out.join('\n')
}

// A preview never prints together what people told us. Private words are
// shown only when the call itself gave them.
export const files = act => act.files.map(file => act.hidden && file.place === 'private' ? `private store, ${file.path}\n${'─'.repeat(40)}\n(our description of it changes, and its words stay)` : `${file.place === 'private' ? `private store, ${file.path}` : `field/${file.path}`}\n${'─'.repeat(40)}\n${file.text === null ? '(removed for good)' : file.text.trimEnd()}`).join('\n\n')
export const done = act => [`${act.address}. ${act.says}`, ...act.notes.map(note => wrap('- ' + note, 2, 0)), ...(act.suggested?.length ? [wrap(`- It shares telling words with ${list(act.suggested.map(({address, title}) => `${address} (${title})`))}. Say so if it affects any of them.`, 2, 0)] : []),
  ...(act.listen?.length ? ['- These are the signs that a choice of ours is wrong. Say so if this is one of them.', ...act.listen.slice(0, 15).map(({entry, wrong}) => wrap(`${entry.address} · ${wrong.replace(/\s+/g, ' ')}`, 6, 4)), ...(act.listen.length > 15 ? [`    and ${act.listen.length - 15} more, under browse choices`] : [])] : [])].join('\n')
export const problem = error => (error.faults ?? [error]).map(fault => wrap(`${fault.at ? fault.at + ': ' : ''}${fault.says ?? fault.message}`, 2, 0)).join('\n') + (error.fix ? '\n' + wrap(error.fix) : '')

export function checked({faults, notices, read}, needed) {
  const group = issues => issues.map(issue => wrap(`${issue.at}: ${issue.says} [${issue.code}]`, 4, 2)), out = []
  if (faults.length) out.push(plural(faults.length, 'fault'), ...group(faults), '')
  if (notices.length) out.push(`${plural(notices.length, 'thing')} worth knowing`, ...group(notices), '')
  out.push(wrap(`${faults.length ? '' : 'The files are sound. '}Read ${plural(read.notes, 'note')}, ${plural(read.claims, 'claim')} on ${plural(read.sources, 'source')}, ${plural(read.reports, 'report')} of ${plural(read.pages, 'page')}, ${plural(read.choices, 'choice')}, ${plural(read.promises, 'promise')}, ${plural(read.people, 'group')} of people and ${plural(read.channels, 'channel')}.`))
  if (needed.rows.length) out.push(`${plural(needed.rows.length, 'entry needs', 'entries need')} someone.`)
  return out.join('\n')
}

const grouped = (entries, states, account, line) => states.flatMap(([state, name]) => { const some = entries.filter(entry => account.stateOf(entry) === state); return some.length ? [`${name}\n` + some.map(line).join('\n')] : [] }).join('\n\n')
export const lists = {
  notes: (project, account) => project.all('note').map(entry => ({entry, facts: factsOf(entry)})).sort((a, b) => (b.facts.on ?? '').localeCompare(a.facts.on ?? ''))
    .map(({entry, facts}) => titled(entry) + '\n' + wrap([facts.on && dayInWords(facts.on), facts.from, facts.channel && `through ${facts.channel}`, stateInWords(entry, account)].filter(Boolean).join(' · '), 4)).join('\n'),
  understanding: project => project.trees.map(tree => `${tree.title}\n${wrap(tree.scope, 2)}\n` + project.all('claim').filter(entry => entry.tree === tree.id && !entry.facet).map(entry => titled(entry, 2 + entry.parents.length * 2)).join('\n')).join('\n\n'),
  choices: (project, account) => grouped(project.all('choice'), [['open', 'Open'], ['running', 'In use'], ['chosen', 'Chosen'], ['ended', 'Ended'], ['settled', 'Settled']], account, entry => titled(entry) + `\n    ${stateInWords(entry, account)}`),
  promises: (project, account) => grouped(project.all('promise').sort((a, b) => (a.head.due ?? '9').localeCompare(b.head.due ?? '9')), [['owed', 'Owed'], ['standing', 'Standing'], ['kept', 'Kept'], ['released', 'Released']], account, entry => titled(entry) + '\n' + wrap(`to ${lower(entry.head.for)}, ${stateInWords(entry, account)}`, 4)),
  people: (project, account) => project.all('group').sort((a, b) => a.title.localeCompare(b.title)).map(entry => { const {claims, choices, promises, notes, told} = account.around(entry.address); return titled(entry) + '\n' + wrap([plural(claims.length, 'claim'), plural(choices.length, 'choice'), plural(promises.length, 'promise'), told ? `${plural(told, 'thing')} they told us` : 'they told us nothing yet', ...(notes.length ? [`${plural(notes.length, 'note')} read or counted`] : [])].join(' · '), 4) }).join('\n'),
  channels: (project, account) => project.all('channel').sort((a, b) => a.title.localeCompare(b.title)).map(entry => { const {notes, choices, promises} = account.through(entry.id), week = sentBy(project, entry.id).reduce((sum, row) => sum + row.week, 0); return titled(entry) + '\n' + wrap([`${plural(notes.length, 'note')} came in`, `${week} went out in seven days`, ...(choices.length ? [plural(choices.length, 'choice')] : []), ...(promises.length ? [plural(promises.length, 'promise')] : [])].join(' · '), 4) }).join('\n')
}
export const citeAs = entry => `../${entry.path}#${slug(entry.title)}`
export {readNote}
