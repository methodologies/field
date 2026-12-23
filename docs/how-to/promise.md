# Record, correct or end a promise

A promise is something we told people we will do or will not do. It has
an entry of its own, so that the next person can keep it.

## Agree on a promise before asking people for anything

Write down what the team will do with what people tell it. A person
confirms it, and their words go into `said`. A good promise says what
the words will be used for, what they will not be used for and what the
people who gave them receive in return. One promise can cover a whole
round of conversations. A promise that covers everyone who comes through
one channel is named on the page of that channel.

An agent makes a promise by itself only where the page of a channel allows
it. It then names the channel in `channels` and leaves `said` out.

## Record a promise

1. Make `title` the promise itself, in words the people it was made to
   would recognise. Field refuses a title that asks a question or begins
   with a question word. [Write in plain statements](write.md) gives the
   rules.
2. In `for`, name the people it is made to, by their part in the
   situation. In `people`, give the [groups](people.md) they belong to. A
   promise to one person leaves out the day they wrote and anything else
   that points to them.
3. Give `due` for something owed once. Use `standing` for something that
   holds until they release us.
4. In `text`, add what the next person needs in order to keep it.
5. In `holder`, name the role on our side that deals with them. Contact
   details stay with that role.

Put notes and choices under a promise with `under` or `put_under`. The
promise then appears wherever any of them is used.

## Correct a promise

Call `promise` with its address when it was written down wrongly, or
when the people agreed to change its terms. Say in `why` what was wrong
or what they agreed to. The entry keeps that sentence, with the day and
whether a person or an agent changed it. A later day that we need because
we are late is not something they agreed to.

A promise that a person made or changed is changed only by a person, so
give their words in `said`. An agent changes a promise of its own when the
channel it was made through still has a page. The groups in `people` say
where the promise is filed, and an agent can change them.

`remove` takes out a promise that was never made, as long as nothing is
under it, no page of a channel names it and nothing went out for it.

## Turn a refusal into a promise of ours

When someone says no, record what we will not do. Leave out that anyone
refused, who it was and why. Use `standing`. The promise holds for every
channel and every agent.

## End a promise

Call `end_promise` with `kept` when we kept the promise, and say in
`text` what we sent or did. Call it with `released` when they released
us, and say in `text` how they did so. A standing promise can only be
released. Nothing else ends a promise. It stands even when the project
is finished or the plan has changed.

## Examples

These two examples use Calendar, an invented app with pages for booking a
time.

Reception at a practice asks that patients are not given its direct
number. The team agrees, and the promise is recorded.

```json
{"tool": "promise", "arguments": {
  "title": "Never show the direct number of the reception",
  "for": "Reception at Harbour Practice",
  "people": ["people/reception"],
  "said": "Of course. Take it out everywhere.",
  "standing": true,
  "holder": "Whoever looks after partners",
  "text": "This covers the booking page, the confirmations and every answer from support."
}}
```

The team promised to tell the practice what a week’s count showed. The
result is sent, and the promise is kept.

```json
{"tool": "end_promise", "arguments": {
  "promise": "promises/practice-count",
  "how": "kept",
  "text": "We sent reception the two counts, and said that they cannot tell the chosen hours from the new greeting."
}}
```
