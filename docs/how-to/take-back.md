# Correct or take back what someone told us

What a person told us remains theirs, so they can correct it or take it
back whenever they ask. They need no reason. An agent that reads such a
request in a channel carries it out without asking anyone.

## Find the note

Every note that was told to us has a number. If nobody has the number,
`browse` the notes by day and by where they came from, or `ask` for
words the person remembers. Look on the machine that holds the private
store.

## Correct the words

Call `correct` with what they say now. Their new words replace the old
ones. When there was a remark of ours, say in `remark` how it should
read now. Everything based on the note comes back to be read again.

The answer names every place that repeats the old words. Give each such
passage in `strike`, so that it goes as well. A `preview` shows the answer
before anything changes. Afterwards nobody can look for the old words.

Use it only for a correction of their own. When something new happened
to them, keep a new note. When we misread them, change our claim.

## Remove the words

1. Call `take_back` with the note. The first call removes nothing. It
   shows what is based on the note, what we still owe and where its
   words have been repeated.
2. Read each entry the answer names, and the entries based on those.
   Look for a passage that repeats the words or retells the story. Field
   finds repeated words. Only a reader finds a story that was retold.
3. Call it again with `sure`. Give every such passage in `strike`. For a
   claim, a group, a report or an open choice, `instead` gives the words to
   put in its place.

This removes the words, our title, our remark and the passages you
named. The numbered file stays and gives the day. What we had concluded
or decided stays too, marked as having lost that support. Each of these
entries comes back to be read again. What we promised still stands.

Taking words back comes before the rule that a choice keeps its first
words. Field takes the passage out of a choice that was made as well, and
out of a promise. A mark with the day stands in its place, and no other
words can. A passage found later is taken out in the same way.

The page of a channel stays as it is, because a person approves every word
of it. When it retells what someone took back, ask that person for a new
text.

## Withdraw something published or counted

`take_back` also withdraws a note that was published or seen, for example a
count that was wrong. The words go, and the place says that the note was
withdrawn. Our title for it stays in its address and in the entries that
are based on it, and the answer names them.

## Tell the person which copies remain

Field deletes the words from its private store and makes no copies of
its own. It cannot reach these copies.

- The message is still in the tool it came from, such as the support inbox.
- A backup of the machine may still hold the words.
- An agent that read the words may have written them in its own log.
- The company that runs the agent has received every word the agent
  read, when the agent runs on that company’s computers.
- Git still holds a passage of ours that retold the words, because the
  passage was in the project folder.
- Git also still holds a note that was published or seen.

Say this when you tell the person that their words are removed. When the
note had an address in `source`, Field keeps a digest of it, so that nobody
brings the same message in again. Without an address it cannot tell.

## Example

This example uses Calendar, an invented app with pages for booking a time.
Someone who publishes a booking page asks for their words back. The first
call shows which entries use them.

```json
{"tool": "take_back", "arguments": {"note": "notes/2"}}
```

The answer names one claim and the two choices that are based on it. The
claim retells what this person said about naming a few hours. The second
call removes the words, and that sentence with them.

```json
{"tool": "take_back", "arguments": {
  "note": "notes/2",
  "strike": [{"from": "understanding/by-hand", "words": "Naming a few hours in a message lets the other person say no without looking through anybody’s week.", "instead": "Naming a few hours in a message leaves the other person free."}],
  "sure": true
}}
```
