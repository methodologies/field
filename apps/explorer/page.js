// Small helps for reading. Every link and every sheet works without them.
const root = new URL('.', import.meta.url).pathname
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)]
const wake = () => { for (const button of $$('[data-copy]')) button.hidden = false; for (const button of $$('[data-quick] button')) button.hidden = true }
wake()

addEventListener('click', async event => {
  const copy = event.target.closest('[data-copy]')
  if (copy) {
    await navigator.clipboard.writeText(copy.dataset.copy)
    const was = copy.textContent
    copy.textContent = 'Copied'
    setTimeout(() => { copy.textContent = was }, 1500)
    return
  }
  // A name in the margin opens its sheet here, and the reader keeps their
  // place. Any way of asking for a new tab still gets one.
  const stay = event.target.closest('a[data-stay]')
  if (stay && !event.metaKey && !event.ctrlKey && !event.shiftKey && event.button === 0) { event.preventDefault(); show(stay.href, true) }
})

async function show(address, push) {
  const answer = await fetch(address).catch(() => undefined)
  if (!answer?.ok) { location.href = address; return }
  const next = new DOMParser().parseFromString(await answer.text(), 'text/html')
  if (push) history.pushState(null, '', address)
  document.querySelector('main').replaceWith(next.querySelector('main'))
  document.title = next.title
  wake()
  here = location.pathname + location.search
  const sheet = document.getElementById(new URL(address).hash.slice(1))
  if (sheet) { sheet.querySelector('h1')?.focus({preventScroll: true}); if (sheet.getBoundingClientRect().top > innerHeight - 160 || sheet.getBoundingClientRect().top < 50) sheet.scrollIntoView({block: 'start'}) }
}
// Going to a place on the same page needs nothing new.
let here = location.pathname + location.search
addEventListener('popstate', () => { if (location.pathname + location.search !== here) show(location.href, false) })
addEventListener('change', event => event.target.closest('[data-quick]')?.requestSubmit())

// Help lies over the page. Without this script the button leads to it.
const ask = document.querySelector('.strip .ask')
ask.addEventListener('click', async event => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.button) return
  event.preventDefault()
  const answer = await fetch(ask.href).catch(() => undefined)
  if (!answer?.ok) { location.href = ask.href; return }
  const layer = document.createElement('dialog'), head = document.createElement('header'), shut = Object.assign(document.createElement('button'), {type: 'button', textContent: 'Close'})
  layer.className = 'layer'
  layer.setAttribute('aria-labelledby', 'layer-title')
  head.append(Object.assign(document.createElement('h2'), {id: 'layer-title', textContent: 'Help'}), shut)
  layer.append(head, new DOMParser().parseFromString(await answer.text(), 'text/html').querySelector('[data-help]'))
  layer.addEventListener('click', event => { if (event.target === layer || event.target === shut) layer.close() })
  layer.addEventListener('close', () => { layer.remove(); ask.focus() })
  document.body.append(layer)
  layer.showModal()
})
ask.setAttribute('role', 'button')
ask.setAttribute('aria-haspopup', 'dialog')
ask.addEventListener('keydown', event => { if (event.key === ' ') { event.preventDefault(); ask.click() } })

// Finding an entry while typing
const field = document.querySelector('.strip input'), list = document.querySelector('.found-list')
let at = -1, timer
const close = () => { list.hidden = true; at = -1; field.setAttribute('aria-expanded', 'false') }
field.addEventListener('input', () => {
  clearTimeout(timer)
  timer = setTimeout(async () => {
    const words = field.value.trim()
    if (words.length < 2) return close()
    const found = await fetch(root + 'find.json?' + new URLSearchParams({words})).then(answer => answer.json()).catch(() => [])
    if (document.activeElement !== field || field.value.trim() !== words) return
    list.replaceChildren(...found.map(({address, title, kind}, n) => { const link = Object.assign(document.createElement('a'), {href: root + address, id: `find-${n}`, role: 'option'}); link.append(title, Object.assign(document.createElement('span'), {className: 'say soft', textContent: kind})); return link }))
    list.hidden = !found.length
    field.setAttribute('aria-expanded', String(Boolean(found.length)))
    at = -1
  }, 110)
})
field.addEventListener('keydown', event => {
  const links = $$('a', list)
  if (event.key === 'Escape') { close(); return }
  if (list.hidden || !links.length) return
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    at = (at + (event.key === 'ArrowDown' ? 1 : -1) + links.length + (at < 0 && event.key === 'ArrowUp' ? 1 : 0)) % links.length
    links.forEach((link, n) => link.setAttribute('aria-selected', String(n === at)))
    field.setAttribute('aria-activedescendant', links[at].id)
    links[at].scrollIntoView({block: 'nearest'})
  }
  if (event.key === 'Enter' && at >= 0) { event.preventDefault(); location.href = links[at].href }
})
field.addEventListener('blur', () => setTimeout(close, 160))
addEventListener('keydown', event => {
  if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return
  event.preventDefault()
  field.focus()
})

// An agent may be writing while someone reads. Say so, and never pull the
// page away.
const stamp = document.body.dataset.stamp, pulse = document.getElementById('pulse')
setInterval(async () => {
  if (document.hidden || !pulse.hidden) return
  const now = await fetch(root + 'pulse').then(answer => answer.ok ? answer.text() : stamp).catch(() => stamp)
  if (now !== stamp) pulse.hidden = false
}, 4000)
pulse.querySelector('button').addEventListener('click', () => location.reload())
