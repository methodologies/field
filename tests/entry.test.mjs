import assert from 'node:assert/strict'
import {test} from 'node:test'
import {digest} from '../core/basics.mjs'
import {arrange, editionOf, faultsIn, formatEntry, parseAddress, parseEntry, readChoice, readNote, sealOf, sections} from '../core/entry.mjs'

const note = '---\n{\n  "how": "seen",\n  "on": "2026-10-09",\n  "from": "A count at the door"\n}\n---\n# Forty people came\n\nForty at the first showing.\n'

test('an entry reads back as it was written', () => {
  const entry = parseEntry(note)
  assert.deepEqual(entry.head, {how: 'seen', on: '2026-10-09', from: 'A count at the door'})
  assert.equal(entry.title, 'Forty people came')
  assert.equal(entry.text, 'Forty at the first showing.')
  assert.equal(formatEntry(entry), note)
  assert.equal(parseEntry(note.replaceAll('\n', '\r\n')).text, entry.text)
})

test('an edition follows the words and ignores the facts above them', () => {
  const entry = parseEntry(note), moved = parseEntry(note.replace('2026-10-09', '2026-10-10')), reworded = parseEntry(note.replace('Forty at', 'Fifty at'))
  assert.equal(editionOf(entry), digest('# Forty people came\n\nForty at the first showing.\n'))
  assert.equal(editionOf(moved), editionOf(entry))
  assert.notEqual(editionOf(reworded), editionOf(entry))
})

test('damage is named and never guessed at', () => {
  for (const [text, says] of [
    [note.replace('"on"', '"how"'), /appears twice/], [note.replace('"how":', 'how:'), /not readable JSON/],
    ['---\n{}\n# No closing line\n', /no closing line/], ['---\n{}\n---\nNo title\n', /title is missing/], ['---\n[]\n---\n# A list\n', /object in braces/]
  ]) assert.throws(() => parseEntry(text), says)
})

test('a heading inside a fenced block belongs to the block', () => {
  const parts = sections('Before\n\n```text\n## Not a heading\n```\n\n## Expectation\n\nAfter')
  assert.deepEqual(parts.map(part => part.heading), [null, 'Expectation'])
  assert.match(parts[0].text, /## Not a heading/)
})

const choice = {title: 'Put a link in the newsletter', head: {for: 'Readers', decides: 'The owner'}, text: `One week.

## Options

Three ways to do it.

### Put a link in

They can check.

#### What it needs

A page.

### Leave things as they are

Nothing changes.

## What we asked first

Nobody yet.

## Expectation

Some pass it on.

## Wrong if

Nobody does.

## Looked again on 2026-10-12

Nine did.

### In detail

Nine presses.`}

test('the parts of a choice are found and the author’s own headings are kept', () => {
  const read = readChoice(choice)
  assert.equal(read.about, 'One week.')
  assert.equal(read.before, 'Three ways to do it.')
  assert.deepEqual(read.options.map(option => option.title), ['Put a link in', 'Leave things as they are'])
  assert.match(read.options[0].text, /They can check\.\n\n#### What it needs\n\nA page\./)
  assert.equal(read.expect, 'Some pass it on.')
  assert.equal(read.wrong, 'Nobody does.')
  assert.deepEqual(read.more, [{heading: 'What we asked first', text: 'Nobody yet.'}])
  assert.deepEqual(read.looks, [{on: '2026-10-12', text: 'Nine did.\n\n### In detail\n\nNine presses.'}])
})

test('a seal covers the first words and nothing added later', () => {
  const made = {...choice, head: {...choice.head, chosen: '2026-10-04', took: 'Put a link in', said: 'Yes.', look: '2026-11-04'}}
  const seal = entry => sealOf(parseEntry(formatEntry(entry))), first = seal(made)
  assert.equal(seal({...made, text: made.text + '\n\n## Looked again on 2026-11-04\n\nMore.'}), first)
  assert.equal(seal({...made, head: {...made.head, look: '2026-12-01', started: '2026-10-05', due: '2026-10-05'}}), first)
  for (const change of [{title: 'Another'}, {text: made.text.replace('Some pass', 'Many pass')}, {head: {...made.head, for: 'Everyone'}}, {head: {...made.head, said: 'No.'}}, {head: {...made.head, took: 'Leave things as they are'}}])
    assert.notEqual(seal({...made, ...change}), first)
})

test('a remark of ours stands apart from the words', () => {
  assert.deepEqual(readNote({text: 'Their words.\n\n## Remark\n\nOurs.'}), {words: 'Their words.', remark: 'Ours.'})
  assert.deepEqual(readNote({text: 'Their words.\n\n## Remarkable\n\nTheirs too.'}), {words: 'Their words.\n\n## Remarkable\n\nTheirs too.'})
})

test('an address names one part and one entry', () => {
  assert.deepEqual(parseAddress('choices/practice-week'), {folder: 'choices', id: 'practice-week'})
  assert.deepEqual(parseAddress('library/one/page'), {folder: 'library', id: 'one', page: 'page'})
  for (const bad of ['choices', 'choices/', 'choices/One', 'choices/a/b', 'elsewhere/a', '../notes/a', 'notes/../a', 'library/a/b/c', '', null, 4]) assert.equal(parseAddress(bad), null, String(bad))
})

test('members keep the order the specification gives them', () => {
  assert.deepEqual(Object.keys(arrange({seal: 's', for: 'f', decides: 'd', chosen: 'c'}, 'choice')), ['for', 'decides', 'chosen', 'seal'])
})

const codes = (shape, head, text = '') => faultsIn(shape, {head, title: 'A title', text, body: `# A title\n\n${text}`}).map(fault => fault.code)
test('every entry is checked on its own', () => {
  assert.deepEqual(codes('promise', {for: 'A guest', on: '2026-10-01', due: '2026-10-02'}), [])
  assert.deepEqual(codes('promise', {for: 'A guest', on: '2026-13-01'}), ['wrong-value'])
  assert.deepEqual(codes('promise', {for: 'A guest', on: '2026-10-01', standing: true, due: '2026-10-02'}), ['wrong-value'])
  assert.deepEqual(codes('promise', {for: 'A guest', on: '2026-10-01', kept: '2026-09-01'}), ['out-of-order'])
  assert.deepEqual(codes('promise', {on: '2026-10-01', dueBy: '2026-10-02'}), ['unknown-member', 'missing-member'])
  assert.deepEqual(codes('note', {how: 'published', channel: 'reading', on: '2026-10-01', from: 'A poster'}), ['missing-member'])
  assert.deepEqual(codes('note', {how: 'told', channel: 'conversations', on: '2026-10-01', from: 'A guest'}), ['private-in-project'])
  assert.deepEqual(codes('note', {how: 'seen', channel: 'usage', on: '2026-10-01', from: 'A count', happened: '2026-10-02'}), ['out-of-order'])
  assert.deepEqual(codes('note', {how: 'published', channel: 'reading', on: '2026-10-01', from: 'A poster', source: 'a wall', happened: '2026-10-02'}), [], 'a poster names a day to come')
  assert.deepEqual(codes('choice', {for: 'A', decides: 'B'}, '## Options\n\n### Only one\n\nText.'), ['one-option'])
  assert.deepEqual(codes('choice', {for: 'A', decides: 'B', took: 'x', look: '2026-10-02'}), ['too-early', 'too-early'])
  assert.deepEqual(codes('choice', {for: 'A', decides: 'B'}, '# Again'), ['second-title'])
  assert.deepEqual(codes('choice', {for: 'A', decides: 'B', chosen: '2026-10-01', seal: '0'.repeat(64)}), ['first-words-changed', 'missing-member'])
  assert.deepEqual(codes('choice', {for: 'A', decides: 'B', stands: [{to: 'notes/1'}, {to: 'notes/1'}]}).sort(), ['missing-member', 'missing-member', 'missing-member', 'missing-member', 'missing-member', 'missing-member', 'repeated'])
})
