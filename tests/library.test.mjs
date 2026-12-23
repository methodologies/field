import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {test} from 'node:test'
import {columnsFor, rowsOf} from '../core/index.mjs'
import {example, fresh} from './help.mjs'

async function shelf() {
  const p = await fresh()
  await p.call('report', {title: 'Berth', type: 'Case', columns: {Severity: 'number', Sector: 'text', Checked: 'date'}, properties: {Severity: 3, Sector: 'Ports', Checked: '2026-10-01'}, tags: ['Late'], pages: [{title: 'Report', text: '# Berth\n\nText.'}]})
  await p.call('report', {title: 'Ashlar', type: 'Case', properties: {Severity: 1, Sector: 'Stone'}, pages: [{title: 'Report', text: '# Ashlar\n\nText.'}, {title: 'Limits', text: '# Limits\n\nText.'}]})
  await p.call('report', {title: 'Cable', type: 'Case', properties: {Sector: 'Ports'}, pages: [{title: 'Report', text: '# Cable\n\nText.'}]})
  const index = JSON.parse(await p.file('library/index.json'))
  await p.write('library/index.json', JSON.stringify({...index, columns: ['Title', 'Severity'], views: [{id: 'worst', title: 'Worst first', sort: 'Severity', descending: true, columns: ['Title', 'Severity']}, {id: 'ports', title: 'Ports', filters: {Sector: 'Ports'}, group: 'Type'}]}, null, 2) + '\n')
  return p
}
const titles = table => table.rows.map(item => item.title)

test('a view arranges the reports and the reader lays their own choice over it', async () => {
  const {project: {library}} = await (await shelf()).open()
  assert.deepEqual(titles(rowsOf(library)), ['Ashlar', 'Berth', 'Cable'])
  assert.deepEqual(titles(rowsOf(library, {view: 'worst'})), ['Berth', 'Ashlar', 'Cable'])
  assert.deepEqual(titles(rowsOf(library, {view: 'worst', sort: 'Title'})), ['Ashlar', 'Berth', 'Cable'])
  assert.deepEqual(titles(rowsOf(library, {view: 'ports'})), ['Berth', 'Cable'])
  assert.deepEqual(titles(rowsOf(library, {filters: {Tags: 'late'}})), ['Berth'])
  assert.deepEqual(columnsFor(library), ['Title', 'Type', 'Tags', 'Pages', 'Severity', 'Sector', 'Checked'])
})

test('a value nobody knows sorts last either way and is not a zero', async () => {
  const {project: {library}} = await (await shelf()).open()
  assert.equal(titles(rowsOf(library, {sort: 'Severity'})).at(-1), 'Cable')
  assert.equal(titles(rowsOf(library, {sort: 'Severity', descending: true})).at(-1), 'Cable')
  assert.equal(library.items.get('cable').properties.Severity, undefined)
})

test('changing one page of a report keeps the others and marks what cited it', async () => {
  const p = await shelf()
  await p.call('explain', {title: 'Stone is slow', text: 'It is.', stands: [{to: 'library/ashlar/report'}], under: 'understanding/assumption', id: 'slow'})
  await p.call('explain', {title: 'Limits are known', text: 'They are.', stands: [{to: 'library/ashlar/limits'}], under: 'understanding/assumption', id: 'known'})
  assert.equal((await p.refused('explain', {claim: 'understanding/slow', stands: [{to: 'library/ashlar'}]})).code, 'wrong-kind')
  await p.call('report', {report: 'library/ashlar', properties: {Severity: 2}, pages: [{id: 'report', text: '# Ashlar\n\nMore.'}]})
  const {project, account} = await p.open(), item = project.library.items.get('ashlar')
  assert.deepEqual([item.pages.length, item.properties], [2, {Severity: 2, Sector: 'Stone'}])
  assert.deepEqual(account.needs().rows.map(row => row.entry.address), ['understanding/slow'])
})

test('a report is written only where reports belong', async () => {
  const p = await shelf(), page = {title: 'Out', text: 'Text.'}
  for (const path of ['../outside.md', 'choices/slipped-in.md', 'library/items/x.md']) assert.equal((await p.refused('report', {title: 'Out', type: 'Case', pages: [{...page, path}]})).code, 'wrong-value', path)
  assert.equal((await p.refused('report', {title: 'Out', type: 'Case', pages: [{...page, id: 'Part 1'}]})).code, 'bad-name')
  assert.equal((await p.refused('report', {report: 'library/berht', title: 'Berth'})).code, 'no-such-entry')
  await p.call('report', {report: 'library/berth', properties: {}, pages: [{title: 'Report', text: '# Another'}]})
  const item = (await p.open()).project.library.items.get('berth')
  assert.deepEqual([item.properties.Severity, item.pages.map(page => page.id)], [3, ['report', 'report-2']])
})

test('a value has to fit its column', async () => {
  const p = await shelf()
  assert.equal((await p.refused('report', {report: 'library/berth', properties: {Severity: 'high'}})).code, 'wrong-value')
  await p.write('library/items/berth.json', (await p.file('library/items/berth.json')).replace('2026-10-01', 'October'))
  assert.match(await p.call('check'), /library\/berth: “Checked” holds "October"\. Expected a date/)
})

test('a page belongs to one report and every page can be reached', async () => {
  const p = await shelf()
  await writeFile(join(p.root, 'library', 'pages', 'stray.md'), '# Stray\n')
  assert.match(await p.call('check'), /library\/pages\/stray\.md[^]*unlisted/)
  const item = JSON.parse(await p.file('library/items/cable.json'))
  for (const [path, code] of [['library/pages/berth/report.md', 'repeated'], ['../private.md', 'wrong-value'], ['library/pages/none.md', 'no-such-file']]) {
    await p.write('library/items/cable.json', JSON.stringify({...item, pages: [{...item.pages[0], path}]}))
    assert.match(await p.call('check'), new RegExp(code), path)
  }
})

test('the example’s table reads the same in both tools', async () => {
  const p = await example('calendar'), listed = await p.call('browse', {part: 'library', view: 'cases'})
  assert.match(listed, /library\/harbour-week · Harbour Practice’s page offered a closed hour for twenty-five minutes\n {2}Practice: Harbour Practice · Week of: 2026-10-05/)
  assert.match(listed, /1 of 2 reports/)
  assert.equal((await p.refused('browse', {part: 'library', view: 'none'})).code, 'no-such-view')
})

test('a page can belong under an earlier one and stays there when the report changes', async () => {
  const p = await fresh()
  await p.call('report', {title: 'A long week', type: 'Case', columns: {}, pages: [{title: 'Report', text: '# Report'}, {title: 'Evidence', text: '# Evidence'}, {title: 'The log', text: '# The log', parent: 'evidence'}]})
  assert.equal((await p.refused('report', {title: 'Another', type: 'Case', pages: [{title: 'The log', text: '# The log', parent: 'evidence'}, {title: 'Evidence', text: '# Evidence'}]})).code, 'wrong-value')
  await p.call('report', {report: 'library/a-long-week', pages: [{id: 'the-log', text: '# The log\n\nLonger.'}]})
  const item = JSON.parse(await p.file('library/items/a-long-week.json'))
  assert.deepEqual(item.pages.map(({id, parent}) => [id, parent]), [['report', undefined], ['evidence', undefined], ['the-log', 'evidence']])
  assert.match(await p.call('read', {addresses: ['library/a-long-week']}), /  Evidence\n    library\/a-long-week\/evidence\n    The log\n      library\/a-long-week\/the-log/)
  await p.write('library/items/a-long-week.json', JSON.stringify({...item, pages: [item.pages[2], item.pages[0]]}))
  assert.match((await p.call('check')).replace(/\s+/g, ' '), /“parent” is "evidence"\. It names a page that comes before this one/)
})
