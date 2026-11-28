# fzf

> Daily keys first, then the pipe pattern.

- Find a past command (Ctrl-Y copies it instead of running it)

`Ctrl-R`

- Put file paths into a command (Tab marks several)

`nvim Ctrl-T`
`cp Ctrl-T {{dest/}}`

- cd into a subfolder

`Ctrl-F`

- Fuzzy completion: paths, processes, hosts, variables

`nvim **<Tab>`
`kill **<Tab>`
`ssh **<Tab>`
`export **<Tab>`

- Inside any list: mark, toggle preview, scroll preview, quit

`Tab  Shift-Tab`
`Ctrl-/`
`Ctrl-D  Ctrl-U`
`Esc`

- Search syntax: exact, starts with, ends with, exclude, or

`'{{word}}`
`^{{start}}`
`{{end}}$`
`!{{word}}`
`{{a}} | {{b}}`

- Pipe pattern: browse any output (files and folders preview automatically)

`{{cmd}} | fzf`
`fd {{pattern}} | fzf`

- Pipe pattern: act on what you pick

`{{cmd}} | fzf -m | xargs {{action}}`
`brew list | fzf -m | xargs brew uninstall`

- Long one-liners: type once, recall with Ctrl-R

`git branch | fzf --preview 'git log --oneline --color=always {-1}' --bind 'enter:become(git switch {-1})'`
