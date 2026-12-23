import assert from 'node:assert/strict'
import {readFile, readdir, stat, utimes, writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {test} from 'node:test'
import {accountOf, acts, checkProject, openProject} from '../core/index.mjs'
import {example, fresh} from './help.mjs'

const all = async root => Object.fromEntries(await Promise.all((await readdir(root, {recursive: true, withFileTypes: true})).filter(file => file.isFile()).map(async file => { const at = join(file.parentPath, file.name); return [at, await readFile(at, 'utf8')] })))

test('a preview shows the exact words and keeps nothing', async () => {
  const p = await example('calendar'), before = await all(p.dir), given = {how: 'told', channel: 'support', words: 'The board said screen four.', from: 'A guest who wrote to support', under: ['promises/support-words']}
  const seen = await p.call('note', {...given, preview: true})
  assert.match(seen, /Nothing is kept yet/)
  assert.deepEqual(await all(p.dir), before)
  await p.call('note', given)
  const after = await all(p.dir), added = Object.keys(after).filter(path => !(path in before)), {privateFolder} = await import('../core/private.mjs')
  assert.deepEqual(added.sort(), [join(p.root, 'notes', '6.md'), join(privateFolder('calendar', p.env), 'about.txt'), join(privateFolder('calendar', p.env), 'notes', '6.md')].sort())
  for (const path of added.filter(path => path.endsWith('6.md'))) assert.ok(seen.includes(after[path].trimEnd()), path)
})

test('every tool that writes takes a preview, except the one that has its own', async () => {
  const {catalogue} = await import('../apps/mcp/tools.mjs')
  const writes = catalogue.filter(tool => !tool.annotations.readOnlyHint).map(tool => tool.name)
  assert.deepEqual(writes.filter(name => !catalogue.find(tool => tool.name === name).inputSchema.properties.preview), ['take_back', 'start_project'])
})

test('nothing is written when a file changed after it was read', async () => {
  const p = await example('calendar'), {project, account} = await p.open()
  const act = acts.setAside(project, account, 'notes/4', 'choices/guest-suggests', 'It says nothing new.')
  await p.write('notes/4.md', (await p.file('notes/4.md')).replace('taken', 'taken') + '\n')
  await assert.rejects(acts.save(project, act), {code: 'changed'})
  const note = await acts.promise(project, account, {said: 'Yes.', title: 'Write to them', for: 'A guest', id: 'write'})
  await acts.save(project, note)
  await assert.rejects(acts.save(project, note), {code: 'changed'})
})

test('an act can be undone until something else touches the same files', async () => {
  const p = await example('calendar'), before = await all(p.root), {project, account} = await p.open()
  const undo = await acts.save(project, acts.keep(project, account, 'promises/practice-count', 'Told the editor.'))
  assert.notDeepEqual(await all(p.root), before)
  await acts.save(project, undo)
  assert.deepEqual(await all(p.root), before)
  const again = await acts.save(project, acts.keep(project, account, 'promises/practice-count', 'Told the editor.'))
  await p.write('promises/practice-count.md', (await p.file('promises/practice-count.md')) + '\nMore.\n')
  await assert.rejects(acts.save(project, again), {code: 'changed'})
})

test('two agents writing at once both get through, one after the other', async () => {
  const p = await fresh()
  await Promise.all(Array.from({length: 8}, (_, n) => p.call('promise', {said: 'Yes, promise that.', title: `Promise number ${n}`, for: 'A guest', id: `p${n}`})))
  const {project} = await p.open()
  assert.equal(project.all('promise').length, 8)
  // Notes that ask for a number at the same moment each get their own.
  await Promise.all(Array.from({length: 4}, (_, n) => p.call('note', {how: 'told', channel: 'conversations', words: `Words ${n}.`, from: 'A guest'})))
  assert.deepEqual((await p.open()).project.all('note').map(entry => entry.words.text).sort(), ['Words 0.', 'Words 1.', 'Words 2.', 'Words 3.'])
  assert.ok(!(await readdir(p.root)).includes('.writing'))
})

test('a lock left by a machine that stopped does not hold forever', async () => {
  const p = await fresh(), lock = join(p.root, '.writing')
  await writeFile(lock, '')
  const old = new Date(Date.now() - 60_000)
  await utimes(lock, old, old)
  await p.call('promise', {said: 'Yes, promise that.', title: 'Write to them', for: 'A guest'})
  await assert.rejects(stat(lock), {code: 'ENOENT'})
})

test('an entry with a part nobody can read is never written over', async () => {
  const p = await example('calendar')
  await p.write('notes/dentist-page.md', (await p.file('notes/dentist-page.md')).replace('"from"', '"form"'))
  assert.equal((await p.refused('bears_on', {note: 'notes/dentist-page', to: 'understanding/empty-slot'})).code, 'unreadable')
  await p.write('promises/practice-count.md', (await p.file('promises/practice-count.md')).replace(/"due": "[^"]+"/, '"due": ["2026-10-15"]'))
  assert.match(await p.call('check'), /promises\/practice-count: “due” holds/)
  assert.match(await p.call('today'), /Tell the practice what the count showed/)
  assert.equal((await p.refused('end_promise', {promise: 'promises/practice-count', how: 'kept', text: 'Told them.'})).code, 'unreadable')
})

test('entries that are based on each other are refused', async () => {
  const p = await fresh()
  await p.call('explain', {title: 'People lend', text: 'They do.', under: 'understanding/assumption', id: 'lend'})
  await p.call('choose', {title: 'Send a message', for: 'Borrowers', decides: 'The owner', expect: 'It helps.', stands: [{to: 'understanding/lend', why: 'It says that they lend.'}], id: 'message'})
  assert.equal((await p.refused('explain', {claim: 'understanding/lend', stands: [{to: 'choices/message'}]})).code, 'loop')
})

test('a choice reads back as it was given or is refused', async () => {
  const p = await fresh(), given = {title: 'A', for: 'B', decides: 'C'}
  for (const more of [{options: [{title: 'This', text: '### Its cost\n\nTime.'}, {title: 'Leave it'}]}, {expect: 'It helps.\n\n## And then\n\nMore.'}, {expect: 'It helps.', wrong: '```\nopen'}]) assert.equal((await p.refused('choose', {...given, ...more})).code, 'wrong-value', JSON.stringify(more))
  await p.call('choose', {...given, options: [{title: 'Support C#'}, {title: 'Leave it'}], expect: 'It helps.', id: 'a'})
  await p.call('decide', {choice: 'choices/a', option: 'Support C#', said: 'Yes.', look: '2027-03-01'})
  assert.match((await p.refused('look_again', {choice: 'choices/a', text: '```\nopen', found: ['held'], next: '2027-04-01'})).says, /not closed/)
  await p.call('look_again', {choice: 'choices/a', text: 'First.', found: ['wrong'], next: '2027-04-01'})
  await p.call('look_again', {choice: 'choices/a', text: 'Second.', found: ['held'], next: '2027-04-01'})
  assert.match(await p.call('read', {addresses: ['choices/a']}), /We were wrong\. An agent found this\.\n\nFirst\.[^]*It went as expected\. An agent found this\.\n\nSecond\./)
})

test('a damaged claim is said and nothing else is called gone', async () => {
  const p = await example('calendar'), path = 'understanding/trees/time/points/empty-slot.md'
  await p.write(path, '<<<<<<< ours\n' + await p.file(path))
  assert.match((await p.call('today')).replace(/\s+/g, ' '), /The claims cannot be read/)
  assert.doesNotMatch(await p.call('today'), /is gone/)
  assert.match(await p.call('correct', {note: 'notes/5', words: 'A client booked half past five.'}), /Kept/)
})

test('a choice is refused while something under it has changed', async () => {
  const p = await example('calendar')
  await p.call('explain', {claim: 'understanding/by-hand', text: 'One writes three times. Another blocks an hour.'})
  assert.equal((await p.refused('decide', {choice: 'choices/guest-suggests', option: '3', said: 'Leave it.', look: '2027-01-01'})).code, 'moved')
  await p.call('choose', {choice: 'choices/guest-suggests', reread: true})
  assert.match(await p.call('decide', {choice: 'choices/guest-suggests', option: '3', said: 'Leave it.', look: '2027-01-01'}), /We took “Leave things as they are”[^]*1 new thing may affect this and nobody has used it or set it aside: notes\/4/)
})

test('an option is taken by its name or its number', async () => {
  const p = await example('calendar'), given = {choice: 'choices/guest-suggests', said: 'That one.', look: '2027-01-01'}
  assert.match((await p.refused('decide', given)).fix, /1\. Let a guest suggest a time, 2\. /)
  assert.equal((await p.refused('decide', {...given, option: 'Something else'})).code, 'no-such-option')
  await p.call('decide', {...given, option: 'let a host copy three times into a message'})
  assert.equal((await p.open()).project.get('choices/guest-suggests').head.took, 'Let a host copy three times into a message')
})

test('changing an open choice keeps what was not mentioned', async () => {
  const p = await example('calendar'), before = (await p.open()).account.choice('choices/chosen-hours')
  await p.call('choose', {choice: 'choices/chosen-hours', expect: 'Guests will ring the desk.'})
  const {project, account} = await p.open(), after = account.choice('choices/chosen-hours')
  assert.deepEqual({...after, expect: undefined}, {...before, expect: undefined})
  assert.equal(after.expect, 'Guests will ring the desk.')
  assert.equal(project.get('choices/chosen-hours').head.stands.length, 3)
  await p.call('choose', {choice: 'choices/chosen-hours', drop: ['understanding/empty-slot'], due: '2026-10-20'})
  assert.deepEqual((await p.open()).project.get('choices/chosen-hours').head.stands.map(ground => ground.to), ['understanding/in-their-name', 'understanding/two-calendars'])
})

test('a claim can be moved, removed and given a part of its own', async () => {
  const p = await example('calendar')
  await p.call('explain', {claim: 'understanding/empty-slot', under: 'understanding/two-calendars'})
  let {project} = await p.open()
  assert.deepEqual(project.get('understanding/empty-slot').parents, ['understanding/in-their-name', 'understanding/two-calendars'])
  assert.equal((await p.refused('explain', {claim: 'understanding/two-calendars', under: 'understanding/empty-slot'})).code, 'loop')
  assert.match((await p.refused('explain', {claim: 'understanding/two-calendars', remove: true})).says, /understanding\/empty-slot would lose the claim above it/)
  assert.match(await p.call('explain', {claim: 'understanding/empty-slot', remove: true}), /choices\/chosen-hours used it/)
  await p.call('explain', {title: 'A desk answers for its own screens', text: 'It cannot answer for others.', tree: {title: 'The people at the desk', scope: 'What the desk can and cannot say.'}, id: 'desk'})
  project = (await p.open()).project
  assert.deepEqual(project.trees.map(tree => tree.id), ['time', 'ours', 'the-people-at-the-desk'])
  assert.equal(project.get('understanding/empty-slot'), undefined)
  assert.equal((await p.refused('explain', {claim: 'understanding/desk', remove: true})).code, 'wrong-value')
  const {faults} = await checkProject(project, accountOf(project))
  assert.deepEqual(faults, [])
})

test('reading a claim again renews its stamps and nothing else', async () => {
  const p = await example('calendar')
  await p.write('library/pages/harbour-week.md', (await p.file('library/pages/harbour-week.md')).replace('twenty-five', 'twenty-six'))
  assert.match(await p.call('today'), /understanding\/in-their-name[^]*understanding\/empty-slot[^]*understanding\/two-calendars/)
  const text = await p.file('understanding/trees/time/points/empty-slot.md')
  await p.call('explain', {claim: 'understanding/empty-slot', limits: 'We cannot tell how many.'})
  assert.match(await p.call('today'), /understanding\/empty-slot/, 'a change of wording is no reading')
  await p.call('explain', {claim: 'understanding/empty-slot', read: true})
  assert.doesNotMatch((await p.call('today')).split('\n\n').filter(part => /^ {4}understanding\//m.test(part)).join(), /understanding\/empty-slot/)
  assert.equal((await p.file('understanding/trees/time/points/empty-slot.md')).split('\n---\n')[1], text.split('\n---\n')[1])
})

test('what is left to mend after an act is said at once', async () => {
  const p = await example('calendar')
  await p.write('choices/practice-week.md', (await p.file('choices/practice-week.md')).replace('One week.', 'Two weeks.'))
  assert.doesNotMatch(await p.call('promise', {said: 'Yes, promise that.', title: 'Write to them', for: 'A guest'}), /left something to mend/, 'an older fault is not blamed on this act')
})

test('a dated act takes its day from the clock and refuses a day that has passed', async () => {
  const p = await fresh({on: '2027-01-04'})
  await p.call('choose', {title: 'A', for: 'B', decides: 'C', expect: 'D', id: 'a'})
  for (const look of ['2027-01-04', '2026-12-31', 'soon', '2027-02-30']) assert.equal((await p.refused('decide', {choice: 'choices/a', said: 'Yes.', look})).code, 'wrong-value', look)
  await p.call('decide', {choice: 'choices/a', said: 'Yes.', look: '2027-01-05'})
  assert.equal((await p.open()).project.get('choices/a').head.chosen, '2027-01-04')
})

test('a project starts whole or not at all', async () => {
  const p = await fresh()
  assert.equal((await p.refused('start_project', {folder: p.dir, title: 'Again'})).code, 'exists')
  assert.equal((await p.refused('start_project', {folder: join(p.dir, 'other'), title: ' '})).code, 'missing')
  assert.deepEqual((await readdir(p.dir)).filter(name => name.startsWith('.')), [])
  assert.match(await p.call('check'), /The files are sound\. Read 0 notes, 1 claim on 0 sources/)
})

test('a choice survives the loss of a claim it was based on', async () => {
  const p = await fresh()
  await p.call('explain', {title: 'People lend', text: 'They do.', under: 'understanding/assumption', id: 'lend'})
  await p.call('note', {how: 'seen', channel: 'usage', words: 'Nine tools lent.', from: 'A count', id: 'nine', bears: [{to: 'understanding/lend'}]})
  await p.call('choose', {title: 'Send a message', for: 'Borrowers', decides: 'The owner', expect: 'It helps.', stands: [{to: 'understanding/lend', why: 'It says that they lend.'}], id: 'message'})
  await p.call('decide', {choice: 'choices/message', said: 'Yes.', look: '2027-03-01'})
  assert.match(await p.call('explain', {claim: 'understanding/lend', remove: true}), /choices\/message used it[^]*notes\/nine no longer waits beside it/)
  assert.match(await p.call('check'), /The files are sound/)
  assert.match(await p.call('today'), /People lend \(understanding\/lend\) is gone\./)
  await p.call('look_again', {choice: 'choices/message', text: 'It still helps.', found: ['held'], next: '2027-03-01'})
  assert.match(await p.call('today'), /Nothing needs anyone/)
  assert.match(await p.call('check'), /The files are sound/)
  assert.match(await p.call('read', {addresses: ['choices/message']}), /\+ People lend \(understanding\/lend\)\. It says that they lend\./)
})

test('a choice that was read again records no finding and comes back at the next change', async () => {
  const p = await fresh()
  await p.call('explain', {title: 'People lend', text: 'They do.', under: 'understanding/assumption', id: 'lend'})
  await p.call('choose', {title: 'Send a message', for: 'Borrowers', decides: 'The owner', expect: 'It helps.', stands: [{to: 'understanding/lend', why: 'It says that they lend.'}], id: 'message'})
  assert.match((await p.refused('mark', {choice: 'choices/message', what: 'read'})).says, /Nothing it is based on has changed/)
  await p.call('explain', {claim: 'understanding/lend', text: 'They do, to neighbours.'})
  await p.call('mark', {choice: 'choices/message', what: 'read'})
  await p.call('decide', {choice: 'choices/message', said: 'Yes.', look: '2027-03-01'})
  const seal = (await p.open()).project.get('choices/message').head.seal
  for (const text of ['They do, to neighbours and friends.', 'They do, to friends.']) {
    await p.call('explain', {claim: 'understanding/lend', text})
    assert.match(await p.call('today'), /People lend \(understanding\/lend\) has changed since 4 January 2027/)
    assert.match(await p.call('mark', {choice: 'choices/message', what: 'read'}), /stays as it is/)
    assert.match(await p.call('today'), /Nothing needs anyone/)
  }
  const {head} = (await p.open()).project.get('choices/message')
  assert.deepEqual([head.seal, head.looks, head.read.stands.length], [seal, undefined, 1])
  assert.match(await p.call('read', {addresses: ['choices/message']}), /\+ People lend \(understanding\/lend\)\. It says that they lend\./)
  await p.call('explain', {claim: 'understanding/lend', remove: true})
  await p.call('mark', {choice: 'choices/message', what: 'read'})
  assert.match(await p.call('check'), /The files are sound/)
})

test('an open choice that lost its support is told to leave it out', async () => {
  const p = await fresh()
  await p.call('explain', {title: 'People lend', text: 'They do.', under: 'understanding/assumption', id: 'lend'})
  await p.call('choose', {title: 'Send a message', for: 'Borrowers', decides: 'The owner', expect: 'It helps.', stands: [{to: 'understanding/lend', why: 'It says that they lend.'}], id: 'message'})
  await p.call('explain', {claim: 'understanding/lend', remove: true})
  assert.match((await p.refused('choose', {choice: 'choices/message', reread: true})).fix, /with “drop”/)
  await p.call('choose', {choice: 'choices/message', drop: ['understanding/lend']})
  assert.match(await p.call('today'), /Nothing needs anyone/)
})

test('an open choice can be removed unless something is based on it', async () => {
  const p = await example('calendar')
  assert.match(await p.call('choose', {choice: 'choices/guest-suggests', remove: true}), /notes\/4 no longer waits beside it/)
  assert.match(await p.call('check'), /The files are sound/)
  assert.deepEqual((await p.open()).project.get('notes/4').head.bears, [{to: 'choices/chosen-hours'}])
  assert.equal((await p.refused('choose', {choice: 'choices/practice-week', remove: true})).code, 'already-chosen')
})

test('a promise can be put right and says what was different', async () => {
  const p = await example('calendar')
  assert.equal((await p.refused('promise', {promise: 'promises/lost-hour', due: '2026-10-20'})).at, 'why')
  await p.call('promise', {promise: 'promises/lost-hour', due: '2026-10-20', why: 'They said that Tuesday is soon enough.', said: 'Tuesday is fine.'})
  const {project} = await p.open(), entry = project.get('promises/lost-hour')
  assert.deepEqual([entry.head.due, entry.head.on], ['2026-10-20', '2026-10-13'])
  assert.match(entry.text, /They asked for nothing else\.\n\n## Changed on 2026-10-14\n\nThey said that Tuesday is soon enough\./)
  assert.match((await p.refused('promise', {promise: 'promises/interview-words', remove: true})).says, /notes\/2 and notes\/3 are under it/)
  // The record of a channel names this one, so it stays.
  assert.match((await p.refused('promise', {promise: 'promises/lost-hour', remove: true, said: 'No.'})).says, /went out through support/)
  await p.call('promise', {title: 'Send the count', for: 'Hosts', said: 'I will send it.', id: 'count'})
  assert.equal((await p.refused('promise', {promise: 'promises/count', remove: true})).at, 'said')
  await p.call('promise', {promise: 'promises/count', remove: true, said: 'I never promised that.'})
  assert.equal((await p.open()).project.get('promises/count'), undefined)
})

test('a look can be put off without a finding', async () => {
  const p = await example('calendar')
  await p.call('mark', {choice: 'choices/follow-one-booking', what: 'later', day: '2026-11-01'})
  const {project, account} = await p.open()
  assert.deepEqual([project.get('choices/follow-one-booking').head.look, project.get('choices/follow-one-booking').head.looks], ['2026-11-01', undefined])
  assert.ok(!account.needs().rows.some(row => row.entry.address === 'choices/follow-one-booking'))
  assert.equal((await p.refused('mark', {choice: 'choices/follow-one-booking', what: 'later'})).at, 'day')
  assert.equal((await p.refused('mark', {choice: 'choices/guest-suggests', what: 'later', day: '2026-11-01'})).code, 'too-early')
})

test('a report comes out whole, once nothing relies on it', async () => {
  const p = await example('calendar')
  assert.match((await p.refused('report', {report: 'library/harbour-week', remove: true})).says, /understanding\/empty-slot/)
  await p.call('report', {report: 'library/three-pages', remove: true})
  const {project} = await p.open()
  assert.deepEqual([...project.library.items.keys()], ['harbour-week'])
  assert.match(await p.call('check'), /The files are sound/)
  assert.doesNotMatch(await p.call('check'), /unlisted/)
})

test('a link that went missing is mended where it can be', async () => {
  const p = await fresh()
  await p.call('choose', {title: 'A', for: 'B', decides: 'C', expect: 'D', about: 'See [the claim](../understanding/trees/world/points/gone.md).', id: 'a'})
  assert.match(await p.call('check'), /1 fault[^]*broken-link/)
  await p.call('decide', {choice: 'choices/a', said: 'Yes.', settle: true})
  assert.match(await p.call('check'), /1 thing worth knowing[^]*broken-link[^]*The files are sound/)
  await p.call('note', {how: 'published', channel: 'reading', words: 'Read [more](more.html).', from: 'A page', source: 'https://example.org', id: 'page'})
  assert.doesNotMatch(await p.call('check'), /notes\/page/)
})
