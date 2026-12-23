import {chmod, cp, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {after} from 'node:test'
import {call} from '../apps/mcp/tools.mjs'
import {accountOf, init, openProject} from '../core/index.mjs'

// What the tests share. Every test works on a copy in a folder of its own.

export const home = fileURLToPath(new URL('../', import.meta.url))
const made = []
after(() => Promise.all(made.map(folder => rm(folder, {recursive: true, force: true}))))

export async function folder() {
  const at = await mkdtemp(join(tmpdir(), 'field-test-'))
  made.push(at)
  return at
}

// A copy of an example with its private words beside it. The clock of an
// example stands still. `moving` gives it one that the test can set.
export async function example(name, {on, moving = false} = {}) {
  const dir = await folder(), env = {FIELD_PRIVATE: join(dir, 'private')}
  await cp(join(home, 'examples', name), dir, {recursive: true})
  for (const path of [name, `${name}/notes`]) await chmod(join(env.FIELD_PRIVATE, path), 0o700)
  if (on || moving) {
    const path = join(dir, 'field', 'field.json'), {asOf, ...field} = JSON.parse(await readFile(path, 'utf8'))
    await writeFile(path, JSON.stringify(on ? {...field, asOf: on} : field, null, 2) + '\n')
  }
  return at(dir, env)
}

export async function fresh({title = 'A product', on = '2027-01-04', about} = {}) {
  const dir = await folder(), env = {FIELD_PRIVATE: join(dir, 'private')}
  await init(dir, {title, about})
  return at(dir, env, on)
}

function at(dir, env, on) {
  const set = async on => {
    const path = join(dir, 'field', 'field.json'), {asOf, ...field} = JSON.parse(await readFile(path, 'utf8'))
    await writeFile(path, JSON.stringify({...field, asOf: on}, null, 2) + '\n')
  }
  const project = {dir, env, root: join(dir, 'field'),
    call: (tool, given = {}) => call(tool, given, {dir, env}),
    refused: (tool, given = {}) => call(tool, given, {dir, env}).then(answer => { throw Error(`${tool} was not refused. It said: ${answer}`) }, error => { if (!error.code || !error.says) throw error; return error }),
    open: async () => { const project = await openProject(dir, {env}); return {project, account: accountOf(project)} },
    file: path => readFile(join(dir, 'field', path), 'utf8'), write: (path, text) => writeFile(join(dir, 'field', path), text),
    told: id => readFile(join(env.FIELD_PRIVATE, project.store ?? '', 'notes', `${id}.md`), 'utf8'), day: set}
  return (async () => {
    if (on) await set(on)
    project.store = JSON.parse(await readFile(join(dir, 'field', 'field.json'), 'utf8')).private
    return project
  })()
}

// The calls a page shows, in the order a reader meets them.
export const callsIn = text => [...text.matchAll(/^```json\n([^]*?)\n```$/gm)].map(([, block]) => JSON.parse(block)).filter(block => block.tool)
