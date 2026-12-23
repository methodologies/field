# Install Field and connect an agent

Field runs on one machine. You read a project there in a browser, and an
agent on the same machine writes it.

## Install the commands

Use Node.js 24 or later.

```sh
npm install --global @methodologies/field
field --version
```

The package holds everything it needs and runs nothing while it is
installed. On a machine without a network, give npm the full path to the
archive in place of the name.

```sh
npm install --global --offline /path/to/methodologies-field-0.1.0.tgz
```

From a checkout of the source, two commands make `field` available.

```sh
npm ci --omit=dev --ignore-scripts
npm link
```

## Start a project

Run this in the product’s own folder. It adds a folder called `field/`
and changes nothing else.

```sh
field init --title "Name of the product" --about "One line that says what it is and for whom"
```

An agent that is already connected to Field can do the same with
`start_project`.

## Connect the agent

`field connect` prints the lines that your agent needs, with the paths
filled in. It gives one command for Claude Code and a block of JSON for
any other agent that takes a server as JSON.

```sh
field connect
```

Field itself sends nothing anywhere. Your agent reads the project, and
that includes the words people told you. If the agent runs on another
company’s computers, that company receives those words. Tell people so
before they speak. [Security and responsibility](../../SECURITY.md)
states everything Field reads, writes and starts.

Then ask the agent to read the Field guide and rewrite the first claim
with you. A new project has one claim in it. The claim says that nobody
has written down yet what the product assumes about people.

In a project that is already in use, ask the agent what needs someone.

## Open the project in a browser

```sh
field open
```

The address it prints works on this machine until you stop the command
with Control-C. When the agent changes something, the page offers to
show it.

## Repair the agent’s connection

These checks help when the agent cannot find Field.

- Run `field check` in the product’s folder. It says when there is no
  project there.
- Compare the path that `field connect` prints with the one the agent
  has. A new version of Node or of Field can move it.
- Look in the agent’s log of its servers. Field writes the reason for a
  failure there.

[Build a first project with Field](../tutorials/first-day.md) continues
from here.
