# git

> Every command works as `yadm …` too. `^G?` lists the fzf-git pickers.

- See what changed, short

`git status -sb`

- Stage or unstage hunk by hunk (y yes, n no, s split)

`git add -p`
`git restore --staged -p ^G^F`

- Throw away unstaged changes in a file

`git restore ^G^F`

- Commit with an AI draft (opens nvim)

`git ai "{{intent}}"`

- Fix the last commit: message, or a file you forgot to add first

`git commit --amend`
`git commit --amend --no-edit`

- Look at a commit: line diff, structural diff

`git show ^G^H`

- Structural diff of uncommitted changes, of the log

`git diff`
`git log -p`

- History as a graph, all branches

`git log --oneline --graph --all`

- Commits on dev not on main; changes dev made since branching off main

`git log main..dev`
`git diff main...dev`

- Commits not pushed yet

`git log @{u}..`

- When was this text added or removed

`git log -S '{{text}}' -p`

- A file as it was in an older commit

`git show {{HEAD~3}}:{{path/to/file}}`

- Switch branch

`git switch ^G^B`

- Update main without switching to it (fails if main is checked out)

`git fetch origin main:main`

- Forget remote branches that were deleted

`git fetch --prune`

- Undo the last commit, keep its changes staged

`git reset --soft HEAD~1`

- Throw away every uncommitted change

`git reset --hard`

- Get a lost commit back (pick it from the reflog)

`git reset --hard ^G^L`

- Delete untracked files: preview, then do it

`git clean -nd`
`git clean -fd`

- Create empty branch

`git switch --orphan {{empty_branch}}`
`git commit --allow-empty -m '{{new empty branch}}'`
`git push -u origin {{empty_branch}}`

- Rename a branch

`git branch -m {{old_name}} {{new_name}}`
`git push -u origin {{new_name}}`
`git push origin --delete {{old_name}}`
