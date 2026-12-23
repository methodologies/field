import {readFile, readdir} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {findProject, accountOf, acts, ask, cell, checkProject, init, list, listenFor, openProject, plural, rowsOf, channel, channels, show} from '../../core/index.mjs'
import {stop} from '../../core/basics.mjs'

// What an agent can do. Every tool answers in plain text. A tool that
// writes says what it kept and what follows from it.

const text = description => ({type: 'string', description})
const address = description => ({type: 'string', description})
const day = description => ({type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description})
const dayOrNone = description => ({type: 'string', pattern: '^(\\d{4}-\\d{2}-\\d{2})?$', description: description + '. Empty takes it off.'})
const flag = description => ({type: 'boolean', description})
const some = (items, description) => ({type: 'array', items, description})
const one = (values, description) => ({type: 'string', enum: values, description})
const object = (properties, required = [], description) => ({type: 'object', properties, required, additionalProperties: false, ...(description ? {description} : {})})

const grounds = some(object({
  to: address('Address of a claim, note, choice, report or report page'),
  why: text('Its part in this choice, as a statement'),
  way: one(['for', 'against', 'limits'], 'Default for')
}, ['to', 'why']), 'Everything the choice is based on')
const groups = some(address('people/…'), 'The groups of people it concerns'), through = some(text('Name of a channel'), 'The channels it goes out by')
const strikes = more => some(object({from: address('A claim, choice, promise, group or report page'), words: text('The passage of ours, as read shows it'), instead: text('The words to put in its place, without retelling it. Refused for a promise and for a choice that was made, where a mark takes its place.')}, ['from', 'words']), more)
const newPromises = some(object({
  title: text('The promise itself: “Send them the date by Friday.”'), due: day('For a promise owed once'), standing: flag('For one that holds until they release us'), for: text('The people it is made to, in words that give nobody away. Needed for something told.'), said: text('The words of the person who made it, when a person did')
}, ['title']), 'Promises made in the same breath')

const tools = {
  today: {does: 'List every entry that needs someone, with the reason, and say what was not read. Call it at the start.', takes: object({}),
    run: ({project, account}) => show.today(project, account.needs())},
  ask: {does: 'Search everything the project knows by words. Use it before work that changes what people meet. The answer names the promises that bind each result.',
    takes: object({words: text('Words to look for'), limit: {type: 'integer', minimum: 1, maximum: 50, description: 'Results of each kind, default 5'}}, ['words']),
    run: ({project, account}, {words, limit}) => show.answers(ask(project, account, words, {limit}), project, account)},
  read: {does: 'Read entries whole, with the promises that bind them, everything they are based on and everything that uses them.',
    takes: object({addresses: some(address('For example choices/newsletter-week'), 'One or more addresses'), words: flag('Show the words of a closed note, only to settle what was promised about it')}, ['addresses']),
    run: ({project, account}, {addresses, words}) => addresses.map(at => show.whole(project.get(at) ?? stop('no-such-entry', at, `There is no ${at} in this project.`, 'Look for it with ask.'), project, account, {words})).join(`\n\n${'═'.repeat(40)}\n\n`)},
  browse: {does: 'List one part of the project. For the library, view, where and sort arrange the table.',
    takes: object({part: one(['notes', 'understanding', 'choices', 'promises', 'people', 'channels', 'library']), view: text('A named view of the library'), where: {type: 'object', additionalProperties: {type: ['string', 'number']}, description: 'Library columns and the value each must have'}, sort: text('A library column'), descending: flag('Largest or latest first')}, ['part']),
    run: ({project, account}, {part, ...options}) => part === 'library' ? libraryText(project, options) : show.lists[part](project, account) || 'Nothing yet.'},
  guide: {does: 'Read the guide to Field. Without a topic it gives the page every agent reads once before anything else. Topics cover each act, how to write, the method, the rules, the files and each channel.', takes: object({topic: text('For example write, note, explain, choose, look-again, promise, take-back, channel/support. “topics” lists them.')}), free: true,
    run: (_, {topic}, where) => guide(topic, where)},
  check: {does: 'List every fault in the project’s files, and every title or sentence that asks instead of stating.', takes: object({}),
    run: async ({project, account}) => show.checked(await checkProject(project, account), account.needs())},

  note: {writes: true, does: 'Keep one thing that reached us, as it came. What someone told us goes to the private store on this machine and can be taken back.',
    takes: object({
      how: one(['told', 'published', 'seen'], 'told: a person said, wrote or showed it to us. published: anyone could read it. seen: we watched or counted, and nobody can be recognised.'),
      words: text('Their own words, or the passage or figures as they stood'), from: text('The source, by its part in things. Never a name.'), title: text('One line of ours that states what was said or counted. Name nobody.'),
      source: text('Address it was read at, or the address of the message in its own tool. Required when published. A message is never kept twice. For one part of a thread, add what sets it apart, such as #2.'), happened: day('The day it concerns, if another'), shown: text('Anything of ours they had already seen'), remark: text('A remark of ours, kept apart from the words'),
      channel: text('Required for a new note. The channel it came by: one of the project’s own, or support, sales, research, conversations, search, usage, experiments, design or reading. Its promises cover the note.'),
      people: some(address('people/…'), 'The groups it came from or is about'), under: some(address('promises/…'), 'Promises it was told under'), promises: newPromises,
      bears: some(object({to: address('A claim or a choice'), why: text('The reason. Left out of the project for something told.')}, ['to']), 'Claims and choices it may affect. It waits beside each until someone uses it there or sets it aside.'), id: text('A name for the entry, for something published or seen'),
      note: address('notes/… to put right our own description of an earlier note: title, from, channel, source, happened, shown or remark. Its words stay.')
    }), run: async (at, {note, ...given}) => { if (!note) return acts.note(at.project, at.account, given); const no = ['how', 'words', 'under', 'promises', 'bears', 'id', 'people'].find(name => given[name] !== undefined); if (no) stop('wrong-value', no, `“${no}” cannot be changed this way.`, 'Use correct, put_under, bears_on or people.'); return acts.describe(at.project, at.account, note, given) }},
  bears_on: {writes: true, does: 'Put a note beside a claim or a choice that it may affect.', takes: object({note: address('notes/…'), to: address('A claim or a choice'), why: text('The reason')}, ['note', 'to']), run: (at, {note, to, why}) => acts.bears(at.project, at.account, note, to, why)},
  set_aside: {writes: true, does: 'Record that something new changes nothing about a claim or a choice, with the reason.', takes: object({from: address('The note, or the smaller choice'), to: address('The claim or the choice it was offered to'), why: text('The reason it changes nothing there')}, ['from', 'to', 'why']), run: (at, {from, to, why}) => acts.setAside(at.project, at.account, from, to, why)},
  correct: {writes: true, does: 'Replace what someone told us with their own correction. Only for words the person themselves corrected.', takes: object({note: address('notes/NUMBER'), words: text('Their words now'), title: text('A new short line of ours'), remark: text('Our remark as it should read now, when there was one. Empty leaves it out.'), strike: strikes('Passages of ours that repeat or retell the old words. They go as well.')}, ['note', 'words']), run: (at, {note, ...rest}) => acts.correct(at.project, at.account, note, rest)},
  take_back: {writes: true, does: 'Remove what someone told us, because they asked, or withdraw something published or counted that was wrong. The first call shows how far it reaches and removes nothing. Call again with sure to remove it.', takes: object({note: address('notes/…'), strike: strikes('Passages of ours that retell what was said. They go with it.'), sure: flag('Remove the words for good')}, ['note']), run: (at, {note, strike}) => acts.takeBack(at.project, at.account, note, {strike})},

  explain: {writes: true, does: 'Write a claim, rewrite one, move it or remove it. The title states in one full sentence what is true. Every sentence states one fact. Leave out what stays as it is.',
    takes: object({
      claim: address('understanding/… to change an existing claim'), title: text('The claim itself, as one plain sentence with its subject first'), text: text('The explanation in Markdown. The first sentence states the point in full, the next gives the reason. Each case has a paragraph of its own. Questions are refused.'),
      stands: some(object({to: text('An address in this project, a file of the product or a web address. A # and a heading narrow it to a section.'), title: text('How to name it in the list'), role: one(['evidence', 'background', 'example', 'implementation', 'history'])}, ['to']), 'Everything the claim is based on. When given, it replaces the present list.'),
      limits: text('Everything the claim leaves unknown, and the people whose view is missing, as statements'), under: address('The claim this one helps to explain. Required for a new claim, unless tree is given.'),
      tree: object({title: text('Name of the new part'), scope: text('One sentence on its subject')}, ['title', 'scope'], 'Start a new part, with this claim at its top, or rename the part whose top this claim is'),
      read: flag('You have read the claim against its sources again. Renews their stamps, also for a claim that relates two parts.'), remove: flag('Remove the claim'), id: text('A name for a new claim'), people: some(address('people/…'), 'All groups the claim is about')
    }), run: (at, given) => acts.explain(at.project, at.account, given)},
  report: {writes: true, does: 'Put a longer report of ours in the library, or change its description or pages.',
    takes: object({
      report: address('library/… to change an existing report'), title: text('The main finding, as one plain sentence'), type: text('One of the library’s types'), columns: {type: 'object', additionalProperties: one(['text', 'number', 'date']), description: 'Columns, when this type is new'},
      properties: {type: 'object', additionalProperties: {type: ['string', 'number']}, description: 'A value for each column that is known. An empty one takes the old value out.'}, tags: some(text('A label')),
      pages: some(object({id: text('A short name'), title: text('Its subject or its finding'), text: text('The page in Markdown'), path: text('Or a file already inside field/library/'), parent: text('The id of an earlier page it belongs under'), remove: flag('Take this page out. Name it by its id.')}), 'Pages in reading order. Pages left out stay.'), links: some(object({to: address('A related entry'), why: text('The relation')}, ['to'])),
      remove: flag('Take the report out, with its pages')
    }), run: (at, {report, ...given}) => acts.report(at.project, at.account, {...given, ...(report ? {change: true, id: report.replace(/^library\//, '')} : {})})},

  choose: {writes: true, does: 'Open a choice about something people will meet, or change one that is still open. A small one needs a title, for, decides, expect and wrong.',
    takes: object({
      choice: address('choices/… to change an open choice'), title: text('The thing that would be done, beginning with a verb: “Send one live link for each showing.”'), for: text('The people it concerns, by their part in things'), people: groups, channels: through, decides: text('The role that decides'), due: dayOrNone('The day to decide by'), about: text('The situation, as statements'),
      options: some(object({title: text('The option, beginning with a verb'), text: text('Its effect on each group of people, its cost and the people it could leave worse off')}, ['title']), 'Everything we could do. Leaving things as they are is always one.'),
      expect: text('The result expected, and for whom, by whoever decides'), wrong: text('The sign that we are wrong. Something a person who deals with them could come across.'),
      stands: grounds, drop: some(address('An address'), 'Entries it is no longer based on'), serves: some(address('choices/…'), 'Larger choices it is part of'), follows: address('The earlier choice it replaces'), under: some(address('promises/…'), 'Promises made for it'),
      reread: flag('You have read what changed underneath it, and every reason still counts as written'), remove: flag('Remove an open choice that nobody has to make any more'), id: text('A name for a new choice')
    }), run: (at, {choice, stands, ...given}) => acts.choose(at.project, at.account, {...given, ...(choice ? {address: choice} : {}), grounds: stands})},
  decide: {writes: true, does: 'Make an open choice. It is refused until the choice says what is expected. From then on its first words stay. Give the words of a person in said when a person decided. Without them the choice says that an agent decided.',
    takes: object({choice: address('choices/…'), option: text('The option taken, when the choice names options'), said: text('The person’s own words when they decided. Never words of yours.'), look: day('The day to look again'), settle: flag('There is nothing to look for'), without: flag('A person decides although nobody wrote what we expect. Needs said. The choice says so for good.')}, ['choice']),
    run: (at, {choice, ...given}) => acts.decide(at.project, at.account, choice, given)},
  mark: {writes: true, does: 'Record one plain fact about a choice that was made. It came into use today, it ended today, the next look moves to another day, or it was read again and stays as it is.', takes: object({choice: address('choices/…'), what: one(['began', 'ended', 'later', 'read'], 'later: nobody has looked yet, and the next look moves to another day. read: something it is based on changed, you read both, and the choice stays as it is.'), day: day('For later, the day to look')}, ['choice', 'what']), run: (at, {choice, what, day}) => what === 'later' ? acts.putOff(at.project, at.account, choice, day) : acts[{began: 'start', ended: 'end', read: 'reread'}[what]](at.project, at.account, choice)},
  look_again: {writes: true, does: 'Add the result of a choice and what it shows. Do not judge work of your own. Leave that to another agent or a person.',
    takes: object({choice: address('choices/…'), text: text('The result, and its meaning for this choice, as statements'), found: some(one(['held', 'wrong', 'changed', 'helped', 'unclear']), 'held: it went as expected. wrong: we were wrong about the world. changed: the world changed. helped: we helped to change it. unclear: we cannot tell yet. More than one can be true.'), stands: grounds, said: text('The words of the person who gave the finding, when a person did'), next: day('The next day to look'), settle: flag('There is nothing more to look for')}, ['choice', 'text', 'found']),
    run: (at, {choice, stands, ...given}) => acts.look(at.project, at.account, choice, {...given, grounds: stands})},

  promise: {writes: true, does: 'Record a promise made to people, or a refusal of theirs as a promise of ours. Never say who refused or why. An agent makes a promise only where the page of a channel allows it.',
    takes: object({title: text('The promise itself: “Send them the date by Friday.”'), for: text('The people it is made to, by their part in things'), people: groups, channels: through, said: text('The words of the person who made it or changes it, when a person does. A promise that a person made is changed only with them.'), due: dayOrNone('The day it is owed by'), standing: flag('It holds until they release us'), holder: text('The role on our side that deals with them'), text: text('Everything the next person needs in order to keep it'), id: text('A name for the entry'),
      promise: address('promises/… to put right one that was written down wrongly, or whose terms they agreed to change'), why: text('With promise: the mistake, or the change they agreed to'), remove: flag('With promise: it was never made, and was written down by mistake')}), run: (at, {promise, ...given}) => acts.promise(at.project, at.account, {...given, address: promise})},
  end_promise: {writes: true, does: 'Record that a promise was kept, or that they released us from it. Silence releases nobody.', takes: object({promise: address('promises/…'), how: one(['kept', 'released']), text: text('The thing we sent or did, or the way they released us')}, ['promise', 'how', 'text']), run: (at, {promise, how, text}) => acts[how === 'kept' ? 'keep' : 'release'](at.project, at.account, promise, text)},
  put_under: {writes: true, does: 'Put a note or a choice under a promise. This opens a note that was closed.', takes: object({to: address('A note or a choice'), promises: some(address('promises/…')), mistake: flag('It was put under these promises by mistake. Takes it out again.')}, ['to', 'promises']), run: (at, {to, promises, mistake}) => acts.under(at.project, at.account, to, promises, {mistake})},

  people: {writes: true, does: 'Add, change or remove a group of people the project deals with, named by its part in things, such as homeowners. Never make one for a single person.',
    takes: object({people: address('people/… to change a group'), title: text('The plain name of the group'), text: text('Their part in the situation, in a sentence or two'),
      add: some(address('A claim, choice, promise or note'), 'Entries that concern it'), drop: some(address('An address'), 'Entries that do not concern it'), remove: flag('Remove the group. The entries stay.'), id: text('A name for a new group')}), run: (at, given) => acts.people(at.project, at.account, given)},

  channel: {writes: true, does: 'Write the page of a channel: what comes in, the tools an agent may use there and how much. It says what agents may do, so a person approves every change. Show it with preview first. To suggest a wider limit, open a choice.',
    takes: object({channel: text('Its name, such as support or app-stores'), said: text('The words in which a person approved this page. Needed for everything but a preview.'), title: text('The plain name'), text: text('The page in Markdown: what comes through it, what to pass on, and under “Limits and use” each tool with what it is for, what it is not for and how much is normal. Never a key or a password.'),
      guide: text('The general guide that fits: support, sales, research, conversations, search, usage, experiments, design or reading'), under: some(address('promises/…'), 'Promises that cover everything that comes through it'), remove: flag('Remove the page. Nothing goes out there any more.')}, ['channel']), run: (at, given) => acts.channel(at.project, at.account, {...given, draft: at.preview})},
  sent: {writes: true, does: 'Record that something went out through a channel, after a tool did it. Say what was done and never what the message said. A tool that records its own use does this itself.',
    takes: object({channel: text('The channel it went out by'), did: text('The name of the tool or the act in one word, such as support_reply'), count: {type: 'integer', minimum: 1, description: 'The number of times, default 1'}, for: address('The choice it carries out, or the promise it keeps')}, ['channel', 'did']), run: (at, given) => acts.sent(at.project, at.account, given)},

  start_project: {does: 'Start a Field project in a product’s own folder.', takes: object({folder: text('The product’s folder'), title: text('The name of the product or the work'), about: text('One line that says what it is and for whom')}, ['folder', 'title']), free: true,
    run: async (_, {folder, title, about}) => `Started ${await init(folder, {title, about})}\nThe first claim, understanding/assumption, says that nobody has written down what this product takes for granted. Rewrite it with what you know about these people.`}
}

const libraryText = (project, {view, where, sort, descending}) => {
  const {library} = project
  if (!library.items.size) return 'The library is empty.'
  if (view && !library.views.some(item => item.id === view)) stop('no-such-view', view, `There is no view called ${view}.`, `The views are ${library.views.map(item => item.id).join(', ') || 'none yet'}.`)
  const table = rowsOf(library, {view, filters: where, sort, descending}), columns = table.columns.filter(column => column !== 'Title')
  return [`Types: ${Object.entries(library.types).map(([type, columns]) => `${type} (${Object.keys(columns).join(', ') || 'no columns'})`).join('; ')}`, `Views: ${library.views.map(item => item.id).join(', ') || 'none'}`, '',
    ...table.rows.map(item => `library/${item.id} · ${item.title}\n  ${columns.map(column => [column, [].concat(cell(item, column) ?? []).join(', ')]).filter(([, value]) => value !== '').map(([column, value]) => `${column}: ${value}`).join(' · ')}`), '', `${table.rows.length} of ${plural(library.items.size, 'report')}`].join('\n')
}

const home = fileURLToPath(new URL('../../', import.meta.url))
const reference = {method: 'base/README.md', rules: 'spec/SPEC.md', files: 'spec/files.md', tools: 'spec/tools.md', faults: 'docs/reference/faults.md'}
export async function guide(topic, {dir = '.', env} = {}) {
  const guides = (await readdir(join(home, 'docs', 'how-to')).catch(() => [])).filter(name => name.endsWith('.md')).map(name => name.slice(0, -3)).sort()
  const project = await openProject(dir, {env}).catch(error => { if (error.code !== 'no-project') throw error }), all = (await channels(project)).map(({name}) => `channel/${name}`)
  if (!topic) return readFile(join(home, 'base', 'agent.md'), 'utf8')
  if (topic === 'topics') return ['Acts', ...guides.map(name => '  ' + name), '', 'Reference', ...Object.keys(reference).map(name => '  ' + name), '', 'Channels', ...all.map(name => '  ' + name)].join('\n')
  if (topic.startsWith('channel/')) return channelText(await channel(topic.slice(8), project), project, project && accountOf(project))
  const file = guides.includes(topic) ? `docs/how-to/${topic}.md` : (Object.hasOwn(reference, topic) ? reference[topic] : undefined) ?? stop('no-such-topic', topic, `There is no guide called ${topic}.`, `The topics are ${[...guides, ...Object.keys(reference), ...all].join(', ')}.`)
  return readFile(join(home, file), 'utf8')
}

// The project’s own page comes first. The general guide stands below it.
export const channelText = (page, project, account) => {
  const covers = page.under.filter(to => !project || ['owed', 'standing'].includes(account.stateOf(project.get(to) ?? {}))), open = project ? listenFor(project, account) : [], down = text => text.replace(/^(#{1,5}) /gm, '#$1 ')
  return [`# ${page.title}`, ...(page.text ? ['', page.text] : []), ...(project && !page.own ? ['', 'This project has no page of its own for this channel. Things may come in, and nothing goes out.'] : []),
    ...(covers.length ? ['', `Everything that comes through here is told under ${list(covers)}.`] : []),
    ...(project && (page.own || project.sentSources.has(page.name)) ? ['', '## Went out so far', '', ...show.wentOut(project, page.name)] : []),
    ...(project ? ['', '## Signs to listen for', '', open.length ? open.map(({entry, wrong}) => `${entry.title} (${entry.address})\n${show.wrap(wrong, 2)}`).join('\n\n') : 'No choice gives a sign yet that we are wrong.'] : []),
    ...(page.guide ? ['', `## General guide: ${page.guide.title}`, '', down(page.guide.text)] : [])].join('\n')
}

const everywhere = {project: text('Folder of another project, instead of this one')}
export const catalogue = Object.entries(tools).map(([name, {does, takes, writes, free}]) => ({name, description: does,
  inputSchema: {...takes, properties: {...takes.properties, ...(free ? {} : everywhere), ...(writes && name !== 'take_back' ? {preview: flag('Show what would be kept, and keep nothing')} : {})}},
  annotations: {readOnlyHint: !writes && name !== 'start_project', destructiveHint: ['take_back', 'explain', 'correct', 'people', 'channel'].includes(name), openWorldHint: false}}))

function fits(value, schema, at, root = at) {
  const wrong = says => stop('wrong-value', root, `“${at}” ${says}`)
  if (schema.type === 'array') { if (!Array.isArray(value)) wrong('is a list in square brackets.'); value.forEach((item, n) => fits(item, schema.items, `${at}[${n}]`, root)); return }
  if (schema.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) wrong('is an object in braces.')
    for (const [key, item] of Object.entries(value)) if (Object.hasOwn(schema.properties ?? {}, key)) fits(item, schema.properties[key], `${at}.${key}`, root); else if (schema.additionalProperties === false) stop('unknown-member', root, `“${at}” does not take “${key}”. It takes ${list(Object.keys(schema.properties))}.`); else if (schema.additionalProperties) fits(item, schema.additionalProperties, `${at}.${key}`, root)
    for (const key of schema.required ?? []) if (value[key] === undefined) stop('missing', root, `“${at}” needs “${key}”.`)
    return
  }
  if (![].concat(schema.type).some(type => type === 'integer' ? Number.isInteger(value) : typeof value === type)) wrong(`is ${[].concat(schema.type).map(type => ({string: 'text', boolean: 'true or false', integer: 'a whole number', number: 'a number'})[type]).join(' or ')}.`)
  if (schema.enum && !schema.enum.includes(value)) wrong(`is one of ${list(schema.enum)}.`)
}

export async function call(name, given = {}, {dir = '.', env} = {}) {
  const tool = (Object.hasOwn(tools, name) ? tools[name] : undefined) ?? stop('no-such-tool', name, `There is no tool called ${name}.`)
  const known = catalogue.find(item => item.name === name).inputSchema.properties
  for (const key of Object.keys(given)) if (!Object.hasOwn(known, key)) stop('unknown-member', key, `${name} does not take “${key}”. It takes ${list(Object.keys(known))}.`)
  for (const key of tool.takes.required ?? []) if (given[key] === undefined) stop('missing', key, `${name} needs “${key}”. ${tool.takes.properties[key].description ?? ''}`.trim())
  for (const [key, value] of Object.entries(given)) fits(value, known[key], key)
  const {project: folder, preview, ...rest} = given
  if (tool.free) return tool.run(undefined, rest, {dir, env})
  const open = () => openProject(folder ?? dir, {env}).catch(missing)
  if (!tool.writes) { const project = await open(); return tool.run({project, account: accountOf(project)}, rest) }
  // Read, work out and write under one lock, so that nothing moves in between.
  const work = async () => {
    const project = await open(), at = {project, account: accountOf(project), preview: Boolean(preview)}, result = await tool.run(at, rest)
    if (!preview && (name !== 'take_back' || rest.sure)) await acts.save(project, result, {held: true})
    return {...at, result}
  }
  const {project, account, result} = preview || name === 'take_back' && !rest.sure ? await work() : await acts.locked({root: await findProject(folder ?? dir).catch(missing)}, work)
  if (preview) return `Nothing is kept yet. This is what would be.\n\n${show.files(result)}\n\n${show.done(result)}`
  if (name === 'take_back' && !rest.sure) return `Nothing is removed yet.\n\n${rest.strike?.length ? show.files({files: result.files.filter(file => file.place === 'project')}) + '\n\n' : ''}${show.done(result)}\n\nCall it again with sure to remove the words.`
  const after = await openProject(project.root, {env}), {faults} = await checkProject(after, accountOf(after)), before = new Set((await checkProject(project, account)).faults.map(fault => fault.at + fault.says))
  const fresh = faults.filter(fault => !before.has(fault.at + fault.says))
  return `${name === 'take_back' ? 'Removed' : 'Kept'} ${show.done(result)}${fresh.length ? `\n\nThis left something to mend:\n${fresh.map(fault => `- ${fault.at}: ${fault.says}`).join('\n')}` : ''}`
}
const missing = error => { if (error.code === 'no-project') error.fix = 'Start one with start_project, or name the folder of another with project.'; throw error }
