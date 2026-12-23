import {nameOf} from './project.mjs'

// A plain search over everything in a project. It ranks by the words two
// texts share and says how much it left out. It draws no conclusions.

const common = new Set(`a an and any are as at be been but by can could did do does for from had has have he her his how i if in into is it
its me my no not of on or our she so some such than that the their them then there these they this those to us was we were what when where
which who whom will with would you your about after all also because before between both each just more most much only other over same
should through too under until up very while know think tell anything something`.split(/\s+/))
const leans = {
  promise: ['promise', 'promised', 'promises', 'owe', 'owed', 'owing', 'terms', 'limit'], choice: ['choose', 'chose', 'chosen', 'choice', 'decide', 'decided', 'decision'],
  note: ['heard', 'said', 'say', 'told', 'quote']
}

export function stem(word) {
  let w = word.replace(/['’]s$/, '').replace(/['’]/g, '')
  if (w.length > 4) {
    if (w.endsWith('ies')) w = w.slice(0, -3) + 'y'
    else if (/(?:s|x|z|ch|sh)es$/.test(w)) w = w.slice(0, -2)
    else if (/[^sui]s$/.test(w)) w = w.slice(0, -1)
  }
  for (const end of ['ing', 'ed']) if (w.endsWith(end) && w.length - end.length > 3) {
    w = w.slice(0, -end.length).replace(/([bdfgmnprt])\1$/, '$1')
    break
  }
  return w.length > 4 ? w.replace(/e$/, '') : w
}
const segmenter = new Intl.Segmenter(undefined, {granularity: 'word'})
const wordsIn = text => [...segmenter.segment(text.toLowerCase().normalize('NFKC'))].filter(part => part.isWordLike).map(part => part.segment)
export const termsOf = text => wordsIn(text).filter(word => word.length > 1 && !common.has(word)).map(stem)

export const plain = text => text.replace(/^---[^]*?\n---\n/, '').replace(/^ {0,3}(?:~~~|```).*$/gm, '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/^#{1,6} +/gm, '')
  .replace(/^[>\-*+] +/gm, '').replace(/[*_`]+/g, '').replace(/^\|?[ :|-]+\|?$/gm, '').replace(/ *\| */g, ' · ')

const kindOf = entry => entry.kind === 'page' ? 'report' : entry.kind
// Who told us something is left out, so that a search never gathers it.
const indexes = new WeakMap()

function indexOf(project) {
  if (indexes.has(project)) return indexes.get(project)
  const docs = [], spread = new Map()
  for (const entry of project.entries.values()) {
    const text = entry.kind === 'report' ? [entry.type, ...entry.tags, ...Object.values(entry.properties)].join(' ') :
      [entry.words?.text ?? entry.text, entry.limits, entry.head?.for, entry.head?.from].filter(Boolean).join('\n\n')
    const counts = new Map(), title = nameOf(entry)
    let length = 0
    const add = (terms, weight) => { for (const term of terms) { counts.set(term, (counts.get(term) ?? 0) + weight); length += weight } }
    add(termsOf(title), 4)
    add(termsOf(text), 1)
    for (const term of counts.keys()) spread.set(term, (spread.get(term) ?? 0) + 1)
    docs.push({entry, counts, length, text})
  }
  const index = {docs, spread, average: docs.reduce((sum, doc) => sum + doc.length, 0) / (docs.length || 1),
    rarity: term => Math.log(1 + (docs.length - (spread.get(term) ?? 0) + .5) / ((spread.get(term) ?? 0) + .5))}
  indexes.set(project, index)
  return index
}

function scoreOf({counts, length}, terms, index) {
  let score = 0, matched = 0
  for (const term of terms) {
    const count = counts.get(term)
    if (!count) continue
    matched++
    score += index.rarity(term) * count * 2.2 / (count + 1.2 * (.4 + .6 * length / index.average))
  }
  return {score: score * (matched / terms.length) ** .5, matched}
}

// The passage that holds most of the words, cut to a length a list can hold.
export function extract(text, terms, index, {title, most = 260} = {}) {
  // A row of a table is a passage of its own.
  const parts = plain(text).split(/\n\s*\n|\n(?= · )/).map(part => part.replace(/\s+/g, ' ').replace(/^ ?· | · ?$/g, '').trim()).filter(part => part.length > 1 && part !== title)
  const worth = part => { const own = new Set(termsOf(part)); return terms.reduce((sum, term) => sum + (own.has(term) ? index.rarity(term) : 0), 0) }
  const best = parts.reduce((top, part) => { const w = worth(part); return w > top.worth ? {part, worth: w} : top }, {part: parts[0] ?? '', worth: 0}).part
  if (best.length <= most) return best
  const hit = [...best.matchAll(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu)].find(word => terms.includes(stem(word[0].toLowerCase())))?.index ?? 0
  const start = hit < most * .6 ? 0 : best.lastIndexOf(' ', hit - most * .3) + 1
  const end = start + most >= best.length ? best.length : best.lastIndexOf(' ', start + most)
  return (start ? '… ' : '') + best.slice(start, end) + (end < best.length ? ' …' : '')
}

export function ask(project, account, words, {limit = 5} = {}) {
  const index = indexOf(project)
  const said = wordsIn(words)
  const lean = Object.keys(leans).find(kind => said.some(word => leans[kind].includes(word)))
  const all = [...new Set(termsOf(words))]
  const pointed = lean ? all.filter(term => !leans[lean].map(stem).includes(term)) : all
  const terms = pointed.length ? pointed : all
  const best = new Map()
  // Words that only point at a list ask for the whole of it.
  const whole = lean && !pointed.length
  for (const doc of index.docs) {
    const {entry} = doc, kind = kindOf(entry)
    if (whole ? kind !== lean : !terms.length) continue
    const {score, matched} = whole ? {score: 1, matched: 1} : scoreOf(doc, terms, index)
    if (!matched) continue
    const key = entry.owner ?? entry.address
    if (!best.has(key) || best.get(key).score < score) best.set(key, {...best.get(key), entry, score, doc, pages: best.get(key)?.pages})
    if (entry.kind === 'page') (best.get(key).pages ??= []).push({address: entry.address, title: entry.title, score})
  }
  const order = ['claim', 'choice', 'group', 'promise', 'note', 'channel', 'report']
  if (lean) order.unshift(...order.splice(order.indexOf(lean), 1))
  const groups = order.map(kind => {
    const hits = [...best.values()].filter(hit => kindOf(hit.entry) === kind).sort((a, b) => b.score - a.score || a.entry.address.localeCompare(b.entry.address))
    return {place: {claim: 'understanding', choice: 'choices', promise: 'promises', group: 'people', channel: 'channels', note: 'notes', report: 'library'}[kind], total: hits.length, hits: hits.slice(0, limit).map(({entry, doc}) => {
      const owner = entry.owner ? project.get(entry.owner) : undefined
      const {promises, closed} = account.binding(entry.address)
      const shut = account.isClosed(entry)
      return {address: entry.address, title: shut ? entry.title : nameOf(entry), ...(owner ? {report: owner.title} : {}),
        state: account.stateOf(entry), promises: promises.map(p => p.to), closed: shut,
        ...(shut || entry.private && !entry.words ? {} : {extract: extract(doc.text, terms, index, {title: nameOf(entry)})}), ...(closed.length && !shut ? {onClosed: closed} : {})}
    })}
  }).filter(group => group.total)
  return {words, terms, groups, unmatched: terms.filter(term => !index.spread.has(term)).map(term => said.find(word => stem(word) === term) ?? term), searched: index.docs.length}
}

// Claims and open choices that share telling words with a new text. The
// person who brings the text decides whether any of them is right.
export function mayBearOn(project, account, text, {limit = 4, except = []} = {}) {
  const index = indexOf(project)
  const terms = [...new Set(termsOf(text))].filter(term => index.spread.has(term))
    .sort((a, b) => index.rarity(b) - index.rarity(a)).slice(0, 14)
  if (terms.length < 2) return []
  const hits = index.docs.filter(({entry}) => (entry.kind === 'claim' && !entry.facet || entry.kind === 'choice' && account.stateOf(entry) !== 'settled') && !except.includes(entry.address))
    .map(doc => ({entry: doc.entry, ...scoreOf(doc, terms, index)})).filter(hit => hit.matched >= 2).sort((a, b) => b.score - a.score)
  return hits.filter(hit => hit.score > hits[0].score * .45).slice(0, limit).map(({entry}) => ({address: entry.address, title: entry.title}))
}
