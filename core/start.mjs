import {cp, mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile} from 'node:fs/promises'
import {join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {idFrom, isLine, stop, today} from './basics.mjs'
import {newName, privateFolder, writePrivate} from './private.mjs'

const exists = path => stat(path).then(() => true, () => false)
const starter = name => readFile(new URL('../base/starter/' + name, import.meta.url), 'utf8')
const json = value => JSON.stringify(value, null, 2) + '\n'

// Builds the whole folder beside its place and moves it in at the end, so
// a broken start leaves nothing half made.
async function place(product, build) {
  await mkdir(product, {recursive: true})
  const target = join(product, 'field')
  if (await exists(target)) stop('exists', target, 'There is already a field/ folder here.')
  const temporary = await mkdtemp(join(product, '.field-'))
  try { await build(temporary); await rename(temporary, target) }
  finally { await rm(temporary, {recursive: true, force: true}) }
  return target
}

export async function init(dir, {title, about}) {
  if (!isLine(title)) stop('missing', 'title', 'Give the name of the product or the work.', 'Add --title.')
  if (about !== undefined && !isLine(about)) stop('wrong-value', 'about', 'Say in one line what it is and whom it meets.')
  const product = resolve(dir), id = idFrom(title) || 'project'
  return place(product, async root => {
    await mkdir(join(root, 'understanding', 'trees', 'world', 'points'), {recursive: true})
    await mkdir(join(root, 'understanding', '.checks'))
    await writeFile(join(root, 'field.json'), json({format: 'field/1', title, ...(about ? {about} : {}), private: `${id}-${newName()}`}))
    await writeFile(join(root, 'days.json'), `{\n  "understanding/assumption": ${JSON.stringify({written: today()})}\n}\n`)
    await writeFile(join(root, '.gitattributes'), '# A seal and a stamp follow the exact bytes.\n* -text\n')
    await writeFile(join(root, 'README.md'), (await starter('project.md')).replaceAll('TITLE', () => title))
    await writeFile(join(root, 'understanding', 'atlas.json'), json({format: 'atlas/1.2', id, title, trees: ['trees/world']}))
    await writeFile(join(root, 'understanding', 'style.md'), await starter('style.md'))
    await writeFile(join(root, 'understanding', '.checks', 'reach.md'), await starter('reach.md'))
    await writeFile(join(root, 'understanding', 'trees', 'world', 'tree.json'), json({id: 'world', title: `${title} and the people it meets`,
      scope: 'The lives and work of these people before we arrive, the things they rely on, and the demands our work makes on them.', base: 'assumption', children: []}))
    await writeFile(join(root, 'understanding', 'trees', 'world', 'points', 'assumption.md'), (await starter('assumption.md')).replaceAll('TITLE', () => title))
  })
}

const examplesRoot = new URL('../examples/', import.meta.url)
export const examples = async () => (await readdir(examplesRoot, {withFileTypes: true})).filter(item => item.isDirectory()).map(item => item.name).sort()

// A copy to work in. Its private words get a folder of their own.
export async function copyExample(name, dir, env = process.env) {
  const names = await examples()
  if (!names.includes(name)) stop('no-such-example', name, `There is no example called ${name}.`, `There is ${names.join(' and ')}.`)
  const from = fileURLToPath(new URL(`${name}/`, examplesRoot))
  const own = `${name}-${newName()}`
  const target = await place(resolve(dir), async root => {
    await cp(join(from, 'field'), root, {recursive: true})
    const field = JSON.parse(await readFile(join(root, 'field.json'), 'utf8'))
    await writeFile(join(root, 'field.json'), json({...field, private: own}))
  })
  for (const file of await readdir(join(from, 'private', name, 'notes')).catch(() => []))
    await writePrivate(privateFolder(own, env), `notes/${file}`, await readFile(join(from, 'private', name, 'notes', file), 'utf8'),
      `The private words of a copy of the example “${name}”. Everyone in it is invented.\n`)
  return target
}
