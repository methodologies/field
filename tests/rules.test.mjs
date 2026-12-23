import assert from 'node:assert/strict'
import {readFile, readdir, writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {test} from 'node:test'
import {example, fresh, home} from './help.mjs'

// One test for each rule of the specification that the tools keep. The
// number and the words come from spec/SPEC.md, and the last test here
// says when a rule has none.

const spec = await readFile(join(home, 'spec', 'SPEC.md'), 'utf8')
const rules = new Map([...spec.matchAll(/^(\d+)\. ([^]*?)(?=\n\d+\. |\n\n)/gm)].map(([, n, text]) => [Number(n), text.replace(/\s+/g, ' ')]))
const tested = new Set()
const rule = (n, work) => { tested.add(n); test(`${n}. ${rules.get(n)}`, work) }

// A small project with one of everything, on 4 January 2027.
async function street() {
  const p = await fresh()
  await p.call('promise', {said: 'Yes, promise that.', title: 'Use what people tell us to decide what the page does', for: 'Anyone on the street', standing: true, id: 'words'})
  await p.call('note', {how: 'told', channel: 'conversations', words: 'I do not mind lending the drill. I mind having to ask for it back.', from: 'Someone who lends', title: 'Minds having to ask', under: ['promises/words']})
  await p.call('explain', {title: 'Asking for a thing back is the hard part', text: 'Lending is easy. Raising the matter again is not.', stands: [{to: 'notes/1'}], limits: 'One person.', under: 'understanding/assumption', id: 'asking'})
  await p.call('choose', {title: 'Send a message when a tool is due', for: 'People who borrow', decides: 'The owner', expect: 'Tools come back within two days.', wrong: 'Someone feels told off.', stands: [{to: 'understanding/asking', why: 'It says what the hard part is.'}], id: 'message'})
  return p
}
const decided = async (p, more = {}) => p.call('decide', {choice: 'choices/message', said: 'Yes, do it.', look: '2027-03-01', ...more})
const rows = async p => { const {project, account} = await p.open(); return {project, account, rows: account.needs().rows, why: at => account.needs().rows.find(row => row.entry.address === at)?.why.map(reason => reason.because)} }

rule(1, async () => {
  const p = await street()
  assert.match((await p.refused('choose', {title: 'Another', for: 'Someone', decides: 'The owner', stands: [{to: 'choices/nowhere', why: 'It is there.'}]})).says, /no choices\/nowhere/)
  assert.equal((await p.refused('bears_on', {note: 'choices/message', to: 'understanding/asking'})).code, 'wrong-kind')
  // The same title gets a name of its own and never lands on another entry.
  assert.match(await p.call('choose', {title: 'Send a message when a tool is due', for: 'A', decides: 'B', id: 'message'}), /choices\/message-2/)
})

rule(2, async () => {
  const p = await street()
  await p.call('note', {how: 'told', channel: 'conversations', words: 'And now about ladders.', from: 'Someone who lends', under: ['promises/words']})
  const listed = await p.call('browse', {part: 'notes'}), read = await p.call('read', {addresses: ['notes/1']})
  assert.doesNotMatch(listed + read, /\b(also said|same person|2 notes from|other notes from)\b/i)
  assert.doesNotMatch(read, /ladders/)
  assert.equal((await p.refused('note', {how: 'told', channel: 'conversations', words: 'Something', from: ''})).at, 'from')
})

rule(3, async () => {
  const p = await street(), refuse = async (tool, given, says) => { const error = await p.refused(tool, given); assert.equal(error.code, 'not-a-statement'); assert.match(error.says, says) }
  await refuse('explain', {title: 'Why do people stop lending?', text: 'They stop.', under: 'understanding/assumption'}, /asks a question/)
  await refuse('explain', {title: 'How lending ends', text: 'It ends.', under: 'understanding/assumption'}, /begins with “How”/)
  await refuse('explain', {title: 'Lending ends', text: 'It ends. Would a message help?', under: 'understanding/assumption'}, /“Would a message help\?”/)
  await refuse('explain', {claim: 'understanding/asking', limits: 'Who else minds?'}, /asks a question/)
  await refuse('explain', {title: 'Lending ends', text: 'It ends.\n\n## What we do not know\n\nThe rest.', under: 'understanding/assumption'}, /begins with “What”/)
  await refuse('choose', {title: 'Should we send a message?', for: 'People who borrow', decides: 'The owner'}, /asks a question/)
  await refuse('choose', {choice: 'choices/message', about: 'Is a message enough?'}, /asks a question/)
  await refuse('choose', {choice: 'choices/message', options: [{title: 'What we do now'}, {title: 'Send it'}]}, /begins with “What”/)
  await refuse('promise', {said: 'Yes, promise that.', title: 'What we will do', for: 'Someone who lends'}, /begins with “What”/)
  await refuse('note', {how: 'seen', channel: 'usage', words: 'Nine messages.', from: 'A count', title: 'How many messages?'}, /asks a question/)
  await refuse('report', {title: 'Which tools are lent?', type: 'Count', columns: {}, pages: [{title: 'Report', text: 'Nine.'}]}, /asks a question/)
  // Someone else may ask, and so may the name of a page that is linked to.
  await p.call('explain', {claim: 'understanding/asking', text: 'Lending is easy. People ask “when do I get it back?” and stop there. [Why we lend?](https://lending.example/why) says the same.'})
  // One organisation has a question mark in its name.
  await p.call('explain', {title: 'Which? lists traders that lend tools', text: 'Which? checks each of them. Its list is public.', under: 'understanding/assumption'})
  await p.call('note', {how: 'told', channel: 'conversations', words: 'When do I get it back?', from: 'Someone who lends', under: ['promises/words']})
  assert.match(await p.call('report', {title: 'Nine tools were lent', type: 'Count', columns: {}, pages: [{title: 'Report', text: 'Nine. Is that many?'}]}), /asks 1 question, the first being “Is that many\?”/)
  assert.match(await p.call('check'), /library\/nine-tools-were-lent\/report: 1 sentence asks[^]*“Is that many\?” \[not-a-statement\]/)
})

rule(4, async () => {
  const p = await fresh()
  assert.equal((await p.refused('note', {how: 'overheard', words: 'Something', from: 'A guest'})).at, 'how')
  assert.equal((await p.refused('note', {how: 'published', channel: 'reading', words: 'Something', from: 'A poster'})).code, 'missing-member')
  assert.match((await p.refused('note', {how: 'seen', channel: 'usage', words: 'Forty', from: ' '})).says, /watched or counted/)
  assert.equal((await p.refused('note', {how: 'seen', words: 'Forty', from: 'A count'})).at, 'channel')
  assert.equal((await p.refused('note', {how: 'seen', channel: 'pigeon', words: 'Forty', from: 'A count'})).code, 'no-such-channel')
})

rule(5, async () => {
  const p = await fresh(), words = '  # Closed on Mondays\n\nPlease *ring*  first.\n\n## Remark\n\nTheirs.'
  await p.call('note', {how: 'published', channel: 'reading', words, from: 'A sign on the door', source: 'https://example.org/sign', title: 'Closed on Mondays', remark: 'We read it on a Sunday.', id: 'sign'})
  const {project} = await p.open(), {readNote} = await import('../core/index.mjs'), read = readNote(project.get('notes/sign'))
  assert.ok(read.words.includes(words.trim()), read.words)
  assert.equal(read.remark, 'We read it on a Sunday.')
})

rule(6, async () => {
  const p = await street(), place = await p.file('notes/1.md')
  assert.match(await p.told(1), /having to ask for it back/)
  assert.doesNotMatch(place, /drill|lends|2027|Minds/)
  const files = await readdir(p.root, {recursive: true, withFileTypes: true})
  for (const file of files.filter(file => file.isFile())) assert.doesNotMatch(await readFile(join(file.parentPath, file.name), 'utf8'), /drill/, file.name)
})

rule(7, async () => {
  const p = await street()
  assert.match(await p.call('note', {how: 'told', channel: 'conversations', words: 'My brother keeps everything for months.', from: 'Someone who lends'}), /closed until our promise about it is written down/)
  assert.deepEqual((await rows(p)).why('notes/2'), ['closed'])
  assert.equal((await p.refused('choose', {choice: 'choices/message', stands: [{to: 'notes/2', why: 'It says how long.'}]})).code, 'closed')
  assert.equal((await p.refused('explain', {claim: 'understanding/asking', stands: [{to: 'notes/2'}]})).code, 'closed')
  assert.doesNotMatch(await p.call('ask', {words: 'brother months'}), /keeps everything/)
  assert.doesNotMatch(await p.call('read', {addresses: ['notes/2']}), /keeps everything/)
  assert.match(await p.call('read', {addresses: ['notes/2'], words: true}), /keeps everything/)
  await p.call('put_under', {to: 'notes/2', promises: ['promises/words']})
  assert.match(await p.call('read', {addresses: ['notes/2']}), /keeps everything/)
  await p.call('explain', {claim: 'understanding/asking', stands: [{to: 'notes/1'}, {to: 'notes/2'}]})
})

rule(8, async () => {
  const p = await street()
  await p.day('2027-01-09')
  await p.call('correct', {note: 'notes/1', words: 'I do mind lending the drill, as it turns out.'})
  assert.match(await p.told(1), /as it turns out/)
  assert.doesNotMatch(await p.told(1), /ask for it back/)
  assert.match(await p.file('notes/1.md'), /corrected them on 9 January 2027/)
  assert.deepEqual((await rows(p)).why('understanding/asking'), ['moved'])
})

rule(9, async () => {
  const p = await street()
  await decided(p)
  await p.day('2027-02-02')
  assert.match(await p.call('take_back', {note: 'notes/1'}), /Nothing is removed yet[^]*understanding\/asking uses it[^]*Our promise still stands: promises\/words/)
  assert.match(await p.told(1), /drill/)
  await p.call('take_back', {note: 'notes/1', sure: true})
  await assert.rejects(p.told(1), {code: 'ENOENT'})
  assert.match(await p.file('notes/1.md'), /# Taken back[^]*2 February 2027/)
  const {project, account, why} = await rows(p)
  assert.deepEqual(why('understanding/asking'), ['moved'])
  assert.equal(account.lostSupport(project.get('understanding/asking'))[0].moved, 'taken')
  assert.equal(account.stateOf(project.get('promises/words')), 'standing')
  assert.ok(project.get('choices/message').head.chosen)
  assert.equal((await p.refused('explain', {claim: 'understanding/assumption', stands: [{to: 'notes/1'}]})).code, 'taken')
})

rule(11, async () => {
  const p = await fresh()
  assert.equal((await p.refused('explain', {title: 'A claim with nothing under it', under: 'understanding/assumption'})).code, 'missing')
  assert.match((await p.refused('explain', {title: 'A claim', text: 'With an explanation.'})).says, /which claim this one helps to explain/)
  await p.call('explain', {title: 'A claim', text: 'With an explanation.', under: 'understanding/assumption'})
  const {project} = await p.open()
  assert.equal(project.view.status, 'ready')
})

rule(12, async () => {
  const p = await fresh()
  assert.match(await p.call('explain', {title: 'A claim', text: 'With an explanation.', under: 'understanding/assumption'}), /does not say what it is based on/)
  assert.match(await p.call('explain', {claim: 'understanding/a-claim', limits: 'Nobody who left has spoken to us.'}), /Kept/)
  assert.match(await p.call('read', {addresses: ['understanding/a-claim']}), /Not known: Nobody who left has spoken to us/)
})

rule(13, async () => {
  const p = await street(), before = await readdir(p.root, {recursive: true})
  await p.call('explain', {claim: 'understanding/asking', title: 'People settle the day themselves', text: 'They agree on it as they hand the thing over.'})
  assert.deepEqual(await readdir(p.root, {recursive: true}), before)
  assert.doesNotMatch(await p.call('read', {addresses: ['understanding/asking']}), /Raising the matter/)
})

rule(14, async () => {
  const p = await fresh()
  assert.match((await p.refused('report', {title: 'A week', type: 'Diary', pages: [{title: 'One', text: 'Text'}]})).fix, /give its columns/)
  await p.call('report', {title: 'A week', type: 'Diary', columns: {Days: 'number'}, properties: {Days: 7}, pages: [{title: 'One', text: '# One\n\nText.'}]})
  assert.equal((await p.refused('report', {title: 'Two weeks', type: 'Diary', properties: {Weeks: 2}, pages: [{title: 'One', text: 'Text'}]})).code, 'unknown-member')
  assert.match(await p.file('library/pages/a-week/one.md'), /^# One\n\nText\.\n$/)
})

rule(15, async () => {
  const p = await fresh()
  for (const [without, at] of [[{for: '', decides: 'The owner'}, 'for'], [{for: 'Readers', decides: ''}, 'decides']]) assert.equal((await p.refused('choose', {title: 'A choice', ...without})).at, at)
  assert.equal((await p.refused('choose', {title: 'A choice', for: 'Readers', decides: 'The owner', options: [{title: 'Only this'}]})).code, 'one-option')
  await p.call('choose', {title: 'A choice', for: 'Readers', decides: 'The owner', options: [{title: 'This'}, {title: 'That'}]})
  assert.match(await p.call('check'), /None of the options leaves things as they are/)
})

rule(16, async () => {
  const p = await street()
  assert.match(await p.call('choose', {title: 'Another', for: 'Readers', decides: 'The owner'}), /does not say what it is based on yet/)
  assert.match((await p.refused('choose', {choice: 'choices/another', stands: [{to: 'understanding/asking', why: ' '}]})).says, /the part that understanding\/asking plays here/)
})

rule(17, async () => {
  const p = await fresh()
  await p.call('choose', {title: 'A choice', for: 'Readers', decides: 'The owner', id: 'a'})
  assert.equal((await p.refused('decide', {choice: 'choices/a', said: 'Yes.', look: '2027-02-01'})).code, 'no-expectation')
  await p.call('decide', {choice: 'choices/a', said: 'Yes.', look: '2027-02-01', without: true})
  assert.match(await p.file('choices/a.md'), /Nobody wrote down what we expected before this was decided\./)
  assert.equal((await p.refused('choose', {choice: 'choices/a', expect: 'It would go well.'})).code, 'already-chosen')
})

rule(18, async () => {
  const p = await street()
  await decided(p)
  for (const change of [{title: 'Another title'}, {for: 'Everyone'}, {expect: 'Less.'}, {drop: ['understanding/asking']}]) assert.equal((await p.refused('choose', {choice: 'choices/message', ...change})).code, 'already-chosen')
  const file = await p.file('choices/message.md')
  for (const [from, to] of [['Tools come back', 'Most tools come back'], ['People who borrow', 'Everyone'], ['Yes, do it.', 'Perhaps.'], ['It says what the hard part is.', 'It says nothing.']]) {
    assert.ok(file.includes(from))
    await p.write('choices/message.md', file.replace(from, to))
    assert.match(await p.call('check'), /first-words-changed/, from)
  }
  await p.write('choices/message.md', file)
  assert.match(await p.call('check'), /The files are sound/)
})

rule(19, async () => {
  const p = await street()
  await p.call('choose', {title: 'Try it on one street', for: 'One street', decides: 'The owner', expect: 'It helps.', serves: ['choices/message'], id: 'trial'})
  assert.equal((await p.refused('mark', {choice: 'choices/trial', what: 'began'})).code, 'too-early')
  await p.call('decide', {choice: 'choices/trial', said: 'Go.', look: '2027-02-01'})
  const tried = async () => { const {project, account} = await p.open(); return account.serving('choices/message').filter(account.running).map(entry => entry.address) }
  assert.deepEqual(await tried(), [])
  await p.call('mark', {choice: 'choices/trial', what: 'began'})
  assert.deepEqual(await tried(), ['choices/trial'])
  assert.equal((await p.open()).account.stateOf((await p.open()).project.get('choices/message')), 'open')
  await p.call('mark', {choice: 'choices/trial', what: 'ended'})
  assert.deepEqual(await tried(), [])
  assert.equal((await p.refused('choose', {choice: 'choices/message', serves: ['choices/trial']})).code, 'loop')
})

rule(20, async () => {
  const p = await street()
  await decided(p)
  await p.day('2027-03-01')
  assert.equal((await p.refused('look_again', {choice: 'choices/message', text: 'They came back.', found: ['success'], next: '2027-04-01'})).at, 'found')
  await p.call('look_again', {choice: 'choices/message', text: 'Some had agreed on another day.', found: ['wrong', 'helped'], next: '2027-06-01'})
  await p.day('2027-06-01')
  await p.call('look_again', {choice: 'choices/message', text: 'Nobody can say yet.', found: ['unclear'], next: '2027-09-01'})
  const {project, account} = await p.open(), {head} = project.get('choices/message')
  assert.deepEqual(head.looks.map(look => [look.on, look.found]), [['2027-03-01', ['wrong', 'helped']], ['2027-06-01', ['unclear']]])
  assert.deepEqual(account.choice('choices/message').looks.map(look => look.text), ['Some had agreed on another day.', 'Nobody can say yet.'])
  assert.equal(account.choice('choices/message').expect, 'Tools come back within two days.')
})

rule(21, async () => {
  const p = await street()
  await decided(p)
  await p.call('choose', {title: 'Let people set the day', for: 'People who borrow', decides: 'The owner', follows: 'choices/message', id: 'day'})
  const {project} = await p.open()
  assert.equal(project.get('choices/day').head.follows, 'choices/message')
  assert.equal(project.get('choices/message').title, 'Send a message when a tool is due')
  assert.equal((await p.refused('choose', {choice: 'choices/day', follows: 'choices/day'})).code, 'loop')
})

rule(22, async () => {
  const p = await street()
  assert.match((await p.refused('decide', {choice: 'choices/message', said: 'Yes.'})).says, /when to look again/)
  await decided(p)
  assert.equal((await rows(p)).why('choices/message'), undefined)
  await p.day('2027-03-01')
  assert.deepEqual((await rows(p)).why('choices/message'), ['look'])
  await p.call('look_again', {choice: 'choices/message', text: 'It went as we thought.', found: ['held'], settle: true})
  await p.day('2031-01-01')
  assert.equal((await rows(p)).why('choices/message'), undefined)
  assert.match(await p.call('read', {addresses: ['choices/message']}), /settled on 1 March 2027[^]*Tools come back within two days/)
})

rule(23, async () => {
  const p = await fresh()
  assert.equal((await p.refused('promise', {said: 'Yes, promise that.', title: 'Write to them', for: ' '})).at, 'for')
  assert.equal((await p.refused('promise', {said: 'Yes, promise that.', title: 'Write to them', for: 'A guest', due: '2027-02-01', standing: true})).code, 'wrong-value')
  await p.call('promise', {said: 'Yes, promise that.', title: 'Write to them', for: 'A guest', due: '2027-01-10', id: 'write'})
  await p.call('promise', {said: 'Yes, promise that.', title: 'Never ring them', for: 'A guest', standing: true, id: 'never'})
  const {project, account} = await p.open()
  assert.deepEqual(['write', 'never'].map(id => account.stateOf(project.get('promises/' + id))), ['owed', 'standing'])
})

rule(24, async () => {
  const p = await street()
  await p.call('promise', {said: 'Yes, promise that.', title: 'Tell them what we decide', for: 'Someone who lends', due: '2027-01-20', id: 'tell'})
  await p.call('put_under', {to: 'notes/1', promises: ['promises/tell']})
  await p.call('take_back', {note: 'notes/1', sure: true})
  await decided(p, {settle: true, look: undefined}).catch(async () => { await p.call('explain', {claim: 'understanding/asking', stands: [{to: 'https://example.org/lending'}], limits: 'Read elsewhere.'}); await p.call('choose', {choice: 'choices/message', reread: true}); await p.call('decide', {choice: 'choices/message', said: 'Yes.', settle: true}) })
  await p.day('2027-01-21')
  assert.deepEqual((await rows(p)).why('promises/tell'), ['owed'])
  assert.match((await p.refused('end_promise', {promise: 'promises/words', how: 'kept', text: 'We kept it.'})).says, /never finished/)
  await p.call('end_promise', {promise: 'promises/tell', how: 'kept', text: 'Told them on the stairs.'})
  assert.equal((await rows(p)).why('promises/tell'), undefined)
  assert.equal((await p.refused('end_promise', {promise: 'promises/tell', how: 'released', text: 'Again.'})).code, 'repeated')
})

rule(25, async () => {
  const p = await fresh()
  await p.call('promise', {said: 'Yes, promise that.', title: 'Never ask at this door again', for: 'A household on the street', standing: true, id: 'door'})
  assert.doesNotMatch(await p.file('promises/door.md'), /refus|declin|said no/i)
  assert.match(await p.call('today'), /Nothing needs anyone/)
})

rule(26, async () => {
  const p = await street()
  assert.match(await p.call('people', {title: 'Neighbours who lend', text: 'They own the tools.', add: ['understanding/asking', 'choices/message', 'notes/1'], id: 'lenders'}), /people\/lenders/)
  await p.call('promise', {said: 'Yes, promise that.', title: 'Never show who lent a tool', for: 'Anyone who lends', people: ['people/lenders'], standing: true, id: 'names'})
  const {account} = await p.open(), around = account.around('people/lenders')
  assert.deepEqual([around.claims, around.choices, around.promises].map(list => list.map(entry => entry.address)), [['understanding/asking'], ['choices/message'], ['promises/names']])
  assert.equal((await p.refused('people', {title: 'Who borrows?', text: 'They need a tool.'})).code, 'not-a-statement')
  assert.equal((await p.refused('choose', {choice: 'choices/message', people: ['people/nobody']})).code, 'no-such-entry')
  assert.equal((await p.refused('choose', {choice: 'choices/message', stands: [{to: 'people/lenders', why: 'They are there.'}]})).code, 'wrong-kind')
  await p.call('people', {people: 'people/lenders', drop: ['choices/message'], title: 'Neighbours who lend tools'})
  assert.deepEqual((await p.open()).account.around('people/lenders').choices, [])
  await p.call('people', {people: 'people/lenders', remove: true})
  const after = await p.open()
  assert.equal(after.project.get('people/lenders'), undefined)
  assert.equal(after.project.get('promises/names').head.people, undefined)
})

rule(27, async () => {
  const p = await street()
  await p.call('people', {title: 'Neighbours who lend', text: 'They own the tools.', add: ['notes/1'], id: 'lenders'})
  await p.call('note', {how: 'published', channel: 'reading', words: 'We lend.', from: 'A sign', source: 'https://example.org', title: 'A sign offers tools', people: ['people/lenders'], id: 'sign'})
  const page = await p.call('read', {addresses: ['people/lenders']}), {account} = await p.open()
  assert.equal(account.around('people/lenders').told, 1)
  assert.match(page, /notes\/sign/)
  assert.doesNotMatch(page, /notes\/1|drill|Minds having|Someone who lends/)
  // The place in the project does not say which group a told note came from.
  assert.doesNotMatch(await p.file('notes/1.md'), /people|conversations/)
})

const support = {channel: 'support', title: 'Support', text: 'Borrowers write here.\n\n## Limits and use\n\n`reply` answers one message.', under: ['promises/words'], said: 'Yes, start with that.'}

rule(28, async () => {
  const p = await street()
  assert.equal((await p.refused('choose', {choice: 'choices/message', channels: ['pigeon']})).code, 'no-such-channel')
  await p.call('channel', support)
  await p.call('choose', {choice: 'choices/message', channels: ['support']})
  await p.call('note', {how: 'told', channel: 'support', words: 'The drill is broken.', from: 'Someone who borrows'})
  const {project, account} = await p.open(), {notes, choices} = account.through('support')
  assert.deepEqual([notes, choices].map(list => list.map(entry => entry.address)), [['notes/2'], ['choices/message']])
  // The promise on the page of the channel covers everything that comes in.
  assert.deepEqual(project.get('notes/2').head.under, ['promises/words'])
})

rule(29, async () => {
  const p = await street()
  assert.equal((await p.refused('channel', {...support, said: ' '})).code, 'missing')
  await p.call('channel', support)
  assert.equal((await p.refused('channel', {channel: 'support', text: 'Reply to everyone.', said: ''})).at, 'said')
  assert.match(await p.call('guide', {topic: 'channel/support'}), /^# Support\n\nBorrowers write here[^]*## Went out so far[^]*Nothing yet[^]*## General guide: Support[^]*### Things to pass on/)
  await p.call('channel', {channel: 'forum', title: 'The forum', guide: 'conversations', text: 'People help one another.', said: 'Fine.'})
  assert.equal((await p.refused('channel', {channel: 'forum', guide: 'forum', said: 'Fine.'})).code, 'no-such-channel')
  assert.match(await p.call('check'), /The files are sound[^]*2 channels/)
  assert.match(await p.call('browse', {part: 'channels'}), /Support[^]*The forum/)
})

rule(30, async () => {
  const p = await street(), given = {title: 'Answer within two days', for: 'Someone who borrows', due: '2027-01-06', id: 'answer'}
  assert.equal((await p.refused('promise', given)).code, 'no-channel')
  assert.equal((await p.refused('promise', {...given, channels: ['support']})).code, 'no-channel')
  assert.match(await p.call('guide', {topic: 'channel/support'}), /nothing goes out/)
  assert.match(await p.call('sent', {channel: 'sales', did: 'offer'}), /has no page of its own for sales/)
  assert.match(await p.call('check'), /\[no-page\]/)
  await p.call('channel', support)
  await p.call('promise', {...given, channels: ['support']})
  assert.deepEqual([(await p.open()).project.get('promises/answer').head].map(({by, channels}) => [by, channels]), [['agent', ['support']]])
})

rule(31, async () => {
  const p = await street()
  await p.call('channel', support)
  await p.call('sent', {channel: 'support', did: 'reply', count: 3})
  await p.call('sent', {channel: 'support', did: 'reply'})
  await p.call('sent', {channel: 'support', did: 'reply', for: 'choices/message'})
  assert.equal((await p.refused('sent', {channel: 'support', did: 'reply', for: 'notes/1'})).code, 'wrong-kind')
  assert.equal((await p.refused('sent', {channel: 'support', did: 'reply', count: 0})).code, 'wrong-value')
  await p.day('2027-01-12')
  await p.call('sent', {channel: 'support', did: 'reply', count: 2})
  assert.deepEqual(JSON.parse(await p.file('sent/support.json')), [{on: '2027-01-04', did: 'reply', count: 4}, {on: '2027-01-04', did: 'reply', count: 1, for: 'choices/message'}, {on: '2027-01-12', did: 'reply', count: 2}])
  assert.match(await p.call('guide', {topic: 'channel/support'}), /reply: 2 today, 2 in seven days, 7 in all/)
  const {account} = await p.open()
  assert.deepEqual(account.events().filter(event => event.did === 'sent').map(event => [event.day, event.rows.length]), [['2027-01-12', 1], ['2027-01-04', 2]])
})

rule(32, async () => {
  const p = await street(), message = {how: 'told', channel: 'support', source: 'inbox/71', words: 'The ladder never came back.', from: 'Someone who lends', under: ['promises/words']}
  await p.call('note', message)
  assert.deepEqual([(await p.refused('note', message))].map(({code, at}) => [code, at]), [['repeated', 'notes/2']])
  // Naming another channel does not make it another message.
  assert.equal((await p.refused('note', {...message, channel: 'sales'})).code, 'repeated')
  await p.call('note', {...message, source: 'inbox/71#2', words: 'It was the long one.'})
  await p.call('take_back', {note: 'notes/2', sure: true})
  for (const other of [{}, {channel: 'sales'}, {how: 'published'}]) assert.equal((await p.refused('note', {...message, ...other})).code, 'taken')
  assert.equal((await p.refused('note', {note: 'notes/3', source: 'inbox/71'})).code, 'taken')
  assert.doesNotMatch(await readFile(join((await p.open()).project.store, 'taken.json'), 'utf8'), /inbox|ladder/)
  // Two passages of one page are two notes.
  const page = {how: 'published', channel: 'reading', source: 'https://example.org/rules', from: 'A sign'}
  await p.call('note', {...page, words: 'Return by six.', title: 'Return by six'})
  await p.call('note', {...page, words: 'Clean the tools.', title: 'Clean the tools'})
  assert.equal((await p.refused('note', {...page, words: 'Return by six.'})).code, 'repeated')
  await p.call('take_back', {note: 'notes/return-by-six', sure: true})
  assert.equal((await p.refused('note', {...page, words: 'Return by  six.'})).code, 'taken')
  await p.call('note', {...page, words: 'Knock first.', title: 'Knock first'})
  // A list that cannot be read is neither trusted nor written over.
  const taken = join((await p.open()).project.store, 'taken.json')
  await writeFile(taken, '[')
  assert.equal((await p.refused('note', {...message, source: 'inbox/72'})).code, 'unreadable')
  assert.match(await p.call('take_back', {note: 'notes/3', sure: true}), /will not notice if the same message comes in again/)
  assert.equal(await readFile(taken, 'utf8'), '[')
})

rule(33, async () => {
  const p = await street()
  await p.call('explain', {claim: 'understanding/assumption', text: 'It begins with [asking](asking.md).'})
  const {project, account} = await p.open()
  assert.deepEqual(account.mentions('understanding/asking'), ['understanding/assumption'])
  assert.deepEqual(account.rests('understanding/asking').map(use => use.from), ['choices/message'])
  assert.deepEqual(account.binding('understanding/assumption').promises, [])
  assert.equal((await p.refused('choose', {choice: 'choices/message', stands: [{to: 'understanding/asking', why: 'It counts.', way: 'maybe'}]})).code, 'wrong-value')
  await p.call('choose', {choice: 'choices/message', stands: [{to: 'understanding/assumption', why: 'It counts the other way.', way: 'against'}]})
  assert.match(await p.call('read', {addresses: ['choices/message']}), /− [^\n]+\n[^]*It counts the other way/)
})

rule(34, async () => {
  const p = await street()
  await decided(p)
  await p.day('2027-01-20')
  await p.call('take_back', {note: 'notes/1', sure: true})
  let now = await rows(p)
  assert.deepEqual(now.why('understanding/asking'), ['moved'])
  assert.deepEqual(now.rows.find(row => row.entry.address === 'understanding/asking').why[0].resting, ['choices/message'])
  assert.equal(now.why('choices/message'), undefined, 'the claim comes first')
  await p.call('explain', {claim: 'understanding/asking', stands: [{to: 'https://example.org/lending'}], limits: 'We read it elsewhere.'})
  now = await rows(p)
  assert.equal(now.why('understanding/asking'), undefined)
  assert.deepEqual(now.why('choices/message'), ['moved'], 'and brings the choice back in turn')
  // Renewing the stamp of a claim is no reason to forget the choice.
  await p.call('look_again', {choice: 'choices/message', text: 'Read again.', found: ['held'], next: '2027-05-01'})
  assert.equal((await rows(p)).why('choices/message'), undefined)
})

rule(35, async () => {
  const p = await street()
  await decided(p)
  await p.call('note', {how: 'told', channel: 'conversations', words: 'We had already agreed on Sunday.', from: 'Someone who borrows', under: ['promises/words'], bears: [{to: 'choices/message'}, {to: 'understanding/asking'}]})
  let now = await rows(p)
  assert.deepEqual([now.why('choices/message'), now.why('understanding/asking')], [['new'], ['new']])
  assert.equal((await p.refused('set_aside', {from: 'notes/2', to: 'understanding/asking', why: ''})).at, 'why')
  await p.call('set_aside', {from: 'notes/2', to: 'understanding/asking', why: 'It is about the day and not the asking.'})
  await p.call('look_again', {choice: 'choices/message', text: 'They had agreed.', found: ['wrong'], stands: [{to: 'notes/2', why: 'They had agreed on another day.', way: 'against'}], next: '2027-05-01'})
  now = await rows(p)
  assert.deepEqual([now.why('choices/message'), now.why('understanding/asking')], [undefined, undefined])
  // A smaller choice that was looked at again is offered to the larger one.
  await p.call('choose', {title: 'Try it on one street', for: 'One street', decides: 'The owner', expect: 'It helps.', serves: ['choices/message'], id: 'trial'})
  await p.call('decide', {choice: 'choices/trial', said: 'Go.', look: '2027-02-01'})
  assert.equal((await rows(p)).why('choices/message'), undefined)
  await p.call('look_again', {choice: 'choices/trial', text: 'It did.', found: ['held'], settle: true})
  assert.deepEqual((await rows(p)).why('choices/message'), ['new'])
})

rule(36, async () => {
  const p = await street(), {account} = await p.open()
  assert.deepEqual(account.binding('choices/message').promises, [{to: 'promises/words', via: ['understanding/asking', 'notes/1']}])
  for (const at of ['notes/1', 'understanding/asking', 'choices/message']) assert.match(await p.call('read', {addresses: [at]}), /Bound by\n {2}Use what people tell us/)
  assert.match(await p.call('ask', {words: 'message due'}), /Bound by promises\/words/)
})

rule(37, async () => {
  const p = await example('calendar'), {rows: needed} = await rows(p)
  assert.deepEqual(needed.map(row => [row.entry.address, row.why.map(reason => reason.because)]), [
    ['choices/chosen-hours', ['decide', 'new']], ['choices/follow-one-booking', ['look']], ['promises/practice-count', ['owed']], ['promises/lost-hour', ['owed']], ['choices/guest-suggests', ['decide', 'new']]])
})

rule(38, async () => {
  const p = await street()
  await p.call('decide', {choice: 'choices/message', said: 'Yes.', settle: true})
  await p.call('note', {how: 'seen', channel: 'usage', words: 'Nine came back on the day.', from: 'A count', id: 'nine', bears: [{to: 'understanding/asking'}]})
  await p.call('set_aside', {from: 'notes/nine', to: 'understanding/asking', why: 'It says nothing about asking.'})
  await p.day('2027-09-01')
  await p.call('explain', {claim: 'understanding/asking', text: 'Raising it again is the hard part, and some never do.'})
  assert.deepEqual((await rows(p)).rows, [])
  await p.call('note', {how: 'seen', channel: 'usage', words: 'None came back.', from: 'A count', id: 'none', bears: [{to: 'choices/message'}]})
  assert.deepEqual((await rows(p)).why('choices/message'), ['new'])
  // Something set aside comes back when its own words change.
  await p.write('notes/nine.md', (await p.file('notes/nine.md')).replace('Nine came', 'Eleven came'))
  assert.deepEqual((await rows(p)).why('understanding/asking'), ['new'])
})

rule(39, async () => {
  const p = await fresh()
  await p.call('explain', {claim: 'understanding/assumption', title: 'People lend', text: 'They do.', limits: 'We have heard from nobody.'})
  await p.call('choose', {title: 'An open choice', for: 'Someone', decides: 'The owner'})
  await p.day('2030-01-01')
  assert.match(await p.call('today'), /Nothing needs anyone today/)
})

rule(40, async () => {
  const p = await street()
  await p.call('explain', {claim: 'understanding/assumption', stands: [{to: 'https://example.org/lending'}]})
  await p.call('promise', {said: 'Yes, promise that.', title: 'Write to them in spring', for: 'A guest', due: '2027-04-10'})
  assert.match((await p.call('today')).replace(/\s+/g, ' '), /1 promise has a later day\. It did not open the web address that a claim cites\./)
  const {rm} = await import('node:fs/promises')
  await rm(p.env.FIELD_PRIVATE, {recursive: true})
  assert.match((await p.call('today')).replace(/\s+/g, ' '), /The words and the days of 1 note are not on this machine/)
  assert.match(await p.call('ask', {words: 'harpsichord'}), /Nothing here holds these words\.[^]*Searched \d+ entries[^]*nothing\s+can\s+be\s+found\s+that\s+nobody\s+wrote\s+down/)
})

rule(44, async () => {
  const p = await street()
  await p.call('decide', {choice: 'choices/message', look: '2027-03-01', said: ' '})
  let {head} = (await p.open()).project.get('choices/message')
  assert.deepEqual([head.by, head.said], ['agent', undefined])
  assert.match(await p.call('read', {addresses: ['choices/message']}), /Chosen: 4 January 2027, by an agent/)
  await p.call('look_again', {choice: 'choices/message', text: 'Two came back late.', found: ['unclear'], next: '2027-03-01'})
  await p.call('look_again', {choice: 'choices/message', text: 'Nobody minds.', found: ['held'], said: 'It works.', next: '2027-03-01'})
  assert.deepEqual((await p.open()).project.get('choices/message').head.looks.map(look => [look.by, look.said]), [['agent', undefined], [undefined, 'It works.']])
  const q = await street()
  await decided(q)
  ;({head} = (await q.open()).project.get('choices/message'))
  assert.deepEqual([head.by, head.said], [undefined, 'Yes, do it.'])
  assert.match(await q.call('read', {addresses: ['choices/message']}), /Their words: “Yes, do it\.”/)
})

rule(46, async () => {
  const p = await street()
  await decided(p)
  await p.call('explain', {claim: 'understanding/asking', title: 'People settle the day themselves', text: 'They agree on it as they hand the thing over.'})
  const {project, account} = await p.open(), ground = project.get('choices/message').head.stands[0]
  assert.equal(ground.title, 'Asking for a thing back is the hard part')
  assert.equal(account.lostSupport(project.get('choices/message'))[0].moved, 'changed')
  assert.match(await p.call('read', {addresses: ['choices/message']}), /Tools come back within two days/)
})

test('every rule that the tools keep has a test', () => {
  const kept = [...spec.matchAll(/^\| The tools(?: in part, people for the rest)? \| ([\d, ]+) \|$/gm)].flatMap(([, list]) => list.split(', ').map(Number))
  const people = spec.match(/^\| People \| ([\d, ]+) \|$/m)[1].split(', ').map(Number)
  assert.deepEqual([...tested].sort((a, b) => a - b), kept.sort((a, b) => a - b))
  assert.deepEqual([...kept, ...people].sort((a, b) => a - b), [...rules.keys()])
})
