import {readdir, readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {addDays, isID, stop} from './basics.mjs'
import {parseEntry} from './entry.mjs'

// A channel is a route by which things reach us and by which we reach
// people. A project writes a page for each one it uses. Field brings a
// general guide for the common ones, and a project’s page is read before it.

const shipped = fileURLToPath(new URL('../channels/', import.meta.url))
let names
const guides = async () => names ??= (await readdir(shipped)).filter(name => name.endsWith('.md') && name !== 'README.md').map(name => name.slice(0, -3)).sort()
const guideFor = async name => { const {title, text} = parseEntry(await readFile(`${shipped}${name}.md`, 'utf8')); return {name, title, text} }

export async function channels(project) {
  const own = project?.all('channel').map(entry => entry.id).sort() ?? []
  return [...own.map(name => ({name, own: true})), ...(await guides()).filter(name => !own.includes(name)).map(name => ({name, own: false}))]
}

// A channel by its name. `entry` is the project’s own page, and `guide` is
// the general one.
export async function channel(name, project) {
  if (!isID(name)) stop('bad-name', String(name), `“${name}” is not the name of a channel.`)
  const entry = project?.get(`channels/${name}`), all = await guides(), wanted = entry?.head.guide ?? name
  if (!entry && !all.includes(name)) stop('no-such-channel', name, `There is no channel called ${name}.`, `The channels are ${(await channels(project)).map(({name}) => name).join(', ')}. The tool channel adds one.`)
  const guide = all.includes(wanted) ? await guideFor(wanted) : undefined
  return {name, own: Boolean(entry), title: entry?.title ?? guide.title, text: entry?.text ?? '', under: entry?.head.under ?? [], entry, guide}
}

// The signs that one of our choices is wrong, for whoever is likely to
// meet one first.
export const listenFor = (project, account) => project.all('choice')
  .filter(entry => account.stateOf(entry) !== 'settled').map(entry => ({entry, wrong: account.choice(entry.address).wrong})).filter(({wrong}) => wrong)

// What went out through a channel on the day itself, in the last seven
// days and before that, by the name of the act.
export function sentBy(project, name) {
  const week = addDays(project.on, -6), sums = new Map()
  for (const {on, did, count} of project.sent.get(name) ?? []) {
    const sum = sums.get(did) ?? {did, today: 0, week: 0, all: 0, last: on}
    if (on === project.on) sum.today += count
    if (on >= week && on <= project.on) sum.week += count
    sum.all += count
    if (on > sum.last) sum.last = on
    sums.set(did, sum)
  }
  return [...sums.values()].sort((a, b) => b.week - a.week || b.all - a.all || a.did.localeCompare(b.did))
}
