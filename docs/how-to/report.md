# Put a report in the library

The library holds longer reports of our own. Claims and choices can be
based on them. A report stays whole. What we conclude from it goes in a
claim, which cites the page.

## Choose the type of report

`browse` the library to see its types and their columns. Use one that
fits. A new type needs `columns`, each `text`, `number` or `date`. Add a
column when someone will want to compare reports by it.

## Add the report

1. Give it a `title` that states what the report found, and a `type`.
   Field refuses a title that asks a question or begins with a question
   word. This also holds for the titles and headings of its pages.
   [Write in plain statements](write.md) gives the rules.
2. Fill in `properties` where the value is known. Leave the rest out. A
   missing value means that nobody knows, and differs from zero and from
   no.
3. Give its `pages` in reading order, each with a title and its text in
   Markdown. A page that is already a file inside `field/library/` can
   be named by its `path`. A page that belongs under an earlier one
   names it in `parent`.
4. Add `links` to related entries with a reason. A link does not say
   that one entry is based on the other.

Keep the sources that a report used inside the report, with the day each
was read. When it uses something told to us, say so without retelling
it.

## Change or remove a report

Name it in `report` and give only what changes. A page is replaced by
giving its `id` and new text. Pages you leave out stay. Everything that
cites the page comes back to be read again.

`remove` takes out a report that nothing uses or links to.

## Example

This example uses Calendar, an invented app with pages for booking a time.
Its library already holds a report on one week at a practice that uses a
shared booking page. The team compares one more week there and gives the
new report the same type.

```json
{"tool": "report", "arguments": {
  "title": "No hour was booked after it closed at Harbour Practice in one quiet week",
  "type": "Case",
  "properties": {"Practice": "Harbour Practice", "Week of": "2026-10-12"},
  "pages": [{"title": "The booking page and the reception log agreed", "text": "# The booking page and the reception log agreed\n\nNo therapist closed an hour late in the week of 12 October. The booking page and the reception log agreed on each day we compared them, at noon and at six.\n\nWe compared them twice a day. We would have missed a change that began and ended between two comparisons."}],
  "links": [{"to": "library/harbour-week", "why": "It covers the week before, when one hour was booked after it closed."}]
}}
```
