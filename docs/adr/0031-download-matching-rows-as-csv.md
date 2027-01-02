# 31. The download holds every matching row, as raw values in CSV

Status: accepted
Date recorded: 2027-01-02

## Context

A user who has searched, filtered and sorted the table can only take the result away one page at a time.

## Decision

A button beside the menus saves a CSV file. It holds every row that matches the search and the filters, past the page on screen, in the order on screen. Hidden columns are left out, and the first line is the column labels.

Each field is the column's own value and not its cell, so a population is `37732000` and not `37,732,000`. Spreadsheets can then add and sort the numbers, and the file is the same in every language apart from its labels. A column can replace its value with `exportValue`.

Text that starts with `=`, `+`, `-`, `@`, a tab or a line break gets a leading `'`, because a spreadsheet can run such a cell as a formula. Spaces before one of those characters do not change that. Numbers are left alone. The file starts with a byte order mark, without which Excel garbles accented names.

A package consumer opts in with `exportFileName` and an `exportRows` label. With `server` set there is no button, because the table holds one page.

## Consequences

Where the regional settings use a decimal comma, as in France and Spain, Excel expects semicolons between fields. Opening the file directly there can put each row in one column. The guide gives the import step.

Opened that way, Excel also splits text at any semicolon in it, so a formula after a semicolon or a line break inside text gets a `'` too.

The leading `'` is part of the file, so a program that reads it back gets the character too.

The button is disabled while a request or a sort across frames is running, because the rows on screen are then still those of the last search or filter.

`Column.exportValue` is optional, so columns built by hand still compile. Without it they are left out of the file.

## Refused

The current page only. A user opening the file could not tell that the rest is missing.

Cells as they appear. Grouped numbers and durations become text in a spreadsheet, and a cell can be any React node.

Semicolons for some languages. A page cannot read the computer's regional settings, and most other tools expect commas.

An `.xlsx` file, which needs a dependency or a zip writer.
