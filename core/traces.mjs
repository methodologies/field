import {readdir, readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {list} from './basics.mjs'
import {runsOf, sharedRuns} from './private.mjs'

// Where the project repeats private words. It searches the files themselves,
// so that a file which cannot be read as an entry, a page that no report
// names or a name in the file system is searched as well.

const ending = /\.(?:md|json)$/
async function filesIn(root) {
  const found = []
  const walk = async (folder, path) => { for (const item of await readdir(folder, {withFileTypes: true}).catch(() => [])) if (!item.name.startsWith('.')) { const at = path ? `${path}/${item.name}` : item.name; if (item.isDirectory()) await walk(join(folder, item.name), at); else if (ending.test(item.name)) found.push(at) } }
  await walk(root, '')
  return found.sort()
}

// An address in the text of a file is the name of another file, which is
// searched under its own name. The section behind a # is text.
const text = source => source.replace(/(?:[\w.-]+\/)+[\w.-]+/g, ' ')
const name = path => path.replace(ending, '').replace(/[/_-]+/g, ' ')

// Each told note is `{at, runs}`. `written` are the files an act would write.
export async function tracesOf(project, notes, written = []) {
  const known = notes.filter(({runs}) => runs.size), found = []
  if (!known.length) return found
  const over = new Map(written.filter(file => file.place === 'project').map(file => [file.path, file.text])), paths = new Set([...await filesIn(project.root), ...over.keys()])
  for (const path of [...paths].sort()) {
    const source = over.has(path) ? over.get(path) : await readFile(join(project.root, path), 'utf8').catch(() => null)
    if (source === null) continue
    for (const {at, runs} of known) {
      const said = sharedRuns(runs, text(source)), named = sharedRuns(runs, name(path))
      if (said.length) found.push({path, from: at, shared: said})
      if (named.length) found.push({path, from: at, shared: named, name: true})
    }
  }
  // The address of an entry that was removed is left in days.json.
  for (const address of Object.keys(project.days)) if (!project.get(address)) for (const {at, runs} of known) { const shared = sharedRuns(runs, name(address)); if (shared.length) found.push({path: 'days.json', address, from: at, shared, name: true}) }
  return found
}

export const toldRuns = (project, except) => project.all('note').filter(entry => entry.words && entry.address !== except).map(entry => ({at: entry.address, runs: runsOf(`${entry.words.title}\n${entry.words.text}`)}))

// The place in words, and what takes the passage out of it.
export function placeOf(project, {path, name, address}) {
  if (address) return {at: address, how: 'It was removed, and its address is left in the record of the days.'}
  const entry = project.get(project.paths.get(path)), at = entry?.address ?? (/^library\/items\//.test(path) ? `library/${path.slice(14, -5)}` : path)
  const tree = project.trees.find(tree => path.endsWith(`trees/${tree.id}/tree.json`))
  if (name) return {at, how: 'They are in its address, which Field cannot change. Rename the file and every place that names it, or tell the person.'}
  if (tree) return {at: tree.base, how: `They are in the title or the scope of the part “${tree.title}”. Change them in “tree”, with explain on this claim.`}
  if (entry?.kind === 'channel') return {at, how: 'Only the person who approves that page can change it. Ask them for a new text.'}
  if (entry?.kind === 'note') return {at, how: entry.private ? 'They are in a reason for setting it aside. Set it aside again with another reason.' : 'Take that note back as well, or change our description of it with note.'}
  if (entry) return {at, how: 'Give the passage in “strike”.'}
  if (path.startsWith('library/items/')) return {at, how: 'Change it with report. A page gets another id when it is taken out and added again.'}
  return {at, how: 'Take them out of this file by hand.'}
}
export const traceText = (project, trace) => { const {at, how} = placeOf(project, trace); return `${at} repeats these words: ${list(trace.shared.map(run => `“${run}”`))}. ${how}` }
