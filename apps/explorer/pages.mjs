import {ask, cell, columnsFor, dayInWords, factsOf, list, nameOf, places, plain, plural, readNote, rowsOf, sentBy, show} from '../../core/index.mjs'
import {stem} from '../../core/ask.mjs'
import {entryProse, html, markdown, marked} from './html.mjs'

// The sheets a person reads. Each takes a view of the project and returns
// a title and markup. A margin appears only where something has to be read
// beside the text. Everything else gets the arrangement its content needs.

const {findings, lower, upper, movedName, movedWords, reached, stateInWords} = show
export const time = (day, on) => day ? html`<time datetime="${day}">${dayInWords(day, on)}</time>` : ''
export const link = (entry, style = '') => html`<a class="${style}" href="/${entry.address}">${nameOf(entry)}</a>`
const short = day => { const [, month, date] = day.split('-').map(Number); return `${date} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][month - 1]}` }
const dated = (day, on) => day.slice(0, 4) === on.slice(0, 4) ? short(day) : `${short(day)} ${day.slice(0, 4)}`
const near = (day, on) => { const n = Math.round((Date.parse(day) - Date.parse(on)) / 86_400_000); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : dated(day, on) }
const span = (from, to) => { const n = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000); return n < 1 ? 'same day' : n < 14 ? plural(n, 'day') : n < 75 ? `${Math.round(n / 7)} weeks` : n < 700 ? `${Math.round(n / 30.4)} months` : `${(n / 365.25).toFixed(1).replace('.0', '')} years` }
export const first = (text, most = 200) => {
  const line = plain(text ?? '').split(/\n\s*\n/).map(part => part.replace(/\s+/g, ' ').trim()).find(Boolean) ?? ''
  if (line.length <= most) return line
  const ends = [...line.slice(0, most).matchAll(/[.!?](?=\s)/g)].at(-1)?.index
  return ends > most * .45 ? line.slice(0, ends + 1) : line.slice(0, line.lastIndexOf(' ', most)) + ' …'
}
// How a report or a claim begins, past its own heading.
const bare = text => (text ?? '').replace(/^\s*---\r?\n[^]*?\r?\n---\r?\n/, '').replace(/^\s*# +.+\n?/, '')
const label = (text, more = '') => html`<h2 class="label">${text}${more}</h2>`
// A page goes by the name of its report, which says more than its own.
const called = (view, entry) => entry.owner ? view.project.get(entry.owner).title : nameOf(entry)
const commas = items => items.map((item, n) => html`${n ? ', ' : ''}${item}`)
const uses = (view, entry) => [...new Map(view.account.rests(entry.address).map(use => [use.from, use])).values()].map(use => ({...use, entry: view.project.get(use.from)}))

// The few buttons. A press writes one plain fact, and it can be undone.
const press = (view, act, target, text) => view.fixed ? '' : html`<form method="post" action="/do/${act}/${target}">${view.token}<button>${text}</button></form>`
const handOver = (words, text = 'Copy for agent') => html`<button type="button" class="quiet" data-copy="${words}" hidden>${text}</button>`
const offerFrom = (view, entry) => entry.kind === 'choice' ? lower(entry.head.looks.at(-1).found.map(find => findings[find]).join('. ')) : lower(factsOf(entry).from ?? 'kept on another machine')
const routeName = (view, name) => view.project.get(`channels/${name}`)?.title ?? upper(name)
const route = (view, name) => html`<a href="/channels/${name}">${routeName(view, name)}</a>`

// Activity. Everything with a day, the latest first, under a few filters.
// Every filter is a part of the address, so a filtered feed can be kept.

const parts = [['', 'All'], ['notes', 'Notes'], ['understanding', 'Claims'], ['library', 'Reports'], ['choices', 'Choices'], ['promises', 'Promises'], ['people', 'Groups'], ['channels', 'Channels']]
const singular = {notes: 'Note', understanding: 'Claim', library: 'Report', choices: 'Choice', promises: 'Promise', people: 'Group', channels: 'Channel'}
const longest = 5, page = 60
const weekday = day => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(Date.parse(day)).getUTCDay()]

export function activity(view, query) {
  const {project, account} = view, {on} = project, happened = account.events(), given = name => query.get(name) ?? ''
  const part = parts.some(([key]) => key === given('part')) ? given('part') : '', group = project.get(given('group'))?.kind === 'group' ? given('group') : '', channel = given('channel'), by = ['person', 'agent'].includes(given('by')) ? given('by') : '', before = given('before')
  const address = change => { const next = Object.entries({part, group, channel, by, ...change}).filter(([, value]) => value); return '/' + (next.length ? '?' + new URLSearchParams(next) : '') }
  // What went out counts for a group only where it was for something that concerns it.
  const concerns = row => row.for && account.groupsOf(row.for).some(({address}) => address === group), all = !group ? happened : happened.flatMap(event => event.rows ? event.rows.some(concerns) ? [{...event, rows: event.rows.filter(concerns)}] : [] : [event])
  const inGroup = event => !group || (event.rows ? true : !event.entry || event.entry.private ? false : event.entry.address === group || account.groupsOf(event.did === 'aside' ? event.to : event.entry.address).some(({address}) => address === group))
  const wanted = all.filter(event => inGroup(event) && (!channel || event.channels.includes(channel)) && (!by || event.by === by)), counts = Object.fromEntries(parts.map(([key]) => [key, key ? wanted.filter(event => event.part === key).length : wanted.length]))
  const some = wanted.filter(event => (!part || event.part === part) && (!before || event.day < before)), days = [], routes = [...new Set([...project.all('channel').map(entry => entry.id), ...happened.flatMap(event => event.channels)])].sort((a, b) => routeName(view, a).localeCompare(routeName(view, b)))
  let shown = 0
  for (const day of Map.groupBy(some, event => event.day)) { if (shown >= page) break; days.push(day); shown += day[1].length }
  const left = some.length - shown, unseen = show.missed(account.needs().unseen), closed = project.all('note').filter(account.isClosed).length, dateless = project.faults.some(({at}) => at === 'days.json') ? [] : project.all('claim', 'report').filter(entry => !entry.facet && !project.days[entry.address]?.written)
  const undated = dateless.length && !group && !channel && !by && ['', 'understanding', 'library'].includes(part) ? html`<p class="why soft" style="margin-top:1.2rem">${plural(dateless.length, 'claim or report has', 'claims and reports have')} no day, because ${dateless.length === 1 ? 'it was' : 'they were'} written before Field kept one.</p>` : ''
  const menu = (name, title, options, value) => options.length ? html`<label>${title}<select name="${name}">${[['', 'All'], ...options].map(([key, text]) => html`<option value="${key}" ${key === value ? 'selected' : ''}>${text}</option>`)}</select></label>` : ''
  return {title: 'Activity', main: html`<div class="sheet feed-sheet"><header><h1>Activity</h1></header>
    ${unseen.length ? html`<div class="alert"><p>${unseen.join(' ')}</p></div>` : ''}${closed ? html`<p class="why">${plural(closed, 'note is', 'notes are')} not in this feed, because nothing has been promised about ${closed === 1 ? 'it' : 'them'} yet. ${html`<a href="/notes?through=closed">${closed === 1 ? 'It is' : 'They are'} in the list of notes</a>`}.</p>` : ''}
    ${happened.length ? html`<ul class="tabs">${parts.filter(([key]) => !key || happened.some(event => event.part === key) || key === 'notes' && project.all('note').length).map(([key, name]) => html`<li><a href="${address({part: key})}" ${key === part ? html`aria-current="page"` : ''}>${name} ${counts[key]}</a></li>`)}</ul>
    <form class="filters" method="get" action="/" data-quick>${part ? html`<input type="hidden" name="part" value="${part}">` : ''}${menu('group', 'People', project.all('group').sort((a, b) => a.title.localeCompare(b.title)).map(entry => [entry.address, entry.title]), group)}${menu('channel', 'Channel', routes.map(name => [name, routeName(view, name)]), channel)}${menu('by', 'Done by', [['person', 'A person'], ['agent', 'An agent']], by)}<button>Show</button>${group || channel || by ? html`<a class="say" href="${address({group: '', channel: '', by: ''})}">Clear</a>` : ''}</form>
    ${group && (!part || part === 'notes') ? html`<p class="why">What people in this group told us is not listed here. ${html`<a href="/${group}">Their page</a>`} gives the number.</p>` : ''}${group ? html`<p class="why soft">Entries that were removed, and things that went out for no named choice or promise, belong to no group and are left out.</p>` : ''}
    ${part === 'notes' ? html`<p class="why"><a href="/notes">All notes in one list</a>, with the claims and choices that use each.</p>` : ''}
    ${days.map(([day, events]) => html`<section class="day-of"><h2 class="when"><time datetime="${day}">${day === on ? 'Today' : near(day, on) === 'yesterday' ? 'Yesterday' : dated(day, on)}</time><span>${weekday(day)}</span></h2><ol class="feed">${folded(events, part).map(items => items.length > 1 ? fold(view, items) : item(view, items[0]))}</ol></section>`)}
    ${days.length ? '' : html`<p style="margin-top:1rem">Nothing here fits these filters.</p>`}
    ${left > 0 ? html`<p class="say" style="margin-top:1rem"><a href="${address({before: days.at(-1)[0]})}">${plural(left, 'earlier item')}</a></p>` : undated}` : html`<p>Nothing yet.</p>${undated}`}</div>`}
}

// Many of one kind on one day are one line that opens.
function folded(events, part) {
  const same = [...Map.groupBy(events, event => `${event.part} ${event.did}`).values()]
  return same.flatMap(items => items.length > longest && !part ? [items] : items.map(event => [event])).sort(([a], [b]) => a.n - b.n)
}
const many = {written: 'new', changed: 'changed', opened: 'opened', removed: 'removed', aside: 'with something set aside', struck: 'with a passage taken out', read: 'read again', chosen: 'made', started: 'came into use', ended: 'ended', looked: 'looked at again', promised: 'made', kept: 'kept', released: 'released', told: 'told to us', published: 'published', seen: 'counted by us', corrected: 'corrected', taken: 'taken back', sent: 'used'}
const fold = (view, items) => { const [{part, did}] = items, count = new Set(items.map(event => event.to ?? event.address ?? event.entry?.address ?? event.channel)).size; return html`<li class="many"><details><summary><span class="label">${singular[part]}</span><span>${did === 'written' ? `${count} new ${plural(count, lower(singular[part])).replace(/^\d+ /, '')}` : `${plural(count, lower(singular[part]))} ${many[did]}`}${items.length > count ? `, ${items.length} times` : ''}</span></summary><ol class="feed">${items.map(event => item(view, event))}</ol></details></li>` }

const actor = event => event.by === 'agent' ? 'An agent' : event.by === 'person' ? 'A person' : ''
const did = (event, by, plain) => event.by ? `${actor(event)} ${by}` : plain
function item(view, event) {
  const {project, account} = view, {entry, did: what, part} = event, told = (body, more = '') => html`<li class="${event.side}"><span class="label">${singular[part]}</span><div>${body}${more}</div></li>`
  if (what === 'sent') return told(html`<h3>${route(view, event.channel)}</h3>`, html`<p class="why">Went out: ${event.rows.map((row, n) => html`${n ? ', ' : ''}${row.did}${row.count > 1 ? ` ${row.count} times` : ''}${row.for && project.get(row.for) ? html` for ${link(project.get(row.for))}` : ''}`)}</p>`)
  const why = (...words) => html`<p class="why">${words}</p>`
  if (what === 'removed') return told(html`<h3><code>${event.address}</code></h3>`, why(did(event, `removed this ${lower(singular[part])}.`), event.said ? ` “${event.said}”` : ''))
  const name = html`<h3>${link(entry, 'bare')}</h3>`, {head = {}} = entry
  if (what === 'aside') return told(html`<h3>${link(project.get(event.to), 'bare')}</h3>`, why(html`${link(entry)} changes nothing here. ${event.why}`, event.by ? ` ${actor(event)} set it aside.` : ''))
  // The title of today stands over an earlier day, so the line says so.
  const since = project.days[entry.address]?.changed?.some(day => day > event.day) || (head.changes ?? []).some(({on}) => on > event.day) ? ' It has changed since.' : ''
  if (what === 'struck') return told(name, why('A passage was taken out, because the words it retold were taken back, corrected or withdrawn.'))
  if (part === 'notes') {
    const facts = factsOf(entry), shut = account.isClosed(entry), used = uses(view, entry).map(use => use.entry), waits = account.offers().filter(offer => offer.from === entry.address && offer.waits).map(offer => project.get(offer.to)).filter(Boolean)
    if (what === 'taken') return told(name, why(entry.private ? 'Someone took back their words. They are gone.' : did(event, 'withdrew this note. The words are gone.')))
    if (what === 'corrected') return told(name, why('The person who said it corrected their words.'))
    const words = shut || entry.private && !entry.words ? '' : first(readNote(entry.words ?? entry).words, 260)
    return told(name, html`${shut ? html`<p class="why red">Closed. Nothing has been promised about it yet.</p>` : words ? html`<p class="${what === 'told' ? 'spoken' : ''}">${words}</p>` : ''}${why(facts.from ?? 'Kept on another machine', facts.channel ? html`, through ${route(view, facts.channel)}` : '')}${used.length ? html`<p class="why soft">Used by ${commas(used.map(entry => link(entry)))}</p>` : ''}${waits.length ? html`<p class="why red">May affect ${commas(waits.map(entry => link(entry)))}</p>` : ''}`)
  }
  if (part === 'choices') {
    if (what === 'opened') return told(name, html`${why(`${actor(event)} opened this choice for ${lower(head.for)}.`, head.chosen ? '' : ` ${upper(head.decides)} decides${head.due ? ` by ${dayInWords(head.due, project.on)}` : ''}.`, since)}${account.choice(entry.address).about ? html`<p>${first(account.choice(entry.address).about, 200)}</p>` : ''}`)
    if (what === 'changed') return told(name, why(did(event, 'changed this choice while it was open.')))
    if (what === 'read') return told(name, why(did(event, 'read it again beside what it is based on. It stays as it is.', 'It was read again beside what it is based on, and stays as it is.')))
    if (what === 'chosen') return told(name, html`${why(did(event, 'decided this', 'This was decided'), head.took ? `. Option taken: ${head.took}.` : '.', event.settles ? ' That settled the choice.' : '')}${account.choice(entry.address).expect ? html`<p>${label('Expected')}${first(account.choice(entry.address).expect, 220)}</p>` : ''}`)
    if (what === 'looked') return told(name, html`<p class="finding">${event.found.map(find => findings[find]).join('. ')}.</p><p>${first(account.choice(entry.address).looks[event.look]?.text, 260)}</p>${event.by || event.settles ? why(event.by ? `${actor(event)} looked at the result.` : '', event.settles ? ' That settled the choice.' : '') : ''}`)
    return told(name, why(what === 'started' ? 'Came into use' : 'Went out of use', head.channels?.length ? html`, through ${commas(head.channels.map(name => route(view, name)))}` : '', '.'))
  }
  if (part === 'promises') return told(name, why({promised: did(event, 'promised this to ', 'Promised to '), kept: did(event, 'recorded that we kept this promise to ', 'Kept, for '), released: did(event, 'recorded the end of this promise. We were released by ', 'Released by '), changed: did(event, 'changed this promise to ', 'Changed. A promise to ')}[what], lower(head.for), '.', what === 'promised' ? since : '', event.said ? ` “${event.said}”` : ''))
  if (part === 'channels') return told(html`<h3>${link(entry, 'bare')}</h3>`, why(what === 'written' ? 'A person approved a page for this channel.' : `A person approved ${event.times > 1 ? `${event.times} changes` : 'a change'} to the page.`))
  if (what === 'read') return told(name, why(did(event, 'read this claim again beside what it is based on.'), since))
  if (since) return told(name, why(`${singular[part]} ${what}.${since}`))
  return told(name, html`${what === 'changed' ? why({understanding: 'The claim changed.', library: 'The report changed.', people: 'The description of the group changed.'}[part]) : ''}<p>${first(entry.kind === 'report' ? bare(project.get(`${entry.address}/${entry.pages[0].id}`)?.text) : entry.text, 200)}</p>`)
}

// Notes

export function notes(view, query) {
  const {project, account} = view, {on} = project, how = query.get('through') ?? '', all = project.all('note').sort((a, b) => (factsOf(b).on ?? '').localeCompare(factsOf(a).on ?? '') || a.address.localeCompare(b.address))
  const loose = entry => !entry.head.taken && !entry.head.bears?.length && !uses(view, entry).length, by = entry => factsOf(entry).channel, kinds = [['', 'All', () => true], ...[...new Set(all.map(by).filter(Boolean))].sort().map(name => [name, routeName(view, name), entry => by(entry) === name]), ['loose', 'Not used yet', loose], ['closed', 'Closed', account.isClosed]]
  const shown = all.filter((kinds.find(([key]) => key === how) ?? kinds[0])[2])
  return {title: 'Notes', main: html`<div class="sheet"><header><h1>Notes</h1></header>
    ${all.length ? html`<ul class="tabs">${kinds.map(([key, name, test]) => [key, name, all.filter(test).length]).filter(([key, , count]) => !key || count).map(([key, name, count]) => html`<li><a href="/notes${key ? '?through=' + key : ''}" ${key === how ? html`aria-current="page"` : ''}>${name} ${count}</a></li>`)}</ul>
    <table class="stack part" style="margin-top:.6rem"><thead><tr><th>Day</th><th>Note</th><th>From</th><th>Used by</th></tr></thead><tbody>${shown.map(entry => { const facts = factsOf(entry), shut = account.isClosed(entry), used = uses(view, entry).map(use => use.entry), waits = account.offers().filter(offer => offer.from === entry.address && offer.waits).map(offer => project.get(offer.to)).filter(Boolean), words = readNote(entry.words ?? entry).words
      return html`<tr><td class="say" style="white-space:nowrap">${facts.on ? near(facts.on, on) : ''}</td><td style="width:46%"><p class="title">${link(entry, 'bare')}</p>${entry.head.taken ? html`<p class="why">${entry.text}</p>` : shut ? html`<p class="why red">Closed. Nothing has been promised about it yet.</p>` : entry.private && !entry.words ? '' : html`<p>${first(words, 230)}</p>`}</td>
        <td class="why" style="width:21%">${facts.from ?? ''}<br><span class="soft">${lower(reached[entry.head.how])}${facts.channel ? html`, through ${route(view, facts.channel)}` : ''}</span></td><td class="why">${used.map(entry => html`<p>${link(entry)}</p>`)}${waits.map(entry => html`<p class="red">may affect ${link(entry)}</p>`)}</td></tr>` })}</tbody></table>` : html`<p>None yet.</p>`}</div>`}
}

// Understanding, drawn as one map

export function understanding(view) {
  const {project, account} = view, marks = entry => [account.lostSupport(entry).length ? html` <span class="say red">changed</span>` : '', account.offersTo(entry.address).some(offer => offer.waits) ? html` <span class="say red">new</span>` : '', uses(view, entry).some(use => use.entry.kind === 'choice') ? html` <span class="say soft" title="A choice uses it">◆</span>` : '', html` <span class="say soft num" title="${plural(entry.sources.length, 'source')}">${entry.sources.length || '–'}</span>`]
  const branch = address => { const entry = project.get(address); return html`<li>${link(entry, 'bare')}${marks(entry)}${entry.children.length ? html`<ul>${entry.children.map(branch)}</ul>` : ''}</li>` }
  return {title: 'Understanding', main: html`<div class="sheet"><header><h1>Understanding</h1></header>
    ${project.trees.length ? html`<div class="map ${project.trees.length > 3 ? 'long' : ''}">${project.trees.map(tree => html`<section id="${tree.id}"><h2 class="label"><a class="bare" href="/part/${tree.id}">${tree.title}</a></h2><p class="why" style="margin-bottom:.4rem">${tree.scope}</p><ul>${branch(tree.base)}</ul></section>`)}</div>` : html`<div class="alert"><p>The claims cannot be read. A check says why.</p></div>`}</div>`}
}

export function wholePart(view, id) {
  const {project} = view, tree = project.trees.find(tree => tree.id === id)
  if (!tree) return null
  const inOrder = address => [project.get(address), ...project.get(address).children.flatMap(inOrder)], all = inOrder(tree.base)
  return {title: tree.title, main: html`<div class="spread"><article><p class="say"><a href="/understanding#${tree.id}">Understanding</a></p><h1>${tree.title}</h1><p class="why" style="margin-top:.3rem">${tree.scope}</p>
    ${all.map(entry => html`<section class="part" id="${entry.id}"><h2 style="font-size:1.12rem">${link(entry, 'bare')}</h2><div class="prose" style="margin-top:.45rem">${entryProse(entry, project, entry.text, {shift: 1})}</div></section>`)}</article>
    <aside><section style="position:sticky;top:4rem">${label('In this part')}<ul>${all.map(entry => html`<li style="padding:.16rem 0 .16rem ${entry.parents.length * .8}rem;line-height:1.38"><a class="bare" href="#${entry.id}">${entry.title}</a></li>`)}</ul></section></aside></div>`}
}

// Choices, each with its line of time

export function choices(view) {
  const {project, account} = view, {on} = project, all = project.all('choice')
  if (!all.length) return {title: 'Choices', main: html`<div class="sheet"><h1>Choices</h1><p style="margin-top:.6rem">None yet.</p></div>`}
  const days = all.flatMap(({head}) => [head.chosen, head.started, head.ended, head.settled, head.look, head.due, ...(head.looks ?? []).map(look => look.on)]).filter(Boolean).concat(on).sort()
  const start = Date.parse(days[0]), end = Date.parse(days.at(-1)), pad = Math.max((end - start) * .05, 3 * 86_400_000), at = day => `${(((Date.parse(day) - start + pad) / (end - start + pad * 2)) * 100).toFixed(2)}%`
  const marks = [], total = (end - start) / 86_400_000, months = total < 200 ? 1 : total < 700 ? 3 : 12
  for (let day = new Date(start - pad); day < end + pad; day.setUTCMonth(day.getUTCMonth() + 1, 1)) if (day.getUTCDate() === 1 && day.getUTCMonth() % months === 0) marks.push(day.toISOString().slice(0, 10))
  const life = ({head}) => { const last = head.settled ?? [head.look, head.due, on].filter(Boolean).sort().at(-1), from = head.chosen ?? on
    return html`<div class="cell"><div class="life" role="img" aria-label="${lifeInWords(head, on)}">${marks.map(day => html`<i class="grid" style="left:${at(day)}"></i>`)}<i class="day" style="left:${at(on)}"></i>
      <i class="thin" style="left:${at(from < last ? from : last)};right:calc(100% - ${at(from < last ? last : from)})"></i>${head.started ? html`<i class="thick" style="left:${at(head.started)};right:calc(100% - ${at(head.ended ?? on)})"></i>` : ''}${head.chosen ? html`<i class="tick" style="left:${at(head.chosen)}" title="Chosen ${dayInWords(head.chosen, on)}"></i>` : ''}
      ${(head.looks ?? []).map(look => html`<i class="dot" style="left:${at(look.on)}" title="Looked again ${dayInWords(look.on, on)}"></i>`)}${head.look && !head.settled ? html`<i class="dot open ${head.look < on ? 'late' : ''}" style="left:${at(head.look)}" title="Look again ${dayInWords(head.look, on)}"></i>` : ''}${head.due && !head.chosen ? html`<i class="dot open ${head.due < on ? 'late' : ''}" style="left:${at(head.due)}" title="To be decided by ${dayInWords(head.due, on)}"></i>` : ''}${head.settled ? html`<i class="tick" style="left:${at(head.settled)}" title="Settled ${dayInWords(head.settled, on)}"></i>` : ''}</div></div>` }
  // A choice comes before the smaller ones that serve it.
  const nested = list => { const inside = new Set(list.map(entry => entry.address)), under = entry => list.filter(other => other.head.serves?.some(link => link.to === entry.address)), seen = new Set(), out = []
    const walk = (entry, depth) => { if (seen.has(entry.address)) return; seen.add(entry.address); out.push([entry, depth]); for (const other of under(entry)) walk(other, depth + 1) }
    for (const entry of list) if (!entry.head.serves?.some(link => inside.has(link.to))) walk(entry, 0)
    for (const entry of list) walk(entry, 0)
    return out }
  const groups = [['open', 'Open'], ['running', 'In use'], ['chosen', 'Chosen'], ['ended', 'Ended, not settled'], ['settled', 'Settled']]
  const axis = html`<div class="label"><div class="life" style="height:1.1rem">${marks.map(day => html`<i class="mark" style="left:${at(day)}">${months === 12 ? day.slice(0, 4) : short(day).slice(2) + (day.slice(5, 7) === '01' ? ' ' + day.slice(0, 4) : '')}</i>`)}</div></div>`
  return {title: 'Choices', main: html`<div class="sheet"><header><h1>Choices</h1></header>
    <div class="lives">${groups.map(([state, name]) => { const some = all.filter(entry => account.stateOf(entry) === state).sort((a, b) => (a.head.due ?? a.head.look ?? a.head.settled ?? '9').localeCompare(b.head.due ?? b.head.look ?? b.head.settled ?? '9') || a.title.localeCompare(b.title)), dated = state !== 'open' || some.some(entry => entry.head.due)
      return some.length ? html`<h2 class="label">${name}</h2>${dated ? axis : html`<span class="label"></span>`}<span class="label wide-only">Expected</span><span class="label wide-only">${state === 'open' ? 'Wrong if' : 'Result'}</span>${nested(some).map(([entry, depth]) => { const read = account.choice(entry.address), waits = account.offersTo(entry.address).filter(offer => offer.waits).length, looks = entry.head.looks ?? [], tried = account.serving(entry.address).filter(account.running)
        return html`<div class="${depth ? 'within' : ''}"><h3 class="title">${link(entry, 'bare')}</h3><p class="why">${entry.head.took ? `“${entry.head.took}”` : `for ${lower(entry.head.for)}`}</p>${tried.length ? html`<p class="why">tried in ${commas(tried.map(entry => link(entry)))}</p>` : ''}${waits ? html`<p class="why red">${plural(waits, 'new thing', 'new things')} to read</p>` : ''}${account.lostSupport(entry).length && state !== 'settled' ? html`<p class="why red">something it is based on changed</p>` : ''}</div>${dated ? life(entry) : html`<p class="why soft">${depth ? '' : 'no day given'}</p>`}
          <p class="wide-only">${read.expect ? first(read.expect, 170) : html`<span class="soft">Nobody has written it.</span>`}</p><p class="wide-only">${state === 'open' ? first(read.wrong, 170) : looks.length ? html`<span class="finding">${looks.at(-1).found.map(find => findings[find]).join('. ')}.</span> ${first(read.looks.at(-1)?.text, 150)}` : html`<span class="soft">None yet.</span>`}</p>` })}` : '' })}</div></div>`}
}
const lifeInWords = (head, on) => [head.chosen && `Chosen ${dayInWords(head.chosen, on)}`, head.started && `began ${dayInWords(head.started, on)}`, head.ended && `ended ${dayInWords(head.ended, on)}`, ...(head.looks ?? []).map(look => `looked again ${dayInWords(look.on, on)}`), head.settled ? `settled ${dayInWords(head.settled, on)}` : head.look && `look again ${dayInWords(head.look, on)}`, !head.chosen && (head.due ? `To be decided by ${dayInWords(head.due, on)}` : 'Open')].filter(Boolean).join(', ')

// People. A group shows what we think about it, what we chose for it and
// what we owe it. What somebody in it told us is a number.

const peopleTabs = (view, now) => html`<ul class="tabs">${[['people', 'Groups', view.project.all('group').length], ['promises', 'All promises', view.project.all('promise').length]].map(([key, name, count]) => html`<li><a href="/${key}" ${key === now ? html`aria-current="page"` : ''}>${name} ${count}</a></li>`)}</ul>`
const live = (view, entry) => ['owed', 'standing'].includes(view.account.stateOf(entry))

export function people(view) {
  const {project, account} = view, all = project.all('group').sort((a, b) => a.title.localeCompare(b.title)), some = (entries, none = '') => entries.length ? html`${entries.slice(0, 3).map(entry => html`<p>${link(entry)}</p>`)}${entries.length > 3 ? html`<p class="why soft">and ${entries.length - 3} more</p>` : ''}` : html`<p class="soft">${none}</p>`
  const loose = project.all('choice', 'promise').filter(entry => !entry.head.settled && !entry.head.kept && !entry.head.released && !account.groupsOf(entry.address).length)
  return {title: 'People', main: html`<div class="sheet"><header><h1>People</h1></header>${peopleTabs(view, 'people')}
    ${all.length ? html`<table class="stack part" style="margin-top:.6rem"><thead><tr><th>Group</th><th>Understanding</th><th>Choices</th><th>Promises</th><th>Notes</th></tr></thead><tbody>${all.map(entry => { const {claims, choices, promises, notes, told, closed} = account.around(entry.address)
      return html`<tr><td style="width:25%"><p class="title">${link(entry, 'bare')}</p><p class="why">${first(entry.text, 150)}</p></td><td class="why" style="width:26%">${some(claims, 'No claim yet')}</td><td class="why" style="width:19%">${some(choices, 'None')}</td><td class="why" style="width:19%">${some(promises.filter(promise => live(view, promise)), 'None')}</td><td class="why">${told ? html`<p>${plural(told, 'thing')} they told us</p>` : html`<p class="soft">They told us nothing yet</p>`}${notes.length ? html`<p>${plural(notes.length, 'note')} read or counted</p>` : ''}${closed ? html`<p class="red">${closed} closed</p>` : ''}</td></tr>` })}</tbody></table>` : html`<p style="margin-top:.8rem">None yet.</p>`}
    ${loose.length ? html`<section class="part">${label('No group named')}<ul>${loose.map(entry => html`<li class="near"><p>${link(entry)}</p><p class="why">${entry.kind === 'choice' ? 'for' : 'to'} ${lower(entry.head.for)}</p></li>`)}</ul></section>` : ''}</div>`}
}

function groupPage(view, entry) {
  const {project, account} = view, {on} = project, {claims, choices, promises, notes, told, closed} = account.around(entry.address), elsewhere = project.all('note').filter(note => note.private && !note.head.taken && !note.words).length
  const owed = promises.filter(promise => live(view, promise)), ended = promises.filter(promise => !live(view, promise)), row = (other, why) => html`<div class="near"><h3 class="title">${view.open(other)}</h3><p class="why">${why}</p></div>`
  return {title: entry.title, body: close => spread(html`${close}${heading(view, entry)}<div class="prose">${entryProse(entry, project)}</div>
    <section class="part">${label('Understanding')}${claims.length ? claims.map(claim => row(claim, first(claim.text, 190))) : html`<p class="soft" style="margin-top:.5rem">No claim yet.</p>`}</section>
    <section class="part">${label('Choices')}${choices.length ? choices.map(choice => row(choice, upper(stateInWords(choice, account, on)) + '.')) : html`<p class="soft" style="margin-top:.5rem">None yet.</p>`}</section>`,
    [html`<section>${label('Promises to them')}${owed.length ? html`<ul>${owed.map(promise => html`<li class="near">${view.open(promise)}<p class="why">${stateInWords(promise, account, on)}</p></li>`)}</ul>` : html`<p class="soft">None.</p>`}</section>`, ...beside(view, 'Promises that ended', ended.map(promise => ({entry: promise, note: stateInWords(promise, account, on)}))),
      html`<section>${label('Notes')}${notes.length ? html`<ul>${notes.map(note => html`<li class="near">${view.open(note)}</li>`)}</ul>` : ''}<p class="why">${show.heardFrom(told, notes.length)}</p>${closed ? html`<p class="why red">${show.alsoClosed(closed)}</p>` : ''}${elsewhere ? html`<p class="why soft">The words of ${plural(elsewhere, 'note')} are on another machine and are not counted.</p>` : ''}</section>`])}
}

// Promises

export function promises(view) {
  const {project, account} = view, {on} = project, all = project.all('promise'), groups = [['owed', 'Owed'], ['standing', 'Standing'], ['kept', 'Kept'], ['released', 'Released']]
  const under = address => { const {told, others} = show.coveredBy(project, address); return [...others.map(entry => html`<p>${link(entry)}</p>`), told ? html`<p>${plural(told, 'thing')} someone told us</p>` : ''] }
  return {title: 'Promises', main: html`<div class="sheet"><header><h1>People</h1></header>${peopleTabs(view, 'promises')}
    ${all.length ? html`<table class="stack">${groups.map(([state, name]) => { const some = all.filter(entry => account.stateOf(entry) === state).sort((a, b) => (a.head.due ?? '9').localeCompare(b.head.due ?? '9')); return some.length ? html`<thead><tr><th style="padding-top:1rem">${name}</th><th>To</th><th>Covers</th><td></td></tr></thead><tbody>${some.map(entry => html`<tr><td style="width:44%"><p class="title">${link(entry, 'bare')}</p>${state === 'owed' ? html`<p class="why ${entry.head.due < on ? 'red' : ''}">${entry.head.due ? `by ${near(entry.head.due, on)}` : 'no day given'}</p>` : entry.head[state] && state !== 'standing' ? html`<p class="why">${near(entry.head[state], on)}</p>` : ''}</td><td class="why" style="width:22%">${entry.head.for}</td><td class="why">${under(entry.address)}</td><td><span class="acts">${state === 'owed' ? press(view, 'keep', entry.address, 'Kept') : ''}</span></td></tr>`)}</tbody>` : '' })}</table>` : html`<p>None yet.</p>`}</div>`}
}

// The library

export function library(view, query) {
  const {library} = view.project, viewID = query.get('view') ?? '', named = library.views.find(item => item.id === viewID)
  if (!library.items.size) return {title: 'Library', main: html`<div class="sheet"><h1>Library</h1><p style="margin-top:.6rem">None yet.</p></div>`}
  const filters = Object.fromEntries([...query].filter(([key, value]) => key.startsWith('is.') && value).map(([key, value]) => [key.slice(3), value])), sort = query.get('sort') || undefined
  const table = rowsOf(library, {view: viewID, filters, sort, ...(sort ? {descending: query.has('down')} : {})}), base = rowsOf(library, {view: viewID}).rows
  const choices = columnsFor(library, base).filter(column => !['Title', 'Pages'].includes(column) && !(column in (named?.filters ?? {}))).map(column => ({column, values: [...new Set(base.flatMap(item => cell(item, column) ?? []))]})).filter(({values}) => values.length > 1 && values.length <= 40 && typeof values[0] !== 'number')
  const most = column => Math.max(1, ...[...library.items.values()].map(item => item.properties[column]).filter(value => typeof value === 'number'))
  const ordered = column => { const next = new URLSearchParams([...query].filter(([key]) => !['sort', 'down'].includes(key))); next.set('sort', column); if (table.sort === column && !table.descending) next.set('down', ''); return '/library?' + next }
  const groups = table.group ? [...Map.groupBy(table.rows, item => [].concat(cell(item, table.group) ?? 'Not recorded')[0])].sort(([a], [b]) => String(a).localeCompare(String(b))) : [[null, table.rows]], shown = table.columns.filter(column => column !== table.group)
  return {title: 'Library', main: html`<div class="sheet"><header class="head"><h1>Library</h1><p class="say soft">${table.rows.length === library.items.size ? plural(table.rows.length, 'report') : `${table.rows.length} of ${library.items.size} reports`}</p></header>
    ${library.views.length ? html`<ul class="tabs"><li><a href="/library" ${named ? '' : html`aria-current="page"`}>Everything</a></li>${library.views.map(item => html`<li><a href="/library?view=${item.id}" ${item.id === viewID ? html`aria-current="page"` : ''}>${item.title}</a></li>`)}</ul>` : ''}
    ${choices.length ? html`<form class="filters" method="get" action="/library" data-quick>${viewID ? html`<input type="hidden" name="view" value="${viewID}">` : ''}${choices.map(({column, values}) => html`<label>${column} <select name="is.${column}"><option value="">any</option>${values.sort((a, b) => String(a).localeCompare(String(b))).map(value => html`<option ${filters[column] === String(value) ? 'selected' : ''}>${value}</option>`)}</select></label>`)}<button>Show</button></form>` : ''}
    <div class="across" tabindex="0" role="region" aria-label="Reports"><table class="reports"><thead><tr>${shown.map(column => html`<th scope="col" ${table.sort === column ? html`aria-sort="${table.descending ? 'descending' : 'ascending'}"` : ''}><a class="bare" href="${ordered(column)}">${column}${table.sort === column ? (table.descending ? ' ↓' : ' ↑') : ''}</a></th>`)}</tr></thead>
    <tbody>${groups.map(([name, items]) => html`${name === null ? '' : html`<tr><th colspan="${shown.length}" scope="colgroup">${name} ${items.length}</th></tr>`}${items.map(item => html`<tr>${shown.map(column => { const value = cell(item, column); return column === 'Title' ? html`<td><a class="bare" href="/library/${item.id}">${value}</a></td>` : html`<td class="${typeof value === 'number' ? 'num' : String(value ?? '').length < 34 ? 'short' : ''}">${Array.isArray(value) ? value.join(', ') : typeof value === 'number' && column !== 'Pages' ? html`<span class="bar" style="--part:${Math.round(value / (Number(/\/(\d+)$/.exec(column)?.[1]) || most(column)) * 100)}%">${value}</span>` : value ?? html`<span class="soft" title="Not recorded">–</span>`}</td>` })}</tr>`)}`)}</tbody></table></div></div>`}
}

// One entry, with anything opened from its margin laid beneath it

const partOf = {note: 'notes', claim: 'understanding', choice: 'choices', promise: 'promises', group: 'people', channel: 'channels', report: 'library', page: 'library'}

export function entry(view, subject, query) {
  const chain = (query.get('open') ?? '').split(',').filter(at => view.project.get(at)).slice(0, 6)
  const sheets = [subject, ...chain.map(view.project.get)].map((entry, depth) => {
    const base = chain.slice(0, depth), opened = chain[depth]
    const open = target => target.address === subject.address || base.includes(target.address) ? link(target) : html`<a class="opens" href="/${subject.address}?open=${[...base, ...(opened === target.address ? [] : [target.address])].join(',')}${opened === target.address ? '' : `#s${depth + 1}`}" ${opened === target.address ? html`aria-expanded="true"` : ''} data-stay>${called(view, target)}</a>`
    const page = one({...view, open, inset: depth > 0}, entry, query)
    return depth ? html`<section class="inset" id="s${depth}" aria-label="${nameOf(entry)}">${page.body(html`<a class="button close bare" href="/${subject.address}${base.length > 1 ? `?open=${base.slice(0, -1).join(',')}` : ''}" data-stay>Close</a>`)}</section>` : page
  })
  return {title: sheets[0].title, main: html`${sheets[0].body('')}${sheets.slice(1)}`}
}

const one = (view, subject) => ({note: notePage, claim: claimPage, choice: choicePage, promise: promisePage, group: groupPage, report: reportPage, page: reportPage})[subject.kind](view, subject)
const spread = (article, aside) => aside.length ? html`<div class="spread"><article>${article}</article><aside>${aside}</aside></div>` : html`<article class="alone">${article}</article>`
const heading = (view, entry, ...more) => html`<p class="head say"><a href="/${partOf[entry.kind]}">${places[partOf[entry.kind]]}</a>${more.filter(Boolean).map(text => html`<span>${text}</span>`)}<span class="acts"><code>${entry.address}</code>${handOver(`Field: read ${entry.address} (“${nameOf(entry)}”).`, 'Copy')}</span></p>
  <h1 id="title-${entry.address.replaceAll('/', '-')}" tabindex="-1">${view.inset ? link(entry) : nameOf(entry)}</h1>`
const section = (title, body) => html`<section>${label(title)}${body}</section>`
const lines = items => html`<ul>${items}</ul>`

function bound(view, entry) {
  const {promises, closed} = view.account.binding(entry.address), live = promises.filter(({to}) => ['owed', 'standing'].includes(view.account.stateOf(view.project.get(to) ?? {})))
  return [...(closed.length ? [html`<section><div class="alert" style="margin:0"><p>${closed[0] === entry.address ? 'Nothing has been promised about this.' : html`It is based on ${link(view.project.get(closed[0]))}, and nothing has been promised about that.`}</p></div></section>`] : []),
    ...(live.length ? [html`<section class="bound"><h2 class="label" style="border:0">${live.length === 1 ? 'A promise binds this' : 'Promises bind this'}</h2><ul>${live.map(({to}) => html`<li>${view.open(view.project.get(to))}</li>`)}</ul></section>`] : [])]
}

// Everything an entry is based on, and one step further down.
function support(view, entry) {
  const {account, project} = view, grounds = account.grounds(entry.address), signs = {for: '+', against: '−', limits: '·'}
  if (!grounds.length) return []
  const name = (ground, n) => ground.entry ? view.open(ground.entry) : /^https?:/.test(ground.uri ?? '') ? html`<a href="${ground.uri}" rel="noopener noreferrer" target="_blank">${ground.title ?? ground.uri} ↗</a>` : ground.uri ? html`<a href="/source/${n}/${entry.address}">${ground.title ?? ground.uri}</a>` : ground.title
  return [section('Based on', lines(grounds.map((ground, n) => { const under = ground.entry ? account.grounds(ground.entry.address).slice(0, 5) : [], owner = ground.entry?.owner ? project.get(ground.entry.owner) : undefined
    return html`<li class="near"><div class="${entry.kind === 'choice' ? 'top' : ''}">${entry.kind === 'choice' ? html`<span class="sign" title="${{for: 'Counts for it', against: 'Counts against it', limits: 'Limits it'}[ground.way ?? 'for']}">${signs[ground.way ?? 'for']}</span>` : ''}<div>${name(ground, n)}${owner && owner.pages.length > 1 ? html`<p class="why soft">${ground.entry.title}</p>` : ''}
      ${entry.kind === 'claim' && ground.entry && !account.isClosed(ground.entry) && !ground.entry.head?.taken ? html`<p class="why">${first(ground.entry.words ? readNote(ground.entry.words).words : ground.entry.private ? '' : bare(ground.entry.text), 135)}</p>` : ''}${ground.why ? html`<p class="why">${ground.way === 'against' ? 'Against. ' : ground.way === 'limits' ? 'A limit. ' : ''}${ground.why}</p>` : ''}${ground.moved ? html`<p class="why ${account.stateOf(entry) === 'settled' ? 'soft' : 'red'}">It ${movedWords(ground, project.on)}.</p>` : ''}
      ${under.length ? html`<ul class="deeper">${under.map(low => html`<li>${low.entry ? html`<a class="bare" href="/${low.entry.address}">${called(view, low.entry)}</a>` : low.title ?? low.uri}</li>`)}</ul>` : ''}</div></div></li>` })))]
}

const concerns = (view, entry) => beside(view, 'People', view.account.groupsOf(entry.address).map(group => ({entry: group})))
const beside = (view, title, items) => items.length ? [section(title, lines(items.map(({entry, why, note}) => html`<li class="near">${view.open(entry)}${why ? html`<p class="why">${why}</p>` : ''}${note ? html`<p class="why soft">${note}</p>` : ''}</li>`)))] : []

function arrivals(view, entry) {
  const waits = view.account.offersTo(entry.address).filter(offer => offer.waits)
  if (!waits.length) return ''
  return html`<section class="part">${label(waits.length === 1 ? 'New' : `New · ${waits.length}`)}${waits.map(offer => { const from = view.project.get(offer.from), shut = view.account.isClosed(from)
    return html`<div class="need" style="grid-template-columns:minmax(0,1fr) auto"><div><h3>${view.open(from)}</h3><p>${shut ? '' : from.kind === 'note' ? first(readNote(from.words ?? from).words, 320) : first(view.account.choice(from.address).looks.at(-1).text, 320)}</p><p class="why">${offerFrom(view, from)}${offer.day ? html`, <span class="day">${near(offer.day, view.project.on)}</span>` : ''}${offer.why ? html`. ${offer.why}` : ''}</p></div>
      <span class="acts">${press(view, 'aside', `${from.address}/for/${entry.address}`, 'Changes nothing')}${handOver(`Field: read ${from.address} beside “${nameOf(entry)}” (${entry.address}). Tell me what it changes. Then use it there or set it aside.`)}</span></div>` })}</section>`
}

function notePage(view, entry) {
  const {project, account} = view, {on} = project, facts = factsOf(entry), shut = account.isClosed(entry), {words, remark} = readNote(entry.words ?? entry), used = uses(view, entry)
  const waits = (entry.head.bears ?? []).filter(link => project.get(link.to) && !used.some(use => use.from === link.to)).map(link => ({entry: project.get(link.to), why: link.why, note: link.aside ? `Set aside on ${dayInWords(link.aside.on, on)}${link.aside.by ? `, by ${lower(actor(link.aside))}` : ''}. ${link.aside.why}` : 'Not read together yet.'}))
  const rows = [['From', facts.from], ['Channel', facts.channel && route(view, facts.channel)], ['Received', time(facts.on, on)], ['Happened', time(facts.happened, on)], ['Already shown', facts.shown], ['Corrected', time(facts.corrected, on)], ['Address', facts.source && (/^https?:/.test(facts.source) ? html`<a href="${facts.source}" rel="noopener noreferrer" target="_blank">${facts.source.replace(/^https?:\/\//, '')} ↗</a>` : facts.source)]].filter(([, value]) => value)
  return {title: entry.private ? `Note ${entry.id}` : nameOf(entry), body: close => spread(html`${close}${heading(view, entry, upper(stateInWords(entry, account, on)))}
    ${entry.head.taken ? html`<p class="prose">${entry.text}</p>` : entry.private && !entry.words ? html`<p class="prose">The words are kept on another machine.</p>` : shut ? html`<details class="prose"><summary>Show the words, to record our promise</summary><p class="why" style="margin-top:.7rem">${entry.words.head.from}, on ${time(entry.words.head.on, on)}</p><div class="words">${entryProse(entry, project, words, {shift: 1})}</div></details>` : html`<div class="prose words">${entryProse(entry, project, words, {shift: 1})}</div>`}
    ${remark && !shut ? html`<div class="limits"><span class="label">Our remark</span><div class="why">${entryProse(entry, project, remark, {shift: 1})}</div></div>` : ''}
    ${entry.private && !entry.head.taken ? html`<p class="say soft" style="margin-top:1.4rem">Kept on this machine as number ${entry.id}.</p>` : ''}`,
    [...(rows.length ? [section('Source', html`<table>${rows.map(([name, value]) => html`<tr><td class="why soft" style="white-space:nowrap">${name}</td><td>${value}</td></tr>`)}</table>`)] : []), ...bound(view, entry), ...(shut || entry.private ? [] : concerns(view, entry)), ...beside(view, 'Used by', used), ...beside(view, 'May affect', waits)])}
}

function claimPage(view, entry) {
  const {project, account} = view, tree = project.trees.find(tree => tree.id === entry.tree), moved = account.lostSupport(entry), above = entry.parents.map(project.get), below = entry.children.map(project.get)
  const siblings = above.length && !entry.facet ? above.at(-1).children.filter(at => at !== entry.address).map(project.get) : [], used = uses(view, entry), across = [...entry.facets, ...entry.targets ?? []].map(project.get)
  const seen = new Set([entry.address, ...entry.parents, ...entry.children, ...siblings.map(other => other.address), ...used.map(use => use.from), ...account.grounds(entry.address).map(ground => ground.to)])
  const mentions = account.mentions(entry.address).map(project.get).filter(other => other && !seen.has(other.address)).slice(0, 10)
  return {title: entry.title, body: close => spread(html`${close}${heading(view, entry, html`<a href="/part/${tree.id}">${tree.title}</a>`)}
    ${above.length ? html`<p class="why" style="margin-top:.35rem">${entry.facet ? 'Related to ' : 'Helps to explain '}${link(above.at(-1))}</p>` : ''}${arrivals(view, entry)}
    ${moved.length ? html`<div class="alert"><p>${moved.map(ground => html`${ground.moved === 'taken' ? movedName(ground) : ground.entry ? link(ground.entry) : ground.title ?? ground.uri} ${movedWords(ground, project.on)}. `)}The claim has not been read again since.</p></div>` : ''}
    <div class="prose">${entryProse(entry, project)}</div>${entry.limits ? html`<div class="limits"><span class="label">Not known</span><p>${entry.limits}</p></div>` : ''}
    ${below.length ? html`<section class="part">${label('Explained by')}${below.map(other => html`<div class="near"><h3 class="title">${view.open(other)}</h3><p class="why">${first(other.text, 190)}</p></div>`)}</section>` : ''}`,
    [...support(view, entry), ...bound(view, entry), ...concerns(view, entry), ...beside(view, 'Used by', used), ...beside(view, entry.facet ? 'Draws on' : 'Related claims', across.map(entry => ({entry}))), ...beside(view, 'Nearby claims', siblings.map(entry => ({entry}))), ...beside(view, 'Mentioned by', mentions.map(entry => ({entry})))])}
}

function choicePage(view, entry) {
  const {project, account} = view, {on} = project, {head} = entry, read = account.choice(entry.address), open = !head.chosen, moved = account.lostSupport(entry), serving = account.serving(entry.address), followed = project.all('choice').filter(other => other.head.follows === entry.address)
  const render = text => entryProse(entry, project, text, {shift: 1}), looks = (head.looks ?? []).map((look, n) => ({...look, text: read.looks[n]?.text ?? ''}))
  const events = [[head.chosen, 'chosen'], [head.started, 'began'], [head.ended, 'ended'], ...looks.map(look => [look.on, 'looked again']), [head.settled, 'settled'], [open ? head.due : head.settled ? undefined : head.look, open ? 'to be decided' : 'look again', true]].filter(([day]) => day)
  const past = [...Map.groupBy(events.filter(([, , ahead]) => !ahead), ([day]) => day)].map(([day, all]) => [day, all.map(([, word]) => word).join(', ')]).sort(([a], [b]) => a.localeCompare(b)), taken = [...past, ...events.filter(([, , ahead]) => ahead)]
  return {title: entry.title, body: close => spread(html`${close}${heading(view, entry)}<p class="why" style="margin-top:.3rem">For ${lower(head.for)}.${open ? html` ${upper(head.decides)} decides${head.due ? html`, by <span class="${head.due < on ? 'red' : ''}">${time(head.due, on)}</span>${near(head.due, on) === 'today' ? ', which is today' : ''}` : ''}.` : ''}</p>
    ${taken.length > 1 ? html`<ol class="span-line" aria-label="Dates" tabindex="0">${taken.map(([day, word, ahead], n) => html`<li class="${ahead ? 'ahead' : ''}">${taken[n + 1] ? html`<i><span>${span(day, taken[n + 1][0])}</span></i>` : ''}<b class="${ahead && day < on ? 'red' : ''}">${dated(day, on)}</b>${word}</li>`)}</ol>` : taken.length && !open ? html`<p class="why" style="margin-top:.5rem">${upper(taken[0][1])} on ${time(taken[0][0], on)}.</p>` : ''}
    ${open ? '' : html`<p class="why" style="margin-top:.5rem">${head.said ? html`A person decided this and said, “${head.said.replace(/[.]$/, '')}.”` : head.by ? `${actor(head)} decided this.` : 'It does not say who decided this.'} The role that decides is ${lower(head.decides)}.</p>`}
    ${head.channels?.length ? html`<p class="why" style="margin-top:.2rem">${open ? 'Would go out' : 'Goes out'} through ${commas(head.channels.map(name => route(view, name)))}.</p>` : ''}
    ${arrivals(view, entry)}
    ${moved.length && account.stateOf(entry) !== 'settled' ? html`<div class="alert"><p>${moved.map(ground => html`${ground.moved === 'taken' ? movedName(ground) : ground.entry ? link(ground.entry) : ground.title} ${movedWords(ground, on)}. `)}</p><p class="acts" style="margin-top:.4rem">${open && moved.some(ground => ['taken', 'gone'].includes(ground.moved)) ? handOver(`Field: “${nameOf(entry)}” (${entry.address}) is based on something that is gone: ${list(moved.filter(ground => ['taken', 'gone'].includes(ground.moved)).map(ground => ground.to))}. Leave it out with drop, and tell me what that changes.`) : press(view, 'reread', entry.address, 'I have read it')}</p></div>` : ''}${head.read ? html`<p class="why" style="margin-top:.5rem">${did(head.read, 'read it', 'It was read')} against what it is based on, on ${time(head.read.on, on)}, and left it as it was.</p>` : ''}
    ${read.about ? html`<div class="prose">${render(read.about)}</div>` : ''}
    ${read.options.length ? html`<section class="part">${label('Options')}<div class="options">${read.before ? html`<div class="prose">${render(read.before)}</div>` : ''}${read.options.map(option => html`<div class="${option.title === head.took ? 'took' : ''}"><h3>${option.title}${option.title === head.took ? html` <span class="say">taken</span>` : ''}</h3><div class="prose">${render(option.text)}</div></div>`)}</div></section>` : ''}
    ${read.more.map(({heading, text}) => html`<section class="part">${label(heading)}<div class="prose">${render(text)}</div></section>`)}
    <section class="part"><div class="then"><div>${label(open ? 'Expected' : `Expected, ${dated(head.chosen, on)}`)}${head.struck ? html`<p class="why">A passage of this choice was taken out on ${list(head.struck.map(day => dayInWords(day, on)))}, because the words it retold were taken back or corrected. A mark stands in its place.</p>` : ''}<div class="prose">${read.expect ? render(read.expect) : html`<p class="soft">Nobody has written it yet.</p>`}</div>${read.wrong ? html`<h3 class="label" style="margin-top:1rem">Wrong if</h3><div class="prose" style="margin-top:.2rem">${render(read.wrong)}</div>` : ''}</div>
      <div>${label(open ? 'Smaller choices' : 'Result')}${open ? serving.length ? serving.map(other => html`<div class="near">${view.open(other)}<p class="why">${stateInWords(other, account, on)}</p></div>`) : html`<p class="soft" style="margin-top:.5rem">None yet.</p>` : looks.length ? looks.map(look => html`<div class="look"><p class="finding" style="margin-top:.5rem">${look.found.map(find => findings[find]).join('. ')}. <span class="say soft">${dated(look.on, on)}</span></p>${look.said ? html`<p class="why">A person said, “${look.said}”</p>` : look.by ? html`<p class="why">${actor(look)} looked at the result.</p>` : ''}<div class="prose">${render(look.text)}</div></div>`) : html`<p class="soft" style="margin-top:.5rem">None yet.</p>`}${head.chosen && !head.settled && head.look <= on ? html`<p class="acts" style="margin-top:.8rem">${press(view, 'held', entry.address, 'As expected')}</p>` : ''}</div></div></section>`,
    [...support(view, entry), ...bound(view, entry), ...concerns(view, entry), ...beside(view, 'Part of', (head.serves ?? []).filter(link => project.get(link.to)).map(link => ({entry: project.get(link.to), note: link.aside ? `Set aside on ${dayInWords(link.aside.on, on)}${link.aside.by ? `, by ${lower(actor(link.aside))}` : ''}. ${link.aside.why}` : ''}))), ...(open ? [] : beside(view, 'Smaller choices', serving.map(other => ({entry: other, why: stateInWords(other, account, on)})))),
      ...beside(view, 'Replaces', head.follows && project.get(head.follows) ? [{entry: project.get(head.follows)}] : []), ...beside(view, 'Replaced by', followed.map(entry => ({entry}))), ...beside(view, 'Used by', uses(view, entry))])}
}

function promisePage(view, entry) {
  const {project, account} = view, {on} = project, {head} = entry, state = account.stateOf(entry), {told, others} = show.coveredBy(project, entry.address)
  return {title: entry.title, body: close => spread(html`${close}${heading(view, entry, upper(stateInWords(entry, account, on)))}<p class="why" style="margin-top:.4rem">To ${lower(head.for)}. ${head.said || head.by ? `${actor({by: head.by ?? 'person'})} made it` : 'Made'} on ${time(head.on, on)}${head.channels?.length ? html`, through ${commas(head.channels.map(name => route(view, name)))}` : ''}.${head.holder ? ` ${upper(head.holder)} deals with them.` : ''}</p>${head.said ? html`<p class="why">“${head.said}”</p>` : ''}${(head.changes ?? []).map(change => html`<p class="why">${change.by === 'agent' ? 'An agent' : 'A person'} changed it on ${time(change.on, on)}.${change.said ? ` “${change.said}”` : ''}</p>`)}${head.struck ? html`<p class="why">A passage was taken out on ${list(head.struck.map(day => dayInWords(day, on)))}, because the words it retold were taken back or corrected.</p>` : ''}${head.endedBy ? html`<p class="why">${actor({by: head.endedBy})} recorded that it ended.</p>` : ''}
    ${entry.text ? html`<div class="prose">${entryProse(entry, project)}</div>` : ''}${state === 'owed' ? html`<p class="acts" style="margin-top:1.1rem">${press(view, 'keep', entry.address, 'Kept')}</p>` : ''}`, [...concerns(view, entry), ...(told || others.length ? [section('Covers', lines([...others.map(other => html`<li class="near">${view.open(other)}</li>`), told ? html`<li class="near why">${plural(told, 'thing')} someone told us</li>` : '']))] : []), ...beside(view, 'Used by', uses(view, entry))])}
}

// The pages of a report. Those that belong under another are shown once
// the reader is there.
function pageTabs(entry, page) {
  const of = id => entry.pages.find(other => other.id === id), top = page.within ? of(page.within) : of(page.id), row = (pages, more = '') => html`<ul class="tabs ${more}">${pages.map(other => html`<li><a href="/${entry.address}/${other.id}" ${other.id === page.id || other.id === top.id && page.within ? html`aria-current="${other.id === page.id ? 'page' : 'true'}"` : ''}>${other.title}</a></li>`)}</ul>`
  const under = entry.pages.filter(other => other.parent === top.id)
  return html`<div style="margin-top:.6rem">${row(entry.pages.filter(other => !other.parent))}${under.length ? row(under, 'under') : ''}</div>`
}

function reportPage(view, subject) {
  const {project, account} = view, entry = subject.owner ? project.get(subject.owner) : subject, page = subject.owner ? subject : project.get(`${entry.address}/${entry.pages[0]?.id}`) ?? {address: entry.address, path: '', title: entry.title, text: ''}
  const text = bare(page.text), own = /^\s*# +(.+)/m.exec(page.text.replace(/^\s*---\r?\n[^]*?\r?\n---\r?\n/, ''))?.[1] ?? page.title, used = uses(view, entry), related = entry.links.map(link => ({...link, entry: project.get(link.to)})).filter(link => link.entry)
  const mentions = account.mentions(page.address).map(project.get).filter(other => other && other.owner !== entry.address && other !== entry), facts = Object.entries(entry.properties)
  return {title: entry.title, body: close => spread(html`${close}${heading(view, entry, entry.type)}${entry.pages.length > 1 ? pageTabs(entry, page) : ''}
    ${own !== entry.title && own !== page.title ? html`<h2 style="font-size:1.12rem;margin-top:1rem">${own}</h2>` : ''}<div class="prose">${entryProse(page, project, text, {shift: 0})}</div>`,
    [...(facts.length || entry.tags.length ? [section('Details', html`<table>${facts.map(([name, value]) => html`<tr><td class="why soft">${name}</td><td class="${typeof value === 'number' ? 'num' : ''}">${value}</td></tr>`)}${entry.tags.length ? html`<tr><td class="why soft">Tags</td><td>${entry.tags.join(', ')}</td></tr>` : ''}</table>`)] : []),
      ...beside(view, 'Used by', used), ...beside(view, 'Related', related), ...beside(view, 'Mentioned by', mentions.slice(0, 10).map(entry => ({entry})))])}
}

// Channels. A channel without a page of this project still has the general
// guide, and nothing goes out there.

const lostRecord = (view, name) => view.project.faults.some(({at}) => at === `sent/${name}.json`)
export function channels(view, query, {all}) {
  const {project, account} = view, rows = all.map(name => { const {notes, closed, choices, promises} = account.through(name), sent = sentBy(project, name); return {name, entry: project.get(`channels/${name}`), notes, closed, choices, promises, sent} }), used = rows.filter(({entry, notes, closed, choices, promises, sent}) => entry || notes.length || closed || choices.length || promises.length || sent.length), rest = rows.filter(row => !used.includes(row))
  return {title: 'Channels', main: html`<div class="sheet"><header><h1>Channels</h1></header>
    ${used.length ? html`<table class="stack part" style="margin-top:.6rem"><thead><tr><th>Channel</th><th>Came in</th><th>Went out in seven days</th><th>Promise</th></tr></thead><tbody>${used.map(({name, entry, notes, closed, sent}) => html`<tr><td style="width:40%"><p class="title">${html`<a class="bare" href="/channels/${name}">${routeName(view, name)}</a>`}</p><p class="why">${entry ? first(entry.text, 170) : html`<span class="soft">This project has no page of its own for it, so nothing goes out.</span>`}</p></td>
      <td class="why" style="width:14%">${notes.length ? html`<a href="/notes?through=${name}">${plural(notes.length, 'note')}</a>` : closed ? '' : html`<span class="soft">Nothing yet</span>`}${closed ? html`<p class="red">${closed} closed</p>` : ''}</td><td class="why" style="width:20%">${sent.length ? sent.map(row => html`<p>${row.did} <span class="num">${row.week}</span></p>`) : lostRecord(view, name) ? html`<p class="red">The record cannot be read</p>` : html`<p class="soft">Nothing yet</p>`}</td><td class="why">${entry?.head.under?.length ? entry.head.under.map(project.get).filter(promise => promise && live(view, promise)).map(promise => html`<p>${link(promise)}</p>`) : html`<p class="soft">None</p>`}</td></tr>`)}</tbody></table>` : html`<p>None is in use yet.</p>`}
    ${rest.length ? html`<section class="part">${label('Not in use')}<p class="why" style="margin-top:.5rem">${commas(rest.map(({name}) => html`<a href="/channels/${name}">${routeName(view, name)}</a>`))}</p></section>` : ''}</div>`}
}

export function channelSheet(view, {name, title, text, under, entry, guide}) {
  const {project, account} = view, {on} = project, {notes, closed, choices, promises} = account.through(name), sent = sentBy(project, name), covers = under.map(project.get).filter(promise => promise && live(view, promise))
  const open = target => link(target), own = {...view, open}
  return {title, main: spread(html`${entry ? heading(own, entry) : html`<p class="head say"><a href="/channels">Channels</a></p><h1>${title}</h1>`}
    ${entry ? html`<p class="why" style="margin-top:.4rem">Approved on ${time(entry.head.on, on)}. “${entry.head.said}”</p>${text ? html`<div class="prose">${entryProse(entry, project, text, {shift: 0})}</div>` : ''}` : html`<p style="margin-top:.8rem">This project has no page of its own for this channel. Things may come in, and nothing goes out.</p>`}
    ${guide ? html`<section class="part">${label('General guide')}<div class="prose">${markdown(guide.text, {shift: 1})}</div></section>` : ''}`, [
    section('Went out', sent.length ? html`<table class="went"><thead><tr><th>Act</th><th>Today</th><th>7 days</th><th>All</th></tr></thead><tbody>${sent.map(row => html`<tr><td>${row.did}</td><td class="num">${row.today}</td><td class="num">${row.week}</td><td class="num">${row.all}</td></tr>`)}</tbody></table>` : html`<p class="${lostRecord(view, name) ? 'red' : 'soft'}">${lostRecord(view, name) ? 'The record of this channel cannot be read, so the numbers are not known.' : 'Nothing yet.'}</p>`),
    section('Came in', html`<p>${notes.length ? html`<a href="/notes?through=${name}">${plural(notes.length, 'note')}</a>` : closed ? '' : html`<span class="soft">Nothing yet.</span>`}</p>${closed ? html`<p class="why red">${show.alsoClosed(closed)}</p>` : ''}`),
    ...(covers.length ? [html`<section class="bound"><h2 class="label" style="border:0">Told under</h2><ul>${covers.map(promise => html`<li>${link(promise)}</li>`)}</ul></section>`] : []),
    ...beside(own, 'Choices that go out here', choices.map(entry => ({entry, why: stateInWords(entry, account, on)}))), ...beside(own, 'Promises made here', promises.map(entry => ({entry, why: stateInWords(entry, account, on)})))])}
}

// Looking for words

export function answers(view, words) {
  const {project, account} = view, asked = words.trim(), found = asked ? ask(project, account, asked, {limit: 8}) : {groups: [], searched: project.entries.size, unmatched: [], terms: []}
  return {title: asked || 'Find', main: html`<div class="sheet"><header><h1>${asked ? `“${asked}”` : 'Find'}</h1></header>
    ${found.groups.map(group => html`<section class="part">${label(places[group.place], group.total > group.hits.length ? ` ${group.hits.length} of ${group.total}` : '')}<table class="stack"><tbody>${group.hits.map(hit => { const entry = project.get(hit.address); return html`<tr><td style="width:32%"><a class="bare" href="/${hit.address}" style="font-weight:600">${hit.report ?? hit.title}</a>${hit.report && hit.report !== hit.title ? html`<p class="why">${hit.title}</p>` : ''}<p class="why soft">${entry.kind === 'page' ? '' : stateInWords(entry, account, project.on)}</p></td><td>${hit.closed ? html`<span class="red">Closed. Nothing has been promised about it yet.</span>` : hit.extract ? marked(hit.extract, found.terms, stem) : ''}
      ${hit.promises.map(project.get).filter(promise => promise && ['owed', 'standing'].includes(account.stateOf(promise))).map(promise => html`<p class="why">bound by ${link(promise)}</p>`)}</td></tr>` })}</tbody></table></section>`)}
    ${asked && !found.groups.length ? html`<p>Nothing here holds these words.</p>` : ''}<p class="say soft" style="margin-top:1.3rem">${plural(found.searched, 'entry', 'entries')} searched.${found.unmatched.length && found.groups.length ? ` None has ${list(found.unmatched.map(term => `“${term}”`))}.` : ''}</p></div>`}
}

// The one place where the pages explain themselves.
const helpText = [
  ['The parts', [
    ['Activity', 'Things that reached us and things that were done, the latest first. It shows each entry that was written, changed, decided, looked at or removed, and everything that went out. It leaves out smaller changes, such as a link between two entries or a new day for the next look. An entry that was written and changed on one day has one line, and of several corrections or readings of one entry it shows the latest. The names on top choose a kind of entry. The menus below them choose a group of people, a channel, or things done by a person or by an agent. Many entries of one kind on one day are one line that opens.'],
    ['Notes', 'Things people told us, things that were published and things we counted, in their first words. They are on Activity, under the name Notes, with a link to all of them in one list. A person who told us something can correct it or take it back.'],
    ['Understanding', 'Every claim we hold today. Each stands under the claim it helps to explain.'],
    ['Library', 'Our longer reports. The claims are based on them.'],
    ['Choices', 'Our open and made decisions. Each says what we expected before the result was known.'],
    ['People', 'The groups of people we deal with. Each has our claims about it, our choices for it and our promises to it. All promises is the full list, by state. A promise ends when we keep it or they release us.'],
    ['Channels', 'The routes by which things reach us and by which we reach people. Each page says what comes in, which tools an agent may use there and how much. It also shows what went out lately.']
  ]],
  ['Moving around', [
    ['A name with ▸', 'opens here, under what you are reading. ▾ marks it open, and Close or Back puts it away.'],
    ['An underlined name', 'goes to its page.'],
    ['Find', 'looks for an entry while you type. Enter searches everything by its words. / goes to it.'],
    ['Copy for agent', 'puts a line on the clipboard to give to your agent, which does all the writing.'],
    ['Kept, As expected, I have read it, Changes nothing', 'each record one fact with today’s date, and that a person did it. The message after a press offers Undo until something else changes. Kept is on the page of a promise and in the list of all promises. The others are on the page of a choice or a claim. Undo removes it again.']
  ]],
  ['The marks', [
    ['3', 'beside a claim is the number of its sources.'],
    ['◆', 'marks a claim that a choice is based on.'],
    ['+  −  ·', 'stand beside each thing a choice is based on. It counts for the choice, counts against it or limits it.'],
    ['▮  ▬  ●  ○', 'stand on the line of a choice. They mean chosen, in use, looked at again, and the next day to look or decide. The dashed line is today.'],
    ['Red', 'marks something that changed, is new or is late.'],
    ['Closed', 'means that nobody has written down our promise about a note. Its words are not shown, and nothing may use it.'],
    ['↗', 'marks a link that leaves this project.']
  ]],
  ['Limits', [
    ['Contents', 'Field knows only the things somebody wrote into it. An empty page does not mean that all is well.'],
    ['Web addresses', 'Field does not open the web pages that claims cite. It does not notice a change there.'],
    ['Search', 'Search finds exact words. The same thing can be written in other words. Nobody can search for the person who told us something, and a promise shows only the number of notes under it.']
  ]]
]
export const help = () => ({title: 'Help', main: html`<div class="sheet help"><h1>Help</h1><div data-help>${helpText.map(([name, terms]) => html`<section>${label(name)}<dl>${terms.map(([term, words]) => html`<dt>${term}</dt><dd>${words}</dd>`)}</dl></section>`)}<p class="say"><a href="/guide">The guide</a></p></div></div>`})

export const gone = address => ({title: 'Not here', status: 404, main: html`<div class="sheet"><h1>There is nothing at this address</h1><p style="margin-top:.6rem"><code>${address}</code> is not in this project. It may have been renamed or removed.</p></div>`})
