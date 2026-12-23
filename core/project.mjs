import {lstat, readdir, readFile, stat} from 'node:fs/promises'
import {basename, dirname, join, posix, relative, resolve, sep} from 'node:path'
import {openAtlas, readSource} from '@methodologies/atlas'
import {digest, isAct, isDay, isID, isLine, isText, slug, stop, today} from './basics.mjs'
import {editionOf, faultsIn, folders, parseEntry, parseObject, usable} from './entry.mjs'
import {readLibrary} from './library.mjs'
import {privateFolder, readTold} from './private.mjs'

// Opens a project and reads all of it. A damaged entry is reported and the
// rest stays readable, so `faults` can hold several and still leave
// something to work with.

export const places = {notes: 'Notes', understanding: 'Understanding', library: 'Library', choices: 'Choices', promises: 'Promises', people: 'People', channels: 'Channels'}
export const kept = {title: 'Kept privately', taken: 'Taken back'}

const exists = path => stat(path).then(() => true, error => {
  if (['ENOENT', 'ENOTDIR'].includes(error.code)) return false
  throw error
})

export async function findProject(dir = '.') {
  const from = resolve(dir)
  if (!await exists(from)) stop('no-project', from, 'There is no such folder.')
  if (await exists(join(from, 'field.json'))) return from
  for (let folder = from; ; folder = dirname(folder)) {
    if (await exists(join(folder, 'field', 'field.json'))) return join(folder, 'field')
    if (basename(folder) === 'field' && await exists(join(folder, 'field.json'))) return folder
    if (folder === dirname(folder)) break
  }
  stop('no-project', from, 'No Field project was found here or in any folder above.',
    'Run “field init” in the product’s own folder, or name another folder with --in.')
}

function checkProjectFile(value) {
  const faults = [], report = (code, says) => faults.push({code, at: 'field.json', says})
  const members = ['format', 'title', 'about', 'private', 'understanding', 'asOf']
  for (const name of Object.keys(value)) if (!members.includes(name))
    report('unknown-member', `“${name}” is not a member here. Known members are ${members.join(', ')}.`)
  if (value.format !== 'field/1') report('wrong-value', `“format” is ${JSON.stringify(value.format)}. This edition reads “field/1”.`)
  if (!isLine(value.title)) report('missing-member', '“title” is missing.')
  if (value.about !== undefined && !isLine(value.about)) report('wrong-value', '“about” holds one line of text.')
  if (value.asOf !== undefined && !isDay(value.asOf)) report('wrong-value', '“asOf” is a date written YYYY-MM-DD.')
  if (value.private !== undefined && !/^[a-z0-9][a-z0-9-]{2,60}$/.test(value.private)) report('wrong-value', '“private” is a name of lower-case letters and digits.')
  if (value.understanding !== undefined && !isID(value.understanding)) report('wrong-value', '“understanding” names a folder directly inside field/.')
  return faults
}

async function readEntries(root, folder, told) {
  const kind = folders[folder]
  const faults = []
  const names = await readdir(join(root, folder)).catch(error => { if (error.code === 'ENOENT') return []; throw error })
  // The order of the names, whichever file is read first.
  const entries = await Promise.all(names.filter(name => !name.startsWith('.')).sort((a, b) => a.localeCompare(b, 'en', {numeric: true})).map(async name => {
    const id = name.slice(0, -3), address = `${folder}/${id}`
    if (!name.endsWith('.md') || !isID(id)) {
      faults.push({code: 'bad-name', at: `${folder}/${name}`, says: 'Expected a name of lower-case letters, digits and hyphens that ends in .md.'})
      return []
    }
    let source, entry
    try { source = await readFile(join(root, folder, name), 'utf8'); entry = parseEntry(source) }
    catch (error) { faults.push({code: 'unreadable', at: address, says: error.message}); return [] }
    const place = kind === 'note' && entry.head.how === 'told'
    const shape = place || kind === 'note' && entry.head.taken ? 'place' : kind
    const own = faultsIn(shape, entry)
    // The words of a told entry never belong here, whatever the members say.
    if (shape === 'place' && entry.title !== (entry.head.taken ? kept.taken : kept.title))
      own.push({code: 'private-in-project', says: 'This place holds words of its own. What someone told us is kept outside the project.'})
    faults.push(...own.map(fault => ({...fault, at: address})))
    const head = usable(shape, entry.head)
    return {...entry, head, damaged: Object.keys(head).length < Object.keys(entry.head).length || own.some(fault => fault.code === 'unknown-member'), address, kind, id, path: `${folder}/${name}`, source, file: digest(source), edition: editionOf(entry),
      ...(place ? {private: true, words: entry.head.taken ? undefined : told.get(id)} : {})}
  }))
  return {entries: entries.flat(), faults, names: names.map(name => `${folder}/${name.replace(/\.md$/, '')}`)}
}

async function readClaims(root, folder, product, resolvePath) {
  const faults = [], claims = []
  const look = () => openAtlas(join(root, folder)).catch(error => ({status: 'invalid', diagnostics: [{code: error.code, path: '', message: error.message}]}))
  let view = await look()
  for (let n = 0; n < 20 && view.status !== 'ready'; n++) { await new Promise(done => setTimeout(done, 15)); const again = await look(); if (again.identity === view.identity && again.status === view.status) break; view = again }
  if (view.status !== 'ready') {
    // A damaged Tree makes its intact claims look unlisted. Say the cause.
    const causes = view.diagnostics.filter(d => d.code !== 'RECORD_UNEXPECTED')
    for (const issue of causes.length ? causes : view.diagnostics)
      faults.push({code: 'atlas', at: posix.join(folder, issue.path ?? ''), says: issue.message})
    return {claims, trees: [], faults}
  }
  const files = new Map(view.files.map(file => [file.path, file.sha256]))
  const {atlas} = view
  const facts = new Map(atlas.points.map(point => [point.id, point]))
  const own = new Map([...atlas.points.map(point => [posix.join(folder, point.path), `understanding/${point.id}`]), ...atlas.facets.map(facet => [posix.join(folder, facet.path), `understanding/${facet.tree}/${facet.id}`])])
  const seen = new Map()
  const read = async source => {
    const key = JSON.stringify([source.uri, source.sha256])
    if (!seen.has(key)) seen.set(key, await readSource(view, source, {allowedRoots: [product]}))
    return seen.get(key)
  }
  const sourcesOf = async record => Promise.all((record.sources ?? []).map(async ({page, ...source}) => {
    const {status, stamp, cited} = await read(source)
    const outside = /^[a-z][\w+.-]*:/i.test(source.uri)
    const path = outside ? undefined : posix.join(folder, decodeURIComponent(source.uri.split('#')[0])), target = path && (own.get(path) ?? resolvePath(path))
    return {uri: source.uri, title: source.title, role: source.role, ...(target ? {to: target} : {}),
      section: source.uri.includes('#'), stamp: source.sha256, now: cited?.sha256,
      status: outside ? 'outside' : status === 'ready' ? stamp : status}
  }))
  // The Atlas leaves markup out of a title. A name such as <select> stays.
  // `heading` is the title as it is written.
  const titleOf = async record => { const heading = /^# +(.+?) *$/m.exec((await readFile(join(root, folder, record.path), 'utf8')).replace(/^---\r?\n[^]*?\r?\n---\r?\n/, ''))?.[1] ?? record.title; return {heading, title: heading.includes('<') ? heading.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[`*]/g, '') : record.title} }
  const add = async (record, more) => claims.push({kind: 'claim', id: record.id, tree: record.tree, ...await titleOf(record), text: record.body,
    path: posix.join(folder, record.path), edition: files.get(record.path), limits: record.uncertainty,
    type: record.type, status: record.status, observed: record.observedAt, sources: await sourcesOf(record), ...more})
  for (const tree of atlas.trees) {
    const walk = async (id, parents, children) => {
      const point = facts.get(id)
      await add(point, {address: `understanding/${id}`, parents: parents.map(p => `understanding/${p}`), children: children.map(c => `understanding/${c.point}`),
        facets: atlas.facets.filter(f => f.tree === tree.id && f.on === id).map(f => `understanding/${f.tree}/${f.id}`)})
      for (const child of children) await walk(child.point, [...parents, id], child.children ?? [])
    }
    await walk(tree.base, [], tree.children)
    for (const facet of atlas.facets.filter(f => f.tree === tree.id))
      await add(facet, {address: `understanding/${tree.id}/${facet.id}`, facet: true, parents: [`understanding/${facet.on}`], children: [], facets: [],
        targets: facet.targets.map(t => `understanding/${t}`)})
  }
  return {claims, faults, view, trees: atlas.trees.map(({id, title, scope, base}) => ({id, title, scope, base: `understanding/${base}`}))}
}

// The days on which entries were written, changed and removed, where their
// own files do not hold them.
async function readDays(root) {
  const source = await readFile(join(root, 'days.json'), 'utf8').catch(error => { if (error.code === 'ENOENT') return; throw error })
  if (source === undefined) return {days: {}, faults: []}
  try {
    const days = parseObject(source)
    const act = value => isDay(value?.on) && ['agent', 'person'].includes(value.by) && (value.said === undefined || isText(value.said))
    for (const [at, {written, read, removed = [], changed = [], ...more}] of Object.entries(days)) if (!/^(understanding|library|choices|promises|people|channels)\//.test(at) || Object.keys(more).length || written !== undefined && !isDay(written) || read !== undefined && !act(read) || !Array.isArray(removed) || !removed.every(act) || !Array.isArray(changed) || !changed.every(isDay)) throw Error(`“${at}” does not hold days.`)
    return {days, source, faults: []}
  } catch (error) { return {days: {}, source, faults: [{code: 'unreadable', at: 'days.json', says: error.message}]} }
}

// What went out through each channel. One line for a day, an act and a
// purpose, with the number of times.
async function readSent(root) {
  const sent = new Map(), sources = new Map(), faults = []
  const names = await readdir(join(root, 'sent')).catch(error => { if (error.code === 'ENOENT') return []; throw error })
  for (const name of names.filter(name => !name.startsWith('.')).sort()) {
    const id = name.slice(0, -5), at = `sent/${name}`
    if (!name.endsWith('.json') || !isID(id)) { faults.push({code: 'bad-name', at, says: 'Expected the name of a channel that ends in .json.'}); continue }
    try {
      const source = await readFile(join(root, 'sent', name), 'utf8'), rows = JSON.parse(source)
      sources.set(id, source)
      if (!Array.isArray(rows) || rows.some(row => !isDay(row?.on) || !isAct(row.did) || !Number.isInteger(row.count) || row.count < 1 || row.for !== undefined && !isLine(row.for))) throw Error('Each record has a day in “on”, the name of an act in “did” and a whole number in “count”.')
      sent.set(id, rows)
    } catch (error) { faults.push({code: 'unreadable', at, says: error.message}) }
  }
  return {sent, sources, faults}
}

// Git carries symbolic links. One inside the folder could lead Field to read
// or write anywhere on the machine, so a project that holds one stays shut.
async function refuseLinks(root) {
  const linked = (await lstat(root)).isSymbolicLink() ? [root] : (await readdir(root, {recursive: true, withFileTypes: true})).filter(file => file.isSymbolicLink()).map(file => join(file.parentPath, file.name))
  if (linked.length) stop('linked', posix.join('field', ...relative(root, linked[0]).split(sep)), 'This is a symbolic link. Field reads only files that are in the project itself.', 'Look at where it leads. Then put the file itself in its place, or remove the link.')
}

export async function openProject(dir = '.', {on, env = process.env} = {}) {
  const root = await findProject(dir), product = dirname(root)
  await refuseLinks(root)
  let field
  try { field = parseObject(await readFile(join(root, 'field.json'), 'utf8')) }
  catch (error) { stop('unreadable', 'field.json', 'field.json is not readable. ' + error.message) }
  const faults = checkProjectFile(field)
  if (field.format !== 'field/1') stop('wrong-value', 'field.json', faults.find(f => f.says.startsWith('“format”')).says)
  if (on !== undefined && !isDay(on)) stop('wrong-value', '--on', `${on} is not a date written YYYY-MM-DD.`)
  const folder = isID(field.understanding) ? field.understanding : 'understanding'
  const store = typeof field.private === 'string' && /^[a-z0-9][a-z0-9-]{2,60}$/.test(field.private) ? privateFolder(field.private, env) : undefined
  const {told, sources: toldSources, taken, takenSource, takenLost, faults: toldFaults} = store ? await readTold(store) : {told: new Map(), sources: new Map(), taken: new Set(), faults: []}
  const days = await readDays(root), sent = await readSent(root)
  faults.push(...days.faults, ...sent.faults)

  const entries = new Map(), paths = new Map()
  const add = entry => { entries.set(entry.address, entry); paths.set(entry.path, entry.address) }
  const [library, ...groups] = await Promise.all([readLibrary(root), ...['notes', 'choices', 'promises', 'people', 'channels'].map(name => readEntries(root, name, told))])
  faults.push(...toldFaults, ...groups.flatMap(group => group.faults), ...library.faults)
  for (const entry of groups.flatMap(group => group.entries)) add(entry)
  for (const item of library.items.values()) {
    const address = `library/${item.id}`
    entries.set(address, {...item, address, kind: 'report', path: `library/items/${item.id}.json`, text: ''})
    for (const {parent, ...page} of item.pages) add({...page, within: parent, address: `${address}/${page.id}`, kind: 'page', owner: address, text: page.text})
  }
  const {claims, trees, faults: claimFaults, view} = await readClaims(root, folder, product, path => paths.get(path))
  faults.push(...claimFaults)
  for (const claim of claims) add(claim)

  return {root, product, field, folder, store, view, title: field.title, about: field.about, on: on ?? field.asOf ?? today(), still: on ?? field.asOf,
    entries, paths, trees, library, faults, told, toldSources, taken, takenSource, takenLost, days: days.days, daysSource: days.source, sent: sent.sent, sentSources: sent.sources, names: new Set(groups.flatMap(group => group.names)),
    get: address => entries.get(address), all: (...kinds) => [...entries.values()].filter(entry => kinds.includes(entry.kind))}
}

// The name a reader sees. Private words stay out of anything written down,
// and what is still closed goes by its number alone.
export const isClosed = entry => Boolean(entry?.private && !entry.head.taken && !entry.head.under?.length)
export const nameOf = entry => entry?.head?.taken ? entry.head.how === 'told' ? 'Something since taken back' : 'Something since withdrawn' : isClosed(entry) ? entry.title : entry?.words?.title ?? entry?.title
export const factsOf = entry => ({...entry.head, ...(isClosed(entry) ? {} : entry.words?.head)})
export const cite = entry => `#${slug(entry.title)}`
