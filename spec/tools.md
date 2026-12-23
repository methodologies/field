# Tools

A project has three ways in. An agent writes it through an MCP server.
A person reads it in a browser. The commands start both, and print the
same text in a terminal. This page gives the guarantees of each.

All three read the files afresh each time and keep no index of their
own. They run on one machine. Field itself sends nothing anywhere else.
Everything an agent reads here goes to the company that runs the agent.
An entry that cannot be read is reported, and the others stay readable.
One claim that cannot be read keeps back the rest of the claims, and the
answer says so.

## The MCP server

`field mcp` speaks the Model Context Protocol over standard input and
output. It works on the project in the folder it was started in, and
every tool except `guide` and `start_project` takes `project` for
another. It does one act at a time.

### Writing

- Each act works out the exact files it would write and checks them as
  if they were already there. Only then does it write.
- An act is refused, and writes nothing, when a file it would replace
  has changed since it was read.
- A title that asks a question or begins with a question word is
  refused. A claim, a promise and the situation in a choice are refused
  when their text asks one outside quotation marks. A report page that
  asks is kept, and the answer names the question. [Write in plain
  statements](../docs/how-to/write.md) gives the rules.
- An act that takes another kind of value than the one it was given, or
  a name it does not know, is refused.
- `preview` shows the exact words that would be kept and keeps nothing.
  `take_back` has its own preview. The first call shows how far the
  words reach and removes nothing, and `sure` removes them. `strike`
  names the passages of ours that go with them.
- A message that someone sent is refused when a note already has its
  address in `source`, whichever channel is named. A page can give several
  notes, so something published or seen is refused only when the passage
  was kept before as well. Both are refused again after they were taken
  back. The private store keeps a digest for this. A note without an
  address leaves none.
- A promise without the words of a person is refused, unless every channel
  it names has a page in this project. A promise that a person made is
  changed or removed only with the words of a person, except for the groups
  it names. A promise that a person changed counts as one a person made. The
  page of a channel also needs the words of a person, and a preview of it
  needs none.
- An agent cannot decide a choice that has no expectation. A person can.
- `strike` takes a passage out of a promise, or out of a choice that was
  made, and puts nothing in its place but a mark with the day. It never
  touches the page of a channel.
- `strike` leaves a promise and a made choice alone when the note is a
  count of our own, because nobody’s words can stand in them.
- `correct` and `take_back` search every file in `field/` for six of the old
  words in a row, as the files will be once the act is done. This includes
  files that no longer read as an entry, addresses and pages that no report
  names. The answer names every place that is left and what takes the words
  out of it. No address is made from the words of a note that is there.
- The reason for setting a told note aside is refused when it repeats
  private words, because the reason is kept in the project.
- A preview never prints what the people of a group told us.
- A choice or a promise stays when a record of what went out names it. The
  address of something that was removed is not used again.
- Nothing new comes under a promise that was kept or released.
- A settled choice gets its next day only from another look.
- When an act fails half way, Field puts back the earlier files.
- The answer names the entry, the effects of the act and any entry that
  will come back because of it. When the act left something to
  mend, the answer says so.
- A tool that reads never writes. A search never matches the person
  who told us something, so nobody’s words can be gathered by a name.
- Days come from the clock of the machine, or from `asOf` in
  `field.json` where the clock of a project stands still.

`decide` records the words of a person in `said`. Without them the choice
says for good that an agent decided. Field cannot tell whether a person
said the words it is given. That depends on the agent and on whoever reads
the choice.

### The tools

Names in bold are required.

<!-- tools -->
| Tool | Purpose | Takes |
| --- | --- | --- |
| `today` | List every entry that needs someone, with the reason, and say what was not read. Call it at the start. | Nothing |
| `ask` | Search everything the project knows by words. Use it before work that changes what people meet. The answer names the promises that bind each result. | **words**, limit |
| `read` | Read entries whole, with the promises that bind them, everything they are based on and everything that uses them. | **addresses**, words |
| `browse` | List one part of the project. For the library, view, where and sort arrange the table. | **part**, view, where, sort, descending |
| `guide` | Read the guide to Field. Without a topic it gives the page every agent reads once before anything else. Topics cover each act, how to write, the method, the rules, the files and each channel. | topic |
| `check` | List every fault in the project’s files, and every title or sentence that asks instead of stating. | Nothing |
| `note` | Keep one thing that reached us, as it came. What someone told us goes to the private store on this machine and can be taken back. | how, words, from, title, source, happened, shown, remark, channel, people, under, promises, bears, id, note |
| `bears_on` | Put a note beside a claim or a choice that it may affect. | **note**, **to**, why |
| `set_aside` | Record that something new changes nothing about a claim or a choice, with the reason. | **from**, **to**, **why** |
| `correct` | Replace what someone told us with their own correction. Only for words the person themselves corrected. | **note**, **words**, title, remark, strike |
| `take_back` | Remove what someone told us, because they asked, or withdraw something published or counted that was wrong. The first call shows how far it reaches and removes nothing. Call again with sure to remove it. | **note**, strike, sure |
| `explain` | Write a claim, rewrite one, move it or remove it. The title states in one full sentence what is true. Every sentence states one fact. Leave out what stays as it is. | claim, title, text, stands, limits, under, tree, read, remove, id, people |
| `report` | Put a longer report of ours in the library, or change its description or pages. | report, title, type, columns, properties, tags, pages, links, remove |
| `choose` | Open a choice about something people will meet, or change one that is still open. A small one needs a title, for, decides, expect and wrong. | choice, title, for, people, channels, decides, due, about, options, expect, wrong, stands, drop, serves, follows, under, reread, remove, id |
| `decide` | Make an open choice. It is refused until the choice says what is expected. From then on its first words stay. Give the words of a person in said when a person decided. Without them the choice says that an agent decided. | **choice**, option, said, look, settle, without |
| `mark` | Record one plain fact about a choice that was made. It came into use today, it ended today, the next look moves to another day, or it was read again and stays as it is. | **choice**, **what**, day |
| `look_again` | Add the result of a choice and what it shows. Do not judge work of your own. Leave that to another agent or a person. | **choice**, **text**, **found**, stands, said, next, settle |
| `promise` | Record a promise made to people, or a refusal of theirs as a promise of ours. Never say who refused or why. An agent makes a promise only where the page of a channel allows it. | title, for, people, channels, said, due, standing, holder, text, id, promise, why, remove |
| `end_promise` | Record that a promise was kept, or that they released us from it. Silence releases nobody. | **promise**, **how**, **text** |
| `put_under` | Put a note or a choice under a promise. This opens a note that was closed. | **to**, **promises**, mistake |
| `people` | Add, change or remove a group of people the project deals with, named by its part in things, such as homeowners. Never make one for a single person. | people, title, text, add, drop, remove, id |
| `channel` | Write the page of a channel: what comes in, the tools an agent may use there and how much. It says what agents may do, so a person approves every change. Show it with preview first. To suggest a wider limit, open a choice. | **channel**, said, title, text, guide, under, remove |
| `sent` | Record that something went out through a channel, after a tool did it. Say what was done and never what the message said. A tool that records its own use does this itself. | **channel**, **did**, count, for |
| `start_project` | Start a Field project in a product’s own folder. | **folder**, **title**, about |
<!-- /tools -->

## The pages

`field open` serves the project to a browser on the same machine. The
address it prints begins with a key made for that one run. An address
without the key shows nothing, and stopping the command closes the
pages.

- The pages are for reading. Nothing in them takes a sentence, except
  the box for searching.
- Four buttons each record one plain fact. They stand on the page of the
  entry, and **Kept** stands in the list of all promises as well. **Kept**
  says that we kept a promise. **Changes nothing** sets something new aside. **As
  expected** appears on the day for the next look, and says that the
  choice went as we expected. **I have read it** says that something
  under a choice changed, was read, and leaves the choice as it is. The
  entry says that a person recorded it.
- A press is refused when anything changed after the page was opened. The
  message after a press offers **Undo** until something else changes or the
  pages are stopped.
- A project whose clock stands still has none of these buttons.
- **Copy** and **Copy for agent** put a line on the clipboard to give to
  an agent.
- **?** at the top right opens Help over the page. All help about the
  pages stands there. A page shows the project and everything wrong or
  missing in it.
- When the project changes while somebody is reading, the page says so
  and changes only on request.
- The pages open on Activity. It lists what reached the project and what
  was done, the latest first: every entry that was written, changed,
  decided, looked at or removed, and everything that went out. It leaves
  out links between entries, a corrected description of a note and a new
  day for the next look. An entry that was written and changed on one day
  has one line. Of several corrections or readings of one entry it shows the
  latest. It gives the number of closed notes and does not list them. A filtered list has an address of its own. Field keeps no
  record of the pages anyone read.
- Every page and every link works without scripts.
- The title of a page about something told to us is its number, because
  a browser remembers titles.

## The commands

`field` alone lists every entry that needs someone. `init` and `example`
make a new project and never change one that is there. `mcp` lets an
agent write, and `sent` lets a tool record what it sent. `atlas` runs
the Atlas’s own commands on the claims. The rest only read.
[Commands](../docs/reference/commands.md) lists them with their options
and exit status.
