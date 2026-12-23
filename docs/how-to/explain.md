# Write, change or remove a claim

A claim is one sentence that someone could dispute, with an explanation
under it. It holds what we think today.

## Look for an existing claim

`ask` for the subject. When a claim already says part of it, change that
claim. Two claims that say nearly the same thing come to differ over
time.

## Write the claim

1. Make `title` the claim itself, in one full sentence. Someone who
   knows the situation should be able to say that it is wrong. Field
   refuses a title that asks a question or begins with a question word.
   [Write in plain statements](write.md) gives the rules.
2. Open `text` with the conclusion and the condition that would change
   it. Then give the grounds. Keep what happened and what we conclude
   from it apart. What people said stays in their notes.
3. Name everything the claim is based on in `stands`. An address in the
   project, a file of the product and a web address all work. For a
   report, name the page.
4. In `limits`, say what the claim cannot tell us and whose view is
   missing.
5. In `people`, give the [groups](people.md) that the claim is about.
6. Put a new claim `under` the one it helps to explain. When it begins a
   subject of its own, give `tree` a title and a scope instead. On the top
   claim of a part, `tree` gives that part another title and scope.

Write what you conclude from something told to us, without quoting or
retelling it. Field warns when six words in a row match. It cannot see a
paraphrase, so read the claim once as the person who said it would.

## Change a claim

Name it in `claim` and give only what changes. A new `stands` replaces
the whole list. Field answers with the choices that use the claim. They
come back to be read again, because each of them uses it for a reason of
its own.

## Read a claim again

A claim comes back when something it is based on changed or was taken
back. Read what changed. If the claim still holds, call `explain` with
`claim` and `read`. When a note was taken back, give `stands` again
without it. If the claim does not hold, rewrite it and give `read` in the
same call, so that Field knows you read what changed. If the remaining
sources no longer support it, say less or `remove` it.

## Move or remove a claim

`under` with an existing `claim` moves it within its own part. `remove`
takes it out. Field refuses to remove a claim while another claim is
explained under it or links to it, and names those claims.

Some explanations join two parts. Field calls them Facets, and only
`field atlas` changes them. That command runs the Atlas commands on the
claims of this project.

## Example

This example uses Calendar, an invented app with pages for booking a time.
A guest has described a page with forty free times. An existing claim says
that the page turns a gap into an offer. The new claim says what a long
list of such offers does to the person who reads it.

```json
{"tool": "explain", "arguments": {
  "title": "A long list of free times leaves a guest guessing about the host",
  "text": "A page that shows every gap says nothing about which hours the host would rather give. A guest who wants to be considerate has to guess. Some take an hour that is bad for themselves, because it looks harmless to the host.\n\nThis would be wrong if most guests simply take the hour that suits them.",
  "stands": [{"to": "notes/4"}, {"to": "library/three-pages/report"}],
  "limits": "One guest told us this. We have not heard from guests who left without booking.",
  "people": ["people/guests"],
  "under": "understanding/open-invitation"
}}
```
