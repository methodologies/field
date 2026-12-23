# Field

Field maintains a view of the world your product works in, and links your
product decisions to it. When part of that view changes, Field flags every
decision based on it.

The view covers the people the product affects, the tools and habits they
already have, the organisations and rules around them, and the changes the
product itself brings.

## The information it keeps

| Entry | Content | From the calendar example |
| --- | --- | --- |
| **Note** | One message, review, article, interview answer or count, word for word | “A client booked five o’clock. That’s when I pick up my daughter.” |
| **Claim** | One statement about that world, and the notes behind it | An empty slot in a calendar is not always free time |
| **Choice** | One product decision, with its options, its claims, the expected result and the real one | Offer only the hours that a host has chosen |
| **Promise** | One commitment to people outside the team | Never tell a guest why a time is not available |

An entry names the entries it is based on. A rewritten claim or a withdrawn
note brings back everything based on it. Longer reports, groups of people
and channels such as support have entries of their own.

## Workflows

| Workflow | Course |
| --- | --- |
| [Take in what arrives](docs/how-to/note.md) | An agent reads support, reviews, usage counts or articles. It keeps what shows something new, beside the claims and choices this may affect. |
| [Revise the view](docs/how-to/explain.md) | The agent rewrites a claim that no longer holds. Each choice based on it comes back, and is kept or replaced. |
| [Check before a change](docs/how-to/before-work.md) | Before it changes a page, a price or a message, the agent searches for the claims, choices and promises that apply. |
| [Decide](docs/how-to/choose.md) | An agent or a person picks an option. The expected result is written first and cannot be edited afterwards without a trace. |
| [Compare the result](docs/how-to/look-again.md) | On the day set for it, the real result goes below the expected one. |
| [Act outside the project](docs/how-to/channel.md) | The agent answers a message or changes the product with a tool that you allowed for that channel, within your limits. |
| [Keep a promise](docs/how-to/promise.md) | The promise shows on everything it covers until you keep it or the people release you. |
| [Give words back](docs/how-to/take-back.md) | When a person asks, their words are deleted, and the answer names every place that still repeats them. |

## External sources

Each system that runs your product stays the source of its own facts. Field
keeps the part that a decision needs and the address of the original.

| System | Its facts | In Field |
| --- | --- | --- |
| Support tool, CRM | Conversations, names and cases | The words that matter, without the name |
| Analytics, database | The current numbers | A count for one period, and how it was counted |
| Repository, tests | The behaviour of the product | A claim can cite a file, and comes back when the file changes |
| Issue tracker | Work, owners and status | The decision behind the work |
| Your API, feature flags | The live product | The tools an agent may use, the limits, and a count of each use |

Field connects to none of them. Agents read them with the access you give,
and act through tools of yours, which hold the keys and the hard limits.

## Get started

Field needs Node.js 24 or later.

```sh
npm install --global @methodologies/field
field init --title "Your product"
field connect
field open
```

Run them in your product’s own folder. `field init` adds a `field/` folder
there, and `field connect` prints the lines that connect your agent to its
MCP server. Then tell the agent what your product takes for granted.

```text
Read the Field guide, then rewrite the first claim. We take it for granted
that customers trust the totals we show them. Write down what would show
that we are wrong.
```

## Documentation

- [Look around a finished project](docs/tutorials/looking-around.md) or
  [build a first one](docs/tutorials/first-day.md)
- [Add Field to an existing product](docs/how-to/adopt.md)
- [The method](base/README.md) and the [specification](spec/SPEC.md)
- [All guides](docs/README.md) · [Changelog](CHANGELOG.md) ·
  [Security](SECURITY.md) · [Licence](LICENSE)
