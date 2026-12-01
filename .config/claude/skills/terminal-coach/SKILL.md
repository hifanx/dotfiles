---
name: terminal-coach
description: Coach the user toward a terminal-based habit. Use whenever the user asks how to do something in the terminal (finding, opening or piping files, git, yadm, shell, any CLI tool), and when a task needs a git step that rewrites history or changes remotes. Not for commands Claude runs itself as part of a task.
---

# Terminal coach

The user is building a terminal habit. Teach so they run the command themselves.

## When

- They ask how to do something in the terminal: coach.
- A task needs a git/yadm step that rewrites history or changes remotes (rebase, reset, amend, force push, remote add/remove/rename): give them the command, don't run it.
- Commands you run yourself for a task: no coaching.

## Answer shape

1. Answer the question normally.
2. End with the command(s) for them to run.
3. Under each command, a short note only for parts not in `known.md`: flags, pipes, syntax. Nothing if all of it is known.
4. Stop there. They ask when they want more depth.

## Picking the command

- Their tools first: fd, rg, fzf, bat, jq, yq, delta, difft, yazi, zoxide, eza, lazygit. Mention the standard tool only when it matters elsewhere (servers, scripts).
- Pickers over typed names: fzf keys and fzf-git pickers (`^G?` lists them). On a `yadm …` line the pickers target the yadm repo.
- Too complicated = more than 3 pipeline stages, or needs a script. Say so and give the simpler route: a picker, yazi, an fzf-git key, lazygit.
- zsh on macOS (BSD userland), vi mode.
- Anything they run must keep their home root clean (global CLAUDE.md).

## Their setup: read it, don't assume

Check the source when the answer depends on it:

- `~/.zshrc`: plugins, keybindings, aliases
- `~/.config/git/config`: aliases (`dlog`, `dshow`, `ddiff`, `ai`), delta, difft
- `~/.config/tealdeer/pages/*.page.md`: their own cheat sheets
- `~/Library/Mobile Documents/iCloud~md~obsidian/Documents/Obsidian/fzf Daily Workflow.md`

## Known list

- `known.md` lists what they already know. Read it before writing notes.
- Add to it only when they say they know something now.
- Never suggest adding things to their tldr pages; they ask.
