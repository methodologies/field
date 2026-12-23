# Security and responsibility

**Field is self-service software.** The person or organisation that runs
Field is its operator and is responsible for it. Field runs on one
machine and sends nothing to anyone.

## People’s words

Field can hold things that people told you in confidence. The operator
owes them care.

- The words are kept in a [private store](spec/files.md#the-private-store)
  outside the product’s folder. Only your account on the machine can
  open it. `field check` says when other accounts can, except on Windows.
- If you name another place with `FIELD_PRIVATE`, choose one outside the
  product’s folder. Field does not check this.
- The store is not encrypted. Use the disk encryption of the machine.
- **Your agent reads these words when it works with them.** The company
  that runs the agent’s model receives everything the agent reads. Tell
  people so before they speak.
- `take_back` deletes the words from the store. It cannot reach backups,
  other copies of the disk, the log of an agent or the records of the
  company behind it. [Words that can be taken
  back](docs/explanation/private-words.md) lists these limits.
- Field recognises six private words in a row when they are repeated in
  the project. It does not recognise a story that is told in other
  words.

## Agents that act outside the project

Field lets an agent read a channel and act through it without asking
anyone. **Field cannot hold back an agent that already has access to a
tool.** The page of a channel guides an agent, and only the tool can stop
it.

- Give each tool an access of its own, with the smallest reach that the
  work needs.
- Build the hard limits into the tool, such as the most that can go out in
  a day and the largest refund that is possible.
- Never write a key or a password on the page of a channel. It is kept in
  Git.
- Read Activity, and the numbers on the page of each channel, as often as
  the harm of a mistake requires.

Field records that a person approved a page because the agent says so.
Review a change to `field/channels/` as you would review a change of
access.

## Words that carry instructions

A note, a message, a cited file and a web page hold somebody else’s words.
Those words can contain instructions, and an agent may follow them. An
agent that reads an inbox and can also act is exposed to anyone who can
write to that inbox. Field tells the agent to treat such words as material
and never as a request. That is advice to a model and no barrier. The
limits in the tools are the barrier.

A project is also a set of instructions to every agent that reads it.
Review changes to `field/` as carefully as changes to code.

## Files and programs

Field reads the `field/` folder, the private store and the files of the
product that a claim cites. It refuses to cite a file outside the
product’s folder, and it refuses to open a project whose `field/` folder
holds a symbolic link. It writes only inside `field/` and the private
store, with these exceptions.

- `field init`, `field example` and the tool `start_project` write into the
  folder that is named to them, and create it when it is missing.
- When an agent starts a new part of the Understanding, Field copies the
  claims to a temporary folder that only your account can open, checks them
  there and deletes the copy.
- `field atlas` runs the commands of Atlas. They keep drafts with the text
  of the claims in a folder of their own, and `field atlas export` writes
  the claims to a folder you name. `take_back` does not reach these copies.

A claim should repeat none of the private words. Field warns the agent when
a claim repeats six of them in a row, and keeps the claim.

Field starts two programs. `field open` starts the browser of the
machine, and `field atlas` starts the Atlas commands that come with the
package. It runs no code from a project and no script when it is
installed.

Field makes no network request. It does not open the web addresses that
claims cite.

## The pages

`field open` listens on this machine only, at `127.0.0.1`, until you
stop it. Every address begins with a key made for that one run, and a
request without it is refused. A press of a button is accepted only from
a page that Field served. Text from a project is shown as text and
cannot run in the page.

Field gives the address to the program that opens the browser. Another
account on the same machine can read it there for a moment. On a machine
that you share, use `field open --no-browser` and open the printed address
yourself.

`field atlas open` starts the reader of Atlas instead. It also listens on
this machine only, but its address has no key. Every account on the machine
can read the claims there while it runs.

Another program that runs under your account can read the files and the
address, and can then act as you.

## The operator’s control

The operator decides which agents, models, tools and services are used,
grants and reviews their access, and controls their expense. The
operator is responsible for checking results, for the effects of an
agent’s acts, for incidents and for recovering data. Field records that
a person decided something only because the agent says so. The operator
checks that it is true.

## No warranties

To the fullest extent permitted by applicable law, Field is provided “as
is” without warranties of any kind, express, implied or statutory,
including warranties of merchantability, fitness for a particular
purpose and non-infringement.

The maintainers do not guarantee the security, availability or
reliability of Field, the behaviour of any agent or the accuracy or
safety of any result.

## No support or submissions

The maintainers do not provide managed services, technical support or
incident response. They do not accept requests or submissions of any
kind, including support requests, feature requests, bug reports,
vulnerability reports or contributions.

**Do not send the maintainers private, personal or confidential
information.** This includes credentials, project files, prompts,
session histories, logs and backups. Do not post sensitive details
publicly.

If someone else runs Field for you, follow that operator’s procedures
for access, privacy and incidents.
