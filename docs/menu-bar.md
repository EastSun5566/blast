# Menu bar, schedules, and deeplinks

Blast runs commands; when to run them is the client's choice. A command in
`extension.manifest` may carry `interval` (seconds) for background launches and
`disabledByDefault`. Launch it with `"launchType":"background"`. A `no-view`
command ends by itself; a `menu-bar` command is done once `menuBar.loading` is
false, and `session.close` unloads it.

`menuBar.entries` is the whole menu (`item`, `submenu`, `section`, `separator`)
for a native one, and `{"type":"menuAction","id":…}` clicks an item. Ids belong
to the session. `kind` `empty` while not `loading` means the command returned
`null`: remove its item.

A link `raycast://extensions/<owner>/<name>/<command>` that an extension opens
arrives as `command.launch`, and as `open.url` only if that is refused. The
manifest's `owner` and `name` are the parts of such a link.
