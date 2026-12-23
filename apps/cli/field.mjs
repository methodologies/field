#!/usr/bin/env node
import {spawn} from 'node:child_process'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {accountOf, ask, cell, checkProject, copyExample, examples, FieldError, init, listenFor, nameOf, openProject, readChoice, recordSent, rowsOf, channel, channels, show} from '../../core/index.mjs'
import {stop} from '../../core/basics.mjs'
import {guide, channelText} from '../mcp/tools.mjs'
import {commands, everywhere} from './commands.mjs'

const home = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const say = text => process.stdout.write(text.trimEnd() + '\n')

function readLine(args, {one = [], many = [], flags = []} = {}) {
  const options = {}, rest = [], values = [...one, ...many, 'in', 'on'], known = [...values, ...flags, 'json']
  for (let n = 0; n < args.length; n++) {
    if (args[n] === '--') { rest.push(...args.slice(n + 1)); break }
    if (!/^--[a-z]/.test(args[n])) { rest.push(args[n]); continue }
    const [name, given] = args[n].slice(2).split(/=([^]*)/)
    if (!known.includes(name)) stop('usage', args[n], `There is no option --${name} here.`, `The options are ${known.map(name => '--' + name).join(', ')}.`)
    if (!values.includes(name)) { options[name] = true; continue }
    const value = given ?? args[++n]
    if (value === undefined) stop('usage', `--${name}`, `--${name} needs a value.`)
    if (many.includes(name)) (options[name] ??= []).push(value)
    else options[name] = value
  }
  return {options, rest}
}

const helpText = () => ['Field maintains a view of the world a product works in: the things people told us and the things we read or counted, our claims, our decisions and our promises.', '',
  ...Object.values(commands).flatMap(({use, does}) => [`  ${use}`, show.wrap(does, 6)]), '', 'With any command', ...Object.entries(everywhere).flatMap(([name, does]) => [`  ${name}`, `      ${does}`])].join('\n')
const helpFor = name => [commands[name].use, show.wrap(commands[name].does, 2), ...(commands[name].more ? ['', ...commands[name].more.map(option => '  ' + option)] : [])].join('\n')

async function version() {
  const {version} = JSON.parse(await readFile(join(home, 'package.json'), 'utf8')), build = await readFile(join(home, 'edition.json'), 'utf8').then(JSON.parse, () => undefined)
  return `field ${version}${build ? `, edition ${build.identity.slice(0, 12)}` : ', a working copy'}`
}

const brief = entry => ({address: entry.address, title: nameOf(entry)})
const rowData = ({entry, why, day, late}) => ({...brief(entry), day, late, why: why.map(({grounds, offers, ...rest}) => ({...rest, ...(grounds ? {grounds: grounds.map(({to, uri, moved, since}) => ({to, uri, moved, since}))} : {}), ...(offers ? {offers: offers.map(({entry, why, day}) => ({...brief(entry), why, day}))} : {})}))})
function entryData(entry, project, account, words) {
  const shut = account.isClosed(entry) && !words, {promises, closed} = account.binding(entry.address)
  return {...brief(entry), ...(shut ? {title: entry.title} : {}), kind: entry.kind, state: account.stateOf(entry), promises: promises.map(({to, via}) => ({to, title: project.get(to)?.title, via})), closed,
    ...(entry.head ? {facts: {...(shut ? {} : entry.words?.head), ...entry.head}} : {}), ...(shut ? {} : {text: entry.words?.text ?? entry.text}), limits: entry.limits, ...(entry.kind === 'choice' ? {choice: readChoice(entry)} : {}),
    ...(entry.pages ? {type: entry.type, properties: entry.properties, tags: entry.tags, pages: entry.pages.map(page => `${entry.address}/${page.id}`)} : {}),
    stands: account.grounds(entry.address).map(({entry, ...ground}) => ground), new: account.offersTo(entry.address).filter(offer => offer.waits).map(({from, why}) => ({from, why})), used: account.rests(entry.address).map(({from, why, way}) => ({from, why, way}))}
}

async function run([name = 'today', ...args]) {
  if (['--version', '-v'].includes(name)) return say(await version())
  if (['--help', '-h', 'help'].includes(name)) return say(Object.hasOwn(commands, args[0] ?? '') ? helpFor(args[0]) : helpText())
  if (name.startsWith('--')) return run(['today', name, ...args])
  if (!Object.hasOwn(commands, name)) stop('usage', name, `There is no command called ${name}.`, 'Run “field help” to see them all.')
  if (args.includes('--help') && name !== 'atlas') return say(helpFor(name))
  if (name === 'atlas') return atlas(args)
  const {options, rest} = readLine(args, commands[name].takes), print = (value, text) => say(options.json ? JSON.stringify(value, null, 2) : text())
  const need = what => rest[0] ?? stop('usage', name, `${what} is missing.`, commands[name].use)

  if (name === 'guide') return say(await guide(rest[0], {dir: options.in}))
  if (name === 'mcp') { const {serveMCP} = await import('../mcp/server.mjs'); return serveMCP({dir: options.in ?? process.cwd()}) }
  if (name === 'init') return say(`Started ${await init(rest[0] ?? options.in ?? '.', {title: options.title ?? stop('usage', 'init', 'The title is missing.', commands.init.use), about: options.about})}\n\nThe first claim says that nobody has written down what the product takes for granted. Rewriting it is the first thing to do with your agent.\n“field connect” prints how to connect one.`)
  if (name === 'example') {
    if (!rest.length) return say(`There is one example, ${(await examples()).join(' and ')}. Everyone in it is invented.\nfield example NAME FOLDER copies it.`)
    const folder = rest[1] ?? stop('usage', name, 'The folder to copy it to is missing.', commands.example.use)
    return say(`Copied to ${await copyExample(rest[0], folder)}\nRun “field open --in ${folder}” to look around.`)
  }
  if (name === 'channel' && !rest.length) { const all = await channels(await openProject(options.in).catch(() => undefined)); return print(all, () => all.map(({name, own}) => name + (own ? ', this project’s own' : '')).join('\n')) }

  const project = await openProject(options.in, {on: options.on}), account = accountOf(project)
  const entryAt = address => project.get(address) ?? stop('no-such-entry', address, `There is no ${address} in this project.`, 'Look for it with “field ask”.')
  if (name === 'today') {
    if (rest.length) stop('usage', rest[0], `There is no command called ${rest[0]}.`, 'Run “field help” to see them all.')
    const needed = account.needs()
    return print({on: needed.on, rows: needed.rows.map(rowData), later: needed.later.map(entry => ({...brief(entry), day: entry.head.due})), unseen: needed.unseen}, () => show.today(project, needed))
  }
  if (name === 'ask') { need('What to look for'); const found = ask(project, account, rest.join(' '), {limit: Number(options.limit) || 5}); return print(found, () => show.answers(found, project, account)) }
  if (name === 'read') { need('An address'); return print(rest.map(at => entryData(entryAt(at), project, account, options.words)), () => rest.map(at => show.whole(entryAt(at), project, account, options)).join(`\n\n${'═'.repeat(40)}\n\n`)) }
  if (name === 'check') { const result = await checkProject(project, account); print(result, () => show.checked(result, account.needs())); process.exitCode = result.faults.length ? 1 : 0; return }
  if (name === 'sent') {
    if (options.on) stop('usage', '--on', 'Something is recorded on the day it went out, so this command takes no other day.', commands.sent.use)
    need('The channel'); const did = rest.slice(1).join(' ') || stop('usage', name, 'What was done is missing.', commands.sent.use), count = options.count === undefined ? 1 : /^[1-9]\d{0,6}$/.test(options.count) ? Number(options.count) : stop('usage', '--count', `${options.count} is not a whole number above zero.`)
    const act = await recordSent(project.root, {channel: rest[0], did, count, for: options.for})
    return print({channel: rest[0], did, count, for: options.for}, () => show.done(act))
  }
  if (name === 'channel') { const page = await channel(rest[0], project); return print({...page, wrong: listenFor(project, account).map(({entry, wrong}) => ({...brief(entry), wrong}))}, () => channelText(page, project, account)) }
  if (name === 'open' && options.port !== undefined && !(/^\d{1,5}$/.test(options.port) && Number(options.port) < 65536)) stop('usage', '--port', `${options.port} is not a port.`, 'Give a number up to 65535, or leave it out.')
  if (name === 'open') { const {serve} = await import('../explorer/server.mjs'); return serve({dir: project.root, on: options.on, port: Number(options.port ?? 0), browser: !options['no-browser'], say}) }
  if (name === 'connect') return say(connect(project))
  const part = rest[0]
  if (part === 'library') return library(project, options, print)
  if (part && !Object.hasOwn(show.lists, part)) stop('usage', part, `There is no part called ${part}.`, commands.list.use)
  const parts = part ? [part] : Object.keys(show.lists), kinds = {notes: 'note', understanding: 'claim', choices: 'choice', promises: 'promise', people: 'group', channels: 'channel'}
  print(parts.flatMap(part => project.all(kinds[part])).map(entry => ({...brief(entry), state: account.stateOf(entry)})), () => parts.map(name => (part ? '' : `${name.toUpperCase()}\n\n`) + (show.lists[name](project, account) || 'Nothing yet.')).join('\n\n'))
}

function library(project, options, print) {
  const {library} = project, filters = Object.fromEntries((options.where ?? []).map(part => { const at = part.indexOf('='); if (at < 1) stop('usage', '--where', 'Write --where as COLUMN=VALUE.'); return [part.slice(0, at), part.slice(at + 1)] }))
  if (options.view && !library.views.some(view => view.id === options.view)) stop('usage', '--view', `There is no view called ${options.view}.`, `The views are ${library.views.map(view => view.id).join(', ') || 'none yet'}.`)
  const table = rowsOf(library, {view: options.view, filters, sort: options.sort, descending: options.descending}), shown = table.columns.filter(column => column !== 'Title')
  print(table.rows.map(item => ({address: `library/${item.id}`, ...Object.fromEntries(table.columns.map(column => [column, cell(item, column)]))})), () => [...(library.views.length ? [`Views: ${library.views.map(view => view.id).join(', ')}`, ''] : []),
    ...table.rows.map(item => `${show.wrap(item.title, 2, 0)}\n  library/${item.id}${shown.map(column => [column, [].concat(cell(item, column) ?? []).join(', ')]).filter(([, value]) => value !== '').map(([column, value]) => `\n  ${column}: ${value}`).join('')}`), '', `${table.rows.length} of ${library.items.size} reports`].join('\n'))
}

function connect(project) {
  const quoted = part => /\s/.test(part) ? JSON.stringify(part) : part, program = fileURLToPath(import.meta.url), args = [program, 'mcp', '--in', project.product]
  // An agent starts the server without the variables of this terminal.
  const env = process.env.FIELD_PRIVATE ? {FIELD_PRIVATE: resolve(process.env.FIELD_PRIVATE)} : undefined
  return ['Claude Code, in this product’s folder', '', `  claude mcp add field ${env ? `--env ${quoted(`FIELD_PRIVATE=${env.FIELD_PRIVATE}`)} ` : ''}-- node ${args.map(quoted).join(' ')}`, '', 'Any other agent that takes a server as JSON', '',
    JSON.stringify({mcpServers: {field: {command: 'node', args, ...(env ? {env} : {})}}}, null, 2).split('\n').map(line => '  ' + line).join('\n'), '',
    `Then ask the agent to “read the Field guide and ${project.entries.size > 1 ? 'tell me what needs someone' : 'rewrite the first claim with me'}”.`].join('\n')
}

async function atlas(args) {
  const at = args.indexOf('--in'), dir = at < 0 ? undefined : args.splice(at, 2)[1], project = await openProject(dir)
  const program = join(dirname(createRequire(import.meta.url).resolve('@methodologies/atlas/package.json')), 'apps/cli/src/cli.mjs')
  const child = spawn(process.execPath, [program, '--root', join(project.root, project.folder), '--allow-source-root', project.product, ...args], {stdio: 'inherit'})
  process.exitCode = await new Promise(done => child.on('close', code => done(code ?? 1)))
}

try { await run(process.argv.slice(2)) }
catch (error) {
  if (!(error instanceof FieldError)) throw error
  process.stderr.write(process.argv.includes('--json') ? JSON.stringify({error: {code: error.code, at: error.at, says: error.says, fix: error.fix}}, null, 2) + '\n' : show.problem(error) + '\n')
  process.exitCode = error.code === 'usage' ? 2 : 1
}
