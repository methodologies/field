import assert from 'node:assert/strict'
import {readFile, readdir, rm, stat, writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {test} from 'node:test'
import {privateRoot, runsOf, sharedRun} from '../core/private.mjs'
import {example, fresh} from './help.mjs'

test('the store is readable by one person and says what it is', async () => {
  const p = await fresh({title: 'The lending shelf'})
  await p.call('note', {how: 'told', channel: 'conversations', words: 'I mind having to ask.', from: 'Someone who lends'})
  const folder = join(p.env.FIELD_PRIVATE, p.store)
  if (process.platform !== 'win32') {
    assert.equal((await stat(folder)).mode & 0o777, 0o700)
    assert.equal((await stat(join(folder, 'notes', '1.md'))).mode & 0o777, 0o600)
  }
  const about = await readFile(join(folder, 'about.txt'), 'utf8')
  assert.match(about, /Project: The lending shelf/)
  assert.match(about, /can take them back/)
  assert.match(p.store, /^the-lending-shelf-[a-z2-9]{12}$/)
})

test('the store has a place of its own on every system', () => {
  assert.equal(privateRoot({FIELD_PRIVATE: '/elsewhere'}), '/elsewhere')
  if (process.platform === 'darwin') assert.match(privateRoot({}), /Library\/Application Support\/Field$/)
  if (process.platform === 'linux') assert.equal(privateRoot({XDG_DATA_HOME: '/data'}), '/data/field')
})

test('two projects with one name never share a store', async () => {
  const [one, two] = [await fresh({title: 'Same'}), await fresh({title: 'Same'})]
  assert.notEqual(one.store, two.store)
})

test('six words in a row are found and a paraphrase is not', () => {
  const runs = runsOf('I never open links people send me. I look at the picture and I go.')
  assert.equal(sharedRun(runs, 'One guest says they never open links people send me, which is plain.'), 'never open links people send me')
  assert.equal(sharedRun(runs, 'A guest goes by the picture and ignores every link.'), undefined)
  assert.equal(sharedRun(runsOf('I don’t open them. I look at the picture and go.'), 'She said: “I don\'t open them. I look at it.”'), "i don't open them i look at")
})

test('our own sentences that repeat private words are pointed out as they are written', async () => {
  const p = await example('calendar')
  assert.match(await p.call('explain', {claim: 'understanding/by-hand', text: 'One host said, “I write three times that suit me, and wait.”'}), /repeat something private from\s+notes\/2: “i write three times that\s+suit me”/i)
  assert.match(await p.call('check'), /repeats-private-words/)
  assert.match(await p.call('take_back', {note: 'notes/2'}), /understanding\/by-hand repeats these words:/)
})

test('no list, answer or file of facts shows anything of a closed note', async () => {
  const p = await fresh()
  await p.call('note', {how: 'told', channel: 'conversations', words: 'I was let go from the bakery in March. Nobody at home knows.', from: 'A baker on Mill Lane', bears: [{to: 'understanding/assumption'}]})
  for (const [tool, given] of [['today', {}], ['browse', {part: 'notes'}], ['read', {addresses: ['notes/1', 'understanding/assumption']}], ['ask', {words: 'bakery baker March'}], ['check', {}]]) assert.doesNotMatch(await p.call(tool, given), /let go|baker on|at home|4 January 2027\b.*baker/i, tool)
})

test('whoever told us something is never a way to gather what they said', async () => {
  const p = await example('calendar')
  const {project} = await p.open(), from = project.get('notes/2').words.head.from
  assert.doesNotMatch(await p.call('ask', {words: from.split(' ').filter(word => word.length > 6).join(' ') || from}), new RegExp(`From: ${from}`))
  const read = await p.call('read', {addresses: ['promises/interview-words']})
  assert.match(read.replace(/\s+/g, ' '), /2 things someone told us\. Each of them names this promise, and they are not listed together/)
  assert.doesNotMatch(read, /notes\/[23]/)
})

test('words that look like the top of a file can be read, corrected and taken back', async () => {
  const p = await fresh()
  await p.call('promise', {said: 'Yes, promise that.', title: 'Use it to decide what the page does', for: 'Anyone', standing: true, id: 'use'})
  for (const [n, words] of ['---\nI never open links.', '***', '-- so there', 'One\u2028two', '# A title\n\n~~~\nopen', '⭐⭐⭐⭐⭐\nLovely.'].entries()) {
    const note = `notes/${n + 1}`
    await p.call('note', {how: 'told', channel: 'conversations', words, from: 'A guest', under: ['promises/use']})
    assert.ok((await p.call('read', {addresses: [note]})).includes(words.split('\n').at(-1)), words)
    await p.call('correct', {note, words: words + ' Or not.'})
    await p.call('take_back', {note, sure: true})
    await assert.rejects(p.told(n + 1), {code: 'ENOENT'})
  }
  assert.match(await p.call('check'), /The files are sound/)
})

test('a private file that was damaged can still be taken back', async () => {
  const p = await example('calendar')
  await writeFile(join(p.env.FIELD_PRIVATE, 'calendar', 'notes', '2.md'), '---\n{"on": "2026-')
  assert.match(await p.call('take_back', {note: 'notes/2', sure: true}), /Removed/)
  await assert.rejects(readFile(join(p.env.FIELD_PRIVATE, 'calendar', 'notes', '2.md')), {code: 'ENOENT'})
})

test('taking back on a machine without the words does not say that they are gone', async () => {
  const p = await example('calendar'), away = {...p.env, FIELD_PRIVATE: join(p.dir, 'elsewhere')}, {call} = await import('../apps/mcp/tools.mjs')
  assert.match((await call('take_back', {note: 'notes/2', sure: true}, {dir: p.dir, env: away})).replace(/\s+/g, ' '), /not on this machine, so they are not removed yet/)
  assert.match(await p.call('take_back', {note: 'notes/2', sure: true}), /removed for good/)
  await assert.rejects(readFile(join(p.env.FIELD_PRIVATE, 'calendar', 'notes', '2.md')), {code: 'ENOENT'})
})

test('a passage that retells somebody goes with their words, also from a choice that was made', async () => {
  const p = await fresh()
  await p.call('promise', {said: 'Yes, promise that.', title: 'Use it to decide what the page does', for: 'Anyone on the street', standing: true, id: 'use'})
  await p.call('note', {how: 'told', channel: 'conversations', words: 'I do not mind lending the drill. I mind having to ask for it back.', from: 'Someone who lends', under: ['promises/use']})
  await p.call('explain', {title: 'Asking is the hard part', text: 'One lender minds asking for a thing back. Lending is easy.', stands: [{to: 'notes/1'}], under: 'understanding/assumption', id: 'asking'})
  await p.call('choose', {title: 'Send a message', for: 'Borrowers', decides: 'The owner', expect: 'It helps the lender\nwho minds asking.', stands: [{to: 'understanding/asking', why: 'The lender minds asking.'}], id: 'message'})
  await p.call('decide', {choice: 'choices/message', said: 'Yes.', look: '2027-03-01'})
  assert.match((await p.call('take_back', {note: 'notes/1'})).replace(/\s+/g, ' '), /Read understanding\/asking and choices\/message for one before you go on/)
  const strike = [{from: 'choices/message', words: 'the lender who minds asking'}, {from: 'choices/message', words: 'The lender minds asking.'}, {from: 'understanding/asking', words: 'One lender minds asking for a thing back.'}]
  assert.equal((await p.refused('take_back', {note: 'notes/1', strike: [{from: 'choices/message', words: 'something else'}], sure: true})).code, 'no-such-passage')
  // A decision that was made loses a passage and never gets another one.
  assert.match((await p.refused('take_back', {note: 'notes/1', strike: [{from: 'choices/message', words: 'It helps', instead: 'It never helps'}], sure: true})).says, /taken out of it and not replaced/)
  assert.match(await p.told(1), /drill/)
  await p.call('take_back', {note: 'notes/1', strike, sure: true})
  const choice = await p.file('choices/message.md'), claim = await p.file('understanding/trees/world/points/asking.md')
  assert.doesNotMatch(choice + claim, /minds asking/i)
  assert.match(choice, /"struck": \[\n {4}"2027-01-04"[^]*It helps \[Taken out on 4 January 2027, because the words of notes\/1 were taken back\.\]\./)
  assert.match(claim, /\[Taken out on 4 January 2027, because the words of notes\/1 were taken back\.\] Lending is easy\./)
  assert.match(await p.call('check'), /The files are sound/)
  assert.match((await p.call('read', {addresses: ['choices/message']})).replace(/\s+/g, ' '), /A passage was taken out: 4 January 2027/)
  // Something found later goes the same way.
  await p.call('take_back', {note: 'notes/1', strike: [{from: 'understanding/asking', words: 'Asking is the hard part', instead: 'Lending has a cost'}], sure: true})
  assert.match(await p.file('understanding/trees/world/points/asking.md'), /# Lending has a cost/)
  // It is no way to change a decision for any other reason.
  await p.write('choices/message.md', choice.replace('It helps', 'It never helps'))
  assert.equal((await p.refused('take_back', {note: 'notes/1', strike: [{from: 'choices/message', words: 'It never helps'}], sure: true})).code, 'first-words-changed')
})

test('a promise made with a note says to whom without giving anybody away', async () => {
  const p = await fresh()
  assert.match((await p.refused('note', {how: 'told', channel: 'conversations', words: 'I look for other work.', from: 'The night baker on Mill Lane', promises: [{said: 'Yes, promise that.', title: 'Use it to decide what the page does', standing: true}]})).says, /in words that give nobody away/)
  assert.match((await p.call('note', {how: 'told', channel: 'conversations', words: 'My brother keeps a ladder behind the bakery.', from: 'A guest', promises: [{said: 'Yes, promise that.', title: 'Never tell anyone that my brother keeps a ladder behind the bakery', for: 'A guest', standing: true}]})).replace(/\s+/g, ' '), /repeats their own words: “my brother keeps a ladder behind the bakery”/)
})

test('the example keeps to the rule it shows', async () => {
  assert.doesNotMatch(await (await example('calendar')).call('check'), /repeats-private-words/)
})

test('a machine without the words still opens the project', async () => {
  const p = await example('calendar')
  await rm(p.env.FIELD_PRIVATE, {recursive: true})
  assert.match(await p.call('check'), /The files are sound/)
  assert.match(await p.call('check'), /words-elsewhere/)
  assert.match(await p.call('today'), /The words and the days of 5\s+notes\s+are\s+not\s+on\s+this\s+machine/)
  assert.equal((await p.refused('correct', {note: 'notes/1', words: 'Other.'})).code, 'words-elsewhere')
  // They can still be taken back here, and the other machine is told by Git.
  assert.match(await p.call('take_back', {note: 'notes/2', sure: true}), /Removed/)
})

test('words with no place in the project are pointed out', async () => {
  const p = await example('calendar')
  await rm(join(p.root, 'notes', '4.md'))
  assert.match(await p.call('check'), /notes\/4 \(private words\)[^]*no-place/)
  // The number is not given to somebody else.
  assert.match(await p.call('note', {how: 'told', channel: 'conversations', words: 'Another thing.', from: 'A guest'}), /notes\/6/)
})

test('the words of a note never reach the project, whichever act they pass through', async () => {
  const p = await fresh(), secret = 'my brother keeps a ladder behind the bakery'
  await p.call('promise', {said: 'Yes, promise that.', title: 'Use it to decide what the page does', for: 'Anyone on the street', standing: true, id: 'use'})
  await p.call('note', {how: 'told', channel: 'conversations', words: secret, from: 'Someone who lends', title: `About ${secret}`, remark: `They said ${secret}.`, bears: [{to: 'understanding/assumption', why: `Because ${secret}`}]})
  await p.call('put_under', {to: 'notes/1', promises: ['promises/use']})
  await p.call('bears_on', {note: 'notes/1', to: 'understanding/assumption', why: secret}).catch(() => {})
  assert.equal((await p.refused('correct', {note: 'notes/1', words: secret + ', or did'})).at, 'remark')
  await p.call('correct', {note: 'notes/1', words: secret + ', or did', remark: ''})
  assert.doesNotMatch(await p.told(1), /They said/)
  const look = async () => { for (const file of (await readdir(p.root, {recursive: true, withFileTypes: true})).filter(file => file.isFile())) assert.doesNotMatch(await readFile(join(file.parentPath, file.name), 'utf8'), /ladder|bakery|brother/, file.name) }
  await look()
  await p.call('take_back', {note: 'notes/1', sure: true})
  await look()
  for (const file of (await readdir(p.env.FIELD_PRIVATE, {recursive: true, withFileTypes: true})).filter(file => file.isFile())) assert.doesNotMatch(await readFile(join(file.parentPath, file.name), 'utf8'), /ladder|bakery|brother/, file.name)
})

test('something published can be removed, and Git is named as the place that keeps it', async () => {
  const p = await example('calendar')
  assert.match(await p.call('take_back', {note: 'notes/dentist-page'}), /Git and any other copy of the folder\s+still hold it/)
  await p.call('take_back', {note: 'notes/dentist-page', sure: true})
  assert.match(await p.file('notes/dentist-page.md'), /# Taken back\n\nThis was withdrawn on 14 October 2026/)
  assert.match(await p.call('check'), /The files are sound/)
})
