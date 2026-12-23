import assert from 'node:assert/strict'
import {request} from 'node:http'
import {after, test} from 'node:test'
import {createExplorer} from '../apps/explorer/server.mjs'
import {example, fresh} from './help.mjs'

// The pages without a browser. What a reader’s browser adds is tested in
// browser.mjs.

const open = []
after(() => Promise.all(open.map(explorer => explorer.close())))
async function serve(p) {
  const explorer = await createExplorer({dir: p.dir, env: p.env}), address = new URL(await explorer.listen(0))
  open.push(explorer)
  const plain = text => text?.replaceAll(`/${explorer.key}/`, '/')
  const send = (path, {method = 'GET', headers = {}, body, key = explorer.key} = {}) => new Promise((done, fail) => {
    const call = request({host: '127.0.0.1', port: address.port, path: (key ? '/' + key : '') + path, method, headers: {host: address.host, ...headers}}, answer => { let text = ''; answer.setEncoding('utf8').on('data', part => { text += part }).on('end', () => done({status: answer.statusCode, headers: {...answer.headers, location: plain(answer.headers.location)}, text: plain(text)})) })
    call.on('error', fail)
    call.end(body)
  })
  const press = async (path, {key = explorer.key, origin = address.origin, from = '/', seen} = {}) => {
    const answer = await send(path, {method: 'POST', key, body: seen ? `seen=${seen}` : '', headers: {...(origin ? {origin} : {}), referer: `${address.origin}/${explorer.key}${from}`, 'content-type': 'application/x-www-form-urlencoded'}})
    return {...answer, page: answer.status === 303 ? await send(answer.headers.location) : undefined}
  }
  return {address, key: explorer.key, send, press}
}
const unescape = text => text.replace(/&(amp|lt|gt|quot|#39);/g, (_, name) => ({amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'"})[name])

test('only the browser that was opened from the terminal may read', async () => {
  const site = await serve(await example('calendar')), {address, key, send} = site
  assert.equal(address.pathname, `/${key}/`)
  for (const wrong of [null, '0'.repeat(48), key.slice(1)]) for (const path of ['/', '/choices', '/style.css', '/pulse', '/find.json?words=booking']) {
    const {status, text} = await send(path, {key: wrong})
    assert.equal(status, 403, path)
    assert.doesNotMatch(text, /Calendar|booking/)
  }
  assert.equal((await send('/', {headers: {host: 'evil.example'}})).status, 403)
  assert.equal((await send('/../../etc/passwd')).status, 403)
  assert.equal((await send('/%', {key: null})).status, 400)
  const {headers} = await send('/')
  // A cookie would reach every other server on this machine.
  assert.equal(headers['set-cookie'], undefined)
  assert.match(headers['content-security-policy'], /default-src 'none'.*script-src 'self'.*frame-ancestors 'none'/)
  assert.deepEqual([headers['x-content-type-options'], headers['cache-control'], headers['referrer-policy']], ['nosniff', 'no-store', 'same-origin'])
})

// A project in which something was taken back, passed over, removed and closed.
async function used() {
  const p = await example('calendar')
  await p.call('take_back', {note: 'notes/2', strike: [{from: 'choices/practice-week', words: 'It says how hosts keep hours today'}], sure: true})
  await p.call('take_back', {note: 'notes/store-review', sure: true})
  await p.call('set_aside', {from: 'notes/4', to: 'choices/chosen-hours', why: 'The page changes nothing about it.'})
  await p.call('explain', {claim: 'understanding/by-hand', limits: 'We asked two hosts.'})
  await p.call('mark', {choice: 'choices/practice-week', what: 'read'})
  await p.call('look_again', {choice: 'choices/follow-one-booking', text: 'The names did not match.', found: ['wrong', 'helped'], settle: true})
  await p.call('end_promise', {promise: 'promises/practice-count', how: 'kept', text: 'We sent the count.'})
  await p.call('promise', {promise: 'promises/practice-hours', text: 'It holds for every page.', why: 'We had left this out.', said: 'Add that.'})
  await p.call('choose', {title: 'Send a letter', for: 'Hosts', decides: 'The product owner', id: 'letter'})
  await p.call('choose', {choice: 'choices/letter', remove: true})
  await p.call('note', {how: 'told', channel: 'conversations', words: 'I use paper.', from: 'A host'})
  await p.call('channel', {channel: 'app-stores', remove: true, said: 'Leave the reviews.'})
  return p
}

for (const [name, given] of [['the example', () => example('calendar')], ['a project after more work', used]]) test(`every page of ${name} opens, and every link on it leads somewhere`, async () => {
  const {address, send} = await serve(await given()), seen = new Map(), queue = ['/', '/find?words=booking']
  while (queue.length) {
    const path = queue.shift()
    if (seen.has(path)) continue
    const {status, text} = await send(path)
    assert.equal(status, 200, path)
    seen.set(path, text)
    assert.doesNotMatch(text, /undefined|\[object |NaN|&amp;(?:amp|lt|quot);/, path)
    assert.equal((text.match(/<h1[ >]/g) ?? []).length >= 1, true, `${path} has a first heading`)
    assert.doesNotMatch(text, /<(textarea|input type="text")/, path)
    for (const [, href] of text.matchAll(/<a [^>]*?href="([^"]+)"/g)) {
      const link = unescape(href)
      if (/^https?:/.test(link)) { assert.doesNotMatch(link, new RegExp(address.host)); continue }
      const [to, hash] = link.split('#')
      if (hash && (!to || seen.has(to))) assert.ok((to ? seen.get(to) : text).includes(`id="${hash}"`), `${path} → ${link}`)
      if (to && !/open=/.test(to) && !queue.includes(to)) queue.push(to)
    }
  }
  assert.ok(seen.size > 25, String(seen.size))
})

test('the pages explain themselves in Help and nowhere else', async () => {
  const {send} = await serve(await example('calendar')), empty = await serve(await fresh()), {text: help} = await send('/help')
  const words = [...help.matchAll(/<dd>([^<]+)<\/dd>/g)].flatMap(([, text]) => unescape(text).split(/(?<=\.) /)).filter(text => text.length > 24)
  assert.ok(words.length > 20, String(words.length))
  for (const site of [send, empty.send]) for (const path of ['/', '/?part=notes', '/notes', '/notes/4', '/understanding', '/understanding/assumption', '/part/time', '/library', '/choices', '/choices/chosen-hours', '/promises', '/promises/interview-words', '/find?words=hour', '/channels', '/channels/support', '/channels/sales']) {
    const text = unescape((await site(path)).text)
    assert.match(text, /<a class="button ask" href="\/help" aria-label="Help"/, path)
    for (const sentence of words) assert.ok(!text.includes(sentence), `${path} explains itself: ${sentence}`)
    assert.doesNotMatch(text, /Field knows|The figure is how many|is worth giving to your agent|is worth a few lines/, path)
  }
})

test('sheets opened from a margin are laid beneath the entry', async () => {
  const {send} = await serve(await example('calendar'))
  const {text} = await send('/choices/chosen-hours?open=understanding/empty-slot,notes/5')
  assert.equal(text.match(/<section class="inset"/g).length, 2)
  assert.ok(text.indexOf('Offer only the hours that a host has chosen') < text.indexOf('A calendar shows the things that somebody wrote into it') && text.indexOf('A calendar shows the things that somebody wrote into it') < text.lastIndexOf('That’s when I pick up my daughter'))
  assert.equal((await send('/choices/chosen-hours?open=nothing/here')).status, 200)
})

test('an address that is not there says so', async () => {
  const {send} = await serve(await example('calendar'))
  for (const path of ['/choices/none', '/elsewhere', '/part/none', '/source/9/understanding/empty-slot', '/guide/../package.json', '/guide/core/write.mjs']) assert.equal((await send(path)).status, 404, path)
})

test('text from outside is shown as text', async () => {
  const p = await fresh()
  await p.call('note', {how: 'published', channel: 'reading', words: '<script>alert(1)</script> <img src=x onerror=alert(2)> [go](javascript:alert(3))', from: '<b>A page</b>', source: 'https://example.org/?a=1&b="2"', title: '<i>Title</i>', id: 'odd'})
  const {send} = await serve(p)
  for (const path of ['/notes/odd', '/notes', '/find?words=<script>', '/']) {
    const {text} = await send(path)
    assert.doesNotMatch(text, /<script>alert|<img|<b>A page|<i>Title|href="javascript/, path)
  }
})

test('a press records one plain fact and can be undone', async () => {
  const p = await example('calendar', {moving: true})
  // The clock of this copy moves, so everything in October is long past.
  const {press, send} = await serve(p), before = await p.file('promises/practice-count.md')
  const kept = await press('/do/keep/promises/practice-count')
  assert.match(kept.page.text, /Kept\. “Tell the practice what the count showed/)
  assert.match(await p.file('promises/practice-count.md'), /"kept": "\d{4}-\d\d-\d\d"[^]*Recorded with the button on the page\. Nobody described how\./)
  const undo = /action="(\/undo\/[0-9a-f]{12})"/.exec(kept.page.text)[1]
  assert.match((await press(undo)).page.text, /It is as it was/)
  assert.equal(await p.file('promises/practice-count.md'), before)
  assert.match((await press(undo)).page.text, /can no longer be undone here/)

  await press('/do/aside/notes/4/for/choices/guest-suggests')
  const {project, account} = await p.open()
  assert.equal(project.get('notes/4').head.bears.find(link => link.to === 'choices/guest-suggests').aside.why, 'Recorded with the button on the page. Nobody gave a reason.')
  assert.ok(account.offersTo('choices/chosen-hours').some(offer => offer.from === 'notes/4' && offer.waits), 'the other choice still waits for it')

  await press('/do/held/choices/practice-week')
  const {head} = (await p.open()).project.get('choices/practice-week')
  assert.deepEqual([head.looks.length, head.looks.at(-1).found], [2, ['held']])
  assert.match((await press('/do/keep/promises/interview-words')).page.text, /Not recorded\. A standing promise is never finished/)
  assert.equal((await send('/do/keep/promises/practice-count')).status, 404)
})

test('a press on a page that is out of date records nothing', async () => {
  const p = await example('calendar', {moving: true}), {press, send} = await serve(p), seen = /name="seen" value="([0-9a-f]+)"/.exec((await send('/choices/guest-suggests')).text)[1]
  await p.call('correct', {note: 'notes/4', words: 'I do open them now.'})
  assert.match((await press('/do/aside/notes/4/for/choices/guest-suggests', {seen})).page.text, /Not recorded\. Something here has changed since you opened that page/)
  assert.equal((await p.open()).project.get('notes/4').head.bears.find(link => link.to === 'choices/guest-suggests').aside, undefined)
})

test('the button that records a finding is there only on the day to look', async () => {
  const p = await fresh({on: null}), {press, send} = await serve(p)
  await p.call('explain', {title: 'People lend', text: 'They do.', under: 'understanding/assumption', id: 'lend'})
  await p.call('choose', {title: 'Send a message', for: 'Borrowers', decides: 'The owner', expect: 'It helps.', stands: [{to: 'understanding/lend', why: 'It says that they lend.'}], id: 'message'})
  await p.call('decide', {choice: 'choices/message', said: 'Yes.', look: '2999-01-01'})
  await p.call('explain', {claim: 'understanding/lend', title: 'Nobody lends', text: 'They do not.'})
  for (const path of ['/', '/choices/message']) assert.doesNotMatch((await send(path)).text, /As expected/, path)
  assert.match((await press('/do/held/choices/message')).page.text, /not due to be looked at/)
  assert.equal((await p.open()).project.get('choices/message').head.looks, undefined)
})

test('a made choice can be read again and left as it is', async () => {
  const p = await fresh({on: null}), {press, send} = await serve(p)
  await p.call('explain', {title: 'People lend', text: 'They do.', under: 'understanding/assumption', id: 'lend'})
  await p.call('choose', {title: 'Send a message', for: 'Borrowers', decides: 'The owner', expect: 'It helps.', stands: [{to: 'understanding/lend', why: 'It says that they lend.'}], id: 'message'})
  await p.call('decide', {choice: 'choices/message', said: 'Yes.', look: '2999-01-01'})
  await p.call('explain', {claim: 'understanding/lend', title: 'People lend to their neighbours'})
  assert.match((await send('/choices/message')).text, /I have read it/)
  assert.match((await press('/do/reread/choices/message')).page.text, /stays as it is/)
  const {project, account} = await p.open(), {head} = project.get('choices/message')
  assert.deepEqual([head.looks, head.read.stands.map(({to}) => to), account.lostSupport(project.get('choices/message'))], [undefined, ['understanding/lend'], []])
  assert.doesNotMatch((await send('/choices/message')).text, /I have read it/)
  assert.match(await p.call('check'), /The files are sound/)
})

test('a press from anywhere else does nothing', async () => {
  const p = await example('calendar', {moving: true}), {press} = await serve(p), before = await p.file('promises/practice-count.md')
  assert.equal((await press('/do/keep/promises/practice-count', {origin: 'https://evil.example'})).status, 403)
  assert.equal((await press('/do/keep/promises/practice-count', {origin: null})).status, 403)
  assert.equal((await press('/do/keep/promises/practice-count', {key: 'wrong'})).status, 403)
  assert.equal((await press('/do/erase/promises/practice-count')).status, 404)
  assert.equal(await p.file('promises/practice-count.md'), before)
})

test('a project whose clock stands still has no buttons', async () => {
  const {send, press} = await serve(await example('calendar'))
  for (const path of ['/', '/promises', '/choices/chosen-hours', '/promises/practice-count']) assert.doesNotMatch((await send(path)).text, /method="post"/, path)
  assert.equal((await press('/do/keep/promises/practice-count')).status, 404)
})

test('the pages read the files again when an agent has written', async () => {
  const p = await example('calendar'), {send} = await serve(p), before = (await send('/pulse')).text
  assert.equal((await send('/pulse')).text, before)
  await p.call('promise', {said: 'Yes, promise that.', title: 'Write to the projectionist', for: 'The projectionist', due: '2026-10-15'})
  assert.notEqual((await send('/pulse')).text, before)
  assert.match((await send('/')).text, /Write to the projectionist/)
  // Words that change outside the project count as well.
  const then = (await send('/pulse')).text
  await p.call('correct', {note: 'notes/4', words: 'I do open them now.'})
  assert.notEqual((await send('/pulse')).text, then)
})

test('a closed note shows its number and nothing else until somebody opens it', async () => {
  const p = await fresh()
  await p.call('note', {how: 'told', channel: 'conversations', words: 'I was let go from the bakery in March. Nobody at home knows.', from: 'A baker on Mill Lane', bears: [{to: 'understanding/assumption'}]})
  const {send} = await serve(p)
  for (const path of ['/', '/notes', '/understanding/assumption', '/find?words=bakery', '/find.json?words=bakery', '/find.json?words=kept']) assert.doesNotMatch((await send(path)).text.replace(/<input[^>]*>|<h1>“bakery”<\/h1>|<title>bakery/g, ''), /bakery|baker on|let go/i, path)
  const {text} = await send('/notes/1')
  assert.match(text, /<details[^>]*><summary>Show the words, to record our promise<\/summary>[^]*A baker on Mill Lane[^]*let go from the bakery/)
  assert.doesNotMatch(text.replace(/<details[^]*<\/details>/, ''), /bakery|baker on|let go/i)
  await p.call('promise', {said: 'Yes, promise that.', title: 'Use it to decide what the page does', for: 'Anyone who tells us something', standing: true, id: 'use'})
  await p.call('put_under', {to: 'notes/1', promises: ['promises/use']})
  // A browser keeps the titles of the pages it showed.
  assert.match((await send('/notes/1')).text, /<title>Note 1 · A product<\/title>/)
})

test('finding by typing gives the name of an entry before a passage in one', async () => {
  const {send} = await serve(await example('calendar')), found = JSON.parse((await send('/find.json?words=guest+earliest')).text)
  assert.equal(found[0].address, 'notes/4')
  assert.ok(found.length > 3 && found.length <= 12)
  assert.deepEqual(JSON.parse((await send('/find.json?words=')).text), [])
})

test('the guide opens in the pages with its links', async () => {
  const {send} = await serve(await example('calendar')), seen = new Set(), queue = ['/guide']
  while (queue.length) {
    const path = queue.shift()
    if (seen.has(path)) continue
    seen.add(path)
    const {status, text} = await send(path)
    assert.equal(status, 200, path)
    for (const [, href] of text.matchAll(/href="(\/guide[^"#]*)/g)) queue.push(href)
  }
  assert.ok(seen.has('/guide/docs/how-to/note.md') && seen.has('/guide/spec/SPEC.md') && seen.has('/guide/channels/support.md'))
})

test('the feed shows what came in and what was done, and its filters choose among them', async () => {
  const {send} = await serve(await example('calendar')), feed = async query => unescape((await send('/' + query)).text), titles = text => [...text.matchAll(/<h3><a class="bare" href="\/([^"]+)"/g)].map(([, at]) => at)
  const all = await feed('')
  assert.ok(all.indexOf('datetime="2026-10-14"') < all.indexOf('datetime="2026-10-13"') && all.indexOf('datetime="2026-10-13"') < all.indexOf('datetime="2026-10-02"'))
  assert.ok(titles(all).includes('notes/5') && titles(all).includes('understanding/empty-slot') && titles(all).includes('library/harbour-week'))
  assert.match(all, /Went out: support_reply 5 times, support_handover, support_promise for/)
  assert.ok(titles(await feed('?part=choices')).every(at => at.startsWith('choices/')))
  const support = await feed('?channel=support')
  assert.ok(titles(support).includes('notes/4') && !titles(support).includes('notes/store-review'))
  assert.deepEqual([titles(await feed('?part=choices&by=agent')).includes('choices/follow-one-booking'), titles(await feed('?part=choices&by=person')).includes('choices/follow-one-booking')], [true, false])
  // What people in a group told us is never listed together.
  const hosts = await feed('?group=people/hosts')
  assert.ok(titles(hosts).includes('understanding/empty-slot') && !titles(hosts).some(at => /^notes\/\d/.test(at)))
  assert.match(hosts, /What people in this group told us is not listed here/)
  assert.doesNotMatch(await feed('?group=people/hosts&channel=research'), /notes\/[23]"/)
  assert.match(await feed('?part=promises&channel=app-stores'), /Nothing here fits these filters/)
})

test('many entries of one kind on one day are one line that opens, and an entry without a day is counted', async () => {
  const p = await fresh(), {send} = await serve(p)
  for (let n = 0; n < 7; n++) await p.call('explain', {title: `People lend tool ${n}`, text: 'They do.', under: 'understanding/assumption'})
  const {text} = await send('/')
  assert.match(text, /<details><summary><span class="label">Claim<\/span><span>\d new claims<\/span><\/summary>/)
  assert.doesNotMatch((await send('/?part=understanding')).text, /<details>/)
  await p.write('days.json', '{}\n')
  assert.match((await send('/')).text, /8 claims and reports have no day/)
})

test('the pages say who did what, and never guess', async () => {
  const p = await fresh(), page = async path => (await (await serve(p)).send(path)).text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  await p.call('promise', {title: 'Use what people tell us', for: 'Anyone who writes to us', standing: true, said: 'I promise that.', id: 'words'})
  await p.call('channel', {channel: 'support', title: 'Support', text: 'Borrowers write here.', under: ['promises/words'], said: 'Yes.'})
  await p.call('people', {title: 'People who borrow', text: 'They need a tool once.', id: 'borrowers'})
  await p.call('people', {title: 'People who lend', text: 'They own the tools.', id: 'lenders'})
  await p.call('choose', {title: 'Send a message', for: 'Borrowers', people: ['people/borrowers'], decides: 'The owner', expect: 'It helps.', id: 'message'})
  assert.match(await page('/choices/message'), /The owner decides/)
  await p.call('decide', {choice: 'choices/message', look: '2027-03-01'})
  // An agent decided, and the role on the page is no claim about who did.
  assert.match(await page('/choices/message'), /An agent decided this\. The role that decides is the owner\./)
  const file = await p.file('choices/message.md')
  assert.doesNotMatch(await page('/'), /A person decided|The owner decided/)
  await p.call('sent', {channel: 'support', did: 'support_reply'})
  await p.call('sent', {channel: 'support', did: 'message_once', for: 'choices/message'})
  // What went out counts for a group only where it was for that group.
  assert.match(await page('/?group=people/borrowers'), /message_once for/)
  assert.doesNotMatch(await page('/?group=people/borrowers'), /support_reply/)
  assert.doesNotMatch(await page('/?group=people/lenders'), /Went out/)
  // A filter with one thing to choose is there as well.
  assert.match((await (await serve(p)).send('/')).text, /<select name="channel">/)
  await p.call('explain', {claim: 'understanding/assumption', title: 'People lend', text: 'They do.'})
  await p.call('choose', {title: 'Send a letter', for: 'Borrowers', decides: 'The owner', expect: 'It helps.', stands: [{to: 'understanding/assumption', why: 'It counts.'}], id: 'letter'})
  await p.call('decide', {choice: 'choices/letter', said: 'Yes.', look: '2027-03-01'})
  assert.match(await page('/choices/letter'), /A person decided this and said, “Yes\.”/)
  await p.call('explain', {claim: 'understanding/assumption', text: 'They do so once.'})
  await p.call('mark', {choice: 'choices/letter', what: 'read'})
  assert.match(await page('/choices/letter'), /An agent read it against what it is based on/)
  assert.ok(file)
})

test('what is closed or cannot be read is counted and announced', async () => {
  const p = await fresh(), page = async path => (await (await serve(p)).send(path)).text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  await p.call('people', {title: 'People who borrow', text: 'They need a tool once.', id: 'borrowers'})
  await p.call('note', {how: 'told', channel: 'support', words: 'The ladder never came back.', from: 'Someone who lends', people: ['people/borrowers']})
  await p.call('note', {how: 'seen', channel: 'usage', words: 'Nine loans.', from: 'A count', title: 'Nine loans', people: ['people/borrowers']})
  assert.match(await page('/'), /1 note is not in this feed, because nothing has been promised about it yet/)
  assert.match(await page('/notes?through=closed'), /Kept privately/)
  assert.match(await page('/channels'), /Support [^]*1 closed/)
  assert.match(await page('/channels/support'), /1 note is closed until a promise covers it, and not counted here/)
  assert.match(await page('/people/borrowers'), /1 note is closed until a promise covers it/)
  assert.match(await page('/people'), /They told us nothing yet 1 note read or counted 1 closed/)
  await p.call('sent', {channel: 'support', did: 'support_reply'})
  await p.write('sent/support.json', '[')
  await p.write('days.json', '{')
  assert.match(await page('/'), /The files have 2 faults, so something may be missing here/)
  assert.doesNotMatch(await page('/'), /before Field kept one/)
  assert.match(await page('/channels/support'), /The record of this channel cannot be read/)
})

test('a channel that lost its page still shows what went out', async () => {
  const p = await fresh(), site = await serve(p)
  await p.write('sent/forum.json', '[{"on": "2027-01-02", "did": "forum_post", "count": 1}]').catch(async () => { await p.call('sent', {channel: 'support', did: 'reply'}); await p.write('sent/forum.json', '[{"on": "2027-01-02", "did": "forum_post", "count": 1}]') })
  assert.equal((await site.send('/channels/forum')).status, 200)
  assert.match((await site.send('/channels')).text, /href="\/channels\/forum"/)
})

test('a press belongs to a person wherever it is shown, and Undo stays until something changes', async () => {
  const p = await example('calendar', {moving: true}), {send, press} = await serve(p), text = async path => (await send(path)).text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  await press('/do/held/choices/practice-week', {from: '/choices/practice-week'})
  assert.match((await p.call('read', {addresses: ['choices/practice-week']})).replace(/\s+/g, ' '), /It went as expected\. A person found this\./)
  const {headers} = await press('/do/keep/promises/practice-count', {from: '/promises/practice-count'})
  for (const time of ['the first time', 'after a reload']) assert.match((await send(headers.location)).text, />Undo</, time)
  assert.match(await text('/'), /A person recorded that we kept this promise to/)
  assert.match(await text('/promises/practice-count'), /A person recorded that it ended/)
  assert.match((await p.call('read', {addresses: ['promises/practice-count']})).replace(/\s+/g, ' '), /Recorded by a person/)
  await press('/do/aside/notes/4/for/choices/chosen-hours', {from: '/choices/chosen-hours'})
  assert.match(await text('/notes/4'), /Set aside on [^.]+, by a person\./)
  assert.doesNotMatch((await send(headers.location)).text, />Undo</)
  await p.call('end_promise', {promise: 'promises/no-reasons', how: 'released', text: 'Hosts told us they no longer mind.'})
  assert.match(await text('/'), /An agent recorded the end of this promise\. We were released by/)
})

test('one line for many counts each entry once, and a private note stays out of the list of a group', async () => {
  const p = await fresh(), {send} = await serve(p), text = async path => (await send(path)).text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  await p.call('people', {title: 'People who borrow', text: 'They need a tool once.', id: 'borrowers'})
  await p.call('promise', {title: 'Use what people tell us', for: 'Anyone who writes to us', standing: true, said: 'I promise that.', id: 'words'})
  await p.call('choose', {title: 'Send a message', for: 'Borrowers', people: ['people/borrowers'], decides: 'The owner', expect: 'It helps.', id: 'message'})
  await p.call('note', {how: 'told', channel: 'support', words: 'The ladder never came back.', title: 'A ladder went missing', from: 'Someone who borrows', people: ['people/borrowers'], under: ['promises/words'], bears: [{to: 'choices/message'}]})
  await p.call('set_aside', {from: 'notes/1', to: 'choices/message', why: 'It concerns another tool.'})
  assert.match(await text('/'), /A ladder went missing changes nothing here/)
  assert.doesNotMatch(await text('/?group=people/borrowers'), /A ladder went missing/)
  await p.call('decide', {choice: 'choices/message', look: '2027-03-01'})
  for (let n = 1; n <= 6; n++) await p.call('look_again', {choice: 'choices/message', text: `Look ${n}.`, found: ['unclear'], next: '2027-02-01'})
  assert.match(await text('/'), /1 choice looked at again, 6 times/)
  // The title of today never stands over an earlier day without a word.
  await p.day('2027-01-06')
  await p.call('promise', {promise: 'promises/words', title: 'Use what people tell us, and give it back', why: 'They asked for that.', said: 'Add that.'})
  assert.match(await text('/'), /A person promised this to anyone who writes to us\. It has changed since\./)
})

test('notes have no place in the menu and are reached from Activity', async () => {
  const {send} = await serve(await example('calendar')), menu = text => /<nav aria-label="Parts of the project">([^]*?)<\/nav>/.exec(text)[1]
  assert.doesNotMatch(menu((await send('/')).text), /Notes/)
  assert.match((await send('/?part=notes')).text, /<a href="\/notes">All notes in one list<\/a>/)
  for (const path of ['/notes', '/notes/4']) assert.match(menu((await send(path)).text), /<a href="\/" aria-current="page">Activity<\/a>/, path)
})
