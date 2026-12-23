import {randomInt} from 'node:crypto'
import {chmod, mkdir, readdir, readFile, rename, rm, unlink, writeFile} from 'node:fs/promises'
import {homedir, platform} from 'node:os'
import {basename, dirname, join} from 'node:path'
import {parseEntry, faultsIn} from './entry.mjs'

// What someone told us stays outside the project, where one deletion
// removes it. One folder holds the words of one project.

export function privateRoot(env = process.env) {
  if (env.FIELD_PRIVATE) return env.FIELD_PRIVATE
  if (platform() === 'darwin') return join(homedir(), 'Library', 'Application Support', 'Field')
  if (platform() === 'win32') return join(env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'Field')
  return join(env.XDG_DATA_HOME ?? join(homedir(), '.local', 'share'), 'field')
}

export const newName = () => Array.from({length: 12}, () => 'abcdefghjkmnpqrstuvwxyz23456789'[randomInt(31)]).join('')

export const privateFolder = (name, env) => join(privateRoot(env), name)

const absent = error => { if (error.code !== 'ENOENT') throw error }

async function guarded(folder) {
  await mkdir(folder, {recursive: true, mode: 0o700})
  await chmod(folder, 0o700).catch(() => {})
  return folder
}

export async function writePrivate(folder, path, text, about) {
  const parts = path.split('/')
  await guarded(folder)
  if (parts.length > 1) await guarded(join(folder, ...parts.slice(0, -1)))
  const place = async (path, text) => { const temporary = `${path}.${randomInt(2 ** 40).toString(36)}.writing`; try { await writeFile(temporary, text, {mode: 0o600, flag: 'wx'}); await rename(temporary, path) } finally { await rm(temporary, {force: true}) } }
  if (about) await place(join(folder, 'about.txt'), about)
  await place(join(folder, ...parts), text)
}

// A write that was cut off can leave a second copy beside the file.
export async function removePrivate(folder, path) {
  const file = join(folder, ...path.split('/')), beside = await readdir(dirname(file)).catch(absent) ?? []
  for (const name of beside) if (name.startsWith(basename(file) + '.') && name.endsWith('.writing')) await unlink(join(dirname(file), name)).catch(absent)
  await unlink(file).catch(absent)
}

export async function readTold(folder) {
  const told = new Map(), sources = new Map(), faults = []
  const names = await readdir(join(folder, 'notes')).catch(absent) ?? []
  for (const name of names.filter(name => /^\d+\.md$/.test(name))) {
    const id = name.slice(0, -3)
    try {
      const source = await readFile(join(folder, 'notes', name), 'utf8')
      sources.set(id, source)
      const entry = parseEntry(source)
      for (const fault of faultsIn('told', entry)) faults.push({...fault, at: `notes/${id} (private words)`})
      told.set(id, {...entry, source})
    } catch (error) { faults.push({code: 'unreadable', at: `notes/${id} (private words)`, says: error.message}) }
  }
  // Digests of the messages that were taken back, so that nobody brings the
  // same message in again. They hold no words.
  const takenSource = await readFile(join(folder, 'taken.json'), 'utf8').catch(absent)
  let taken = new Set(), takenLost = false
  if (takenSource !== undefined) try {
    const list = JSON.parse(takenSource)
    if (!Array.isArray(list) || !list.every(item => /^[0-9a-f]{64}$/.test(item))) throw Error('Expected a list of SHA-256 digests.')
    taken = new Set(list)
  } catch (error) { takenLost = true; faults.push({code: 'unreadable', at: 'taken.json (private store)', says: error.message}) }
  return {told, sources, taken, takenSource, takenLost, faults}
}

// Runs of six words that two texts share. A paraphrase passes unseen.
const run = 6
// Some scripts put no space between words, so the words are found by the
// rules of the language and not by the gaps.
const segmenter = new Intl.Segmenter(undefined, {granularity: 'word'})
// A line break inside JSON, an underscore beside a word and an apostrophe do
// not hide a word.
const wordsOf = text => [...segmenter.segment(text.replace(/\\[nrt]/g, ' ').replace(/_/g, ' ').replaceAll('’', "'").toLowerCase().normalize('NFKC'))].filter(part => part.isWordLike).map(part => part.segment)
const keyOf = word => word.replaceAll("'", '')
export const everythingIn = entry => [JSON.stringify(entry.head ?? {}), entry.title, entry.text, entry.limits, ...(entry.sources ?? []).map(source => source.title), JSON.stringify([entry.properties, entry.tags, entry.links])].filter(Boolean).join('\n')

export function runsOf(text) {
  const words = wordsOf(text).map(keyOf), runs = new Set()
  for (let n = 0; n + run <= words.length; n++) runs.add(words.slice(n, n + run).join(' '))
  return runs
}

// Each separate passage that a text shares with those runs.
export function sharedRuns(runs, text) {
  const seen = wordsOf(text), words = seen.map(keyOf), found = new Set()
  for (let n = 0; n + run <= words.length; n++) {
    let end = n + run
    if (!runs.has(words.slice(n, end).join(' '))) continue
    while (end < words.length && runs.has(words.slice(end - run + 1, end + 1).join(' '))) end++
    found.add(seen.slice(n, end).join(' '))
    n = end - 1
  }
  return [...found]
}
export const sharedRun = (runs, text) => sharedRuns(runs, text)[0]
