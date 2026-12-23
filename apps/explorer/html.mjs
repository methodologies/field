import MarkdownIt from 'markdown-it'
import {linksIn} from '../../core/index.mjs'
import {slug} from '../../core/basics.mjs'

// A template that escapes everything it is given unless it is already
// markup, and the one place where Markdown becomes markup.

class Markup { constructor(text) { this.text = text } toString() { return this.text } }
const escapes = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}
export const escape = text => String(text).replace(/[&<>"']/g, sign => escapes[sign])
const show = value => value === undefined || value === null || value === false || value === true ? '' :
  value instanceof Markup ? value.text : Array.isArray(value) ? value.map(show).join('') : escape(value)
export const html = (strings, ...values) => new Markup(strings.reduce((text, part, n) => text + show(values[n - 1]) + part))
export const raw = text => new Markup(text)

const prose = new MarkdownIt({html: false, linkify: false, typographer: false})
prose.renderer.rules.table_open = (tokens, at, options, page) => { page.tables = (page.tables ?? 0) + 1; return `<div class="wide" tabindex="0" role="region" aria-label="Table ${page.tables}"><table>` }
prose.renderer.rules.table_close = () => '</table></div>'

// `to` turns the address of a relative link into a page, or returns nothing
// when there is no page for it.
export function markdown(text, {to = () => undefined, shift = 0} = {}) {
  // Comments and bare anchors say nothing to a reader.
  const tokens = prose.parse((text ?? '').replace(/<!--[^]*?-->/g, '').replace(/<a (?:id|name)="[^"]*"><\/a>/g, ''), {}), used = new Set()
  for (const [n, token] of tokens.entries()) {
    if (token.type === 'heading_open') {
      const name = slug((tokens[n + 1].children ?? []).map(child => child.content).join('')), taken = used.has(name) ? `${name}-${[...used].filter(other => other.startsWith(name)).length}` : name
      used.add(taken)
      token.attrSet('id', taken)
    }
    if (shift && /^heading_(open|close)$/.test(token.type)) token.tag = 'h' + Math.min(6, Number(token.tag[1]) + shift)
    let dead = 0
    for (const child of token.children ?? []) {
      if (child.type === 'link_open') {
        const href = child.attrGet('href')
        if (/^https?:/i.test(href)) { child.attrSet('rel', 'noopener noreferrer'); child.attrSet('target', '_blank') }
        else if (!href.startsWith('#')) {
          const page = to(href)
          if (page) child.attrSet('href', page)
          else { child.tag = 'span'; child.attrs = [['title', href]]; dead++ }
        }
      } else if (child.type === 'link_close' && dead) { child.tag = 'span'; dead-- }
    }
  }
  return raw(prose.renderer.render(tokens, prose.options, {}))
}

export const entryProse = (entry, project, text = entry.text, options) => {
  const links = new Map(linksIn({...entry, text}, project).filter(link => link.to).map(link => [link.href, `/${link.to}${link.section ? '#' + link.section : ''}`]))
  return markdown(text, {...options, to: href => links.get(href)})
}

// Marks the words someone searched for.
export function marked(text, terms, stem) {
  const parts = []
  let last = 0
  for (const word of text.matchAll(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu)) if (terms.includes(stem(word[0].toLowerCase()))) {
    parts.push(html`${text.slice(last, word.index)}<mark>${word[0]}</mark>`)
    last = word.index + word[0].length
  }
  return [...parts, text.slice(last)]
}
