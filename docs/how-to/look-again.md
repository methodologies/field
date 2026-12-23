# Look at a choice again and record the result

Look at a choice again when it comes back. It comes back on its day,
when something new may affect it or when something it is based on has
changed.

## Compare the result with the expectation

`read` the choice. Set out the expectation and the sign that we are
wrong. Beside them put the result, from the notes, the counts and the
smaller choices that are part of it. Include what counts against us.

Then give the finding. An agent that carried the choice out leaves this to
another agent or to a person, because nobody judges their own work well.

| Finding | Meaning |
| --- | --- |
| `held` | It went as we expected |
| `wrong` | We were wrong about the world |
| `changed` | The world changed |
| `helped` | We helped to change it |
| `unclear` | We cannot tell yet |

More than one can be true.

## Record the finding

1. Call `look_again`. In `text`, state the result and what follows from
   it for this choice. When someone was right beforehand, say so.
2. Add new material with `stands`, giving the reason and the way it
   counts.
3. Put a person’s own words in `said` when a person gave the finding.
   Without them the look says that an agent gave it.
4. Give the `next` day to look, or `settle` when there is nothing more
   to look for.

Looking again counts as having read every change in the things the
choice is based on. Something new that is left out of `stands` goes on
waiting. When it changes nothing, use `set_aside` and give the reason.

When nobody can look today, `mark` the choice as `later` with another
day. That records no finding. When people look and nobody can tell the
result yet, the finding is `unclear`.

## Record that a choice stays as it is

Something a choice is based on can change while the choice stays as it
is. Read what changed, then the choice.

- **A choice that was made.** `mark` it as `read`. This records that
  something the choice is based on changed, that both were read and that
  the choice stays as it is. It records no finding, and the day to look
  again stays the same.
- **An open choice.** Call `choose` with the address in `choice` and
  with `reread`. This records that both were read and that every reason
  still counts as written. Use `drop` for anything that was removed or
  taken back.

## Change the claim or replace the choice

The finding usually changes a claim too. [Rewrite the claim](explain.md)
that led us to expect something else.

A change of direction is a new choice. It names the choice it replaces
in `follows`, and the earlier choice keeps its words.

## Example

This example uses Calendar, an invented app with pages for booking a time.
The team expected a practice’s two systems to name an hour in the same
way. It followed one closed hour, and the names did not match.

```json
{"tool": "look_again", "arguments": {
  "choice": "choices/follow-one-booking",
  "text": "One report cannot correct both systems. The booking page names an hour by its start, and the practice’s system names it by the therapist and the room. When the therapist closed the hour, the system gave it a new name and the page did not.",
  "found": ["wrong"],
  "said": "So we’d have to ask them to type it twice. I don’t want to do that.",
  "stands": [{"to": "understanding/two-calendars", "why": "The two records change at different times and under different names.", "way": "against"}],
  "settle": true
}}
```
