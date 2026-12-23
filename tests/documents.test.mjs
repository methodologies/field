import assert from 'node:assert/strict'
import {access, readdir, readFile} from 'node:fs/promises'
import {dirname, join, relative, sep} from 'node:path'
import {test} from 'node:test'
import {commands} from '../apps/cli/commands.mjs'
import {help} from '../apps/explorer/pages.mjs'
import {catalogue, guide} from '../apps/mcp/tools.mjs'
import {parseEntry, sections} from '../core/index.mjs'
import {slug} from '../core/basics.mjs'
import {shapes} from '../core/entry.mjs'
import {titleFault} from '../core/plain.mjs'
import {channels} from '../core/channels.mjs'
import {written} from '../scripts/reference.mjs'
import {callsIn, example, fresh, home} from './help.mjs'

const skip = new Set(['node_modules', '.git', '.scratch', 'tmp', 'dist', 'private', 'images'])
// A link is written with forward slashes on every system.
const within = path => relative(home, path).split(sep).join('/')
async function pagesIn(folder) {
  const found = []
  for (const item of await readdir(folder, {withFileTypes: true})) {
    if (skip.has(item.name)) continue
    if (item.isDirectory()) found.push(...await pagesIn(join(folder, item.name)))
    else if (item.name.endsWith('.md')) found.push(within(join(folder, item.name)))
  }
  return found
}
const pages = new Map(await Promise.all((await pagesIn(home)).sort().map(async path => [path, await readFile(join(home, path), 'utf8')])))
const prose = text => text.replace(/^---\n[^]*?\n---\n/, '').replace(/^( {0,3})(`{3,}|~{3,})[^]*?^\1\2$/gm, '').replace(/<!--[^]*?-->/g, '')
const headingsOf = text => { const used = new Map(); return sections(text.replace(/^---\n[^]*?\n---\n/, '')).filter(part => part.heading).map(part => { const name = slug(part.heading.replace(/`/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*/g, '')), n = used.get(name) ?? 0; used.set(name, n + 1); return n ? `${name}-${n}` : name }) }

test('every link leads to a page and to a heading on it', async () => {
  const lost = []
  for (const [path, text] of pages) for (const [, href] of prose(text).matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/g)) {
    if (/^[a-z]+:/i.test(href)) continue
    const [file, hash] = href.split('#'), to = file ? within(join(home, dirname(path), decodeURIComponent(file))) : path
    if (!await access(join(home, to)).then(() => true, () => false)) lost.push(`${path} → ${href}`)
    else if (hash && !(pages.has(to) ? headingsOf(pages.get(to)) : []).includes(hash)) lost.push(`${path} → ${href} (no such heading)`)
  }
  assert.deepEqual(lost, [])
})

test('every title, heading and table head states something', () => {
  const asking = []
  for (const [path, text] of pages) {
    for (const {heading} of sections(text.replace(/^---\n[^]*?\n---\n/, ''))) if (heading && titleFault(heading)) asking.push(`${path}: ${heading}`)
    for (const [, head] of prose(text).matchAll(/^\|(.+)\|\n\| *:?-/gm)) for (const cell of head.split('|')) if (cell.trim() && titleFault(cell.trim())) asking.push(`${path}: ${cell.trim()}`)
  }
  assert.deepEqual(asking, [])
})

test('every description of a tool, a command and a page states something', async () => {
  const said = [...catalogue.flatMap(({name, description, inputSchema}) => [[name, description], ...Object.entries(inputSchema.properties).map(([member, {description}]) => [`${name}, ${member}`, description])]), ...Object.entries(commands).map(([name, {does}]) => [name, does]),
    ...[...String(help().main).matchAll(/<(?:dt|dd|h2)[^>]*>([^<]*)</g)].map(([, text]) => ['help', text])]
  assert.deepEqual(said.filter(([, text]) => text && titleFault(text)), [])
})

test('the words are spelt one way', () => {
  const others = /\b(judgement|behavior|color|favor|honor|labor|neighbor|organiz|recogniz|realiz|summariz|analyz|center|catalog\b|fulfill|artifact)\w*/gi, found = []
  for (const [path, text] of pages) for (const [word] of prose(text).replace(/`[^`]*`/g, '').matchAll(others)) found.push(`${path}: ${word}`)
  assert.deepEqual(found, [])
})

test('the tables that repeat the code say what the code says', async () => {
  for (const [path, text] of await written()) assert.equal(pages.get(path), text, `${path} is out of date. Run node scripts/reference.mjs`)
})

test('every code a tool can give is explained, and no other', async () => {
  const code = (await Promise.all(['core', 'apps'].map(async folder => (await Promise.all((await readdir(join(home, folder), {recursive: true})).filter(name => name.endsWith('.mjs')).map(name => readFile(join(home, folder, name), 'utf8')))).join('\n')))).join('\n')
  const used = new Set([...code.matchAll(/(?:stop|report|notice|new FieldError)\('([a-z-]+)'/g), ...code.matchAll(/code: '([a-z-]+)'/g)].map(([, name]) => name))
  const explained = new Set([...pages.get('docs/reference/faults.md').matchAll(/^\| ((?:`[a-z-]+`(?:, )?)+) \|/gm)].flatMap(([, cell]) => [...cell.matchAll(/`([a-z-]+)`/g)].map(([, name]) => name)))
  assert.deepEqual([...explained].sort(), [...used].sort())
})

test('the members of each entry are the ones the specification lists', () => {
  const files = pages.get('spec/files.md'), under = heading => files.split(`### ${heading}\n`)[1].split(/\n#{2,3} /)[0]
  const listed = text => { const table = text.split('\n\n').map(part => part.trim()).find(part => part.startsWith('| Member')); return Object.fromEntries(table.split('\n').slice(2).flatMap(row => { const [, names, need] = /^\| (.+?) \| ?(.*?) ?\| /.exec(row); return [...names.matchAll(/`([A-Za-z]+)`/g)].map(([, name]) => [name, need === 'required']) })) }
  const own = shape => Object.fromEntries(Object.entries(shape).map(([name, {required}]) => [name, Boolean(required)]))
  for (const [heading, kind] of [['Notes', 'note'], ['Choices', 'choice'], ['Promises', 'promise']]) assert.deepEqual(Object.entries(listed(under(heading))).sort(), Object.entries(own(shapes[kind])).sort(), heading)
})

for (const [path, text] of pages) if (path.startsWith('docs/how-to/') && callsIn(text).length) test(`the examples in ${path} do what the page says`, async () => {
  const calendar = await example('calendar')
  for (const {tool, arguments: given} of callsIn(text)) await calendar.call(tool, given)
  assert.match(await calendar.call('check'), /The files are sound/)
})

test('the first day runs as it is told', async () => {
  const text = pages.get('docs/tutorials/first-day.md'), p = await fresh({title: 'The lending shelf', about: 'A page where the people on one street lend each other tools', on: '2027-01-11'}), said = []
  for (const {tool, arguments: given} of callsIn(text)) {
    if (given.title === 'Had already agreed on Sunday') await p.day('2027-01-18')
    said.push([tool, await p.call(tool, given)])
  }
  assert.match(said.find(([tool]) => tool === 'today')[1], /1 entry needs someone\.[^]*Send a message when a tool is due back[^]*New: Had already agreed on Sunday/)
  assert.match(said.filter(([tool]) => tool === 'explain').at(-1)[1], /choices\/due-message uses this claim and will come back/)
  assert.match(said.filter(([tool]) => tool === 'take_back')[0][1], /Nothing is removed yet[^]*understanding\/assumption/)
  for (const path of ['understanding/trees/world/points/assumption.md', 'choices/due-message.md']) assert.doesNotMatch(await p.file(path), /raise the matter again|the part they mind/, path)
  const {project} = await p.open()
  assert.deepEqual(['note', 'claim', 'choice', 'promise'].map(kind => project.all(kind).length), [2, 1, 1, 1])
  assert.match(await p.call('check'), /The files are sound/)
})

test('the tour of the example names what is there', async () => {
  const text = pages.get('docs/tutorials/looking-around.md'), {project, account} = await (await example('calendar')).open()
  const titles = new Set([...project.entries.values()].map(entry => entry.words?.title ?? entry.title))
  for (const [, name] of text.replace(/\n/g, ' ').matchAll(/\*\*(.+?)\*\*/g)) assert.ok(titles.has(name), name)
  assert.equal(account.needs().rows.length, 5)
  assert.deepEqual(['owed', 'standing'].map(state => project.all('promise').filter(entry => account.stateOf(entry) === state).length), [2, 4])
  const choice = account.choice('choices/chosen-hours')
  assert.deepEqual([choice.options.length, choice.options.at(-1).title, choice.expect], [4, 'Leave things as they are', undefined])
})

test('the page every agent reads is short and names only what exists', async () => {
  const text = pages.get('base/agent.md'), tools = new Set(catalogue.map(tool => tool.name)), topics = await guide('topics')
  assert.ok(text.split(/\s+/).length < 1000, String(text.split(/\s+/).length))
  assert.equal(await guide(), text)
  for (const name of ['before-work', 'note', 'explain', 'choose', 'look-again', 'promise', 'take-back', 'report', 'method']) { assert.ok(text.includes(name), name); assert.match(topics, new RegExp(`^ {2}${name}$`, 'm')); assert.ok((await guide(name)).startsWith('# ')) }
  for (const [, name] of text.matchAll(/`([a-z]+(?:_[a-z]+)+)`/g)) assert.ok(tools.has(name), name)
  const taught = [...pages].filter(([path]) => /^(base|docs\/how-to)\//.test(path)).map(([, text]) => text).join('\n')
  for (const name of tools) assert.ok(taught.includes('`' + name) || taught.includes(`"tool": "${name}"`), `${name} is taught nowhere`)
})

test('every guide is on the map and every channel is on its list', async () => {
  for (const path of pages.keys()) if (/^docs\/(how-to|tutorials|explanation|reference)\//.test(path)) assert.ok(pages.get('docs/README.md').includes(`(${path.slice(5)})`), path)
  for (const {name} of await channels()) {
    assert.ok(pages.get('channels/README.md').includes(`(${name}.md)`), name)
    const {text} = parseEntry(pages.get(`channels/${name}.md`)), parts = sections(text).map(part => part.heading)
    assert.deepEqual(parts, [null, 'Things to pass on', 'The promise to make', 'Limits of this evidence'], name)
  }
})

test('the versions agree', async () => {
  const {version, dependencies, devDependencies} = JSON.parse(await readFile(join(home, 'package.json'), 'utf8')), lock = JSON.parse(await readFile(join(home, 'package-lock.json'), 'utf8'))
  assert.equal(/^## (\d+\.\d+\.\d+)$/m.exec(pages.get('CHANGELOG.md'))[1], version)
  assert.equal(lock.version, version)
  assert.ok(pages.get('docs/how-to/connect.md').includes(`methodologies-field-${version}.tgz`))
  const notices = Object.fromEntries([...pages.get('THIRD_PARTY.md').matchAll(/^\| `([^`]+)` \| ([\d.]+) \| ([^|]+) \|/gm)].map(([, name, version, licence]) => [name, [version, licence.trim()]]))
  assert.deepEqual(Object.fromEntries(Object.entries(notices).map(([name, [version]]) => [name, version])), {...dependencies, ...devDependencies})
  for (const [name, [version, licence]] of Object.entries(notices)) { const at = lock.packages[`node_modules/${name}`]; assert.equal(at.version, version); assert.equal(at.license?.replace(/[()]/g, ''), licence, name) }
})

test('the example is sound and says that it is invented', async () => {
  for (const name of ['calendar']) {
    const p = await example(name)
    assert.match(await p.call('check'), /The files are sound/, name)
    assert.doesNotMatch(await p.call('check'), /worth knowing/, name)
    assert.match((await p.open()).project.about, /invented/, name)
    for (const entry of (await p.open()).project.entries.values()) assert.doesNotMatch(entry.words?.title ?? entry.title, /\?$/, entry.address)
  }
})
