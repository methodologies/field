import {readdir, stat} from 'node:fs/promises'
import {join} from 'node:path'
import {linksIn} from './account.mjs'
import {channels} from './channels.mjs'
import {readChoice} from './entry.mjs'
import {askedIn} from './plain.mjs'
import {placeOf, toldRuns, tracesOf} from './traces.mjs'

// Everything wrong with a project, all at once. A fault breaks the form
// the tools rely on. A notice is worth knowing and breaks nothing.

const exists = path => stat(path).then(() => true, () => false)

const addressesIn = ({head}) => [
  ...(head.under ?? []).map(to => ({to, name: 'under'})),
  ...(head.people ?? []).map(to => ({to, name: 'people'})),
  ...(head.claims ?? []).map(to => ({to, name: 'claims'})),
  ...(head.bears ?? []).map(({to}) => ({to, name: 'bears'})),
  ...(head.serves ?? []).map(({to}) => ({to, name: 'serves'})),
  ...(head.follows ? [{to: head.follows, name: 'follows'}] : []),
  ...(head.stands ?? []).map(({to}) => ({to, name: 'stands'})),
  ...[...head.looks ?? [], head.read].flatMap(look => (look?.stands ?? []).map(({to}) => ({to, name: 'stands'})))
]

export function linkFaults(entry, project, account) {
  const faults = [], report = (code, says) => faults.push({code, at: entry.address, says})
  for (const {to, name} of addressesIn(entry)) {
    if (typeof to !== 'string') continue
    if (to === entry.address) report('loop', `“${name}” names the entry itself.`)
    // An entry that a choice was based on may be gone. The choice says so
    // and comes back.
    else if (!project.get(to) && name === 'stands') continue
    // When the claims cannot be read, none of them is missing.
    else if (!project.get(to) && !project.view && to.startsWith('understanding/')) continue
    else if (!project.get(to)) report('no-such-entry', `“${name}” names ${to}, which is not in this project.`)
    else if (name === 'stands' && account.isClosed(project.get(to)))
      report('closed', `It is based on ${to}, and nothing has been promised about that yet.`)
  }
  for (const name of ['serves', 'follows']) {
    const next = entry => [].concat(entry?.head?.[name] ?? []).map(link => link.to ?? link)
    const seen = new Set(), queue = next(entry)
    while (queue.length) {
      const at = queue.shift()
      if (at === entry.address) { report('loop', `Following “${name}” leads back to this choice.`); break }
      if (seen.has(at)) continue
      seen.add(at)
      queue.push(...next(project.get(at)))
    }
  }
  return faults
}

export async function checkProject(project, account) {
  const faults = [...project.faults], notices = []
  const notice = (code, at, says) => notices.push({code, at, says})
  const authored = project.all('note', 'choice', 'promise', 'group', 'channel')
  for (const entry of authored) faults.push(...linkFaults(entry, project, account))

  for (const item of project.all('report')) for (const link of item.links) {
    if (!link || typeof link.to !== 'string') faults.push({code: 'missing-member', at: item.address, says: 'Each link has “to”.'})
    else if (!project.get(link.to) && (project.view || !link.to.startsWith('understanding/'))) faults.push({code: 'no-such-entry', at: item.address, says: `“links” names ${link.to}, which is not in this project.`})
  }

  // Ordinary links in the text, where the file they point to is gone.
  const known = new Map()
  const there = async path => {
    if (project.paths.has(path)) return true
    if (!known.has(path)) known.set(path, exists(join(project.root, path)))
    return known.get(path)
  }
  // What reached us keeps its links as they came. The first words of a
  // choice and a promise that has ended cannot be mended any more.
  await Promise.all([...project.entries.values()].filter(entry => entry.kind !== 'note').map(async entry => {
    for (const {href, path} of linksIn(entry, project)) if (path === null || !await there(path))
      (entry.head?.chosen || entry.head?.kept || entry.head?.released ? notices : faults).push({code: 'broken-link', at: entry.address, says: `A link in the text leads to ${href}, which is not there.`})
  }))

  for (const entry of project.all('note')) if (entry.private && !entry.head.taken && !entry.words)
    notice('words-elsewhere', entry.address, 'The words are not in this machine’s private store.')
  for (const id of project.told.keys()) if (!project.get(`notes/${id}`)?.private || project.get(`notes/${id}`).head.taken)
    notice('no-place', `notes/${id} (private words)`, 'The private store holds these words, and no place in the project stands for them.')
  for (const entry of project.all('choice')) {
    const {options} = readChoice(entry)
    if (options.length > 1 && !options.some(({title}) => /^(leave|leaving|keep|keeping|do nothing|not now|none|no change|change nothing|wait|stop)\b/i.test(title)))
      notice('no-leaving', entry.address, 'None of the options leaves things as they are.')
  }
  for (const claim of project.all('claim')) for (const source of claim.sources) {
    if (/^(notes|choices|promises)\//.test(source.to ?? '') && !source.section)
      notice('whole-file', claim.address, `It cites the whole file of ${source.to}. Cite its title as a section, so that setting an offer aside does not read as a change.`)
    if (source.status === 'unstamped') notice('unstamped', claim.address, `The source ${source.uri} has no stamp, so a change to it will pass unseen.`)
  }

  // Titles and sentences of ours that ask. The first words of a choice and a
  // promise that has ended cannot be changed any more.
  const asks = (at, titles, ...texts) => { const says = askedIn(titles, ...texts); if (says) notice('not-a-statement', at, says) }
  for (const tree of project.trees) asks(tree.base, [tree.title], tree.scope)
  for (const claim of project.all('claim')) asks(claim.address, [claim.title], claim.text, claim.limits)
  for (const entry of project.all('note')) if (!entry.private) asks(entry.address, [entry.title])
  for (const entry of project.all('choice')) if (!entry.head.chosen) { const read = readChoice(entry); asks(entry.address, [entry.title, ...read.options.map(({title}) => title)], read.about, read.wrong, ...read.options.map(({text}) => text)) }
  for (const entry of project.all('promise')) if (!entry.head.kept && !entry.head.released) asks(entry.address, [entry.title], entry.text)
  for (const entry of project.all('group', 'channel')) asks(entry.address, [entry.title], entry.text)
  for (const item of project.all('report')) asks(item.address, [item.title, ...item.pages.map(page => page.title)])
  for (const page of project.all('page')) asks(page.address, [], page.text)

  // Our own sentences that repeat private words.
  for (const trace of await tracesOf(project, toldRuns(project))) { const {at, how} = placeOf(project, trace); notice('repeats-private-words', at, `It repeats words from ${trace.from}: ${trace.shared.map(run => `“${run}”`).join(', ')}. ${how}`) }

  // Another account on this machine could read the words.
  if (project.store && process.platform !== 'win32') for (const path of [project.store, join(project.store, 'notes')]) {
    const mode = await stat(path).then(info => info.mode & 0o077, () => 0)
    if (mode) notice('open-store', path, `Other accounts on this machine can open the private store. “chmod -R go= '${path}'” closes it.`)
  }

  // A channel that somebody named and nobody wrote, and one through which
  // something went out although no page of this project allows it.
  const routes = await channels(project), named = new Set(routes.map(({name}) => name)), general = new Set((await channels()).map(({name}) => name)), written = new Set(routes.filter(({own}) => own).map(({name}) => name))
  const says = (name, all = named) => `There is no channel called ${name}. The channels are ${[...all].join(', ')}.`
  for (const entry of project.all('note', 'choice', 'promise')) for (const name of entry.kind === 'note' ? [(entry.words?.head ?? entry.head).channel] : entry.head.channels ?? [])
    if (typeof name === 'string' && !named.has(name)) faults.push({code: 'no-such-channel', at: entry.address, says: says(name)})
  for (const entry of project.all('channel')) if (entry.head.guide && !general.has(entry.head.guide)) faults.push({code: 'no-such-channel', at: entry.address, says: says(entry.head.guide, general)})
  for (const [name, rows] of project.sent) {
    if (!written.has(name)) notice('no-page', `sent/${name}.json`, `Something went out through ${name}, and this project has no page that allows it.`)
    for (const to of new Set(rows.map(row => row.for))) if (to && !project.get(to)) faults.push({code: 'no-such-entry', at: `sent/${name}.json`, says: `A record names ${to}, which is not in this project.`})
  }
  for (const entry of project.all('channel')) for (const to of entry.head.under ?? []) if (['kept', 'released'].includes(account.stateOf(project.get(to) ?? {})))
    notice('promise-over', entry.address, `It says that what comes in is told under ${to}, and that promise is over.`)
  for (const [address, {removed}] of Object.entries(project.days)) if (!removed && !project.get(address) && (project.view || !address.startsWith('understanding/'))) notice('no-entry', 'days.json', `It holds the days of ${address}, which is not in this project.`)

  // Pages nobody can reach through a report.
  const strays = []
  const walk = async (folder, path) => {
    for (const item of await readdir(folder, {withFileTypes: true}).catch(() => [])) {
      if (item.name.startsWith('.')) continue
      const at = `${path}/${item.name}`
      if (item.isDirectory()) { if (at !== 'library/items') await walk(join(folder, item.name), at) }
      else if (at.endsWith('.md') && !['library/README.md', 'library/overview.md'].includes(at) && !project.paths.has(at)) strays.push(at)
    }
  }
  await walk(join(project.root, 'library'), 'library')
  for (const path of strays.sort()) notice('unlisted', path, 'No report names this page, so nobody will come across it.')

  const byPlace = (a, b) => a.at.localeCompare(b.at) || a.code.localeCompare(b.code)
  return {faults: faults.sort(byPlace), notices: notices.sort(byPlace), read: {
    notes: project.all('note').length, claims: project.all('claim').length, choices: project.all('choice').length,
    promises: project.all('promise').length, people: project.all('group').length, channels: project.all('channel').length, reports: project.all('report').length, pages: project.all('page').length,
    sources: project.all('claim').reduce((sum, claim) => sum + claim.sources.length, 0)
  }}
}
