# Name the groups of people the project deals with

A group is a set of people who share a part in things, such as
homeowners, installers or claims staff. Its page shows our claims about
them, our choices for them and our promises to them. It also shows
whether anyone in the group has told us anything.

## Choose the groups

1. Read who the choices and promises are for. Two descriptions of the
   same people belong to one group.
2. Name a group by its part in the situation. Leave out age, income and
   other traits, because they say nothing about what passed between us.
3. Include people who never use the product and live with its effects.
4. Keep the list short. A project of ordinary size has about a dozen
   groups.

A group holds several people. **Never make one for a single person.** An
organisation can be a group when several people act for it. When a group
is so small that its name points to somebody, use a wider one.

## Add a group

Call `people` with a `title` and a `text`. The title is the plain name.
The text says in one or two sentences which part these people play. Put
everything else we think about them in claims.

Give the entries that concern the group in `add`. A claim, a choice, a
promise and a note can each belong to several groups. `drop` takes an
entry out again, and `remove` takes out the group and leaves the entries.

`choose`, `promise`, `explain` and `note` also take `people`, so a new
entry can name its groups at once.

## Read the page of a group

- **Notes** says how much people in the group told us. A group with claims
  that told us nothing is one we have only read about.
- **Things that someone told us are a number.** They are never listed
  together. The group of such a note is kept with the private words.
- **No group named** at the end of the People page lists the choices and
  promises that still need one.

## Example

This example uses Calendar, an invented app with pages for booking a time.
Some meetings are arranged by somebody who will not be there.

```json
{"tool": "people", "arguments": {
  "title": "Assistants who book for somebody else",
  "text": "They look for a time on behalf of a person whose week they know well.",
  "add": ["choices/guest-suggests"]
}}
```
