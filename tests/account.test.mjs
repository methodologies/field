import assert from 'node:assert/strict'
import {test} from 'node:test'
import {accountOf} from '../core/account.mjs'
import {addDays} from '../core/basics.mjs'
import {example} from './help.mjs'

// Short histories of a small project, every one of them, checked against
// what somebody who had watched it happen could say. The entries are made
// by hand here, so that only the account is on trial.

const start = '2027-01-01'
const steps = {
  offer: s => { if (!s.offered) s.offered = s.day },
  take: s => { if (s.offered && !s.taken && s.chosen && !s.aside) { s.taken = s.day; look(s, ['wrong'], [{to: 'notes/a', why: 'It says so.', edition: 'a', title: 'A'}]) } },
  aside: s => { if (s.offered && !s.taken) s.aside = s.day },
  choose: s => { if (!s.chosen) { s.chosen = s.day; s.look = addDays(s.day, 10) } },
  begin: s => { if (s.chosen && !s.started) s.started = s.day },
  end: s => { if (s.started && !s.ended) s.ended = s.day },
  look: s => { if (s.chosen) look(s, ['held']) },
  settle: s => { if (s.chosen) { look(s, ['held']); s.settled = s.day; s.look = undefined } },
  change: s => { s.claim++ },
  owe: s => { if (!s.said) s.said = s.day },
  keep: s => { if (s.said && !s.kept) s.kept = s.day }
}
function look(s, found, extra = []) {
  s.settled = undefined
  s.looks.push({on: s.day, found, stands: [{to: 'understanding/c', edition: String(s.claim), title: 'C'}, ...extra]})
  s.look = addDays(s.day, 10)
  s.read = s.claim
}

function projectOf(s) {
  const entries = new Map(), add = entry => entries.set(entry.address, {text: '', sources: [], links: [], path: entry.address + '.md', ...entry})
  add({address: 'understanding/c', kind: 'claim', title: 'C', edition: String(s.claim)})
  if (s.offered) add({address: 'notes/a', kind: 'note', title: 'A', edition: 'a', head: {how: 'seen', channel: 'usage', on: s.offered, from: 'A count', bears: [{to: 'choices/x', ...(s.aside ? {aside: {on: s.aside, why: 'No.', edition: 'a'}} : {})}]}})
  add({address: 'choices/x', kind: 'choice', title: 'X', edition: `x${s.looks.length}`, head: {for: 'A', decides: 'B', stands: [{to: 'understanding/c', why: 'It counts.', edition: '0', title: 'C'}],
    ...(s.chosen ? {chosen: s.chosen} : {}), ...(s.look ? {look: s.look} : {}), ...(s.settled ? {settled: s.settled} : {}), ...(s.started ? {started: s.started} : {}), ...(s.ended ? {ended: s.ended} : {}), ...(s.looks.length ? {looks: s.looks} : {})}})
  if (s.said) add({address: 'promises/p', kind: 'promise', title: 'P', edition: 'p', head: {for: 'A', on: s.said, due: addDays(s.said, 5), ...(s.kept ? {kept: s.kept} : {})}})
  return {on: s.day, faults: [], days: {}, sent: new Map(), entries, paths: new Map(), get: at => entries.get(at), all: (...kinds) => [...entries.values()].filter(entry => kinds.includes(entry.kind))}
}

test('every short history leaves the account that somebody watching would give', () => {
  const names = Object.keys(steps)
  let count = 0
  const walk = (history, depth) => {
    if (depth) for (const name of names) walk([...history, name], depth - 1)
    if (!history.length) return
    count++
    const s = {day: start, claim: 0, read: 0, looks: []}
    for (const name of history) { steps[name](s); s.day = addDays(s.day, 4) }
    const project = projectOf(s), account = accountOf(project), needs = account.needs(), why = at => (needs.rows.find(row => row.entry.address === at)?.why ?? []).map(reason => reason.because), say = `${history.join(', ')}`
    const x = project.get('choices/x')
    assert.equal(why('choices/x').includes('new'), Boolean(s.offered && !s.taken && !s.aside), `new after ${say}`)
    assert.equal(why('choices/x').includes('look'), Boolean(s.chosen && !s.settled && s.look <= s.day), `look after ${say}`)
    assert.equal(why('choices/x').includes('moved'), !s.settled && s.claim !== s.read, `moved after ${say}`)
    assert.equal(why('promises/p').includes('owed'), Boolean(s.said && !s.kept), `owed after ${say}`)
    assert.equal(account.stateOf(x), s.settled ? 'settled' : s.started && !s.ended ? 'running' : s.ended ? 'ended' : s.chosen ? 'chosen' : 'open', `state after ${say}`)
    assert.equal(new Set(needs.rows.map(row => row.entry.address)).size, needs.rows.length, `one row each after ${say}`)
    assert.deepEqual(needs.rows.map(row => row.day ?? '9999'), needs.rows.map(row => row.day ?? '9999').toSorted(), `in order after ${say}`)
  }
  walk([], 4)
  assert.equal(count, 11 + 11 ** 2 + 11 ** 3 + 11 ** 4)
})

test('a promise travels up from a note to everything that uses it', async () => {
  const {account} = await (await example('calendar')).open(), {promises} = account.binding('choices/chosen-hours')
  assert.deepEqual(promises.filter(({via}) => via.length).map(({to}) => to).sort(), ['promises/practice-hours', 'promises/support-words'])
})

test('the line of time holds every dated act once, the latest first', async () => {
  const {project, account} = await (await example('calendar')).open(), events = account.events(), of = 'choices/practice-week'
  assert.deepEqual(events.map(event => event.day), events.map(event => event.day).toSorted().reverse())
  assert.equal(new Set(events.map(event => [event.day, event.did, event.entry?.address ?? event.channel].join())).size, events.length)
  const choice = project.get(of).head
  assert.deepEqual(events.filter(event => event.entry?.address === of).map(event => event.day).toSorted(), [project.days[of].written, choice.chosen, choice.started, choice.ended, ...choice.looks.map(look => look.on)].toSorted())
})

test('reading the project on another day moves what is due and nothing else', async () => {
  const {openProject} = await import('../core/index.mjs'), p = await example('calendar')
  const read = async on => { const project = await openProject(p.dir, {env: p.env, on}); return accountOf(project).needs() }
  const now = await read('2026-10-14'), later = await read('2026-12-01'), at = needs => needs.rows.map(row => row.entry.address)
  assert.deepEqual(now.rows.map(row => row.late), [false, false, false, false, false])
  assert.deepEqual(at(later).filter(address => !at(now).includes(address)), ['choices/practice-week'])
  assert.ok(later.rows.every(row => row.late))
})
