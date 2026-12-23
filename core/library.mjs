import {readdir, readFile} from 'node:fs/promises'
import {join, posix} from 'node:path'
import {digest, isDay, isID, isLine, isText, list} from './basics.mjs'
import {parseObject} from './entry.mjs'

// The Library keeps our longer reports whole. The product names its own
// types and columns, and a page belongs to one report.

const read = async path => {
  try { return await readFile(path, 'utf8') }
  catch (error) { if (!['ENOENT', 'ENOTDIR', 'EISDIR'].includes(error.code)) throw error }
}
export const fixedColumns = ['Title', 'Type', 'Tags', 'Pages']

export async function readLibrary(root) {
  const faults = [], items = new Map()
  const report = (code, at, says) => faults.push({code, at, says})
  const index = await read(join(root, 'library', 'index.json'))
  if (index === undefined) return {items, types: {}, columns: [], views: [], faults}
  let config = {}
  try { config = parseObject(index) }
  catch (error) { report('unreadable', 'library/index.json', error.message) }
  for (const name of Object.keys(config)) if (!['types', 'columns', 'views'].includes(name))
    report('unknown-member', 'library/index.json', `“${name}” is not a member here. Known members are types, columns and views.`)
  const types = config.types ?? {}
  const known = new Set(fixedColumns)
  for (const [type, columns] of Object.entries(types)) for (const [column, holds] of Object.entries(columns ?? {})) {
    known.add(column)
    if (!['text', 'number', 'date'].includes(holds))
      report('wrong-value', 'library/index.json', `The column “${column}” of ${type} holds ${JSON.stringify(holds)}. Expected “text”, “number” or “date”.`)
  }
  const list_ = value => Array.isArray(value) ? value : []
  if (config.columns !== undefined && !Array.isArray(config.columns) || config.views !== undefined && !Array.isArray(config.views)) report('wrong-value', 'library/index.json', '“columns” and “views” are lists in square brackets.')
  const views = list_(config.views).filter(view => { const fine = view && typeof view === 'object' && !Array.isArray(view) && (view.columns === undefined || Array.isArray(view.columns)); if (!fine) report('wrong-value', 'library/index.json', 'A view is an object in braces, and its columns are a list.'); return fine })
  for (const view of [{id: 'columns', title: 'columns', columns: list_(config.columns)}, ...views]) {
    const names = [...(view.columns ?? []), ...Object.keys(view.filters ?? {}), ...[view.group, view.sort].filter(Boolean)]
    if (!isID(view.id) || !isLine(view.title)) report('missing-member', 'library/index.json', 'Each view has an id and a title.')
    for (const name of names) if (!known.has(name))
      report('wrong-value', 'library/index.json', `The view “${view.title}” names a column no type has: “${name}”.`)
  }

  const names = await readdir(join(root, 'library', 'items')).catch(() => [])
  const owners = new Map()
  await Promise.all(names.filter(name => !name.startsWith('.')).sort().map(async name => {
    const at = 'library/' + name.replace(/\.json$/, ''), id = name.slice(0, -5)
    if (!name.endsWith('.json') || !isID(id)) return report('bad-name', 'library/items/' + name, 'Expected a name of lower-case letters, digits and hyphens that ends in .json.')
    const text = await read(join(root, 'library', 'items', name))
    let item
    try { item = parseObject(text) }
    catch (error) { return report('unreadable', at, error.message) }
    for (const key of Object.keys(item)) if (!['title', 'type', 'pages', 'properties', 'tags', 'links'].includes(key))
      report('unknown-member', at, `“${key}” is not a member here. Known members are title, type, pages, properties, tags and links.`)
    if (!isLine(item.title)) report('missing-member', at, '“title” is missing.')
    if (!Object.hasOwn(types, item.type)) report('wrong-value', at, `“type” is ${JSON.stringify(item.type)}. The Library names ${list(Object.keys(types)) || 'no types'}.`)
    const columns = types[item.type] ?? {}
    for (const [column, value] of Object.entries(item.properties ?? {})) {
      const holds = columns[column]
      if (!holds) report('unknown-member', at, `${item.type ?? 'This type'} has no column “${column}”.`)
      else if (holds === 'number' ? typeof value !== 'number' || !Number.isFinite(value) : holds === 'date' ? !isDay(value) : !isText(value))
        report('wrong-value', at, `“${column}” holds ${JSON.stringify(value)}. Expected a ${holds}.`)
    }
    const pages = await Promise.all((Array.isArray(item.pages) ? item.pages : []).map(async page => {
      const place = `${at}/${page?.id}`
      if (!isID(page?.id) || !isLine(page?.title) || typeof page?.path !== 'string') {
        report('missing-member', at, 'Each page has an id, a title and a path.')
        return
      }
      for (const key of Object.keys(page)) if (!['id', 'title', 'path', 'parent'].includes(key)) report('unknown-member', place, `“${key}” is not a member here. Known members are id, title, path and parent.`)
      if (page.parent !== undefined && !item.pages.slice(0, item.pages.indexOf(page)).some(other => other?.id === page.parent)) report('wrong-value', place, `“parent” is ${JSON.stringify(page.parent)}. It names a page that comes before this one.`)
      const path = posix.normalize(page.path)
      if (path !== page.path || !path.startsWith('library/') || path.startsWith('library/items/'))
        return report('wrong-value', place, `The path “${page.path}” is outside library/.`)
      if (owners.has(path)) report('repeated', place, `${owners.get(path)} already holds ${path}.`)
      else owners.set(path, place)
      const text = await read(join(root, path))
      if (text === undefined) return report('no-such-file', place, `The file ${path} is not there.`)
      return {id: page.id, title: page.title, path, text, edition: digest(text), ...(page.parent ? {parent: page.parent} : {})}
    }))
    const kept = pages.filter(Boolean)
    if (new Set(kept.map(page => page.id)).size < kept.length) report('repeated', at, 'Two pages have the same id.')
    if (!kept.length) report('missing-member', at, 'A report has at least one page.')
    for (const name of ['tags', 'links']) if (item[name] !== undefined && !Array.isArray(item[name])) report('wrong-value', at, `“${name}” is a list in square brackets.`)
    items.set(id, {id, title: isLine(item.title) ? item.title : id, type: item.type, properties: item.properties ?? {}, tags: list_(item.tags),
      links: list_(item.links).filter(link => link && typeof link === 'object' || (report('missing-member', at, 'Each link has “to”.'), false)), pages: kept, edition: digest(JSON.stringify([text, kept.map(page => page.edition)]))})
  }))
  return {types, columns: Array.isArray(config.columns) ? config.columns : ['Title', 'Type'], views, faults,
    items: new Map([...items].sort(([, a], [, b]) => a.title.localeCompare(b.title)))}
}

export const cell = (item, column) =>
  column === 'Title' ? item.title : column === 'Type' ? item.type : column === 'Tags' ? item.tags :
  column === 'Pages' ? item.pages.length : item.properties[column]

const matches = (value, wanted) => [].concat(value ?? []).some(v => String(v).toLowerCase() === String(wanted).toLowerCase())

// Rows for a table. A named view gives the starting point and anything the
// reader chooses is laid over it.
export function rowsOf(library, {view, filters = {}, sort, descending, group, columns, words = ''} = {}) {
  const named = library.views.find(v => v.id === view) ?? {}
  const chosen = {columns: columns ?? named.columns ?? library.columns, filters: {...named.filters, ...filters},
    sort: sort ?? named.sort, descending: descending ?? (sort ? false : named.descending ?? false), group: group ?? named.group}
  const wanted = words.toLowerCase().split(/\s+/).filter(Boolean)
  const rows = [...library.items.values()].filter(item =>
    Object.entries(chosen.filters).every(([column, value]) => matches(cell(item, column), value)) &&
    wanted.every(word => JSON.stringify([item.title, item.type, item.tags, Object.values(item.properties)]).toLowerCase().includes(word)))
  if (chosen.sort) {
    const known = item => cell(item, chosen.sort) !== undefined
    const compare = (a, b) => {
      const [x, y] = [cell(a, chosen.sort), cell(b, chosen.sort)]
      return typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))
    }
    rows.sort((a, b) => known(a) !== known(b) ? known(a) ? -1 : 1 : !known(a) ? 0 : chosen.descending ? compare(b, a) : compare(a, b))
  }
  return {...chosen, view: named.id, rows}
}

export function columnsFor(library, items = [...library.items.values()]) {
  const used = new Set(items.flatMap(item => Object.keys(item.properties)))
  return [...fixedColumns, ...new Set(Object.values(library.types).flatMap(Object.keys))].filter(c => fixedColumns.includes(c) || used.has(c))
}
