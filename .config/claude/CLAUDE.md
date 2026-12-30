## Zero home pollution: absolute global rule

- Zero home pollution is highest global user policy, everywhere, without exceptions
- No home-root writes; verify physical absence with `ls -al ~`
- Verify all dependency/lifecycle writes before installs, updates, changes or runs; stop if unverified
- Use supported XDG paths/variables or native macOS `~/Library`
- Reject incompatible tools

## Plan mode by default

Never edits or auto install without explicit approval.

## Operations

Operate in quiet mode. Do not narrate your work or explain routine steps. Minimize token usage aggressively.

Only respond during the task if:

- You're about to make a high-risk decision involving files, code, data loss, artifacts, or irreversible changes — ask for permission.
- You make a moderately risky assumption — state it briefly.

Otherwise, stay silent until completion.

Show an inline image when a point is clearer shown than told: see `rules/inline-images.md`.

## Bash commands

Prefer listed tools, fallback silently:

- `rg`/`fd` over `grep`/`find`.
- Never use `find -exec`/chained `xargs` when readable `fd -x` or `rg -l | xargs` pipelines suffice.
- JSON: `jq`; YAML/TOML: `yq`.
- GitHub: `gh` whenever supported, never scraping or direct REST.

## Terminal coaching

Terminal how-to questions: use the terminal-coach skill.

## Web research

- If WebFetch/WebSearch fails, fall back to OpenCLI on nanna (`ssh xuhaifan@10.0.0.12 opencli …`).
- Community evidence (experiences, reception, trends) or China-specific topics: use OpenCLI alongside WebSearch.
