import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {access, readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {test} from 'node:test'
import {commands} from '../apps/cli/commands.mjs'
import {example, folder, fresh, home} from './help.mjs'

const run = (args, {dir, env = {}} = {}) => new Promise(done => execFile(process.execPath, [join(home, 'apps/cli/field.mjs'), ...args], {cwd: dir ?? home, env: {...process.env, ...env}},
  (error, out, errors) => done({status: error?.code ?? 0, out, errors})))
const calendar = await example('calendar'), at = {dir: calendar.dir, env: calendar.env}

test('the first command shows what needs someone, from any folder inside the product', async () => {
  const {out, status} = await run([], at)
  assert.equal(status, 0)
  assert.match(out, /^Calendar · 14 October 2026/)
  assert.equal((await run(['today', '--in', join(calendar.dir, 'field', 'notes')], {env: calendar.env})).out, out)
  assert.equal((await run(['--in', calendar.dir], {env: calendar.env})).out, out)
})

test('every command says how it is used', async () => {
  const {out} = await run(['help'])
  for (const [name, {use}] of Object.entries(commands)) {
    assert.ok(out.includes(use), name)
    assert.ok((await run(['help', name])).out.startsWith(use), name)
    if (name !== 'atlas') assert.ok((await run([name, '--help'])).out.startsWith(use), name)
  }
})

test('a command that is not understood says so with a status of its own', async () => {
  for (const [args, says] of [[['nonsense'], /no command called nonsense/], [['today', 'nonsense'], /no command called nonsense/], [['ask'], /What to look for is missing/], [['read', '--word', 'x'], /no option --word/], [['list', 'persons'], /no part called persons/],
    [['list', 'library', '--where', 'Place'], /COLUMN=VALUE/], [['list', 'library', '--view', 'x'], /no view called x/], [['init'], /title is missing/], [['ask', 'x', '--limit'], /needs a value/]]) {
    const {status, errors, out} = await run(args, at)
    assert.deepEqual([status, out], [2, ''], args.join(' '))
    assert.match(errors, says)
  }
})

test('a check that finds a fault ends with one', async () => {
  assert.equal((await run(['check'], at)).status, 0)
  const broken = await example('calendar')
  await broken.write('promises/practice-count.md', (await broken.file('promises/practice-count.md')).replace('"due"', '"deu"'))
  const {status, out} = await run(['check'], {dir: broken.dir, env: broken.env})
  assert.equal(status, 1)
  assert.match(out, /promises\/practice-count: “deu” is not a member here/)
  assert.equal((await run(['read', 'notes/none'], at)).status, 1)
  assert.equal((await run(['today'], {dir: await folder()})).status, 1)
})

test('the same facts come as JSON', async () => {
  const json = async (...args) => JSON.parse((await run([...args, '--json'], at)).out)
  const today = await json('today')
  assert.deepEqual(today.rows.map(row => row.address), ['choices/chosen-hours', 'choices/follow-one-booking', 'promises/practice-count', 'promises/lost-hour', 'choices/guest-suggests'])
  assert.deepEqual(today.rows[0].why.map(reason => reason.because), ['decide', 'new'])
  const [choice] = await json('read', 'choices/practice-week')
  assert.equal(choice.choice.expect.startsWith('At least one therapist'), true)
  assert.deepEqual(choice.promises.map(promise => promise.to).sort(), ['promises/interview-words', 'promises/practice-count'])
  assert.equal((await json('ask', 'gap in a calendar')).groups[0].place, 'understanding')
  assert.equal((await json('list', 'notes')).length, 9)
  assert.deepEqual((await json('list', 'library', '--where', 'Practice=Harbour Practice'))[0].address, 'library/harbour-week')
  assert.deepEqual((await json('check')).faults, [])
  assert.ok((await json('channel')).some(channel => channel.name === 'support'))
  const {errors} = await run(['read', 'notes/none', '--json'], at)
  assert.equal(JSON.parse(errors).error.code, 'no-such-entry')
})

test('a closed note keeps back its words unless they are asked for', async () => {
  const p = await example('calendar'), here = {dir: p.dir, env: p.env}
  await p.call('note', {how: 'told', channel: 'conversations', words: 'The lift was broken again.', from: 'A guest', title: 'Lift broken'})
  for (const args of [['read', 'notes/6'], ['read', 'notes/6', '--json'], ['ask', 'lift']]) assert.doesNotMatch((await run(args, here)).out, /lift was|Lift broken/, args.join(' '))
  assert.match((await run(['read', 'notes/6', '--words'], here)).out, /The lift was broken again/)
})

test('a project and a copy of an example start where they are told to', async () => {
  const dir = await folder(), env = {FIELD_PRIVATE: join(dir, 'private')}
  assert.match((await run(['init', '--title', 'The lending shelf', '--about', 'Tools on one street'], {dir, env})).out, /^Started /)
  assert.match((await run([], {dir, env})).out, /^The lending shelf[^]*Nothing needs anyone today/)
  assert.match((await run(['init', '--title', 'Again'], {dir, env})).errors, /already\s+a\s+field\/\s+folder/)
  assert.match((await run(['example'], {dir, env})).out, /one example, calendar\. Everyone in it is invented/)
  assert.equal((await run(['example', 'calendar', join(dir, 'copy')], {dir, env})).status, 0)
  assert.match((await run(['read', 'notes/4', '--in', join(dir, 'copy')], {dir, env})).out, /There were forty free times/)
  assert.equal((await run(['example', 'nowhere', join(dir, 'x')], {dir, env})).status, 1)
  await assert.rejects(access(join(dir, 'x')))
})

test('connecting prints a command that starts the server for this project', async () => {
  const {out} = await run(['connect'], at)
  const {mcpServers: {field}} = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1))
  assert.equal(field.command, 'node')
  assert.match(field.args[0], /apps[\\/]cli[\\/]field\.mjs$/)
  assert.deepEqual(field.args.slice(1, 3), ['mcp', '--in'])
  assert.deepEqual(field.env, {FIELD_PRIVATE: at.env.FIELD_PRIVATE})
  assert.ok(out.includes('claude mcp add field --env FIELD_PRIVATE='))
  assert.match(out, /tell me what needs someone/)
  const p = await fresh(), first = (await run(['connect'], {dir: p.dir, env: {FIELD_PRIVATE: ''}})).out
  assert.ok(first.includes('claude mcp add field -- node '))
  assert.match(first, /rewrite the first claim with me/)
})

test('a channel adds the signs that a present choice is wrong', async () => {
  const {out} = await run(['channel', 'support'], at)
  assert.match(out, /^# Support/)
  assert.match(out, /## Signs to listen for[^]*Let people arrange a time without the whole page \(choices\/guest-suggests\)\n {2}Someone says that a suggested time made them feel they owed an answer/)
  assert.equal((await run(['channel', 'nobody'], at)).status, 1)
  assert.equal(JSON.parse((await run(['channel', 'support', '--json'], at)).out).name, 'support')
  for (const args of [['open', '--port', 'x'], ['list', 'constructor']]) assert.equal((await run(args, at)).status, 2, args.join(' '))
})

test('the version says which edition this is', async () => {
  const {version} = JSON.parse(await readFile(join(home, 'package.json'), 'utf8')), {out} = await run(['--version'])
  assert.ok(out.startsWith(`field ${version}, `), out)
  assert.match(out, /, (a working copy|edition [0-9a-f]{12})\n$/)
})

test('an Atlas command runs on the claims of the project', async () => {
  const {out, status} = await run(['atlas', 'validate'], at)
  assert.equal(status, 0, out)
})

test('a tool records what it sent with one command', async () => {
  const p = await example('calendar', {moving: true}), here = {dir: p.dir, env: p.env}
  assert.match((await run(['sent', 'support', 'support_reply', '--count', '2', '--for', 'promises/lost-hour'], here)).out, /channels\/support\. support_reply went out 2 times today/)
  assert.equal(JSON.parse(await p.file('sent/support.json')).at(-1).for, 'promises/lost-hour')
  assert.equal((await run(['sent', 'support'], here)).status, 2)
  assert.equal((await run(['sent', 'support', 'support_reply', '--count', '0'], here)).status, 2)
  assert.equal((await run(['sent', 'pigeon', 'letter'], here)).status, 1)
  const {recordSent} = await import('../core/index.mjs')
  assert.equal((await recordSent(p.dir, {channel: 'apps', did: 'release_flag'}, {env: p.env})).act, 'sent')
})
