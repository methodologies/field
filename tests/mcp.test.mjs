import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {createInterface} from 'node:readline'
import {after, test} from 'node:test'
import {catalogue} from '../apps/mcp/tools.mjs'
import {example, folder, home} from './help.mjs'

// The server as an agent meets it, over its standard input and output.
const started = []
after(() => started.forEach(child => child.kill()))
function connect(dir, env) {
  const child = spawn(process.execPath, [join(home, 'apps/cli/field.mjs'), 'mcp'], {cwd: dir, env: {...process.env, ...env}, stdio: ['pipe', 'pipe', 'pipe']})
  started.push(child)
  const waiting = [], got = []
  let errors = ''
  child.stderr.on('data', data => { errors += data })
  createInterface({input: child.stdout}).on('line', line => { const message = JSON.parse(line); got.push(message); waiting.splice(0).forEach(wake => wake()) })
  let id = 0
  const send = message => child.stdin.write((typeof message === 'string' ? message : JSON.stringify({jsonrpc: '2.0', ...message})) + '\n')
  const answerTo = async want => { for (;;) { const at = got.findIndex(message => message.id === want); if (at >= 0) return got.splice(at, 1)[0]; await new Promise(done => waiting.push(done)) } }
  const request = (method, params) => { send({id: ++id, method, params}); return answerTo(id) }
  return {send, request, answerTo, tool: async (name, args) => (await request('tools/call', {name, arguments: args})).result, errors: () => errors,
    close: () => new Promise(done => { child.on('close', done); child.stdin.end() })}
}

test('an agent is told what Field is before it calls anything', async () => {
  const p = await example('calendar'), server = connect(p.dir, p.env)
  const {result} = await server.request('initialize', {protocolVersion: '2025-06-18', capabilities: {}, clientInfo: {name: 'test', version: '1'}})
  const {version} = JSON.parse(await readFile(join(home, 'package.json'), 'utf8'))
  assert.deepEqual([result.protocolVersion, result.serverInfo], ['2025-06-18', {name: 'field', version}])
  assert.match(result.instructions, /You need no approval inside the project\.[^]*only through a channel whose page allows it[^]*Give said only when a person said it/)
  assert.equal((await server.request('initialize', {protocolVersion: '1999-01-01'})).result.protocolVersion, '2025-11-25')
  server.send({method: 'notifications/initialized'})
  assert.deepEqual((await server.request('ping')).result, {})
  assert.deepEqual((await server.request('tools/list')).result.tools, JSON.parse(JSON.stringify(catalogue)))
  assert.equal(await server.close(), 0)
  assert.equal(server.errors(), '')
})

test('a refusal is an answer and a mistake in the message is an error', async () => {
  const p = await example('calendar'), server = connect(p.dir, p.env)
  const refused = await server.tool('read', {addresses: ['choices/none']})
  assert.equal(refused.isError, true)
  assert.match(refused.content[0].text, /There is no choices\/none in this project\.\nLook for it with ask\./)
  assert.match((await server.tool('nothing', {})).content[0].text, /There is no tool called nothing/)
  assert.match((await server.tool('ask', {word: 'captions'})).content[0].text, /ask does not take “word”\. It takes words, limit and project/)
  assert.match((await server.tool('ask', {})).content[0].text, /ask needs “words”/)
  assert.equal((await server.request('resources/list')).error.code, -32601)
  server.send('not json')
  assert.equal((await server.answerTo(null)).error.code, -32700)
  server.send('null')
  assert.equal((await server.answerTo(null)).error.code, -32600)
  server.send('[{"jsonrpc":"2.0","id":"a","method":"ping"},{"jsonrpc":"2.0","id":"b","method":"ping"}]')
  assert.deepEqual([(await server.answerTo('a')).result, (await server.answerTo('b')).result], [{}, {}])
  for (const [tool, given] of [['read', {addresses: 'notes/1'}], ['browse', {part: 'claims'}], ['end_promise', {promise: 'promises/practice-count', how: 'keep', text: 'Sent.'}], ['take_back', {note: 'notes/2', sure: 'false'}], ['look_again', {choice: 'choices/practice-week', text: 'x', found: 'held'}]]) {
    const answer = await server.tool(tool, given)
    assert.equal(answer.isError, true, tool)
    assert.doesNotMatch(answer.content[0].text, /error log/, tool)
  }
  assert.match((await server.tool('today', {})).content[0].text, /5 entries need someone/)
  await server.close()
})

test('acts sent together happen one after the other', async () => {
  const p = await example('calendar'), server = connect(p.dir, p.env)
  const answers = await Promise.all(Array.from({length: 5}, (_, n) => server.tool('note', {how: 'told', channel: 'conversations', words: `Thing ${n}.`, from: 'A guest', under: ['promises/support-words']})))
  assert.deepEqual(answers.map(answer => /notes\/(\d+)/.exec(answer.content[0].text)[1]), ['6', '7', '8', '9', '10'])
  await server.close()
})

test('a server with no project can still guide an agent and start one', async () => {
  const dir = await folder(), env = {FIELD_PRIVATE: join(dir, 'private')}, server = connect(dir, env)
  assert.match((await server.tool('today', {})).content[0].text.replace(/\s+/g, ' '), /No Field project was found here.*Start one with start_project/)
  assert.match((await server.tool('guide', {})).content[0].text, /^# Working in Field/)
  assert.match((await server.tool('start_project', {folder: join(dir, 'shelf'), title: 'The lending shelf'})).content[0].text, /^Started /)
  assert.match((await server.tool('today', {project: join(dir, 'shelf')})).content[0].text, /^The lending shelf · /)
  await server.close()
})

test('every tool says what it is for and what each thing it takes means', () => {
  for (const {name, description, inputSchema} of catalogue) {
    assert.match(name, /^[a-z_]+$/)
    assert.ok(description.length > 20 && description.length < 330, name)
    const walk = (schema, at) => { for (const [key, value] of Object.entries(schema.properties ?? {})) { assert.ok(value.description || value.enum || value.items, `${at}.${key}`); walk(value, `${at}.${key}`); if (value.items) walk(value.items, `${at}.${key}`) } }
    walk(inputSchema, name)
    for (const key of inputSchema.required ?? []) assert.ok(inputSchema.properties[key], `${name}.${key}`)
  }
  // An agent carries all of this in every conversation.
  assert.ok(JSON.stringify(catalogue).length < 30_000, String(JSON.stringify(catalogue).length))
})
