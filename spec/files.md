# Files

A Field project is a folder named `field/` inside the product’s own
directory. Everything in it is a plain file that opens without Field.
The words people told us are kept in the [private
store](#the-private-store), outside the product.

```text
field/
  field.json          the project
  .gitattributes      keeps Git from changing the ends of lines
  README.md           a guide to this folder
  notes/ID.md         things that reached us
  understanding/      our claims, an Atlas
  library/            longer reports behind the claims
  choices/ID.md       open and made decisions
  promises/ID.md      things we owe
  people/ID.md        the groups we deal with
  channels/ID.md      the routes by which things come in and go out
  sent/ID.json        what went out through each channel
  days.json           the days on which claims and reports changed
```

Only `field.json` and the Atlas are required. The other folders appear
when they first hold something.

## Addresses

An address is the folder and the name.

| Address | Names |
| --- | --- |
| `notes/ID` | One note |
| `understanding/ID` | One claim, by its Atlas Point ID |
| `understanding/TREE/ID` | One Facet of that Tree |
| `choices/ID` | One choice |
| `promises/ID` | One promise |
| `people/ID` | One group of people |
| `channels/ID` | One channel |
| `library/ID` | One report |
| `library/ID/PAGE` | One page of a report |

An ID holds up to 100 lower-case letters, digits and hyphens and begins
with a letter or a digit. Text links between files are ordinary
relative Markdown links.

The folder holds no symbolic links. Field refuses to open a project that
has one, because a link can lead to any file on the machine.

## The project

`field.json` holds these members.

| Member | | Meaning |
| --- | --- | --- |
| `format` | required | `"field/1"` |
| `title` | required | The name of the product or the work |
| `about` | | One line that says what it is and for whom |
| `private` | | The name of this project’s folder in the private store. Written by `field init`. |
| `understanding` | | The folder that holds the Atlas, when it is not `understanding` |
| `asOf` | | A date at which this project’s clock stands still. For invented projects and closed ones. |

## Entries

A file in `notes/`, `choices/`, `promises/`, `people/` or `channels/`
begins with a JSON object between two lines of three hyphens. A title
follows as a first-level heading, and then the text.

```text
---
{
  "how": "published",
  "on": "2026-10-09",
  "from": "A dentist, on their own booking page",
  "channel": "reading",
  "source": "https://dentist.example/book"
}
---
# A dentist’s page asks people to ring for a time after five

Times after 17:00 are not shown here. Please ring us.
```

A member the tables below do not name is a fault. Dates are calendar
dates written `YYYY-MM-DD`. The tools write `on`, `chosen`, `started`,
`ended`, `settled`, `struck`, `kept`, `released`, `corrected` and `taken`
from the clock. A day when something happened out in the world is typed.

In a choice, a look and a promise, `"by": "agent"` says that an agent made
it, and `said` holds the words of a person who did. When neither is there,
nobody wrote down who it was.

### Notes

| Member | | Meaning |
| --- | --- | --- |
| `how` | required | `"told"`, `"published"` or `"seen"` |
| `on` | required | The day it reached us |
| `from` | required | The source, by its part in things. For something seen, the way it was watched or counted. |
| `channel` | required | The channel it came by, such as `support` |
| `source` | published | The address it was read at, or the address of the message in its own tool. One message is kept once. One page can give several notes, each with a passage of its own. |
| `happened` | | The day it concerns, when that differs |
| `shown` | | Anything of ours they had already seen |
| `people` | | Addresses of the groups it came from |
| `under` | | Addresses of the promises it came under |
| `bears` | | The claims and choices it may affect, each `{"to", "why", "aside"}` |

The text holds the words as they came. A remark of ours goes at the end
under the heading `## Remark`.

An item of `bears` offers the note to a claim or a choice in `to` and
may give the reason in `why`. When it is set aside it gains `"aside":
{"on", "by", "why", "edition"}`. The edition names the wording that was set
aside, so a correction offers the note again.

A **told** note in the project is a place without the words. It may hold
`how`, `under`, `bears`, `corrected` and `taken`. Its offers carry no
`why`. Its ID is a number, its title is `Kept privately`, and its text
is written by the tools. A note that was taken back leaves such a place
with the title `Taken back`. So does something published or counted that
was withdrawn.

### Choices

| Member | | Meaning |
| --- | --- | --- |
| `for` | required | The people it concerns, by their part in things |
| `people` | | Addresses of the groups it concerns |
| `channels` | | Names of the channels it goes out by |
| `decides` | required | The role that decides |
| `due` | | The day we have to decide by |
| `serves` | | Larger choices it is part of, each `{"to", "aside"}` |
| `follows` | | The earlier choice it replaces |
| `under` | | Addresses of promises made for this choice |
| `stands` | | Everything it is based on |
| `chosen` | | The day it was chosen |
| `by` | | `"agent"` when an agent decided. A decision of a person has `said`. |
| `took` | | The title of the option we took |
| `said` | | The words of the person who decided |
| `look` | | The day for the next look |
| `started`, `ended` | | The days it came into use and went out of use |
| `settled` | | The day it was settled |
| `looks` | | One record for each later look |
| `read` | | The last day it was read again and left as it is, `{"on", "by", "stands"}` |
| `struck` | | The days on which a passage was taken out of the first words, because it retold something a person took back |
| `seal` | | The digest of the first words |

Each item in `stands` is an object.

| Member | | Meaning |
| --- | --- | --- |
| `to` | required | The address it is based on |
| `why` | required | Its part in this choice |
| `way` | | `"for"`, `"against"` or `"limits"`. Absent means `"for"`. |
| `title` | required | The title it had that day |
| `edition` | required | Its [edition](#editions) that day |

Each item in `looks` has `on`, `found` and, where they apply, `by`,
`said`, `next` and `stands`. `found` lists one or more of `"held"`,
`"wrong"`, `"changed"`, `"helped"` and `"unclear"`. An item of `stands`
in a look or in `read` renews the edition of something the choice was
already based on. In a look it can also take in something new, with its
reason. `"gone": true` says that we know the entry is no longer in the
project.

The text describes the situation. These headings are fixed.

| Heading | Holds |
| --- | --- |
| `## Options` | The options, each under its own third-level heading |
| `## Expectation` | The result we expect, and for whom |
| `## Wrong if` | The sign that we are wrong |
| `## Looked again on DATE` | The result at a later look. One for each record in `looks`. |

Any other second-level heading belongs to the author and is kept.

A small choice may leave out `## Options`. It is then a choice between
doing this and leaving things as they are, and `took` is absent.

The **seal** is the SHA-256 digest of the first words. It covers `for`,
`decides`, `stands`, `chosen`, `took` and `said`, `by` where it is given,
and the title and text up to the first later look.

### Promises

| Member | | Meaning |
| --- | --- | --- |
| `for` | required | The people it is made to, by their part in things |
| `people` | | Addresses of the groups it is made to |
| `channels` | | Names of the channels it was made through |
| `on` | required | The day we gave our word |
| `by` | | `"agent"` when an agent made it. A promise of a person has `said`. |
| `said` | | The words of the person who made it |
| `due` | | The day we owe it by |
| `standing` | | `true` for a promise that holds until they release us |
| `holder` | | The role on our side that deals with them |
| `changes` | | One record for each change to its terms, `{"on", "by"}` for an agent and `{"on", "said"}` for a person |
| `kept` | | The day we kept it |
| `released` | | The day they released us |
| `endedBy` | | `"agent"` or `"person"`, for whoever recorded that it ended |
| `struck` | | The days on which a passage was taken out, because it retold something a person took back |

The title is the promise. A standing promise has no `due` and no
`kept`. The thing we sent is added under `## Kept on DATE`, and the way
they released us under `## Released on DATE`. A change they agreed to,
or a mistake in the writing, is recorded under `## Changed on DATE`.

### Groups of people

| Member | | Meaning |
| --- | --- | --- |
| `claims` | | Addresses of the claims about this group |

The title is the plain name of the group. The text says in one or two
sentences which part these people play. Choices, promises and notes name
their groups themselves. A claim has the form of the Atlas, which has no
member for a group, so the group names its claims.

### Channels

| Member | | Meaning |
| --- | --- | --- |
| `under` | | Addresses of the promises that cover everything that comes through it |
| `guide` | | The general guide that fits it, such as `support`. Absent means the guide with the same name, if there is one. |
| `on` | required | The day a person approved the page |
| `said` | required | The words they approved it in |

The ID is the name that a note, a choice or a promise gives. The text says
what comes through the channel. Under `## Limits and use` it names each
tool, what it is for, what it is not for and how much is normal. The page
never holds a key or a password.

Field comes with general guides in its own `channels/` folder. A note can
name one of them when the project has no page of its own for it.

## Claims

`understanding/` is an ordinary Atlas in the format `atlas/1.2`. Field adds
nothing to it. A claim is a Point. It cites everything it is based on in
its `sources`, by a path relative to the Atlas.

A citation of an entry in this project names the entry’s title as a
section, so that the stamp follows the words and ignores the
bookkeeping above them.

```json
{"uri": "../notes/dentist-page.md#a-dentists-page-asks-people-to-ring-for-a-time-after-five"}
```

## The Library

`library/index.json` names the types of report and their arrangement.

| Member | | Meaning |
| --- | --- | --- |
| `types` | required | Each type, with its columns. A column is `"text"`, `"number"` or `"date"`. |
| `columns` | | The columns to show first |
| `views` | | Named arrangements, each `{"id", "title"}` with `filters`, `group`, `sort`, `descending` and `columns` as needed |

`library/items/ID.json` describes one report.

| Member | | Meaning |
| --- | --- | --- |
| `title` | required | The report’s title |
| `type` | required | One of the named types |
| `pages` | required | Its pages in reading order, each `{"id", "title", "path"}`. A path is relative to `field/`. A page that belongs under an earlier one names it in `parent`. |
| `properties` | | A value for any column of its type |
| `tags` | | Free labels |
| `links` | | Related entries, each `{"to", "why"}`. A link says nothing about reliance. |

An absent value is not known. It is neither zero nor no.

## Things that went out

`sent/ID.json` holds a list for one channel. Each item is one day, one act
and one purpose.

| Member | | Meaning |
| --- | --- | --- |
| `on` | required | The day |
| `did` | required | The name of the tool or the act, such as `support_reply`. One word of up to 60 letters, digits, hyphens, dots and underscores. |
| `count` | required | How many times |
| `for` | | The choice it carries out or the promise it keeps |

## Days

`days.json` holds the days of claims, reports, choices, groups and
channels, because their own files have no place for them. An entry that is
older than this file has no day.

| Member | Meaning |
| --- | --- |
| `written` | The day it was first written |
| `changed` | The days on which it changed |
| `read` | The last day a claim or an open choice was read again and left as it is, `{"on", "by"}` |
| `removed` | One record for each time it was removed, `{"on", "by"}`, with `said` when a person said so |

A promise is named here only when it was removed. The address of a removed
entry is not given to another one.

## Editions

An edition is a SHA-256 digest of one wording.

| Entry | Its edition covers |
| --- | --- |
| Notes, choices, promises, groups, channels | The title and the text |
| A claim | The whole file, stamps included |
| A page of a report | The whole file |
| A report | Its description and all its pages |

Setting something aside does not count as a change. Reading a claim
against its sources again does, so the choices that use it come back.

## The private store

The words people told us are kept in one folder for each project, under
the name in `private`.

| System | Folder |
| --- | --- |
| macOS | `~/Library/Application Support/Field/` |
| Linux | `$XDG_DATA_HOME/field/`, or `~/.local/share/field/` |
| Windows | `%LOCALAPPDATA%\Field\` |

`FIELD_PRIVATE` names another place for the whole store. Name one outside
the product’s folder. Field does not check this.

```text
NAME/
  about.txt           the name of the project
  notes/12.md         the words, in the form of a note
  taken.json          digests of the messages that were taken back
```

The words of `notes/12` have the members `on`, `from`, `channel`,
`source`, `happened`, `shown`, `people` and `corrected`, with our title
and their text. Only the person who owns the account on the machine can
read these files. Field deletes them when the words are taken back. It
makes no copies and cannot remove copies made by anything else.

When a note with a `source` is taken back, `taken.json` gains the
SHA-256 digest of that address. An agent that reads the same inbox again
is then refused. For something published or seen, the digest covers the
address and the words, because one page can give several notes, and a
second digest keeps the same address from coming in as something told.
The digests hold no words and name nobody.
