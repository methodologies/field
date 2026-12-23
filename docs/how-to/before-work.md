# Check the project before changing what people see or use

Search the project before you change a page, a price, a message, a
default or a form. Each of these asks something of people, and the
project may already hold a claim, a choice or a promise about it.

## Find the claims, choices and promises

1. `ask` for the thing you are about to change, in the words that people
   use for it. Try a second set of words when the first finds little.
2. `read` the claims and the choices that matter. Start with the
   promises at the top of each.
3. Look for a choice we already made about it. Its expectation and its
   result may already give the answer.

The answer to `ask` ends by saying what it searched. An empty answer
means that nobody wrote it down in these words.

## Follow the promises and claims in the work

- Keep every promise that appears. When a promise and the task cannot both
  be kept, do not do the task. Say which promise stands in the way.
- Name the claim your work is based on, by its address, where the work
  is described. Do not copy the claim.
- When the work goes against a claim, say so before you do it. One of
  the two is mistaken.

## Record the change

[Open a choice](choose.md) when people are about to see or use something
different. [Change the claim](explain.md) when you learned something
about the product’s own part in the matter.

## Example

This example uses Calendar, an invented app with pages for booking a time.
Someone asks for a line that tells a guest why an hour is not available.
The search shows what is known about such hours.

```json
{"tool": "ask", "arguments": {"words": "tell a guest why an hour is not available"}}
```

The search finds a promise never to show the reason, and the open choice
that it binds. Reading both settles the task. The line is not written.

```json
{"tool": "read", "arguments": {"addresses": ["promises/no-reasons", "choices/chosen-hours"]}}
```
