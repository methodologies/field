import assert from 'node:assert/strict'
import {test} from 'node:test'
import {ask, extract, mayBearOn, plain, stem} from '../core/ask.mjs'
import {example} from './help.mjs'

const {project, account} = await (await example('calendar')).open()
const hits = (words, options) => Object.fromEntries(ask(project, account, words, options).groups.map(group => [group.place, group.hits.map(hit => hit.address)]))

test('words are found in whatever form they were written', () => {
  assert.equal(new Set(['hour', 'hours'].map(stem)).size, 1)
  assert.equal(new Set(['screen', 'screens', 'screened', 'screening'].map(stem)).size, 1)
  assert.ok(hits('hour').understanding.includes('understanding/by-hand'))
})

test('each result names the promises that bind it', () => {
  const found = ask(project, account, 'arrange times by hand'), hit = found.groups.flatMap(group => group.hits).find(hit => hit.address === 'choices/guest-suggests')
  assert.deepEqual(hit.promises, ['promises/interview-words'])
})

test('a word that names a part puts that part first', () => {
  assert.equal(Object.keys(hits('what did we promise the practice'))[0], 'promises')
  assert.equal(Object.keys(hits('what have we decided about booking'))[0], 'choices')
  assert.equal(ask(project, account, 'promises').groups[0].total, 6)
  assert.deepEqual(Object.keys(hits('promises')), ['promises'])
})

test('a report is found once, through the page that says most', () => {
  assert.equal(hits('reception log therapist closed patient').library[0], 'library/harbour-week/report')
  const found = hits('comparison pages owners asked').library
  assert.equal(new Set(found.map(address => address.split('/')[1])).size, found.length)
  assert.equal(found[0], 'library/three-pages/limits')
})

test('nothing found says so and says how much was searched', () => {
  const found = ask(project, account, 'harpsichord')
  assert.deepEqual([found.groups, found.unmatched, found.searched], [[], ['harpsichord'], project.entries.size])
  assert.deepEqual(ask(project, account, 'the of and').groups, [])
})

test('an extract is a passage that holds the words, without its marks', () => {
  const index = {rarity: () => 1}, text = 'First part.\n\n## Heading\n\nThe *second* part has [a word](x.md) in it.\n\n| A | B |\n| --- | --- |\n| one | two |'
  assert.equal(extract(text, ['word'], index), 'The second part has a word in it.')
  assert.doesNotMatch(plain(text), /[*#]|\]\(/)
  const long = extract('word '.repeat(5) + 'filler '.repeat(120) + 'needle ' + 'after '.repeat(100), ['needl'], index)
  assert.ok(long.includes('needle') && long.length < 300 && long.startsWith('… ') && long.endsWith(' …'))
})

test('a new text is offered to the entries that share telling words with it', () => {
  const near = mayBearOn(project, account, 'The page offered an hour that was closed in the other calendar.')
  assert.ok(near.length && near.every(({address}) => /^(understanding|choices)\//.test(address)))
  assert.deepEqual(mayBearOn(project, account, 'Something about bread.'), [])
  assert.ok(!mayBearOn(project, account, 'gap calendar slot free', {except: ['understanding/empty-slot']}).some(({address}) => address === 'understanding/empty-slot'))
})
