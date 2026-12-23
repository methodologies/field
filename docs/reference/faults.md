# Faults and refusals

Field gives a message and a code for everything a check finds in the
files of a project, and for every act that it refuses. This page lists
the codes. A code is the same in every version.

A message names a place, says what is wrong and, where it can, gives the
remedy. A check prints the code in square brackets after the message. A
refused command gives its code with `--json`.

## Results of a check

A **fault** breaks the form that the tools rely on. Most entries with a
fault stay readable, and the rest of the project goes on working.
Something **worth knowing** breaks nothing.

| Code | Kind | Meaning | Remedy |
| --- | --- | --- | --- |
| `atlas` | Fault | The claims cannot be read as an Atlas | Mend the file it names. `field atlas validate` gives the detail. |
| `bad-name` | Fault | A file has a name that cannot be an address | Rename it with lower-case letters, digits and hyphens |
| `broken-link` | Fault. Worth knowing in a choice that was made. | A link in the text leads to a file that is not there | Correct the link or remove it. The first words of a choice that was made stay as they are. |
| `closed` | Fault | An entry is based on a note about which nothing has been promised | Record the promise and put the note under it, or take the note out of `stands` |
| `first-words-changed` | Fault | The first words of a choice differ from the ones we chose with | Put back the words that Git holds from the day of the decision, then look at the choice again. A passage that retells something a person took back is never put back. Take it out with `take_back` and `strike`. |
| `long-title` | Fault | A title has more than 200 characters | Shorten it |
| `looks-differ` | Fault | The later looks named at the top of a choice and in its text do not match | Give each look its record and its heading |
| `loop` | Fault | An entry names itself, or leads back to itself through `serves` or `follows` | Remove one of the links |
| `missing-member` | Fault | Something required is missing | Add it. [Files](../../spec/files.md) lists the members of each entry. |
| `no-such-channel` | Fault | An entry names a channel that nobody has written and Field does not know | Correct the name, or write the page with `channel` |
| `no-such-option` | Fault | `took` names an option the choice does not give | Use the title of the option as written |
| `no-such-entry` | Fault | An entry names another that is not in the project | Correct the address or remove it |
| `no-such-file` | Fault | A report names a page whose file is not there | Put the file back or correct its path |
| `one-option` | Fault | A choice gives a single option | Add another thing we could do, or leave out the options |
| `out-of-order` | Fault | Two dates contradict each other | Correct the one that is wrong |
| `private-in-project` | Fault | The words of something told to us are inside the project | Move them out through the agent. Git may already hold them. |
| `repeated` | Fault | Something that may appear once appears twice | Remove one |
| `second-title` | Fault | The text holds a second first-level heading | Make it a second-level heading |
| `too-early` | Fault | A choice carries something that comes after the decision, and no decision | Remove it, or record the decision |
| `unknown-member` | Fault | A member has a name that this version does not know | Correct its spelling or remove it |
| `unreadable` | Fault | A file cannot be read | Mend the part it names |
| `wrong-value` | Fault | A value has the wrong form | Write it in the form the message gives |
| `no-leaving` | Worth knowing | None of the options leaves things as they are | Add that option while the choice is open |
| `no-place` | Worth knowing | The private store holds words that have no numbered place in the project | Put the numbered place back from Git, or delete the private file |
| `no-entry` | Worth knowing | `days.json` holds the days of an entry that is gone | Take the line out |
| `no-page` | Worth knowing | Something went out through a channel that has no page in this project | Write the page, or close the tool that sent it |
| `not-a-statement` | Worth knowing | A title, a heading or a sentence of ours asks a question, or a title or a heading begins with a question word | State the fact, with its subject first. [Write in plain statements](../how-to/write.md) gives the rules. |
| `open-store` | Worth knowing | Other accounts on this machine can open the private store | Run the command that the message gives |
| `promise-over` | Worth knowing | The page of a channel names a promise that was kept or released | Ask the person who approves the page for another promise, or for a text without one |
| `repeats-private-words` | Worth knowing | An entry repeats six or more words in a row that somebody told us | State our conclusion in other words |
| `unlisted` | Worth knowing | A page in the library belongs to no report | Add it to a report or remove it |
| `unstamped` | Worth knowing | A claim cites a source without saying which wording it read | Read the claim against it again |
| `whole-file` | Worth knowing | A claim cites the whole file of an entry | Cite the entry’s title as a section |
| `words-elsewhere` | Worth knowing | The words of a note are not on this machine | Read them on the machine that holds them |

A check does not report `not-a-statement` for a choice that was made,
for a promise that has ended or for our title of something a person told
us.

## Acts that Field refuses

A refusal changes nothing.

| Code | Meaning | Remedy |
| --- | --- | --- |
| `already-chosen` | The choice has been made | Look at it again, or open a new one that replaces it |
| `atlas` | The change would leave the claims unreadable | Correct the part the message names |
| `bad-name` | The name cannot be an address | Use lower-case letters, digits and hyphens |
| `busy` | Something else is writing to the project | Try again in a moment |
| `changed` | A file changed after it was read | Read it again, then write |
| `closed` | Nothing has been promised about a note yet | Put the note under the promise that covers it, or record one |
| `exists` | The folder already holds a project | Open that one |
| `first-words-changed` | The first words of this choice were changed before | Put back the words that Git holds, then take the passage out |
| `loop` | A claim would go under itself, or two entries would be based on each other | Choose another place for the claim, or name the things the other entry is based on |
| `missing` | Something needed was not given | Give it. The message says what it is for. |
| `moved` | Something an open choice is based on has changed | Read it, then renew the choice with `reread` |
| `no-channel` | An agent made or changed a promise and named a channel that has no page here, or none | Name channels that have a page, or give the words of the person who made it |
| `no-expectation` | Nobody has written the expectation | Whoever decides writes it, before the decision. Only a person can decide without one. |
| `no-offer` | The entry named in `from` does not say that it may affect the one named in `to` | Record that first, or name in `to` an entry that it may affect |
| `no-project` | There is no project in this folder or above it | Name the folder with `--in`, or start a project |
| `linked` | The project holds a symbolic link | Look at where it leads. Put the file itself in its place, or remove the link |
| `no-store` | The project has no private store | Add `private` with a name of its own to `field.json` |
| `no-such-option` | The choice gives no option by that name | Use one of the options the message lists |
| `no-such-entry` | There is no such address | Search for it by its words |
| `no-such-example`, `no-such-channel`, `no-such-tool`, `no-such-topic`, `no-such-view` | There is nothing by that name | Use one of the names the message lists. [Tools](../../spec/tools.md) lists the names of the tools. |
| `no-such-file` | A source could not be read | Name an entry, or a file inside the product’s folder |
| `no-such-passage` | The entry does not hold these words | Copy the passage as `read` shows it |
| `not-a-statement` | A title or a heading asks a question or begins with a question word, or a text asks a question | State the fact, with its subject first, or state that it is not known. Put a person’s own question in quotation marks. |
| `not-theirs` | Only something told to us can be corrected | Keep the present words of a page as a new note |
| `repeats-private-words` | The page of a channel, or the name of an act, repeats words that somebody told us | Say it in other words |
| `repeated` | It has already been said or done, the same message was kept before, or the same thing is named twice | Leave it as it is, or name the thing once |
| `taken` | The note or the message was taken back | Base the entry on something else, and leave the message where it is |
| `too-early` | Something has to happen first | Record the decision, or record that the choice came into use |
| `unknown-member` | The tool or the report does not take this name | Use one of the names the message lists |
| `unreadable` | A file that this act would write again, or has to look in first, cannot be read | Run `field check` and mend the file it names |
| `usage` | The command was not understood | Run `field help` followed by its name |
| `words-elsewhere` | The words of a note are not on this machine | Correct them on the machine that holds them |
| `wrong-kind` | The entry is of another kind than this needs | Name one of the kinds the message lists |
| `wrong-value` | A value has the wrong form or contradicts another | Write it as the message says |

The question words are What, How, Why, Who, Whom, Whose, Which and
Whether. A question is allowed inside quotation marks, in italics, in a
quoted block, in code and in the title of a linked page.

Field does not look for questions in the words of a note or in an
expectation. When the text of a report page asks a question, Field keeps
the page and names the question in its answer.
