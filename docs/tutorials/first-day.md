# Build a first project with Field

In about twenty minutes you start a small project, keep something a
person said, make one choice and record that it was wrong. You talk to
your agent in ordinary words and read the project in a browser.

The product in this tutorial is invented. It is a page where the people
on one street lend each other tools.

You need Field and an agent. [Install Field and connect an
agent](../how-to/connect.md) covers both.

## 1. Start the project

Make an empty folder and start a project in it.

```sh
mkdir lending-shelf
cd lending-shelf
field init --title "The lending shelf" --about "A page where the people on one street lend each other tools"
field connect
```

The last command prints the lines that connect an agent. For Claude
Code, copy the line that begins with `claude mcp add`, run it here and
start Claude Code in this folder. Another agent takes the block of JSON.

Then open the pages from a second terminal window, in the same folder. The
command keeps that window busy until you stop it.

```sh
field open
```

The browser opens on Activity. It lists what reaches the
project and what is done with it, the latest first. So far it holds one
claim. The claim says that nobody has written down yet what this product
assumes about people.

## 2. State your assumption about people

Tell your agent this.

> Read the Field guide first. Then rewrite the first claim. We think
> people lend to neighbours they would recognise. They hold back because
> they do not know who has what. We have not heard from anyone yet.

The page says that something has changed and offers to show it. The claim
now has your assumption as its title. Under Not known it says that you
have not heard from anyone.

## 3. Make a promise about people’s words

You are about to talk to a neighbour. Decide first what you will do with
the things they tell you.

> I am going to talk to people on the street. I will tell them that what
> they say is used to decide what the page does, that nobody else on the
> street hears it, and that they can have it back.

Your agent records a promise. It holds until the people on the street
release you from it. It appears under People, in the tab All promises, and
beside everything people tell you under it.

## 4. Keep a neighbour’s words

You tell a neighbour what you will do with the things they say. They
answer, and you pass their words to your agent.

> Someone on the street who lends things out told me this. “I don’t mind
> lending the drill. I mind having to ask for it back.” Keep it under
> that promise.

Your agent answers with a number. The words are now on this machine and
outside the project folder. Choose Notes on Activity to read them.

## 5. Make a small choice

You have an idea, and you say what you expect of it.

> Let us send a message to whoever has a tool when it is due back, so
> nobody has to ask. It is for people who borrow. I decide. I expect
> that tools come back within a day or two, and that lenders are
> relieved. We are wrong if someone feels told off.

An open choice appears. Open it. The sentence about being told off stands
under “Wrong if”.

Then decide.

> Yes, do it. Look again in seven weeks. It starts today.

From this moment the first words of the choice stay as they are.

## 6. Keep the first sign that the choice is wrong

A week later you tell another neighbour what you will do with their
words, and they answer.

> Someone who borrows told me this. “I got a message from the page about
> the ladder. We’d already agreed I would keep it until Sunday. Now I
> feel I’ve done something wrong.” It came under the same promise, and
> it may affect that choice.

Open the choice. The new note waits near the top of it, under New.

## 7. Record that the choice was wrong

Open the choice. The expectation is on the left. The result is on the
right, and it still says “None yet.” Compare the neighbour’s words with
the expectation, then say what you find.

> Look at the choice again. We were wrong. People had already agreed on
> a day between themselves and we did not know. The message spoke over
> them. Count this against our idea, and look again in ten weeks.

The page now shows the result beside the expectation.

## 8. Rewrite the assumption

The mistake was in your assumption, so you change the claim as well.

> Rewrite the first claim. Neighbours settle the day between themselves,
> and the page does not see it. People mind having to ask. The claim is
> based on both conversations. We have only heard from two people.

Your agent tells you that the choice uses this claim. The page of the
choice now says that something it is based on has changed.

## 9. Give a neighbour their words back

The first neighbour asks you to forget what they said about the drill.

> The person who lends the drill wants their words back. Tell me first
> where we have used them.

Your agent names the claim and the choice that are based on them. It has
read both. Each holds one sentence that retells what only this neighbour
told you. Your agent has removed nothing yet.

> Take those out as well. Then go ahead.

The words are gone, and so are the two sentences you had written from
them. The note and the choice each give the day of the removal. The choice
was already made, so a mark stands where its sentence was. Your promise
still stands.

The claim and the choice each say that they lost something they were based
on. Ask your agent to read both again when you are ready.

## The finished project

The project holds two notes, one claim, one choice and one promise. In
this tutorial you told the agent each thing yourself. An agent can also
read a [channel](../how-to/channel.md) by itself, such as your support
inbox.

The project shows the expectation you wrote before you knew the result,
the words that changed your mind and the promise you still owe.

[Look around a finished example project](looking-around.md) shows a
project after a few weeks. The [guides](../README.md) cover each task
on its own.

## The calls behind the conversation

Your agent sends these calls to Field during the conversation. It will
word some of them differently. The dates are those of a project started
on 11 January 2027.

Step 2 writes your assumption into the first claim.

```json
{"tool": "explain", "arguments": {
  "claim": "understanding/assumption",
  "title": "People lend to neighbours they would recognise, once they know who has what",
  "text": "People are willing to lend to a neighbour they would recognise. They do not lend more often because nobody knows who owns a ladder.\n\nThis claim is wrong if people know who has what and still do not ask.",
  "limits": "This is our assumption. We have not heard from anyone on the street."
}}
```

Step 3 records the promise.

```json
{"tool": "promise", "arguments": {
  "title": "Use what people on the street tell us to decide what the page does, and tell nobody else on the street",
  "for": "Anyone on the street who talks to us about lending",
  "said": "I will tell them that nobody else on the street hears it, and that they can have it back.",
  "standing": true,
  "text": "They can have their words back whenever they ask.",
  "id": "what-the-street-tells-us"
}}
```

Step 4 keeps the first note.

```json
{"tool": "note", "arguments": {
  "how": "told",
  "channel": "conversations",
  "words": "I don’t mind lending the drill. I mind having to ask for it back.",
  "from": "Someone on the street who lends things out",
  "title": "A lender minds asking for a tool back",
  "under": ["promises/what-the-street-tells-us"]
}}
```

Step 5 opens the choice, records the decision and records that it came
into use.

```json
{"tool": "choose", "arguments": {
  "title": "Send a message when a tool is due back",
  "for": "People who borrow, and the neighbours they borrow from",
  "decides": "The person who makes the page",
  "about": "The page sends one message to whoever has a tool on the day it is due.",
  "expect": "Tools come back within a day or two, and lenders are relieved that they did not have to ask.",
  "wrong": "Someone feels told off.",
  "stands": [
    {"to": "understanding/assumption", "why": "It says that people are willing to lend."},
    {"to": "notes/1", "why": "Asking for a thing back is the part they mind."}
  ],
  "id": "due-message"
}}
```

```json
{"tool": "decide", "arguments": {"choice": "choices/due-message", "said": "Yes, do it.", "look": "2027-03-01"}}
```

```json
{"tool": "mark", "arguments": {"choice": "choices/due-message", "what": "began"}}
```

Step 6 keeps the second note and names the choice it may affect. The
list of entries that need someone then shows the choice.

```json
{"tool": "note", "arguments": {
  "how": "told",
  "channel": "conversations",
  "words": "I got a message from the page about the ladder. We’d already agreed I would keep it until Sunday. Now I feel I’ve done something wrong.",
  "from": "Someone on the street who borrows",
  "title": "Had already agreed on Sunday",
  "shown": "The message about a tool being due",
  "under": ["promises/what-the-street-tells-us"],
  "bears": [{"to": "choices/due-message"}]
}}
```

```json
{"tool": "today", "arguments": {}}
```

Step 7 adds the result and the finding to the choice.

```json
{"tool": "look_again", "arguments": {
  "choice": "choices/due-message",
  "text": "Two neighbours had settled the day between themselves, and we did not know. Our message contradicted their agreement and left one of them feeling at fault.",
  "found": ["wrong"],
  "said": "We were wrong. The message spoke over them.",
  "stands": [{"to": "notes/2", "why": "They had agreed on another day.", "way": "against"}],
  "next": "2027-03-29"
}}
```

Step 8 rewrites the claim.

```json
{"tool": "explain", "arguments": {
  "claim": "understanding/assumption",
  "title": "Neighbours settle between themselves the day a tool comes back",
  "text": "Two people who lend and borrow agree on a day as they hand the tool over. The page never sees it. A lender minds having to raise the matter again.\n\nThis claim is wrong if most things are lent with no day agreed at all.",
  "stands": [{"to": "notes/1"}, {"to": "notes/2"}],
  "limits": "We have heard from two people, one who lends and one who borrows. We have not heard from anyone who has stopped lending."
}}
```

Step 9 takes the first note back. The first call names the entries that
use the words and removes nothing. The second call removes the words,
with the two sentences that retold them.

```json
{"tool": "take_back", "arguments": {"note": "notes/1"}}
```

```json
{"tool": "take_back", "arguments": {
  "note": "notes/1",
  "strike": [
    {"from": "understanding/assumption", "words": "A lender minds having to raise the matter again.", "instead": ""},
    {"from": "choices/due-message", "words": "Asking for a thing back is the part they mind."}
  ],
  "sure": true
}}
```
