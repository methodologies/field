import {list, plural, stop} from './basics.mjs'
import {sections} from './entry.mjs'

// Every title and every sentence of ours states something. A question
// leaves the reader to work out what we think. The rule is explained in
// docs/how-to/write.md.

const opener = /^(?:what|how|why|who|whom|whose|which|whether)\b/i

// Words that belong to someone else may ask, in quotation marks or italics.
// So may code, and the title of a page that is linked to.
// One organisation has a question mark in its name.
const ours = text => String(text ?? '').replace(/\bWhich\?(?=[\s’'.,;:)]|$)/g, 'The organisation')
  .replace(/^( {0,3})(`{3,}|~{3,})[^]*?^\1\2[^\n]*$/gm, '').replace(/`[^`\n]*`/g, '').replace(/^ {0,3}>.*$/gm, '')
  .replace(/<!--[^]*?-->/g, '').replace(/!?\[[^\]]*\]\([^)]*\)/g, '').replace(/https?:\/\/\S+/g, '')
  .replace(/(?<!\*)\*[^*\n]+\*(?!\*)|“[^”]*”|"[^"\n]*"|‘[^’\n]*’(?!\p{L})/gu, '')

export const questionsIn = text => ours(text).replace(/^#.*$/gm, '').split(/\n\s*\n|\n(?=\s*(?:[-*|]|\d+\.) )/).flatMap(part => part.replace(/\s+/g, ' ').match(/[^.?!]*\?/g) ?? []).map(sentence => sentence.replace(/^[\s)\]*_|-]+/, '')).filter(Boolean)

export function titleFault(title) {
  const said = ours(title).replace(/[*_]/g, '').trim(), word = opener.exec(said)?.[0]
  if (/\?/.test(said)) return `The title “${title}” asks a question.`
  if (word) return `The title “${title}” begins with “${word}”, so it names a question and does not answer it.`
}
const headingsIn = text => sections(text).slice(1).map(part => part.heading)

const mend = 'Say what is so. The subject comes first. “guide write” has the rules.'
export const needsTitle = (at, ...titles) => { for (const title of titles.flat()) { if (title && /[\r\n]/.test(title.trim())) stop('wrong-value', at, `A title is one line. This one has more: “${title.trim().split(/[\r\n]/)[0]} …”`); const says = title && titleFault(title); if (says) stop('not-a-statement', at, says, mend) } }
export function needsText(at, ...texts) {
  for (const text of texts.flat()) if (text) {
    needsTitle(at, headingsIn(text))
    const [asked] = questionsIn(text)
    if (asked) stop('not-a-statement', at, `The text asks a question: “${asked}”`, 'Say what is so, or say what is not known. Someone’s own question stands in quotation marks. “guide write” has the rules.')
  }
}

// What is left in files that were written or changed without the tools.
export const headingsOf = text => text ? headingsIn(text) : []
export function askedIn(titles, ...given) {
  const texts = given.filter(Boolean)
  const heads = [...titles, ...texts.flatMap(headingsIn)].filter(title => title && titleFault(title)), asked = texts.flatMap(questionsIn)
  if (!heads.length && !asked.length) return
  const parts = [...(heads.length ? [plural(heads.length, 'title')] : []), ...(asked.length ? [plural(asked.length, 'sentence')] : [])]
  return `${list(parts)} ${heads.length + asked.length === 1 ? 'asks' : 'ask'} instead of saying what is so. The first is “${heads[0] ?? asked[0]}”`.replace(/([.?!])”$/, '$1”').replace(/([^.?!])”$/, '$1”.')
}
