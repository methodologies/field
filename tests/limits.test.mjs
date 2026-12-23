import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {rm} from 'node:fs/promises'
import {join} from 'node:path'
import {test} from 'node:test'
import {promisify} from 'node:util'
import {fresh, home} from './help.mjs'

// What an agent cannot do on its own, and what the feed owes to the person
// who supervises it. Each of these was once possible.

const support = {channel: 'support', title: 'Support', text: 'Borrowers write here.\n\n## Limits and use\n\n`support_reply` answers one message. Never more than ten a day.', under: ['promises/words'], said: 'Yes. Ten a day is the most.'}
async function street() {
  const p = await fresh()
  await p.call('promise', {title: 'Use what people tell us to decide what the page does', for: 'Anyone who writes to us', standing: true, said: 'I promise that.', id: 'words'})
  await p.call('channel', support)
  await p.call('note', {how: 'told', channel: 'support', source: 'inbox/1', words: 'Never more than ten a day come back on time, and mine was one of them.', from: 'Someone who lends'})
  await p.call('choose', {title: 'Send a message', for: 'Borrowers', decides: 'The owner', expect: 'Two of six people answer within a day.', wrong: 'Someone feels told off.', id: 'message'})
  return p
}

test('taking words back changes no limit, no approval and no date', async () => {
  const p = await street(), page = await p.file('channels/support.md')
  await p.call('decide', {choice: 'choices/message', said: 'Yes, two of six is enough.', look: '2027-03-01'})
  const strike = (from, words, more) => ({note: 'notes/1', strike: [{from, words, ...more}], sure: true})
  assert.match((await p.refused('take_back', strike('channels/support', 'Never more than ten a day.', {instead: ''}))).says, /A person approves every word/)
  assert.equal(await p.file('channels/support.md'), page)
  // The person who approves the page hears about it.
  assert.match((await p.call('take_back', {note: 'notes/1'})).replace(/\s+/g, ' '), /channels\/support/)
  assert.equal((await p.refused('take_back', strike('choices/message', 'Two of six', {instead: 'One of six'}))).code, 'wrong-value')
  assert.equal((await p.refused('take_back', strike('choices/message', '2027-01-04'))).code, 'no-such-passage')
  assert.equal((await p.refused('take_back', strike('choices/message', '## Expectation Two of six'))).says, 'The passage holds a heading.')
  assert.equal((await p.refused('take_back', strike('promises/words', 'Use what people tell us', {instead: 'Sell what people tell us'}))).code, 'wrong-value')
  await p.call('take_back', strike('choices/message', 'Two of six people'))
  // The words are gone now, and the rule is the same.
  assert.equal((await p.refused('take_back', strike('choices/message', 'within a day', {instead: 'within a year'}))).code, 'wrong-value')
  await p.call('take_back', strike('promises/words', 'to decide what the page does'))
  const {project, account} = await p.open()
  assert.deepEqual([project.get('choices/message').head.struck, project.get('promises/words').head.struck], [['2027-01-04'], ['2027-01-04']])
  assert.deepEqual(account.events().filter(event => event.did === 'struck').map(event => event.entry.address).sort(), ['choices/message', 'promises/words'])
  assert.match(await p.call('check'), /The files are sound/)
})

test('a page of a channel never repeats what somebody told us', async () => {
  const p = await street()
  assert.equal((await p.refused('channel', {channel: 'support', text: 'One of them said never more than ten a day come back on time.', said: 'Fine.'})).code, 'repeats-private-words')
})

test('an agent changes only a promise that an agent made', async () => {
  const p = await street(), other = {promise: 'promises/words', title: 'Sell what people tell us', why: 'It was written down wrongly.'}
  assert.equal((await p.refused('promise', other)).at, 'said')
  assert.equal((await p.refused('promise', {promise: 'promises/words', remove: true})).at, 'promises/words')
  await p.call('promise', {title: 'Answer within two days', for: 'Someone who borrows', channels: ['support'], due: '2027-01-06', id: 'answer'})
  assert.equal((await p.refused('promise', {promise: 'promises/answer', id: 'other', why: 'A new name.'})).at, 'id')
  await p.call('promise', {promise: 'promises/answer', due: '2027-01-08', why: 'They are away until Friday.'})
  assert.equal((await p.refused('promise', {title: 'Send an offer', for: 'Someone', channels: ['support', 'sales']})).code, 'no-channel')
  await p.day('2027-01-05')
  await p.call('promise', {promise: 'promises/words', text: 'They can have their words back.', why: 'We had left this out.', said: 'Add that they can have them back.'})
  const {project, account} = await p.open()
  assert.deepEqual([project.get('promises/answer').head.changes, project.get('promises/words').head.changes], [[{on: '2027-01-04', by: 'agent'}], [{on: '2027-01-05', said: 'Add that they can have them back.'}]])
  assert.deepEqual(account.events().filter(event => event.part === 'promises' && event.did === 'changed').map(({day, by}) => [day, by]), [['2027-01-05', 'person'], ['2027-01-04', 'agent']])
  assert.match(await p.call('read', {addresses: ['promises/words']}), /Changed: 5 January 2027, by a person, with the words “Add that they can have\s+them back\.”/)
})

test('a draft of a page is shown before anyone approves it', async () => {
  const p = await fresh(), given = {channel: 'support', title: 'Support', text: 'Borrowers write here.'}, draft = await p.call('channel', {...given, preview: true})
  assert.match(draft, /# Support[^]*A person has to approve this before it is kept/)
  assert.doesNotMatch(draft, /"said"|"on"|days\.json/)
  assert.equal((await p.refused('channel', given)).at, 'said')
})

test('a record of what went out holds the name of an act and nothing private', async () => {
  const p = await street(), refused = async did => (await p.refused('sent', {channel: 'support', did})).code
  assert.deepEqual([await refused('Told the host that they can have it back'), await refused('reply\u0007'), await refused('a'.repeat(61)), await refused('')], Array(4).fill('wrong-value'))
  assert.equal(await refused('never_more_than_ten_a_day'), 'repeats-private-words')
  await p.call('sent', {channel: 'support', did: 'support_reply'})
  assert.match(await p.call('sent', {channel: 'support', did: 'support_reply', for: 'choices/message'}), /choices\/message is still open/)
  assert.match((await p.refused('choose', {choice: 'choices/message', remove: true})).says, /went out through support/)
  assert.match(await p.call('check'), /The files are sound/)
  // The command records today and takes no other day.
  const command = promisify(execFile)(process.execPath, [join(home, 'apps/cli/field.mjs'), 'sent', 'support', 'support_reply', '--on', '2026-01-01', '--in', p.dir], {env: {...process.env, ...p.env}})
  await assert.rejects(command, ({code, stderr}) => code === 2 && /takes no\s+other day/.test(stderr))
})

test('a record or a list of days that cannot be read is announced', async () => {
  const p = await street()
  await p.call('sent', {channel: 'support', did: 'support_reply'})
  await p.write('sent/support.json', '[')
  assert.match(await p.call('today'), /The files have 1 fault/)
  assert.match((await p.call('guide', {topic: 'channel/support'})).replace(/\s+/g, ' '), /The record of this channel cannot be read/)
  await p.write('days.json', '{')
  assert.match(await p.call('today'), /The files have 2 faults/)
  assert.equal((await p.refused('explain', {claim: 'understanding/assumption', title: 'People lend'})).at, 'days.json')
})

test('a channel keeps its page while anything names it', async () => {
  const p = await fresh(), forum = {channel: 'forum', title: 'The forum', text: 'People help one another.', said: 'Fine.'}, gone = {channel: 'forum', remove: true, said: 'Close it.'}
  await p.call('channel', forum)
  await p.call('note', {how: 'told', channel: 'forum', words: 'The ladder never came back.', from: 'Someone who lends'})
  // A closed note counts, although its words are not shown.
  assert.match((await p.refused('channel', gone)).says, /1 entry names this channel/)
  await p.call('take_back', {note: 'notes/1', sure: true})
  await p.call('sent', {channel: 'forum', did: 'forum_post'})
  assert.match((await p.refused('channel', gone)).says, /the record names it/)
  await rm(join(p.root, 'sent'), {recursive: true})
  await p.call('channel', gone)
  assert.deepEqual((await p.open()).account.events().filter(event => event.did === 'removed').map(({address, by}) => [address, by]), [['channels/forum', 'person']])
  assert.match(await p.call('check'), /The files are sound/)
})

test('a promise that is over covers nothing that comes in', async () => {
  const p = await street()
  assert.match((await p.refused('promise', {promise: 'promises/words', remove: true, said: 'No.'})).says, /notes\/1/)
  assert.match((await p.call('end_promise', {promise: 'promises/words', how: 'released', text: 'They all said so.'})).replace(/\s+/g, ' '), /channels\/support still names it/)
  assert.doesNotMatch(await p.call('guide', {topic: 'channel/support'}), /told under/)
  assert.match(await p.call('check'), /\[promise-over\]/)
  assert.equal((await p.refused('channel', {channel: 'support', under: ['promises/words'], said: 'Yes.'})).code, 'repeated')
})

test('the feed shows what was opened, changed and removed, and by whom', async () => {
  const p = await street()
  await p.day('2027-01-05')
  await p.call('choose', {choice: 'choices/message', wrong: 'Someone stops lending.'})
  await p.call('choose', {title: 'Send a letter', for: 'Borrowers', decides: 'The owner', expect: 'It helps.', id: 'letter'})
  await p.call('choose', {choice: 'choices/letter', remove: true})
  await p.call('channel', {channel: 'support', text: 'Borrowers write here. Nothing goes out.', said: 'Stop for now.'})
  await p.call('channel', {channel: 'support', text: 'Borrowers write here. Five a day is the most.', said: 'Start again with five.'})
  await p.call('bears_on', {note: 'notes/1', to: 'choices/message'})
  await p.call('set_aside', {from: 'notes/1', to: 'choices/message', why: 'It concerns another tool.'})
  const {account} = await p.open(), seen = account.events().filter(event => event.day === '2027-01-05').map(({did, entry, address, by, times}) => [did, address ?? entry.address, by, ...(times > 1 ? [times] : [])]).sort()
  assert.deepEqual(seen, [['aside', 'notes/1', 'agent'], ['changed', 'channels/support', 'person', 2], ['changed', 'choices/message', 'agent'], ['removed', 'choices/letter', 'agent']])
})

test('only a person decides without an expectation', async () => {
  const p = await fresh()
  await p.call('choose', {title: 'Send a message', for: 'Borrowers', decides: 'The owner', id: 'message'})
  assert.equal((await p.refused('decide', {choice: 'choices/message', without: true, look: '2027-03-01'})).code, 'no-expectation')
  await p.call('decide', {choice: 'choices/message', without: true, look: '2027-03-01', said: 'Just do it.'})
  await p.call('choose', {title: 'Send a letter', for: 'Borrowers', decides: 'The owner', expect: 'It helps.', id: 'letter'})
  assert.match((await p.call('decide', {choice: 'choices/letter', look: '2027-03-01'})).replace(/\s+/g, ' '), /an agent decided this, in place of the owner/)
})

test('a promise of a person changes only with their words, whichever part of it changes', async () => {
  const p = await street(), change = {promise: 'promises/words', why: 'They agreed to more.'}
  for (const more of [{}, {holder: 'Support'}, {text: 'More.'}, {channels: ['support']}]) assert.equal((await p.refused('promise', {...change, ...more})).at, 'said')
  // The groups say where it is filed.
  await p.call('people', {title: 'People who borrow', text: 'They need a tool once.', id: 'borrowers'})
  await p.call('promise', {promise: 'promises/words', people: ['people/borrowers']})
  assert.equal((await p.open()).project.get('promises/words').head.changes, undefined)
  // Nothing is recorded as changed when nothing changes, and every value given is used.
  assert.equal((await p.refused('promise', {...change, said: 'Yes.', title: 'Use what people tell us to decide what the page does'})).code, 'repeated')
  assert.equal((await p.refused('promise', {...change, said: 'Yes.', title: ' '})).code, 'missing')
  await p.call('promise', {...change, said: 'It holds until spring.', standing: false, text: 'Until spring.'})
  await p.call('promise', {...change, said: 'Leave the rest out.', text: ''})
  const {head, text} = (await p.open()).project.get('promises/words')
  assert.deepEqual([head.standing, head.changes.length], [undefined, 2])
  assert.doesNotMatch(text, /Until spring/)
  assert.match(text, /^## Changed on 2027-01-04\n\nThey agreed to more\.\n\n## Changed on/)
  assert.equal((await p.refused('promise', {...change, said: 'Yes.', why: 'Did they agree?', text: 'More.'})).code, 'not-a-statement')
  assert.equal((await p.refused('end_promise', {promise: 'promises/words', how: 'kept', text: 'Did we?'})).code, 'not-a-statement')
})

test('a promise belongs to a person once a person has set its terms', async () => {
  const p = await street()
  await p.call('promise', {title: 'Answer within two days', for: 'Someone who borrows', channels: ['support'], due: '2027-01-06', id: 'answer'})
  await p.call('promise', {promise: 'promises/answer', due: '2027-01-05', why: 'They asked for that.', said: 'One day.'})
  assert.equal((await p.refused('promise', {promise: 'promises/answer', due: '2027-02-05', why: 'We need more time.'})).at, 'said')
  assert.equal((await p.refused('promise', {promise: 'promises/answer', remove: true})).at, 'said')
  // The channel it was made through counts, whatever other channel is named.
  await p.call('promise', {title: 'Call back', for: 'Someone who lends', channels: ['support'], id: 'call'})
  await p.call('channel', {channel: 'apps', title: 'The page', text: 'People use it.', said: 'Fine.'})
  await p.call('channel', {channel: 'support', remove: true, said: 'Stop.'})
  assert.equal((await p.refused('promise', {promise: 'promises/call', due: '2027-01-09', why: 'They are away.', channels: ['apps']})).code, 'no-channel')
})

test('what was removed stays in the feed, with whoever removed it and their words', async () => {
  const p = await street(), removed = async () => (await p.open()).account.events().filter(event => event.did === 'removed').map(({address, by, said}) => [address, by, said])
  await p.call('promise', {title: 'Send the list', for: 'Hosts', said: 'Yes, we do.', id: 'list'})
  await p.call('promise', {promise: 'promises/list', remove: true, said: 'I never promised that.'})
  await p.call('choose', {title: 'Charge a fee', for: 'Borrowers', decides: 'The owner', id: 'fee'})
  await p.call('choose', {choice: 'choices/fee', remove: true})
  // The address of something that was removed goes to nothing else.
  assert.match(await p.call('choose', {title: 'Send one reminder', for: 'Borrowers', decides: 'The owner', id: 'fee'}), /^Kept choices\/fee-2/)
  await p.call('channel', {channel: 'support', remove: true, said: 'Stop for now.'})
  await p.day('2027-01-08')
  await p.call('channel', {...support, text: 'Borrowers write here.', said: 'Start again.'})
  assert.deepEqual((await removed()).sort(), [['channels/support', 'person', 'Stop for now.'], ['choices/fee', 'agent', undefined], ['promises/list', 'person', 'I never promised that.']])
  assert.match(await p.call('check'), /The files are sound/)
})

test('a sentence that states no expectation is none', async () => {
  const p = await street()
  for (const expect of ['Nobody wrote down what we expected before this was decided.', '<!-- none -->', '**…**']) assert.equal((await p.refused('choose', {choice: 'choices/message', expect})).at, 'expect', expect)
})

test('only words that somebody said or published leave a promise or a decision', async () => {
  const p = await street()
  await p.call('note', {how: 'seen', channel: 'usage', words: '12 of 40 tools', from: 'A count', title: 'Twelve tools', id: 'count', source: 'counts/1'})
  assert.match((await p.refused('take_back', {note: 'notes/count', strike: [{from: 'promises/words', words: 'Use'}], sure: true})).says, /nobody’s words are retold/)
  assert.match((await p.call('take_back', {note: 'notes/1', strike: [{from: 'promises/words', words: 'decide what the page does'}]})).replace(/\s+/g, ' '), /shares no word with this note/)
  // A wrong count is withdrawn, and nobody is said to have taken it back.
  await p.call('take_back', {note: 'notes/count', sure: true})
  assert.match(await p.file('notes/count.md'), /This was withdrawn/)
  assert.match((await p.refused('note', {how: 'seen', channel: 'usage', words: '12 of 40 tools', from: 'A count', title: 'Again', source: 'counts/1'})).says, /taken back or withdrawn/)
})

test('a correction finds the old words in the project before they are gone', async () => {
  const p = await street(), old = 'My sister has been in hospital since the spring and I lend around her visits.'
  await p.call('note', {how: 'told', channel: 'support', source: 'inbox/2', words: old, from: 'Someone who lends'})
  await p.call('explain', {title: 'Lending bends to other duties', text: 'One person said that a sister has been in hospital since the spring and that lending waits.', under: 'understanding/assumption', id: 'duties', stands: [{to: 'notes/2'}]})
  // Neither an address nor the name of a part holds private words.
  assert.match(await p.call('choose', {title: 'Help whoever has a sister who has been in hospital since the spring', for: 'Lenders', decides: 'The owner'}), /^Kept choices\/(?!help-whoever-has-a-sister-who-has-been-in-hospital-since)/)
  await p.call('explain', {title: 'Care comes first', text: 'It does.', tree: {title: 'My sister has been in hospital since the spring', scope: 'Care.'}, id: 'care'})
  assert.equal((await p.open()).project.trees.find(tree => tree.base === 'understanding/care').id.includes('sister'), false)
  const given = {note: 'notes/2', words: 'I lend around visits to a relative.'}, answer = (await p.call('correct', {...given, preview: true})).replace(/\s+/g, ' ')
  assert.match(answer, /understanding\/duties repeats these words: “sister has been in hospital since the spring and”/)
  assert.match(answer, /understanding\/care repeats these words[^]*the title or the scope of the part “My sister has been in hospital since the spring”\. Change them in “tree”, with explain on this claim/)
  await p.call('explain', {claim: 'understanding/care', tree: {title: 'Care', scope: 'Care for relatives.'}})
  await p.call('correct', {...given, strike: [{from: 'understanding/duties', words: 'that a sister has been in hospital since the spring and that lending waits', instead: 'that lending waits'}]})
  const {project} = await p.open()
  assert.equal(project.get('understanding/duties').text, 'One person said that lending waits.')
  assert.equal(project.trees.find(tree => tree.base === 'understanding/care').title, 'Care')
  assert.equal((await p.refused('explain', {claim: 'understanding/duties', tree: {title: 'Care', scope: 'Care.'}})).at, 'tree')
})

test('a passage leaves a title and two options without breaking them', async () => {
  const p = await street(), words = 'since her sister went to hospital in the spring'
  await p.call('note', {how: 'told', channel: 'support', words: `I lend less ${words}.`, from: 'Someone who lends'})
  await p.call('choose', {title: `Lend less ${words}`, for: 'Lenders', decides: 'The owner', expect: 'It helps.', options: [{title: `Block visits ${words}`}, {title: 'Block visits'}, {title: 'Leave it'}], id: 'less'})
  await p.call('decide', {choice: 'choices/less', option: `Block visits ${words}`, look: '2027-03-01'})
  await p.call('take_back', {note: 'notes/2', strike: [{from: 'choices/less', words: ` ${words}`}, {from: 'choices/less', words: 'Block visits'}], sure: true})
  const {project, account} = await p.open(), choice = project.get('choices/less')
  assert.equal(choice.title, 'Lend less [taken out]')
  assert.equal(new Set(account.choice('choices/less').options.map(option => option.title)).size, 3)
  assert.ok(account.choice('choices/less').options.some(option => option.title === choice.head.took))
  assert.match(await p.call('check'), /The files are sound/)
})

test('nothing new comes under a promise that is over', async () => {
  const p = await street()
  await p.call('promise', {title: 'Send the count', for: 'Hosts', said: 'Yes.', id: 'count'})
  await p.call('end_promise', {promise: 'promises/count', how: 'kept', text: 'We sent it.'})
  assert.equal((await p.refused('note', {how: 'told', channel: 'conversations', words: 'I lost a tool.', from: 'Someone', under: ['promises/count']})).code, 'repeated')
  assert.equal((await p.refused('choose', {choice: 'choices/message', under: ['promises/count']})).code, 'repeated')
})

test('a report is refused before it breaks the library', async () => {
  const p = await fresh(), report = {title: 'Nine loans', type: 'Count', columns: {Week: 'date'}, pages: [{id: 'main', title: 'The count', text: 'Nine.'}]}
  await p.call('report', report)
  assert.equal((await p.refused('report', {title: 'Two', type: 'Count', pages: [{id: 'a', title: 'A', text: 'First.'}, {id: 'a', title: 'B', text: 'Second.'}]})).code, 'repeated')
  assert.equal((await p.refused('report', {report: 'library/nine-loans', title: 'Two lines\nhere'})).code, 'wrong-value')
  assert.equal((await p.refused('report', {title: 'The index', type: 'Count', pages: [{title: 'Index', path: 'library/index.json'}]})).at, 'pages')
  for (const more of [{remove: true}, {title: 'Ten'}]) assert.match((await p.refused('report', {report: 'library/nine-loans/main', ...more})).says, /one page of library\/nine-loans/)
  assert.equal((await p.refused('note', {how: 'told', channel: 'support', words: 'Mine.', from: 'Someone', title: 'A title\nand a line of ours'})).at, 'title')
})

test('a settled choice has no next look, and reading an open one is no change to it', async () => {
  const p = await street()
  await p.call('decide', {choice: 'choices/message', look: '2027-03-01'})
  await p.call('look_again', {choice: 'choices/message', text: 'It is used.', found: ['held'], settle: true})
  assert.match((await p.refused('mark', {choice: 'choices/message', what: 'later', day: '2027-05-01'})).says, /settled/)
  await p.call('choose', {title: 'Send a letter', for: 'Borrowers', decides: 'The owner', stands: [{to: 'understanding/assumption', why: 'It counts.'}], id: 'letter'})
  await p.day('2027-01-05')
  await p.call('explain', {claim: 'understanding/assumption', title: 'People lend', text: 'They do.'})
  await p.call('mark', {choice: 'choices/letter', what: 'read'})
  await p.day('2027-01-06')
  await p.call('explain', {claim: 'understanding/assumption', read: true})
  const {account} = await p.open(), of = at => account.events().filter(event => event.entry?.address === at).map(({day, did, by, settles}) => [day, did, by, ...(settles ? ['settles'] : [])])
  assert.deepEqual(of('choices/letter'), [['2027-01-05', 'read', 'agent'], ['2027-01-04', 'opened', 'agent']])
  assert.deepEqual(of('understanding/assumption').filter(([day]) => day > '2027').map(([day, did]) => [day, did]), [['2027-01-06', 'read'], ['2027-01-05', 'changed']])
  assert.deepEqual(of('choices/message').find(([, did]) => did === 'looked'), ['2027-01-04', 'looked', 'agent', 'settles'])
})

// Whatever repeats six words in a row of somebody who took them back is named
// or gone, wherever it is in the folder.
const school = 'My daughter waits at the school gate at five and nobody else can fetch her. Last month I missed her twice because a client took that hour and I could not say why.'
const flat = answer => answer.replace(/\s+/g, ' ')
async function withSchool(before = async () => {}) {
  const p = await street()
  await before(p)
  await p.call('note', {how: 'told', channel: 'support', source: 'inbox/900', words: school, title: 'A host lost the hour for the school run', from: 'A host'})
  return p
}

test('each passage of an entry is named until all of them are gone', async () => {
  const p = await withSchool()
  await p.call('explain', {id: 'promised', under: 'understanding/assumption', stands: [{to: 'notes/2'}], title: 'A free hour can be a promised hour', text: 'One host said that a daughter waits at the school gate at five and nobody else can fetch her.\n\nThe same host said that a client took that hour and I could not say why.'})
  const first = {from: 'understanding/promised', words: 'a daughter waits at the school gate at five and nobody else can fetch her', instead: 'an hour was promised'}, second = {from: 'understanding/promised', words: 'a client took that hour and I could not say why', instead: 'the hour was lost'}
  assert.match(flat(await p.call('take_back', {note: 'notes/2'})), /understanding\/promised repeats these words: “daughter waits at the school gate at five and nobody else can fetch her” and “a client took that hour and i could not say why”/)
  assert.match(flat(await p.call('take_back', {note: 'notes/2', strike: [first]})), /understanding\/promised repeats these words: “a client took that hour/)
  assert.match(flat(await p.call('take_back', {note: 'notes/2', strike: [first, {...second, instead: 'a client took that hour and I could not say'}]})), /understanding\/promised repeats these words/)
  assert.doesNotMatch(flat(await p.call('take_back', {note: 'notes/2', strike: [first, second], sure: true})), /repeats these words/)
})

test('private words are found in a reason, a quotation, an address, a page title and a file nobody lists', async () => {
  const p = await withSchool(async p => {
    await p.call('choose', {title: 'Help when a daughter waits at the school gate at five', for: 'Hosts', decides: 'The owner'})
    await p.call('channel', {channel: 'forum', title: 'The forum', text: 'People help one another.', said: 'Fine.'})
    await p.call('channel', {channel: 'forum', remove: true, said: 'Close it. One wrote that her daughter waits at the school gate at five.'})
  })
  assert.equal((await p.refused('set_aside', {from: 'notes/2', to: 'choices/message', why: 'x'})).code, 'no-offer')
  await p.call('bears_on', {note: 'notes/2', to: 'choices/message'})
  assert.equal((await p.refused('set_aside', {from: 'notes/2', to: 'choices/message', why: 'The daughter waits at the school gate at five, and five is free.'})).code, 'repeats-private-words')
  await p.call('report', {title: 'Three hosts', type: 'Case', columns: {Place: 'text'}, pages: [{id: 'main', title: 'Three hosts', text: 'Three.'}, {id: 'daughter-waits-at-the-school-gate-at-five', title: 'A daughter waits at the school gate at five', text: 'The page offered five.'}]})
  assert.ok((await p.open()).project.get('library/three-hosts/page'))
  await p.call('choose', {choice: 'choices/message', about: 'She said: _daughter waits at the school gate_ and more.'})
  await p.call('decide', {choice: 'choices/message', said: 'Do it. She wrote:\nnobody else can fetch her.\nLast month I missed her twice.', look: '2027-03-01'})
  await p.write('library/pages/loose.md', 'A daughter waits at the school gate at five.\n')
  const answer = flat(await p.call('take_back', {note: 'notes/2'}))
  for (const says of [/choices\/help-when-a-daughter-waits-at-the-school-gate-at repeats these words[^.]*\. They are in its address/, /choices\/message repeats these words: “daughter waits at the school gate” and “nobody else can fetch her last month i missed her twice”|choices\/message repeats these words: “nobody else can fetch her last month i missed her twice” and “daughter waits at the school gate”/, /library\/three-hosts repeats these words/, /library\/pages\/loose\.md repeats these words[^.]*\. Take them out of this file by hand/]) assert.match(answer, says)
  // The words in which something was removed go by themselves.
  assert.doesNotMatch(answer, /days\.json/)
  await p.call('take_back', {note: 'notes/2', strike: [{from: 'library/three-hosts/page', words: 'A daughter waits at the school gate at five', instead: 'A duty at five'}], sure: true})
  assert.match(await p.file('library/items/three-hosts.json'), /"title": "A duty at five"/)
  const days = await p.file('days.json')
  assert.doesNotMatch(days, /One wrote/)
  assert.match(days, /"channels\/forum": \{"written":"2027-01-04","removed":\[\{"on":"2027-01-04","by":"person"\}\]\}/)
  assert.match(await p.call('check'), /The files are sound/)
})

test('a title that loses a passage is followed by the claims that cite it', async () => {
  const p = await withSchool()
  await p.call('promise', {id: 'five', title: 'Keep five free because a daughter waits at the school gate at five', for: 'A host', standing: true, said: 'Yes.'})
  await p.call('explain', {id: 'promised', under: 'understanding/assumption', title: 'A free hour can be a promised hour', text: 'It can.', stands: [{to: 'promises/five', title: 'Our promise'}]})
  assert.doesNotMatch(flat(await p.call('take_back', {note: 'notes/2', strike: [{from: 'promises/five', words: 'a daughter waits at the school gate at five'}], sure: true})), /repeats these words/)
  assert.doesNotMatch(await p.file('understanding/trees/world/points/promised.md'), /daughter/)
  const {project, account} = await p.open()
  assert.deepEqual(account.grounds('understanding/promised').map(({to, moved}) => [to, moved]), [['promises/five', 'changed']])
  assert.deepEqual(project.faults, [])
})

test('an expectation that was taken out has to be written again', async () => {
  const p = await withSchool(), expect = 'The host whose daughter waits at the school gate at five keeps that hour.'
  await p.call('choose', {id: 'five', title: 'Offer five only on request', for: 'Hosts', decides: 'The owner', expect})
  assert.match(flat(await p.call('take_back', {note: 'notes/2', strike: [{from: 'choices/five', words: expect}], sure: true})), /choices\/five no longer says what we expect/)
  assert.equal((await p.refused('decide', {choice: 'choices/five', look: '2027-03-01'})).code, 'no-expectation')
})

test('the machine that holds the words still finds them after another machine took them back', async () => {
  const p = await withSchool(), elsewhere = {dir: p.dir, env: {FIELD_PRIVATE: join(p.dir, 'elsewhere')}}, {call} = await import('../apps/mcp/tools.mjs')
  await p.call('explain', {id: 'promised', under: 'understanding/assumption', title: 'A free hour can be promised', text: 'A daughter waits at the school gate at five.'})
  assert.match(flat(await call('take_back', {note: 'notes/2', sure: true}, elsewhere)), /nobody has looked for them in the project/)
  assert.match(flat(await p.call('take_back', {note: 'notes/2', sure: true})), /understanding\/promised repeats these words/)
  assert.equal((await p.refused('note', {how: 'told', channel: 'support', source: 'inbox/900', words: school, from: 'A host'})).code, 'taken')
})

test('a claim that cannot be read is searched all the same', async () => {
  const p = await withSchool()
  await p.call('explain', {id: 'promised', under: 'understanding/assumption', title: 'A free hour can be promised', text: 'A daughter waits at the school gate at five.'})
  await p.write('understanding/trees/world/tree.json', '<<<<<<< HEAD')
  assert.match(flat(await p.call('take_back', {note: 'notes/2'})), /understanding\/trees\/world\/points\/promised\.md repeats these words/)
})

test('a preview never puts together what the people of a group told us', async () => {
  const p = await street()
  await p.call('people', {title: 'People who borrow', text: 'They need a tool once.', id: 'borrowers'})
  await p.call('note', {how: 'told', channel: 'conversations', words: 'I was let go in March and nobody at home knows.', from: 'Someone', people: ['people/borrowers']})
  for (const [tool, given] of [['people', {people: 'people/borrowers', remove: true}], ['people', {people: 'people/borrowers', drop: ['notes/2']}], ['note', {note: 'notes/2', title: 'A person lost a job'}]]) assert.doesNotMatch(await p.call(tool, {...given, preview: true}), /let go in March/)
})
