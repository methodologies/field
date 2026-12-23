# Open a choice and record the decision

A choice is the entry for one thing that may reach people. A product, a
price, a message and a small trial are all choices. Open the choice as
soon as the thing may reach people. It can stay open for as long as it
needs.

## Open a choice

A small choice needs five things.

| Member | Content |
| --- | --- |
| `title` | The thing that would be done, beginning with a verb |
| `for` | The people it concerns, by their part in the situation |
| `decides` | The role that decides. It can be an agent. |
| `expect` | The result we expect, and for whom |
| `wrong` | The sign that we are wrong |

Field refuses a title that asks a question or begins with a question
word. [Write in plain statements](write.md) gives the rules.

Whoever decides writes what they expect. An agent that decides writes its
own expectation. When a person decides, use their words. A guess is fine
and so is doubt.

Give in `wrong` a sign that someone who deals with these people could
come across in an ordinary week. The sign appears in the list of
choices, on the guide page of every channel, and in the answer to whoever
keeps a new note. Everyone then knows what would count against us.

Give in `people` the [groups](people.md) that the choice concerns. The
choice then appears on the page of each group.

A larger choice also needs these.

- `options`, each with the change it makes, the people it affects, the
  things it needs and the people it could leave worse off. One of them
  leaves things as they are.
- `stands`, with everything the choice is based on and the reason for
  each. Use `way` when something counts against the choice or limits it.
- `serves`, when the choice is part of a larger one.
- `under`, when we promised someone something about it.
- `channels`, the channels it goes out by. Read their pages first.
- `due`, when there is a day to decide by.

## Change an open choice

Name it in `choice` and give only what changes. When something the
choice is based on has changed, read that first. Use `reread` when every
reason still counts as written. Use `drop` to leave a reason out.

`remove` takes out an open choice that nobody has to make any more.

## Record the decision

Call `decide` with the option taken and the day to look again. When a
person decided, give their own words in `said`. Without them the choice
says for good that an agent decided.

Leave a choice open when it needs a judgment that is not yours, or when no
channel allows what it would do. Use `settle` when there is nothing to
look for.

From then on the first words of the choice stay. Field refuses to record
a decision while the choice has no expectation. Add it with `choose`, and
then call `decide`. A person may still decide without one. `without` then
records that nobody wrote it down, and the choice says so for good.

## Record the first and last day in use

`mark` the choice as `began` on the day it comes into use, and as
`ended` on the day it goes out of use. Nothing can begin before it was
chosen.

## Example

This example uses Calendar, an invented app with pages for booking a time.
The team wants to try one small thing first. It is part of the open choice
about arranging a time without the whole page, which stays open.

```json
{"tool": "choose", "arguments": {
  "title": "Let a host copy three times into a message",
  "for": "People who publish a booking page, and whoever they write to",
  "people": ["people/hosts", "people/guests"],
  "channels": ["apps"],
  "decides": "The product owner",
  "about": "A button beside the week copies three free hours as plain text. The host can change the text before sending it.",
  "expect": "Hosts who never send their link to somebody new will use it for a first meeting.",
  "wrong": "Someone is offered an hour that was gone by the time they answered.",
  "stands": [{"to": "understanding/by-hand", "why": "It says that some hosts write their times out already."}],
  "serves": ["choices/guest-suggests"]
}}
```

The product owner reads the choice and answers in the conversation.
Their answer makes it a decision of theirs.

```json
{"tool": "decide", "arguments": {
  "choice": "choices/let-a-host-copy-three-times-into-a-message",
  "said": "Do it. If people paste old times we take it off again.",
  "look": "2026-11-16"
}}
```

The page of the channel allows a change on pages whose owners agreed. The
agent turns it on for those with the tool named there. The last call
records that the change is in use.

```json
{"tool": "mark", "arguments": {
  "choice": "choices/let-a-host-copy-three-times-into-a-message",
  "what": "began"
}}
```
