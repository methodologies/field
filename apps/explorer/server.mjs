import {spawn} from 'node:child_process'
import {createHash, randomBytes, timingSafeEqual} from 'node:crypto'
import {readdirSync, statSync} from 'node:fs'
import {readFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {dirname, join, posix} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readSource} from '@methodologies/atlas'
import {accountOf, acts, ask, channel, channels, FieldError, nameOf, openProject, places, pressed} from '../../core/index.mjs'
import {slug, today} from '../../core/basics.mjs'
import {html, markdown, raw} from './html.mjs'
import * as pages from './pages.mjs'

// A reading room for one project, on this machine only. An agent writes the
// project. The few buttons here each record one plain fact and can be undone.

const here = dirname(fileURLToPath(import.meta.url)), home = join(here, '..', '..')
const assets = {'/style.css': 'text/css', '/page.js': 'text/javascript'}
const policy = "default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"

// When each file was last written, and one digest that says whether any
// was. It follows the files a claim cites outside the project as well.
function written(project) {
  const hash = createHash('sha256'), times = new Map()
  const walk = (folder, path) => {
    let items
    try { items = readdirSync(folder, {withFileTypes: true}) } catch { return }
    for (const item of items) if (!item.name.startsWith('.')) {
      const at = path ? `${path}/${item.name}` : item.name
      if (item.isDirectory()) walk(join(folder, item.name), at)
      else try { const {mtimeMs, size} = statSync(join(folder, item.name)); times.set(at, mtimeMs); hash.update(`${at} ${mtimeMs} ${size}\n`) } catch {}
    }
  }
  walk(project.root, '')
  if (project.store) walk(project.store, 'private')
  for (const claim of project.all('claim')) for (const source of claim.sources) if (!source.to && source.status !== 'outside')
    try { hash.update(`${source.uri} ${statSync(join(project.root, project.folder, decodeURIComponent(source.uri.split('#')[0]))).mtimeMs}\n`) } catch {}
  return {stamp: hash.digest('hex').slice(0, 20), times}
}

export async function createExplorer({dir, on, env = process.env}) {
  const key = randomBytes(24).toString('hex'), said = new Map(), undo = new Map()
  let cache, origin
  async function read() {
    const now = cache && written(cache.project)
    if (!cache || cache.stamp !== now.stamp || !on && !cache.project.field.asOf && cache.project.on !== today()) {
      const before = now ?? written(await openProject(dir, {on, env})), project = await openProject(dir, {on, env}), account = accountOf(project)
      cache = {project, account, ...before, fixed: Boolean(project.field.asOf || on)}
    }
    return {...cache, token: html`<input type="hidden" name="seen" value="${cache.stamp}">`}
  }

  function layout(view, {title, main}, path, flash) {
    const {project} = view, count = kind => project.all(kind).filter(entry => !entry.facet).length
    const place = (to, name, number, style = '') => html`<a href="${to}" ${path === to || to !== '/' && path.startsWith(to + '/') || to === '/understanding' && path.startsWith('/part/') || to === '/people' && /^\/promises(\/|$)/.test(path) || to === '/' && /^\/notes(\/|$)/.test(path) ? html`aria-current="page"` : ''}>${name}${number ? html` <span class="${style}">${number}</span>` : ''}</a>`
    return html`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} · ${project.title}</title><link rel="stylesheet" href="/style.css"><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M2.5 1.5h11v13h-11zM9.5 1.5v13M7.5 5.5l4-2' stroke='%233d6288' stroke-width='1.2' fill='%23fff'/%3E%3C/svg%3E"><script src="/page.js" type="module"></script></head>
<body data-stamp="${view.stamp}"><a class="away" href="#main">Skip to the sheet</a><div class="book">
<header class="strip"><a class="name" href="/" title="${project.about ?? ''}">${project.title}</a><nav aria-label="Parts of the project">
${place('/', 'Activity')}${place('/understanding', 'Understanding', count('claim'))}${project.library.items.size ? place('/library', 'Library', count('report')) : ''}${place('/choices', 'Choices', count('choice'))}${place('/people', 'People', count('group'))}${place('/channels', 'Channels', count('channel'))}</nav>
<form action="/find" method="get" role="search"><input type="search" name="words" aria-label="Find by words" placeholder="Find" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="found" value="${view.asked ?? ''}"><div class="found-list" id="found" role="listbox" hidden></div></form><a class="button ask" href="/help" aria-label="Help" ${path === '/help' ? html`aria-current="page"` : ''}>?</a></header>
<main id="main" tabindex="-1">${flash ?? ''}${main}</main></div>
<div id="pulse" role="status" hidden>Something here has changed. <button type="button">Show it</button></div></body></html>`
  }

  const send = (response, status, type, body, headers = {}) => {
    response.writeHead(status, {'content-type': `${type}; charset=utf-8`, 'content-security-policy': policy, 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'cache-control': 'no-store', ...headers})
    response.end(body)
  }

  // Every address begins with the key. A cookie would go to every other
  // server on this machine as well. The pages write plain addresses, and the
  // key is put before them here.
  const keyed = markup => String(markup).replace(/( (?:href|src|action)=")\/(?!\/)/g, `$1/${key}/`)

  async function answer(request, response) {
    const url = addressIn(request.url, origin)
    if (!url) return send(response, 400, 'text/plain', 'This is not an address.')
    const [, given, rest] = /^\/([^/]*)(.*)$/s.exec(decodeURIComponent(url.pathname)), path = rest.replace(/(.)\/$/, '$1') || '/', query = url.searchParams, {port} = new URL(origin)
    // Only a browser that was opened from the terminal may read.
    if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(request.headers.host)) return send(response, 403, 'text/plain', 'This address does not belong to Field.')
    if (!same(given, key)) return send(response, 403, 'text/html', '<!doctype html><meta charset="utf-8"><title>Field</title><p style="font:1.05rem/1.6 system-ui;max-width:36rem;margin:3rem auto">Open Field from a terminal in the project with <code>field open</code>. The address it prints works until you stop it.</p>')

    if (assets[path]) return send(response, 200, assets[path], await readFile(join(here, path.slice(1))))

    const view = await read()
    if (request.method === 'GET' || request.method === 'HEAD') {
      if (!rest) return send(response, 303, 'text/plain', '', {location: `/${key}/`})
      if (path === '/pulse') return send(response, 200, 'text/plain', view.stamp)
      if (path === '/find.json') return send(response, 200, 'application/json', JSON.stringify(find(view, query.get('words') ?? '')))
      // A message with Undo stays until something else changes.
      const {markup: flash, stamp} = said.get(query.get('said')) ?? {}
      if (stamp !== view.stamp) said.delete(query.get('said'))
      const page = await pageFor(view, path, query)
      return send(response, page.status ?? 200, 'text/html', keyed(layout({...view, asked: path === '/find' ? query.get('words') : ''}, page, path, stamp && stamp !== view.stamp ? undefined : flash)))
    }
    if (request.method !== 'POST') return send(response, 405, 'text/plain', 'Field shows and records. It does nothing else.')
    if (![`http://127.0.0.1:${port}`, `http://localhost:${port}`].includes(request.headers.origin)) return send(response, 403, 'text/plain', 'This did not come from a page of this project.')
    const body = await bodyOf(request)
    if (body === undefined) return send(response, 413, 'text/plain', 'This is longer than a press of a button.')
    const form = new URLSearchParams(body), back = new URL(request.headers.referer ?? `/${key}/`, origin)
    const reply = (markup, stamp) => { const id = randomBytes(6).toString('hex'); said.set(id, {markup, stamp}); back.searchParams.set('said', id); return send(response, 303, 'text/plain', '', {location: back.pathname + back.search}) }
    const note = (...words) => html`<div class="told" role="status">${words}</div>`
    try {
      const again = /^\/undo\/([0-9a-f]{12})$/.exec(path)
      if (again) {
        if (!undo.has(again[1])) return reply(note(html`<p>That can no longer be undone here.</p>`))
        await acts.save(view.project, undo.get(again[1]))
        undo.delete(again[1])
        return reply(note(html`<p>It is as it was.</p>`))
      }
      const [, what, target] = /^\/do\/(keep|held|reread|aside)\/(.+)$/.exec(path) ?? []
      if (!what || view.fixed) return send(response, 404, 'text/plain', 'There is no such button.')
      if (form.has('seen') && form.get('seen') !== view.stamp) return reply(note(html`<p class="red">Not recorded. Something here has changed since you opened that page. Read it again, then press.</p>`))
      const {project, account} = view, [from, to] = target.split('/for/')
      const act = await (what === 'keep' ? acts.keep(project, account, target, `${pressed} Nobody described how.`, {person: true}) : what === 'held' ? acts.held(project, account, target) : what === 'reread' ? acts.reread(project, account, target, {person: true}) : acts.setAside(project, account, from, to, `${pressed} Nobody gave a reason.`, {person: true}))
      const before = await acts.save(project, act), id = randomBytes(6).toString('hex')
      undo.set(id, before)
      const {stamp, token} = await read()
      return reply(note(html`<p>${what === 'keep' ? html`Kept. “${nameOf(project.get(target))}”` : what === 'held' ? html`As expected. “${nameOf(project.get(target))}”` : what === 'reread' ? html`Read again. “${nameOf(project.get(target))}” stays as it is.` : html`Set aside. “${nameOf(project.get(from))}” changes nothing about “${nameOf(project.get(to))}”`}</p>`, html`<form method="post" action="/undo/${id}">${token}<button>Undo</button></form>`), stamp)
    } catch (error) {
      if (!(error instanceof FieldError)) throw error
      return reply(note(html`<p class="red">Not recorded. ${error.says}</p>`))
    }
  }

  async function pageFor(view, path, query) {
    const {project} = view, simple = {'/': pages.activity, '/notes': pages.notes, '/understanding': pages.understanding, '/choices': pages.choices, '/people': pages.people, '/promises': pages.promises, '/library': pages.library}
    if (simple[path]) return simple[path](view, query)
    if (path === '/help') return pages.help()
    if (path === '/find') return pages.answers(view, query.get('words') ?? '')
    if (path.startsWith('/part/')) return pages.wholePart(view, path.slice(6)) ?? pages.gone(path.slice(1))
    if (path === '/guide' || path.startsWith('/guide/')) return guidePage(path.slice(7))
    const source = /^\/source\/(\d+)\/(understanding\/[a-z0-9/-]+)$/.exec(path)
    if (source) return await sourcePage(view, source[2], Number(source[1])) ?? pages.gone(path.slice(1))
    if (path === '/channels') return pages.channels(view, query, {all: [...new Set([...(await channels(project)).map(({name}) => name), ...project.sent.keys()])]})
    // A channel that lost its page still shows what went out through it.
    const route = /^\/channels\/([a-z0-9-]+)$/.exec(path)?.[1]
    if (route) return (await channels(project)).some(({name}) => name === route) ? pages.channelSheet(view, await channel(route, project)) : project.sent.has(route) ? pages.channelSheet(view, {name: route, title: route, text: '', under: []}) : pages.gone(path.slice(1))
    const entry = project.get(path.slice(1))
    return entry ? pages.entry(view, entry, query) : pages.gone(path.slice(1))
  }

  async function sourcePage(view, address, n) {
    const entry = view.project.get(address), source = entry?.sources[n]
    if (!source || source.to || source.status === 'outside') return
    const seen = await readSource(view.project.view, {uri: source.uri}, {allowedRoots: [view.project.product]})
    const text = seen.status === 'ready' && (seen.cited ? Buffer.from(seen.content).subarray(seen.cited.start, seen.cited.end).toString('utf8') : seen.content)
    const path = posix.normalize(posix.join('field', view.project.folder, source.uri))
    return {title: source.title ?? path, main: html`<article class="alone"><p class="head say"><span>A source for ${pages.link(entry)}</span><span class="acts"><code>${path}</code></span></p><h1>${source.title ?? path}</h1>
      ${source.status === 'changed' ? html`<div class="alert"><p>This has changed since the claim was last read against it.</p></div>` : ''}
      ${text ? /\.md(#|$)/i.test(source.uri) ? html`<div class="prose">${markdown(text.replace(/^---\r?\n[^]*?\r?\n---\r?\n/, ''), {shift: 1})}</div>` : html`<div class="prose"><pre>${text}</pre></div>` : html`<p class="prose">This source could not be read.</p>`}</article>`}
  }

  async function guidePage(name) {
    const file = name || 'docs/README.md', folders = 'docs|base|spec|channels'
    const text = new RegExp(`^(?:${folders})/[\\w/-]+\\.md$`).test(file) ? await readFile(join(home, file), 'utf8').catch(() => undefined) : undefined
    if (text === undefined) return pages.gone('guide/' + name)
    const to = href => { const [path, section] = href.split('#'), at = posix.normalize(posix.join(posix.dirname(file), path)); return new RegExp(`^(?:${folders})/.+\\.md$`).test(at) ? `/guide/${at}${section ? '#' + section : ''}` : undefined }
    const named = String(markdown(text, {to})).replace(/<h([1-6])>(.*?)<\/h\1>/g, (_, level, words) => `<h${level} id="${slug(words.replace(/<[^>]+>/g, '').replace(/&[a-z#0-9]+;/g, ''))}">${words}</h${level}>`)
    return {title: /^# (.+)/m.exec(text)?.[1] ?? 'Guide', main: html`<article class="alone prose">${name ? html`<p class="say"><a href="/guide">Guide</a></p>` : ''}${raw(named)}</article>`}
  }

  function find(view, words) {
    const {project, account} = view, typed = words.toLowerCase().split(/\s+/).filter(Boolean)
    if (!typed.length) return []
    const kindOf = {note: places.notes, claim: places.understanding, choice: places.choices, promise: places.promises, group: places.people, channel: places.channels, report: places.library}
    const named = [...project.entries.values()].filter(entry => entry.kind !== 'page').filter(entry => { const name = `${nameOf(entry)} ${entry.address}`.toLowerCase(); return typed.every(word => name.includes(word)) }).sort((a, b) => nameOf(a).length - nameOf(b).length)
    const near = ask(project, account, words, {limit: 6}).groups.flatMap(group => group.hits).map(hit => project.get(hit.address)).map(entry => entry.owner ? project.get(entry.owner) : entry)
    return [...new Set([...named.slice(0, 8), ...near])].slice(0, 12).map(entry => ({address: entry.address, title: account.isClosed(entry) ? entry.title : nameOf(entry), kind: kindOf[entry.kind]}))
  }

  const server = createServer((request, response) => answer(request, response).catch(error => {
    process.stderr.write(`${error.stack}\n`)
    if (!response.headersSent) send(response, 500, 'text/html', '<!doctype html><meta charset="utf-8"><title>Field</title><p style="font:1.05rem/1.6 system-ui;max-width:36rem;margin:3rem auto">Field could not make this page. The reason is in the terminal.</p>')
    else response.end()
  }))
  return {server, key, listen: port => new Promise((done, fail) => {
    server.once('error', fail)
    server.listen(port, '127.0.0.1', () => { origin = `http://127.0.0.1:${server.address().port}`; done(`${origin}/${key}/`) })
  }), close: () => new Promise(done => { server.closeAllConnections(); server.close(done) })}
}

const addressIn = (text, origin) => { try { const url = new URL(text, origin); decodeURIComponent(url.pathname); return url } catch {} }
const same = (a, b) => { const [x, y] = [Buffer.from(String(a)), Buffer.from(b)]; return x.length === y.length && timingSafeEqual(x, y) }
async function bodyOf(request) {
  let text = ''
  for await (const part of request.setEncoding('utf8')) if ((text += part).length > 4096) return
  return text
}

export async function serve({dir, on, port, browser, say}) {
  const explorer = await createExplorer({dir, on}), address = await explorer.listen(port)
  say(`Open at ${address}\nIt answers on this machine only, until you press Control-C.`)
  if (browser) spawn({darwin: 'open', win32: 'explorer'}[process.platform] ?? 'xdg-open', [address], {stdio: 'ignore', detached: true}).on('error', () => {}).unref()
  await new Promise(done => { for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, done) })
  await explorer.close()
}
