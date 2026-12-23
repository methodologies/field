import assert from 'node:assert/strict'
import {chmod, mkdir, readdir, rm, stat, symlink, writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {test} from 'node:test'
import {example, fresh} from './help.mjs'

// A mistake in a project can be put right with the tools alone.

const promised = async p => p.call('promise', {said: 'Yes, promise that.', title: 'Use what people tell us to decide what the page does', for: 'Anyone on the street', standing: true, id: 'words'})

test('our own description of a note is put right and its words stay', async () => {
  const p = await fresh()
  await promised(p)
  await p.call('note', {how: 'told', channel: 'conversations', words: 'I mind having to ask for it back.', from: 'Someone who lends', title: 'Minds asking', remark: 'Said in passing.', under: ['promises/words']})
  await p.call('explain', {title: 'Asking for a thing back is hard', text: 'It is.', under: 'understanding/assumption', id: 'asking', stands: [{to: 'notes/1'}]})
  await p.call('note', {note: 'notes/1', title: 'A lender minds asking for a tool back', from: 'A lender', shown: 'The first page'})
  const {project, account} = await p.open(), {words} = project.get('notes/1')
  assert.deepEqual([words.title, words.head.from, words.head.shown, words.head.on, words.text], ['A lender minds asking for a tool back', 'A lender', 'The first page', '2027-01-04', 'I mind having to ask for it back.\n\n## Remark\n\nSaid in passing.'])
  assert.deepEqual(account.needs().rows, [], 'nothing comes back, because the words are the same')
  await p.call('note', {note: 'notes/1', remark: '', shown: ''})
  const after = (await p.open()).project.get('notes/1').words
  assert.deepEqual([after.text, after.head.shown], ['I mind having to ask for it back.', undefined])
  assert.match((await p.refused('note', {note: 'notes/1', words: 'Other words.'})).fix, /correct/)
  assert.equal((await p.refused('note', {how: 'told', channel: 'conversations'})).code, 'missing')

  await p.call('note', {how: 'published', channel: 'reading', words: 'We lend tools.', from: 'A page', source: 'https://lending.example', title: 'A page offers tools', id: 'page'})
  await p.call('note', {note: 'notes/page', source: 'https://lending.example/tools'})
  assert.equal((await p.open()).project.get('notes/page').head.source, 'https://lending.example/tools')
  await p.call('explain', {claim: 'understanding/asking', stands: [{to: 'notes/page'}]})
  assert.match((await p.refused('note', {note: 'notes/page', title: 'Tools are offered'})).says, /understanding\/asking cites it by its title/)
  assert.match(await p.call('check'), /The files are sound/)
})

test('a note comes out from under a promise it was put under by mistake', async () => {
  const p = await fresh()
  await promised(p)
  await p.call('promise', {said: 'Yes, promise that.', title: 'Send the count', for: 'The street', id: 'count'})
  await p.call('note', {how: 'told', channel: 'conversations', words: 'I mind asking.', from: 'Someone who lends', under: ['promises/words', 'promises/count']})
  await p.call('put_under', {to: 'notes/1', promises: ['promises/count'], mistake: true})
  assert.deepEqual((await p.open()).project.get('notes/1').head.under, ['promises/words'])
  assert.match((await p.refused('put_under', {to: 'notes/1', promises: ['promises/count'], mistake: true})).says, /not under promises\/count/)
  await p.call('explain', {title: 'Asking is hard', text: 'It is.', under: 'understanding/assumption', id: 'asking', stands: [{to: 'notes/1'}]})
  assert.equal((await p.refused('put_under', {to: 'notes/1', promises: ['promises/words'], mistake: true})).code, 'closed')
  await p.call('explain', {claim: 'understanding/asking', remove: true})
  assert.match(await p.call('put_under', {to: 'notes/1', promises: ['promises/words'], mistake: true}), /It is closed/)
})

test('a day is taken off a promise and an open choice', async () => {
  const p = await fresh()
  await p.call('promise', {said: 'Yes, promise that.', title: 'Send the count', for: 'The street', due: '2027-02-01', id: 'count'})
  await p.call('promise', {promise: 'promises/count', due: '', why: 'They want it whenever it is ready.', said: 'They said there is no hurry.'})
  await p.call('choose', {title: 'Send a message', for: 'Borrowers', decides: 'The owner', due: '2027-02-01', id: 'message'})
  await p.call('choose', {choice: 'choices/message', due: ''})
  const {project} = await p.open()
  assert.deepEqual([project.get('promises/count').head.due, project.get('choices/message').head.due], [undefined, undefined])
})

test('a new text of a choice replaces the whole of the old one', async () => {
  const p = await fresh()
  await p.call('choose', {title: 'Send a message', for: 'Borrowers', decides: 'The owner', about: 'Tools come back late.\n\n## Condition\n\nWe have an address.', expect: 'It helps.', id: 'message'})
  assert.match(await p.call('choose', {choice: 'choices/message', about: 'Tools come back late.'}), /“Condition” went with the old text/)
  assert.doesNotMatch(await p.file('choices/message.md'), /Condition/)
  assert.match(await p.file('choices/message.md'), /## Expectation\n\nIt helps\./)
  await p.call('choose', {choice: 'choices/message', about: 'They come back late.\n\n## Condition\n\nWe have an address.'})
  assert.match(await p.file('choices/message.md'), /^They come back late\.\n\n## Condition\n\nWe have an address\.\n\n## Expectation/m)
})

test('a page and a value come out of a report, and a wrong one is refused', async () => {
  const p = await fresh()
  await p.call('report', {title: 'Nine tools were lent', type: 'Count', columns: {Week: 'date', Tools: 'number'}, properties: {Week: '2027-01-01', Tools: 9}, pages: [{id: 'main', title: 'The count', text: 'Nine.'}, {id: 'method', title: 'The method', text: 'By hand.'}, {id: 'sheet', title: 'The sheet', text: 'One row.', parent: 'method'}]})
  await p.call('report', {report: 'library/nine-tools-were-lent', properties: {Week: ''}})
  assert.deepEqual((await p.open()).project.get('library/nine-tools-were-lent').properties, {Tools: 9})
  assert.match((await p.refused('report', {report: 'library/nine-tools-were-lent', pages: [{id: 'method', remove: true}]})).says, /sheet belongs under it/)
  await p.call('explain', {title: 'Nine tools were counted by hand', text: 'They were.', under: 'understanding/assumption', id: 'hand', stands: [{to: 'library/nine-tools-were-lent/method'}]})
  assert.match((await p.refused('report', {report: 'library/nine-tools-were-lent', pages: [{id: 'method', remove: true}, {id: 'sheet', remove: true}]})).says, /understanding\/hand is based on it/)
  await p.call('report', {report: 'library/nine-tools-were-lent', pages: [{id: 'sheet', remove: true}]})
  assert.deepEqual((await p.open()).project.get('library/nine-tools-were-lent').pages.map(page => page.id), ['main', 'method'])
  await assert.rejects(stat(join(p.root, 'library/pages/nine-tools-were-lent/sheet.md')))
  for (const [given, says] of [[{properties: {Week: 'soon'}}, /a date written/], [{pages: [{title: 'Gone', path: 'library/pages/gone.md'}]}, /is not there/], [{type: 'Case', columns: {Place: 'text'}}, /has no column “Tools”/]]) assert.match((await p.refused('report', {report: 'library/nine-tools-were-lent', ...given})).says, says)
  assert.match((await p.refused('report', {title: 'The same page', type: 'Count', pages: [{title: 'The count', path: 'library/pages/nine-tools-were-lent/main.md'}]})).says, /library\/nine-tools-were-lent already holds/)
  assert.match(await p.call('check'), /The files are sound/)
})

test('what is removed is let go of everywhere', async () => {
  const p = await fresh()
  await p.call('choose', {title: 'Help tools come back', for: 'Borrowers', decides: 'The owner', id: 'large'})
  await p.call('choose', {title: 'Send a message', for: 'Borrowers', decides: 'The owner', expect: 'It helps.', serves: ['choices/large'], id: 'message'})
  await p.call('decide', {choice: 'choices/message', said: 'Yes.', look: '2027-03-01'})
  await p.call('explain', {title: 'People lend', text: 'They do.', under: 'understanding/assumption', id: 'lend'})
  await p.call('report', {title: 'Nine tools were lent', type: 'Count', columns: {}, pages: [{title: 'The count', text: 'Nine.'}], links: [{to: 'choices/large'}, {to: 'understanding/lend'}]})
  assert.match(await p.call('choose', {choice: 'choices/large', remove: true}), /choices\/message no longer names it[^]*library\/nine-tools-were-lent no longer links to it/)
  await p.call('explain', {claim: 'understanding/lend', remove: true})
  assert.match(await p.call('check'), /The files are sound/)
  assert.deepEqual((await p.open()).project.get('library/nine-tools-were-lent').links, [])
})

test('a part of the claims in any script gets a name of its own', async () => {
  const p = await fresh()
  for (const title of ['借りる人', '貸す人']) await p.call('explain', {title: `${title} is a claim`, text: 'It is.', tree: {title, scope: 'People on the street.'}})
  assert.deepEqual((await p.open()).project.trees.map(tree => tree.id), ['world', 'part', 'part-2'])
})

test('a claim that relates two parts is read again', async () => {
  const p = await example('calendar'), {project} = await p.open(), [one, two] = project.trees
  await writeFile(join(p.root, 'seen.txt'), 'One.')
  await p.call('explain', {claim: one.base, stands: [{to: 'field/seen.txt'}]})
  const {digest} = await import('../core/basics.mjs'), facet = {id: 'both', via: two.id, on: one.base.split('/')[1], targets: [two.base.split('/')[1]], sources: [{uri: '../seen.txt', role: 'evidence', sha256: digest('One.')}]}
  const {mkdir} = await import('node:fs/promises')
  await mkdir(join(p.root, 'understanding/trees', one.id, 'facets'), {recursive: true})
  await p.write(`understanding/trees/${one.id}/facets/both.md`, `---\n${JSON.stringify(facet)}\n---\n# Both parts meet here\n\nThey do.\n`)
  const at = `understanding/${one.id}/both`
  assert.equal((await p.open()).project.get(at)?.facet, true, await p.call('check'))
  await writeFile(join(p.root, 'seen.txt'), 'Two.')
  assert.match(await p.call('today'), new RegExp(at))
  assert.equal((await p.refused('explain', {claim: at, title: 'Other'})).code, 'wrong-kind')
  await p.call('explain', {claim: at, read: true})
  assert.doesNotMatch(await p.call('today'), new RegExp(at))
})

test('private words are found in every place they can be repeated', async () => {
  const p = await fresh(), said = 'my brother keeps every single tool for months on end'
  await promised(p)
  await p.call('note', {how: 'told', channel: 'conversations', words: `I lend, and ${said}.`, from: 'Someone who lends', under: ['promises/words']})
  await p.call('explain', {title: 'People lend', text: 'They do.', under: 'understanding/assumption', id: 'lend'})
  const warned = /repeat something private from notes\/1/
  for (const [tool, given] of [
    ['note', {how: 'published', channel: 'reading', words: 'Nothing.', from: 'A page', source: 'https://a.example', title: 'A page says nothing', remark: `Like ${said}.`}],
    ['promise', {said: 'Yes, promise that.', title: 'Write to them', for: 'The street', holder: `The one who heard that ${said}`}],
    ['explain', {title: 'Lending ends', text: 'It ends.', tree: {title: 'Ends', scope: `Cases where ${said}.`}}],
    ['explain', {claim: 'understanding/lend', stands: [{to: 'https://a.example', title: `A page on how ${said}`}]}]
  ]) assert.match((await p.call(tool, given)).replace(/\s+/g, ' '), warned, tool)
  assert.match((await p.call('check')).replace(/\s+/g, ' '), /They are in the title or the scope of the part/)
})

test('a title keeps a name written like markup', async () => {
  const p = await fresh()
  await p.call('explain', {title: 'The <select> hides the last option', text: 'It does.', under: 'understanding/assumption', id: 'select'})
  assert.match(await p.call('browse', {part: 'understanding'}), /The <select> hides the last option/)
})

test('a private store that others can open is named', {skip: process.platform === 'win32'}, async () => {
  const p = await example('calendar')
  await chmod(join(p.env.FIELD_PRIVATE, 'calendar'), 0o755)
  assert.match(await p.call('check'), /open-store/)
})

test('a later look keeps its own headings and changes none of the first words', async () => {
  const p = await fresh()
  await p.call('choose', {title: 'Send a message', for: 'Borrowers', decides: 'The owner', expect: 'It helps.', wrong: 'Someone feels told off.', options: [{title: 'Send it'}, {title: 'Leave it'}], id: 'message'})
  await p.call('decide', {choice: 'choices/message', option: 'Send it', look: '2027-02-01'})
  await p.call('look_again', {choice: 'choices/message', text: '## Expectation\n\nWe thought it would hurt.\n\n## Wrong if\n\nNobody writes.\n\n## Options\n\n### Take it off\n\nIt goes.\n\n## Result\n\nNobody noticed.', found: ['wrong'], next: '2027-03-01'})
  await p.call('look_again', {choice: 'choices/message', text: 'Still nothing.', found: ['wrong'], next: '2027-04-01'})
  const {account} = await p.open(), read = account.choice('choices/message')
  assert.deepEqual([read.expect, read.wrong, read.options.map(option => option.title), read.more], ['It helps.', 'Someone feels told off.', ['Send it', 'Leave it'], []])
  assert.match(read.looks[0].text, /^## Expectation\n\nWe thought it would hurt\.[^]*### Take it off[^]*Nobody noticed\.$/)
  assert.equal(read.looks[1].text, 'Still nothing.')
})

test('a reading takes the wording that was read last, and a look comes after it', async () => {
  const p = await fresh(), changed = (claim, text) => p.call('explain', {claim: `understanding/${claim}`, text}), moved = async () => (await p.open()).account.needs().rows.filter(row => row.why.some(why => why.because === 'moved')).map(row => row.entry.address)
  for (const id of ['a', 'b']) await p.call('explain', {title: `Claim ${id}`, text: 'One.', under: 'understanding/assumption', id})
  await p.call('choose', {title: 'Send a message', for: 'Borrowers', decides: 'The owner', expect: 'It helps.', stands: [{to: 'understanding/a', why: 'It counts.'}, {to: 'understanding/b', why: 'It counts.'}], id: 'message'})
  await p.call('decide', {choice: 'choices/message', look: '2027-02-01'})
  const read = () => p.call('mark', {choice: 'choices/message', what: 'read'}), look = () => p.call('look_again', {choice: 'choices/message', text: 'It helps.', found: ['held'], next: '2027-03-01'})
  await changed('a', 'Two.'); await read()
  await changed('a', 'Three.'); await look()
  assert.deepEqual(await moved(), [])
  await p.day('2027-01-05')
  await changed('b', 'Two.'); await read()
  assert.deepEqual(await moved(), [])
})

test('a claim keeps its title as it was written, and says what is still unread', async () => {
  const p = await fresh(), title = 'The <select> menu shows `hours` and *names*'
  await p.call('explain', {title, text: 'It does.', under: 'understanding/assumption', id: 'menu'})
  await p.call('explain', {claim: 'understanding/menu', limits: 'The rest is not known.'})
  assert.match(await p.file('understanding/trees/world/points/menu.md'), /^# The <select> menu shows `hours` and \*names\*$/m)
  await p.call('note', {how: 'seen', channel: 'usage', words: 'Nine loans.', from: 'A count', title: 'Nine loans', id: 'nine', remark: 'One week.'})
  await p.call('explain', {claim: 'understanding/menu', stands: [{to: 'notes/nine'}]})
  await p.call('choose', {title: 'Send a message', for: 'Borrowers', decides: 'The owner', stands: [{to: 'understanding/menu', why: 'It counts.'}], id: 'message'})
  await p.call('note', {note: 'notes/nine', remark: 'Two weeks.'})
  assert.match((await p.call('explain', {claim: 'understanding/menu', text: 'It does so twice.'})).replace(/\s+/g, ' '), /notes\/nine changed after this claim was last read against it, so the claim still counts as unread/)
  // A group changes nothing about the claim itself.
  await p.call('people', {title: 'People who borrow', text: 'They need a tool once.', id: 'borrowers'})
  assert.doesNotMatch(await p.call('explain', {claim: 'understanding/menu', people: ['people/borrowers']}), /will come back/)
})

test('what is removed or moved leaves nothing broken behind', async () => {
  const p = await fresh(), report = {title: 'Nine loans', type: 'Count', columns: {Week: 'number'}, properties: {Week: 3}, pages: [{id: 'main', title: 'The count', text: 'Nine.'}]}
  await p.call('people', {title: 'People who borrow', text: 'They need a tool once.', id: 'borrowers'})
  await p.call('report', {...report, links: [{to: 'people/borrowers', why: 'They read it.'}]})
  assert.match((await p.call('people', {people: 'people/borrowers', remove: true})).replace(/\s+/g, ' '), /library\/nine-loans no longer links to it/)
  assert.match((await p.refused('report', {title: 'Another', type: 'Count', columns: {Week: 'text'}, pages: [{id: 'main', title: 'One', text: 'One.'}]})).says, /already holds a number/)
  await p.write('library/pages/second.md', 'Ten.\n')
  await p.call('report', {report: 'library/nine-loans', pages: [{id: 'main', path: 'library/pages/second.md'}]})
  await assert.rejects(stat(join(p.root, 'library/pages/nine-loans/main.md')))
  await p.call('promise', {title: 'Send the count', for: 'Lenders', said: 'Yes.', id: 'count'})
  await p.call('explain', {claim: 'understanding/assumption', stands: [{to: 'promises/count'}]})
  assert.match((await p.call('promise', {promise: 'promises/count', remove: true, said: 'I never said that.'})).replace(/\s+/g, ' '), /understanding\/assumption is based on it and will come back/)
  assert.match(await p.call('check'), /The files are sound/)
})

test('a promise that gets its whole text back repeats no earlier change', async () => {
  const p = await fresh()
  await p.call('promise', {title: 'Send the count', for: 'Lenders', said: 'Yes.', text: 'By letter.', id: 'count'})
  await p.call('promise', {promise: 'promises/count', text: 'By e-mail.', why: 'They asked for e-mail.', said: 'E-mail.'})
  const {text} = (await p.open()).project.get('promises/count')
  await p.call('promise', {promise: 'promises/count', text: text.replace('By e-mail.', 'By e-mail and a call.'), why: 'They asked for a call.', said: 'And call.'})
  assert.equal(((await p.open()).project.get('promises/count').text.match(/^## Changed on/gm) ?? []).length, 2)
})

test('a note that is filed under another channel says which promise it still has', async () => {
  const p = await example('calendar')
  await p.call('note', {how: 'told', channel: 'support', words: 'I lost an hour again.', from: 'A host'})
  assert.match((await p.call('note', {note: 'notes/6', channel: 'research'})).replace(/\s+/g, ' '), /It is still under promises\/support-words, which came with support\. Change that with put_under/)
})

test('an empty “instead” takes out a whole reason and the whole of the limits', async () => {
  const p = await fresh()
  await p.call('note', {how: 'told', channel: 'support', words: 'Mondays are gone.', from: 'A lender', promises: [{title: 'Use it well', for: 'Lenders', standing: true, said: 'Yes.'}]})
  await p.call('explain', {title: 'Lending has a rhythm', text: 'It has.', limits: 'One lender is away on Mondays.', under: 'understanding/assumption', id: 'rhythm'})
  await p.call('choose', {title: 'Send a message', for: 'Borrowers', decides: 'The owner', stands: [{to: 'understanding/rhythm', why: 'One lender is away on Mondays.'}], id: 'message'})
  await p.call('take_back', {note: 'notes/1', strike: ['understanding/rhythm', 'choices/message'].map(from => ({from, words: 'One lender is away on Mondays.', instead: ''})), sure: true})
  const {project} = await p.open()
  assert.equal(project.get('understanding/rhythm').limits, undefined)
  assert.match(project.get('choices/message').head.stands[0].why, /^\[Taken out on/)
})

test('a project with a symbolic link inside it stays shut', {skip: process.platform === 'win32'}, async () => {
  for (const [path, target] of [['library/pages/p.md', 'secret.txt'], ['promises', '.'], ['understanding/style.md', 'secret.txt']]) {
    const p = await fresh()
    await writeFile(join(p.dir, 'secret.txt'), 'A key of somebody else.')
    await mkdir(join(p.root, 'library', 'pages'), {recursive: true})
    await rm(join(p.root, path), {recursive: true, force: true})
    await symlink(join(p.dir, target), join(p.root, path))
    for (const [tool, given] of [['today'], ['read', {addresses: ['understanding/assumption']}], ['promise', {title: 'Say it first', for: 'Everyone', standing: true}]]) {
      const error = await p.refused(tool, given)
      assert.equal(error.code, 'linked')
      assert.equal(error.at, `field/${path}`)
    }
  }
})

test('taking words back removes the copy that a broken write left behind', async () => {
  const p = await fresh()
  await p.call('note', {how: 'told', channel: 'conversations', words: 'I keep the wooden ladder to myself.', from: 'Someone who lends'})
  const {project} = await p.open(), notes = join(project.store, 'notes')
  await writeFile(join(notes, '1.md.1abc.writing'), 'I keep the wooden ladder to myself.')
  await p.call('take_back', {note: 'notes/1', sure: true})
  assert.deepEqual(await readdir(notes), [])
})
