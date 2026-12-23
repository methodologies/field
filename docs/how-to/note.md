# Keep a note of something told, published or counted

A note holds one thing that reached us, in the words or figures it
arrived in. Write it on the day it arrives, because a summary written
later already contains our reading.

## Record the way it reached us

| `how` | Case | Place of the words |
| --- | --- | --- |
| `told` | A person said it to us, wrote it or showed it | The private store on this machine |
| `published` | Anyone could read it | The project |
| `seen` | We watched or counted, and nobody can be recognised | The project |

When you are unsure whether something was meant for everyone, treat it
as told. A report of our own is never a note. [Put it in the
library](report.md).

## Name the channel it came by

Every note names one `channel`, such as `support`, `conversations`,
`reading` or `usage`. Field refuses a note without one. `guide` with
`topics` lists the channels. The note comes under the promises that the
page of the channel names. [Use or write the page for one
channel](channel.md) explains more.

## Give the address of a message

Give in `source` the address of the message in its own tool. Field then
refuses the same message a second time, so an inbox can be read again and
again. It also refuses a message that its writer took back. When one
address holds several messages, such as a thread, add what sets each one
apart: `inbox/71#2`.

## Keep the words

1. For something told, put the person’s own words in `words`. For
   something published, keep the passage. For something seen, keep the
   figures as they stood, with what was counted.
2. In `from`, describe the source by its part in the situation and never
   by name. For something seen, say how it was watched or counted.
3. Give it a short `title` that states what was said or counted. It
   names nobody. Field refuses a title that asks a question or begins
   with a question word. [Write in plain statements](write.md) gives the
   rules.
4. Add what you know of the rest. `happened` is the day it concerns,
   `shown` is what they had already seen from us, and `source` is the
   address something published was read at. Field requires `source` for
   something published.
5. In `people`, give the [groups](people.md) it came from or is about.
   For something told, this is kept with the private words.
6. Put anything of ours in `remark`, where it stays apart.

Leave out a name, an address or a detail that the note can do without,
and say in the remark that something was left out.

## Record the promise that covers the note

Something told stays closed until a promise covers it, and nothing may
use it before then. Look for a standing promise that already covers it,
and name that promise in `under`. When a promise was made in the same
conversation, add it to `promises` and say in `for` to whom. Use words
that give nobody away, because a promise is kept in the project folder.
When no promise covers it, keep the note without one. Its words stay
hidden, and nothing can be based on it until a promise is recorded.

When someone is waiting for an answer, look at the page of the channel. It
says whether you may promise them one.

## Name the claims and choices the note may affect

Name each of them in `bears`. The note then waits beside that entry
until somebody adds it to `stands` there or sets it aside. Give the
reason for something published or seen. For something told, Field keeps
no reason, because a reason could give the words away. `bears_on` does
the same for a note that is already kept.

When you name nothing, Field lists the signs that one of our choices is
wrong. It takes them from the choices we still watch. Read the note
beside every line, because what matters often comes in words that nobody
used before. Field also names entries that share words with the note.
Look at those as well.

Most notes affect nothing yet, and such a note is complete.

## Pass on the number of the note

When a note holds something told to us, Field answers with its number.
The number finds the words again when the person who said them wants to
correct them or have them back.

## Examples

These two examples use Calendar, an invented app with pages for booking a
time.

A host writes to support about a booking at lunchtime. The page of the
channel names the promise that covers everyone who writes there. The
message may affect an open choice about the hours that a page offers.

```json
{"tool": "note", "arguments": {
  "how": "told",
  "channel": "support",
  "source": "support-inbox/20519",
  "words": "I eat at one. I’ve never had to write that down before. Now there’s a call at one every day this week.",
  "from": "A host who wrote to support",
  "title": "A host lost the lunch hour to bookings",
  "shown": "Their own booking page",
  "people": ["people/hosts"],
  "bears": [{"to": "choices/chosen-hours"}]
}}
```

A practice changes the wording on its own site. Anyone can read it, so the
passage goes into the project with the address it was read at.

```json
{"tool": "note", "arguments": {
  "how": "published",
  "channel": "reading",
  "words": "Hours shown online can change on the day. If you are coming from far away, please ring us before you leave.",
  "from": "Harbour Practice, on its own site",
  "title": "Harbour Practice asks people from far away to ring first",
  "source": "https://harbour.example/visiting"
}}
```
