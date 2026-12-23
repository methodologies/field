import {addDays} from './basics.mjs'
import {readChoice} from './entry.mjs'
import {factsOf, isClosed} from './project.mjs'

// What the links in a project add up to. Everything here is computed from
// the entries each time and nothing is stored.

// The text that a press on a page leaves. The entry says “person” beside it.
export const pressed = 'Recorded with the button on the page.'
const partOf = {note: 'notes', claim: 'understanding', report: 'library', choice: 'choices', promise: 'promises', group: 'people', channel: 'channels'}

const lost = new Set(['changed', 'missing', 'denied', 'invalid', 'incomplete'])
const soon = 14

export function accountOf(project) {
  const {get, all, on} = project
  const memo = new Map()
  const once = (name, make) => key => {
    const at = name + '\n' + key
    if (!memo.has(at)) memo.set(at, make(key))
    return memo.get(at)
  }

  // Why something an entry stood on no longer reads as it did.
  function movement(ground, target) {
    if (!target) return ground.gone || !project.view && ground.to?.startsWith('understanding/') ? undefined : 'gone'
    if (ground.edition === target.edition) return
    if (target.head?.taken) return 'taken'
    if (target.head?.corrected) return 'corrected'
    return target.kind === 'choice' ? 'looked' : 'changed'
  }

  // What an entry stands on. A later look renews a ground or adds one, and
  // the latest record of each counts.
  const grounds = once('grounds', address => {
    const entry = get(address)
    if (!entry) return []
    if (entry.kind === 'claim') return entry.sources.map(source => ({...source, to: source.to, entry: get(source.to),
      moved: get(source.to)?.head?.taken ? 'taken' : lost.has(source.status) ? source.status === 'changed' || get(source.to) ? 'changed' : 'gone' : undefined}))
    if (entry.kind !== 'choice') return []
    const latest = new Map()
    for (const {stands, day} of [{stands: entry.head.stands, day: entry.head.chosen}, ...[...entry.head.looks ?? [], ...(entry.head.read ? [entry.head.read] : [])].sort((a, b) => a.on.localeCompare(b.on)).map(look => ({stands: look.stands, day: look.on}))])
      for (const ground of stands ?? []) { const {gone, way, ...before} = latest.get(ground.to) ?? {}; latest.set(ground.to, {...before, ...(ground.why ? {} : {way}), ...ground, since: day}) }
    return [...latest.values()].map(ground => ({...ground, way: ground.way ?? 'for', entry: get(ground.to), moved: movement(ground, get(ground.to))}))
  })

  // What rests on an entry. A page answers for its report as well.
  const resting = once('resting', () => {
    const map = new Map()
    const add = (to, from) => map.has(to) ? map.get(to).push(from) : map.set(to, [from])
    for (const entry of all('choice', 'claim')) for (const ground of grounds(entry.address)) if (ground.to) {
      const use = {from: entry.address, why: ground.why, way: ground.way, moved: ground.moved}
      add(ground.to, use)
      if (get(ground.to)?.owner) add(get(ground.to).owner, {...use, page: ground.to})
    }
    return map
  })
  const rests = address => resting('all').get(address) ?? []

  // Offers. Something heard names what it bears on. A smaller choice that
  // has been looked at again bears on the larger one it serves.
  const offered = once('offered', () => {
    const offers = []
    const taken = (to, from) => grounds(to).some(ground => ground.to === from.address && (from.kind === 'note' || !ground.moved))
    const add = (from, link, why) => {
      const aside = link.aside && (!link.aside.edition || link.aside.edition === from.edition) ? link.aside : undefined
      offers.push({from: from.address, to: link.to, why, aside, in: taken(link.to, from), day: from.kind === 'note' ? factsOf(from).on : from.head.looks?.at(-1).on})
    }
    for (const entry of all('note')) if (!entry.head.taken) for (const link of entry.head.bears ?? []) add(entry, link, link.why)
    for (const entry of all('choice')) if (entry.head.looks?.length) for (const link of entry.head.serves ?? []) add(entry, link)
    return offers.map(offer => ({...offer, waits: !offer.in && !offer.aside}))
  })
  const offers = () => offered('all')
  const offersTo = address => offers().filter(offer => offer.to === address)

  // Promises travel with what was told under them to everything that
  // stands on it. Material with nothing promised travels as closed.
  const binding = once('binding', address => {
    const promises = new Map(), closed = new Set(), seen = new Set()
    const visit = (at, via) => {
      const entry = get(at)
      if (!entry || seen.has(at)) return
      seen.add(at)
      if (isClosed(entry)) closed.add(at)
      for (const promise of entry.head?.under ?? []) if (!promises.has(promise)) promises.set(promise, via)
      for (const ground of grounds(at)) if (ground.to) visit(ground.to, [...via, ground.to])
    }
    visit(address, [])
    return {promises: [...promises].map(([to, via]) => ({to, via})), closed: [...closed]}
  })

  // The groups an entry concerns, and everything that concerns a group. What
  // somebody in it told us is counted and never listed.
  const groupsOf = address => {
    const entry = get(address)
    if (entry?.kind === 'claim') return all('group').filter(group => group.head.claims?.includes(address))
    return (isClosed(entry) ? [] : [...new Set([...entry?.head?.people ?? [], ...entry?.words?.head.people ?? []])]).map(get).filter(Boolean)
  }
  const around = once('around', address => {
    const within = kind => all(kind).filter(entry => !entry.head.taken && groupsOf(entry.address).some(group => group.address === address)), notes = within('note')
    return {claims: (get(address).head.claims ?? []).map(get).filter(Boolean), choices: within('choice'), promises: within('promise'), told: notes.filter(entry => entry.private).length, notes: notes.filter(entry => !entry.private),
      closed: all('note').filter(entry => isClosed(entry) && entry.words?.head.people?.includes(address)).length}
  })

  const serving = address => all('choice').filter(entry => entry.head.serves?.some(link => link.to === address))
  const running = entry => Boolean(entry.head.started && !entry.head.ended)
  const stateOf = entry => {
    if (entry.kind === 'choice') return entry.head.settled ? 'settled' : running(entry) ? 'running' : entry.head.ended ? 'ended' : entry.head.chosen ? 'chosen' : 'open'
    if (entry.kind === 'promise') return entry.head.released ? 'released' : entry.head.kept ? 'kept' : entry.head.standing ? 'standing' : 'owed'
    if (entry.kind === 'note') return entry.head.taken ? 'taken' : isClosed(entry) ? 'closed' : entry.head.how
  }
  const choice = once('choice', address => readChoice(get(address)))

  const lostSupport = entry => grounds(entry.address).filter(ground => ground.moved)

  // Everything that needs someone, one row for each entry with all the
  // reasons it is here. Dated rows come first, in the order of their days.
  function needs() {
    const near = addDays(on, soon), rows = new Map()
    const add = (entry, reason) => {
      if (!rows.has(entry.address)) rows.set(entry.address, {entry, why: []})
      rows.get(entry.address).why.push(reason)
    }
    const owed = all('promise').filter(entry => stateOf(entry) === 'owed')
    for (const entry of owed) if (!entry.head.due || entry.head.due <= near) add(entry, {because: 'owed', day: entry.head.due})
    for (const entry of all('choice')) {
      const {head} = entry
      if (head.settled) continue
      if (!head.chosen && head.due && head.due <= near) add(entry, {because: 'decide', day: head.due})
      if (head.chosen && head.look <= on) add(entry, {because: 'look', day: head.look})
      const moved = lostSupport(entry)
      if (moved.length) add(entry, {because: 'moved', grounds: moved})
    }
    for (const entry of all('claim')) {
      const moved = lostSupport(entry)
      if (moved.length) add(entry, {because: 'moved', grounds: moved, resting: [...new Set(rests(entry.address).map(use => use.from))].filter(from => get(from)?.kind === 'choice')})
    }
    const gathered = Map.groupBy(offers().filter(offer => offer.waits && get(offer.to)), offer => offer.to)
    for (const [to, list] of gathered) add(get(to), {because: 'new', offers: list.map(offer => ({...offer, entry: get(offer.from)})).sort((a, b) => (b.day ?? '').localeCompare(a.day ?? ''))})
    for (const entry of all('note').filter(isClosed)) add(entry, {because: 'closed'})
    const order = ['owed', 'decide', 'look', 'moved', 'new', 'closed']
    return {
      on,
      rows: [...rows.values()].map(row => { const day = row.why.find(reason => reason.day)?.day; return {...row, day, late: Boolean(day && day < on)} })
        .sort((a, b) => (a.day ?? '9999').localeCompare(b.day ?? '9999') || order.indexOf(a.why[0].because) - order.indexOf(b.why[0].because) || a.entry.title.localeCompare(b.entry.title)),
      later: owed.filter(entry => entry.head.due > near).sort((a, b) => a.head.due.localeCompare(b.head.due)),
      // What this page did not look at.
      unseen: {
        claims: !project.view,
        outside: new Set(all('claim').flatMap(entry => entry.sources).filter(source => source.status === 'outside').map(source => source.uri)).size,
        unstamped: all('claim').flatMap(entry => entry.sources).filter(source => source.status === 'unstamped').length,
        elsewhere: all('note').filter(entry => entry.private && !entry.head.taken && !entry.words).length,
        faults: project.faults.length
      }
    }
  }

  // Everything that names a channel.
  const through = once('through', name => {
    const named = kind => all(kind).filter(entry => !entry.head.taken && entry.head.channels?.includes(name))
    return {notes: all('note').filter(entry => !entry.head.taken && factsOf(entry).channel === name), closed: all('note').filter(entry => isClosed(entry) && entry.words?.head.channel === name).length, choices: named('choice'), promises: named('promise')}
  })

  // Everything with a day, the latest first. `side` is world for what
  // reached us and us for what we did. `by` says who did it,
  // where the entry says so.
  const events = once('events', () => {
    const list = [], who = own => own.by ?? (own.said ? 'person' : undefined)
    const add = (day, side, entry, did, more) => { if (day) list.push({day, side, entry, did, part: partOf[entry.kind], channels: [], ...more}) }
    const asides = (entry, links = []) => { for (const {to, aside} of links) if (aside && get(to)) add(aside.on, 'us', entry, 'aside', {by: aside.by, to, why: aside.why, part: partOf[get(to).kind]}) }
    for (const entry of all('note')) {
      const facts = factsOf(entry), more = {channels: facts.channel ? [facts.channel] : []}
      add(facts.on, 'world', entry, entry.head.how, more)
      add(facts.taken, entry.private ? 'world' : 'us', entry, 'taken', {...more, by: entry.private ? undefined : 'agent'})
      // What is closed goes by its number alone.
      if (isClosed(entry)) continue
      add(facts.corrected, 'world', entry, 'corrected', more)
      asides(entry, entry.head.bears)
    }
    for (const entry of all('choice')) {
      const {head} = entry, more = {channels: head.channels ?? []}
      add(head.chosen, 'us', entry, 'chosen', {...more, by: who(head), settles: head.settled === head.chosen && !head.looks?.length})
      add(head.started, 'us', entry, 'started', {...more, by: 'agent'})
      add(head.ended, 'us', entry, 'ended', {...more, by: 'agent'})
      for (const [look, own] of (head.looks ?? []).entries()) add(own.on, 'us', entry, 'looked', {...more, by: who(own), found: own.found, look, settles: !own.next})
      if (head.read) add(head.read.on, 'us', entry, 'read', {...more, by: head.read.by})
      asides(entry, head.serves)
      for (const day of head.struck ?? []) add(day, 'us', entry, 'struck', {...more, by: 'agent'})
    }
    for (const entry of all('promise')) {
      const {head} = entry, more = {channels: head.channels ?? []}
      add(head.on, 'us', entry, 'promised', {...more, by: who(head)}); add(head.kept, 'us', entry, 'kept', {...more, by: head.endedBy}); add(head.released, 'us', entry, 'released', {...more, by: head.endedBy})
      for (const change of head.changes ?? []) add(change.on, 'us', entry, 'changed', {...more, by: who(change), said: change.said})
      for (const day of head.struck ?? []) add(day, 'us', entry, 'struck', {...more, by: 'agent'})
    }
    for (const [address, {written, read, removed = [], changed = []}] of Object.entries(project.days)) {
      const entry = get(address), kind = address.split('/')[0]
      for (const {on, by, said} of removed) list.push({day: on, side: 'us', did: 'removed', address, part: kind, by, said, channels: kind === 'channels' ? [address.slice(9)] : []})
      if (!entry) continue
      const more = {by: kind === 'channels' ? 'person' : 'agent', channels: kind === 'channels' ? [entry.id] : entry.head?.channels ?? []}
      add(written, 'us', entry, kind === 'choices' ? 'opened' : 'written', more)
      if (read) add(read.on, 'us', entry, 'read', {...more, by: read.by})
      for (const [day, same] of Map.groupBy(changed, day => day)) add(day, 'us', entry, 'changed', {...more, times: same.length})
    }
    for (const [channel, rows] of project.sent) for (const [day, all] of Map.groupBy(rows, row => row.on)) list.push({day, side: 'us', did: 'sent', part: 'channels', by: 'agent', channel, channels: [channel], rows: all})
    return list.map((event, n) => ({...event, n})).sort((a, b) => b.day.localeCompare(a.day) || a.n - b.n)
  })

  // Ordinary links in the text. They are ways to get there and nothing more.
  const linked = once('linked', () => {
    const map = new Map()
    for (const entry of project.entries.values()) for (const {to} of linksIn(entry, project)) if (to && to !== entry.address) {
      if (!map.has(to)) map.set(to, new Set())
      map.get(to).add(entry.address)
    }
    for (const item of all('report')) for (const {to} of item.links) if (get(to)) {
      if (!map.has(to)) map.set(to, new Set())
      map.get(to).add(item.address)
    }
    return map
  })
  const mentions = address => [...linked('all').get(address) ?? []]

  return {grounds, rests, offers, offersTo, binding, isClosed, serving, running, stateOf, choice, needs, events: () => events('all'), mentions, lostSupport, groupsOf, around, through}
}

const clean = text => text.replace(/^( {0,3})(`{3,}|~{3,})[^]*?^\1\2[^\n]*$/gm, '').replace(/`[^`\n]*`/g, '')

// Relative links in an entry’s own text, with the entry each one reaches.
export function linksIn(entry, project) {
  if (!entry.path?.endsWith('.md') || !entry.text) return []
  const folder = entry.path.split('/').slice(0, -1)
  return [...clean(entry.text).matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+["'(][^)]*)?\)/g)].flatMap(([, href]) => {
    if (/^(?:[a-z][\w+.-]*:|\/|#)/i.test(href)) return []
    const [file, section] = href.split('#')
    let path
    try { path = decodeURIComponent(file) } catch { return [{href, path: null}] }
    const parts = [...folder]
    for (const part of path.split('/')) if (part === '..') { if (!parts.length || parts.at(-1) === '..') parts.push('..'); else parts.pop() } else if (part && part !== '.') parts.push(part)
    path = parts.join('/')
    return [{href, path, section, to: project.paths.get(path)}]
  })
}
