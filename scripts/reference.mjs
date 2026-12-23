// Writes the tables that repeat something the code already says. Each sits
// between two comments that name it. A test runs this and expects no change.
//
// node scripts/reference.mjs
import {readFile, writeFile} from 'node:fs/promises'
import {commands, everywhere} from '../apps/cli/commands.mjs'
import {catalogue} from '../apps/mcp/tools.mjs'

const cellText = text => text.replaceAll('|', '\\|')
const table = (heads, rows) => [`| ${heads.join(' | ')} |`, `| ${heads.map(() => '---').join(' | ')} |`, ...rows.map(row => `| ${row.map(cellText).join(' | ')} |`)].join('\n')
const code = text => '`' + text + '`'

const tables = {
  'docs/reference/commands.md': {
    commands: [table(['Command', 'Purpose'], Object.values(commands).map(({use, does}) => [code(use), does])),
      '## Options', table(['Command', 'Options'], Object.entries(commands).filter(([, {more}]) => more).map(([name, {more}]) => [code(name), more.map(code).join(', ')])),
      'These work with every command.', table(['Option', 'Purpose'], Object.entries(everywhere).map(([name, does]) => [code(name), does]))].join('\n\n')
  },
  'spec/tools.md': {
    tools: table(['Tool', 'Purpose', 'Takes'], catalogue.map(({name, description, inputSchema: {properties, required = []}}) =>
      [code(name), description, Object.keys(properties).filter(key => !['project', 'preview'].includes(key)).map(key => required.includes(key) ? `**${key}**` : key).join(', ') || 'Nothing']))
  }
}

export async function written(home = new URL('../', import.meta.url)) {
  const files = new Map()
  for (const [path, parts] of Object.entries(tables)) {
    let text = await readFile(new URL(path, home), 'utf8')
    for (const [name, table] of Object.entries(parts)) {
      const [open, close] = [`<!-- ${name} -->`, `<!-- /${name} -->`], from = text.indexOf(open), to = text.indexOf(close)
      if (from < 0 || to < from) throw Error(`${path} has no place for ${name}.`)
      text = `${text.slice(0, from + open.length)}\n${table}\n${text.slice(to)}`
    }
    files.set(path, text)
  }
  return files
}

if (import.meta.main) for (const [path, text] of await written()) await writeFile(new URL('../' + path, import.meta.url), text)
