# Write the page of a channel

A channel is a route by which things reach us and by which we reach
people, such as support, the app itself or the reviews in an app store.
Its page tells an agent what comes in, which tools it may use there and how
much. An agent works from this page without asking anybody, so a person
approves it.

## Decide which channels to write

Begin with one. A channel without a page is for reading only. Notes can
name it, and nothing goes out.

Field comes with general guides for `support`, `sales`, `research`,
`conversations`, `search`, `usage`, `experiments`, `design` and
`reading`. A guide says what tends to come through such a channel, what to
pass on and what the evidence cannot show. An agent reads your page first
and the guide below it.

## Write the page

1. Say what comes through it, and how it differs from the general guide.
2. Under `## Limits and use`, name each tool an agent may use. Say what it
   is for, what it is not for and how much is normal.
3. Say what to do with a case that fits none of these, and how an urgent
   one reaches a person at once. A person who is upset or may be in danger
   does not wait for a choice.
4. In `under`, name the promise that covers everything that comes in.
   Without one, whatever people tell you here stays closed.
5. In `guide`, name the general guide that fits, when the channel has
   another name.

Never write a key, a password or anybody’s details on the page. It is kept
in Git.

An agent drafts the page with `channel` and `preview`. It is kept once a
person has approved it, with their words in `said`. A preview needs no
approval. The same holds for every later change. An agent that needs a wider limit opens a choice.

## Build the tools

The tools belong to your product and stay outside Field. Each one holds
its own access and refuses what must never happen. The page says what is
sensible within that. When the two differ, the narrower limit counts.

| Written in the tool | Written on the page |
| --- | --- |
| The most that can ever go out in a day | The number that is normal |
| The largest refund that is possible | The cases that deserve a refund |
| The addresses it can write to | The people it is right to write to |

Have each tool record its own use after it has acted.

```sh
field sent support support_reply --for promises/lost-hour --in /path/to/product
```

A tool written in JavaScript can call `recordSent` from
`@methodologies/field` with the folder and the same facts. An agent can
call `sent` for a tool that does neither. The act is one word, such as the
name of the tool. The record holds the day, the act, the number and the
purpose. It never holds the message or the name
of the person who received it.

## Read what a channel is doing

- The page of a channel shows what went out today, in seven days and in
  all. An agent sees the same numbers before it uses a tool, so it can tell
  when something is unusual.
- Activity shows one line for each channel and day. The menu Channel on
  Activity shows both directions of one channel.
- `check` reports a channel through which something went out although it
  has no page.

To close a channel for sending, remove its tools or their access first.
Then take them off the page. A channel that is all your own keeps its page
while a note, a choice, a promise or a record names it.

## Example

This example uses Calendar, an invented app with pages for booking a time.
Many hosts ask about sales tax on an invoice, so somebody wants the agent
to read what they write in the community forum.

```json
{"tool": "channel", "arguments": {
  "channel": "forum",
  "title": "The community forum",
  "guide": "conversations",
  "text": "People who use the app help one another here. They write to each other and seldom to us.\n\n## Limits and use\n\n`forum_answer` posts one reply under the name of the team.\n\n- For a question about the app that nobody has answered for a day.\n- Not for an argument between users, or a question about somebody’s own account.\n- One or two a week is normal.",
  "said": "Fine. Keep it rare, it is their place."
}}
```
