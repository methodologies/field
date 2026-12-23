# Back up, move and repair a project

A project is a folder of plain files in the product and one private
folder on a machine. Each of the two is kept in its own way.

## Keep the project folder in Git

Commit `field/` with the product. A choice keeps its own first words,
and Git keeps earlier wordings of everything else.

What someone told us is never in that folder. A numbered file stands in
for it.

Run `field check` before committing. It lists the faults in the files,
the [titles and sentences that ask](write.md), and the entries that
repeat six words in a row of something private.

Commit `field/.gitattributes` with the rest. It keeps Git from changing
the ends of lines. Field would read such a change as a change of the
text.

## Keep the private words on one machine

The words people told us are kept on one machine, in the folder that
[Files](../../spec/files.md#the-private-store) names for your system.
Field makes no copies of them.

- **A backup of the machine** keeps the words after someone takes them
  back. Leave the folder out of it, or tell people how long your backups
  last.
- **A new machine** needs the folder copied by hand, over a connection
  you trust. Then delete it from the old one.
- **A machine without the words** can still open the project. Each note
  says that its words are kept elsewhere.
- **A lost machine** means that the words are lost. The claims, the
  choices and the promises remain.

One machine at a time keeps what people told us for one project. Notes
are numbered in the order they arrive, and two machines would give the
same number to two different notes.

## Correct files by hand

The files open in any editor, and a claim or a library page can be
corrected there. Run `field check` afterwards.

The first words of a choice that was made carry a mark. The mark shows
whether they were changed, and the check reports a change. Put the first
words back and [look at the choice again](look-again.md).

A passage that retells what someone took back is never put back. [Take
it out](take-back.md#remove-the-words) through the agent. Field then
gives the choice a new mark.

## Repair a project after an interruption

Field deals with the private words first and with the project’s own
files second, both when it keeps something and when it takes something
back. If the machine stops in between, `field check` lists what is left
to mend.
