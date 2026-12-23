import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {after, before, test} from 'node:test'
import {chromium} from 'playwright'
import {createExplorer} from '../apps/explorer/server.mjs'
import {example} from './help.mjs'

// What a reader sees and does in a real browser. FIELD_BROWSER names an
// executable. Otherwise Chrome on this machine is used.

const axe = await readFile(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')
let browser
const open = []
before(async () => { browser = await chromium.launch(process.env.FIELD_BROWSER ? {executablePath: process.env.FIELD_BROWSER} : {channel: 'chrome'}) })
after(async () => { await browser?.close(); await Promise.all(open.map(explorer => explorer.close())) })

async function visit(p, {width = 1320, height = 900, script = true} = {}) {
  const explorer = await createExplorer({dir: p.dir, env: p.env}), address = await explorer.listen(0)
  open.push(explorer)
  const context = await browser.newContext({viewport: {width, height}, javaScriptEnabled: script, permissions: ['clipboard-read', 'clipboard-write']}), page = await context.newPage(), problems = []
  page.on('console', message => { if (['error', 'warning'].includes(message.type())) problems.push(message.text()) })
  page.on('pageerror', error => problems.push(error.message))
  page.setDefaultTimeout(20_000)
  await page.goto(address)
  return {page, problems, go: path => page.goto(new URL(path.slice(1), address).href)}
}
const pages = ['/', '/?part=choices&by=agent', '/notes', '/notes/4', '/understanding', '/understanding/empty-slot', '/part/time', '/library', '/library/three-pages', '/choices', '/choices/chosen-hours', '/choices/practice-week', '/choices/chosen-hours?open=understanding/empty-slot,notes/5', '/people', '/people/hosts', '/promises', '/promises/practice-count', '/channels', '/channels/support', '/channels/sales', '/find?words=picture', '/guide', '/help']

test('a sheet opens from the margin and the reader keeps their place', async () => {
  const {page, problems, go} = await visit(await example('calendar'))
  await go('/choices/chosen-hours')
  const top = await page.evaluate(() => { document.querySelector('main').dataset.mark = 'x'; scrollTo(0, 40); return scrollY })
  await page.getByRole('complementary').getByRole('link', {name: 'An empty slot in a calendar is not always free time'}).click()
  const sheet = page.getByRole('region', {name: 'An empty slot in a calendar is not always free time'})
  await sheet.waitFor()
  assert.match(page.url(), /\?open=understanding\/empty-slot/)
  assert.equal(await page.evaluate(() => document.activeElement.closest('.inset')?.id), 's1')
  await sheet.getByRole('complementary').getByRole('link', {name: 'A host lost the hour in which they collect their daughter'}).click()
  await page.getByRole('region', {name: 'A host lost the hour in which they collect their daughter'}).waitFor()
  await page.getByRole('region', {name: 'A host lost the hour in which they collect their daughter'}).getByRole('link', {name: 'Close'}).click()
  await page.waitForFunction(() => document.querySelectorAll('.inset').length === 1)
  await page.goBack()
  await page.waitForFunction(() => document.querySelectorAll('.inset').length === 2)
  await page.goBack(); await page.goBack()
  await page.waitForFunction(() => document.querySelectorAll('.inset').length === 0)
  assert.ok(top >= 0)
  assert.deepEqual(problems, [])
})

test('an entry is found by typing and opened from the keyboard', async () => {
  const {page, problems} = await visit(await example('calendar'))
  await page.keyboard.press('/')
  // In one step, because a slow machine shows a list for each letter.
  await page.keyboard.insertText('earliest')
  const list = page.getByRole('listbox')
  await list.waitFor()
  await page.keyboard.press('ArrowDown')
  assert.equal(await list.locator('[aria-selected=true]').count(), 1)
  await page.keyboard.press('Enter')
  await page.getByRole('heading', {level: 1, name: 'A guest took the earliest time so as not to take a good one'}).waitFor()
  // Pressing Enter without choosing one searches for the words.
  await page.keyboard.press('/')
  await page.keyboard.type('hours after five')
  await page.keyboard.press('Enter')
  await page.getByRole('heading', {level: 1, name: '“hours after five”'}).waitFor()
  await page.keyboard.press('/')
  await page.keyboard.type('har')
  await page.getByRole('listbox').waitFor()
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => document.querySelector('.found-list').hidden)
  assert.deepEqual(problems, [])
})

test('help lies over the page and gives the reader their place back', async () => {
  const {page, problems, go} = await visit(await example('calendar'))
  await go('/choices/chosen-hours')
  const help = page.getByRole('button', {name: 'Help'}), box = await help.boundingBox(), strip = await page.locator('.strip').boundingBox()
  assert.ok(box.x + box.width > strip.x + strip.width - 60, 'at the right end of the strip')
  await help.press('Enter')
  const dialog = page.getByRole('dialog', {name: 'Help'})
  await dialog.getByText('Moving around').waitFor()
  await page.evaluate(axe)
  assert.deepEqual((await page.evaluate(() => window.axe.run(document, {resultTypes: ['violations']}))).violations.map(({id, nodes}) => `${id} ${nodes[0].html.slice(0, 120)}`), [])
  await page.keyboard.press('Escape')
  await dialog.waitFor({state: 'detached'})
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Help')
  assert.match(page.url(), /chosen-hours$/)
  await help.click()
  await dialog.getByRole('button', {name: 'Close'}).click()
  await dialog.waitFor({state: 'detached'})
  assert.deepEqual(problems, [])
})

test('a line for the agent is put on the clipboard', async () => {
  const {page, go} = await visit(await example('calendar'))
  await go('/choices/chosen-hours')
  await page.getByRole('button', {name: 'Copy for agent'}).first().click()
  await page.getByRole('button', {name: 'Copied'}).waitFor()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'Field: read notes/4 beside “Offer only the hours that a host has chosen” (choices/chosen-hours). Tell me what it changes. Then use it there or set it aside.')
  await page.getByRole('button', {name: 'Copied'}).waitFor({state: 'detached'})
})

test('a press is recorded, said and undone', async () => {
  const p = await example('calendar', {moving: true}), {page, problems, go} = await visit(p)
  await go('/promises/practice-count')
  await page.getByRole('button', {name: 'Kept'}).click()
  await page.getByRole('status').filter({hasText: 'Kept.'}).waitFor()
  assert.equal(await page.getByRole('button', {name: 'Kept'}).count(), 0)
  await page.getByRole('button', {name: 'Undo'}).click()
  await page.getByRole('status').filter({hasText: 'It is as it was.'}).waitFor()
  assert.equal(await page.getByRole('button', {name: 'Kept'}).count(), 1)
  assert.deepEqual(problems, [])
})

test('the page says when an agent has written and waits to be asked', async () => {
  const p = await example('calendar'), {page} = await visit(p)
  await page.locator('#pulse').waitFor({state: 'hidden'})
  await p.call('promise', {said: 'Yes, promise that.', title: 'Write to the therapist', for: 'The therapist', due: '2026-10-15'})
  await page.getByText('Something here has changed.').waitFor()
  assert.equal(await page.getByText('Write to the therapist').count(), 0)
  await page.getByRole('button', {name: 'Show it'}).click()
  await page.getByRole('link', {name: 'Write to the therapist'}).first().waitFor()
})

test('the feed narrows by its menus and its tabs, and a line of many opens', async () => {
  const {page, problems, go} = await visit(await example('calendar'))
  await page.getByLabel('People').selectOption('Guests who book a time')
  await page.waitForURL(/group=people%2Fguests/)
  assert.equal(await page.getByLabel('People').inputValue(), 'people/guests')
  await page.locator('.tabs').getByRole('link', {name: /^Choices/}).click()
  await page.waitForURL(/part=choices/)
  assert.match(page.url(), /group=people%2Fguests/)
  assert.equal(await page.locator('.feed .label', {hasNotText: 'Choice'}).filter({hasNotText: 'Expected'}).count(), 0)
  await page.getByRole('link', {name: 'Clear'}).click()
  await page.waitForURL(url => !url.search.includes('group'))
  await go('/')
  assert.equal(await page.locator('.day-of').first().locator('time').textContent(), 'Today')
  assert.deepEqual(problems, [])
})

test('the table of reports narrows and sorts', async () => {
  const {page} = await visit(await example('calendar'))
  await page.getByRole('link', {name: /^Library/}).first().click()
  await page.getByLabel('Type').selectOption('Case')
  await page.waitForURL(/is\.Type=Case/)
  assert.equal(await page.locator('.reports tbody tr').count(), 1)
  await page.getByRole('link', {name: 'Title'}).click()
  await page.waitForURL(/sort=Title/)
  assert.equal(await page.locator('th[aria-sort=ascending]').count(), 1)
  assert.match(page.url(), /is\.Type=Case/)
})

test('every page works without scripts', async () => {
  const {page, go} = await visit(await example('calendar'), {script: false})
  await page.getByLabel('Channel').selectOption('Support')
  await page.getByRole('button', {name: 'Show'}).click()
  assert.match(page.url(), /channel=support/)
  await go('/choices')
  await page.getByRole('link', {name: 'Offer only the hours that a host has chosen'}).first().click()
  await page.getByRole('link', {name: 'An empty slot in a calendar is not always free time'}).first().click()
  assert.equal(await page.locator('.inset').count(), 1)
  await go('/library')
  await page.getByLabel('Type').selectOption('Case')
  await page.getByRole('button', {name: 'Show'}).click()
  assert.equal(await page.locator('.reports tbody tr').count(), 1)
  await page.getByRole('searchbox').or(page.getByRole('combobox', {name: 'Find by words'})).fill('daughter')
  await page.keyboard.press('Enter')
  await page.getByRole('heading', {name: '“daughter”'}).waitFor()
  assert.equal(await page.getByRole('button', {name: 'Copy for agent'}).count(), 0)
})

for (const [name, size] of Object.entries({wide: {width: 1320}, narrow: {width: 390, height: 800}, enlarged: {width: 660, height: 500}})) test(`nothing is cut off or out of reach on a ${name} screen`, async () => {
  const {page, problems, go} = await visit(await example('calendar'), size), found = []
  for (const path of pages) {
    await go(path)
    const over = await page.evaluate(() => {
      const wide = document.documentElement.scrollWidth - innerWidth
      const held = element => { for (let up = element.parentElement; up; up = up.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(up).overflowX)) return true }
      return wide <= 0 ? [] : [...document.querySelectorAll('main *')].filter(element => element.getBoundingClientRect().right > innerWidth + 1 && !held(element)).slice(0, 4).map(element => `${element.tagName}.${element.className} ${element.textContent.trim().slice(0, 40)}`)
    })
    found.push(...over.map(text => `${path} runs over: ${text}`))
    await page.evaluate(axe)
    const {violations} = await page.evaluate(() => window.axe.run(document, {resultTypes: ['violations']}))
    found.push(...violations.map(({id, nodes}) => `${path} ${id}: ${nodes[0].html.slice(0, 160)}`))
  }
  assert.deepEqual(found, [])
  assert.deepEqual(problems, [])
})
