// The names of the commands and their options. The help text and the
// reference page are both read from here. One of them writes to a project
// that is already there, so that a tool can say what it sent. An agent
// writes everything else through “field mcp”.

export const commands = {
  open: {use: 'field open', does: 'Opens the whole project in a browser on this machine, for reading.', more: ['--port N', '--no-browser'], takes: {one: ['port'], flags: ['no-browser']}},
  today: {use: 'field', does: 'Lists every entry that needs someone.'},
  ask: {use: 'field ask WORDS…', does: 'Searches everything by its words, and names the promises that bind each result.', more: ['--limit N'], takes: {one: ['limit']}},
  read: {use: 'field read ADDRESS…', does: 'Shows entries whole, with everything they are based on and everything that uses them.', more: ['--words'], takes: {flags: ['words']}},
  list: {use: 'field list [notes | understanding | choices | promises | people | channels | library]', does: 'Lists one part of the project, or all of it.', more: ['--view NAME', '--where COLUMN=VALUE', '--sort COLUMN', '--descending'], takes: {one: ['view', 'sort'], many: ['where'], flags: ['descending']}},
  check: {use: 'field check', does: 'Lists everything wrong with the files.'},
  guide: {use: 'field guide [TOPIC]', does: 'Prints the guide to Field, or one topic of it. “topics” lists them.'},
  channel: {use: 'field channel [NAME]', does: 'Shows the page for one channel, such as support, with the signs to listen for there.'},
  sent: {use: 'field sent CHANNEL ACT', does: 'Records that something went out through a channel. For the tool that sent it.', more: ['--count N', '--for ADDRESS'], takes: {one: ['count', 'for']}},
  mcp: {use: 'field mcp', does: 'Answers an agent over the Model Context Protocol. An agent writes a project this way.'},
  connect: {use: 'field connect', does: 'Prints the lines that connect an agent to this project.'},
  init: {use: 'field init [FOLDER] --title NAME [--about LINE]', does: 'Starts a project in the product’s own folder.', takes: {one: ['title', 'about']}},
  example: {use: 'field example [NAME FOLDER]', does: 'Copies an invented project to look around in.'},
  atlas: {use: 'field atlas COMMAND…', does: 'Runs an Atlas command on this project’s claims.'}
}

export const everywhere = {'--in FOLDER': 'Use the project in another folder.', '--on DATE': 'Read the project as if it were another day.', '--json': 'Print the result as JSON.'}
