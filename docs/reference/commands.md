# Field commands for the terminal

The `field` commands start Field and print the contents of a project. An
agent writes a project through `field mcp`. [Tools](../../spec/tools.md)
describes everything an agent can do there.

A command finds the project in the folder it runs in or in any folder
above it.

<!-- commands -->
| Command | Purpose |
| --- | --- |
| `field open` | Opens the whole project in a browser on this machine, for reading. |
| `field` | Lists every entry that needs someone. |
| `field ask WORDS…` | Searches everything by its words, and names the promises that bind each result. |
| `field read ADDRESS…` | Shows entries whole, with everything they are based on and everything that uses them. |
| `field list [notes \| understanding \| choices \| promises \| people \| channels \| library]` | Lists one part of the project, or all of it. |
| `field check` | Lists everything wrong with the files. |
| `field guide [TOPIC]` | Prints the guide to Field, or one topic of it. “topics” lists them. |
| `field channel [NAME]` | Shows the page for one channel, such as support, with the signs to listen for there. |
| `field sent CHANNEL ACT` | Records that something went out through a channel. For the tool that sent it. |
| `field mcp` | Answers an agent over the Model Context Protocol. An agent writes a project this way. |
| `field connect` | Prints the lines that connect an agent to this project. |
| `field init [FOLDER] --title NAME [--about LINE]` | Starts a project in the product’s own folder. |
| `field example [NAME FOLDER]` | Copies an invented project to look around in. |
| `field atlas COMMAND…` | Runs an Atlas command on this project’s claims. |

## Options

| Command | Options |
| --- | --- |
| `open` | `--port N`, `--no-browser` |
| `ask` | `--limit N` |
| `read` | `--words` |
| `list` | `--view NAME`, `--where COLUMN=VALUE`, `--sort COLUMN`, `--descending` |
| `sent` | `--count N`, `--for ADDRESS` |

These work with every command.

| Option | Purpose |
| --- | --- |
| `--in FOLDER` | Use the project in another folder. |
| `--on DATE` | Read the project as if it were another day. |
| `--json` | Print the result as JSON. |
<!-- /commands -->

## Exit status

| Status | Meaning |
| --- | --- |
| 0 | The command did its work. For `field check`, the files are sound. |
| 1 | The command could not do its work, or a check found a fault. The reason is printed. |
| 2 | The command was not understood. |

## JSON output

With `--json`, `field` alone and `ask`, `read`, `list`, `check`,
`channel` and `sent` print one JSON value. An error is printed on standard error as an
object with `error`, which holds `code`, `at`, `says` and sometimes
`fix`. [Faults and refusals](faults.md) lists the codes.

The JSON of a closed note leaves out its words and our title for it.
`field read` shows the words with `--words`.

## Reading a project as of another day

`--on` reads the project as if it were that day. The entries that are
due or late are those of that day. Nothing is changed. `field sent`
records what went out today, so it refuses `--on`.

## Example: the reports about one practice

This command lists the reports about one practice, in a copy of the
invented project Calendar.

```sh
field list library --in ./calendar --where "Practice=Harbour Practice" --json
```
