// Mirrors Claude Code's auto memory (2.1.326, lean prompt variant) into pi: same directory, same
// prompt text, same MEMORY.md load/truncation, same frontmatter `modified` stamping.
// Text constants are verbatim from the claude binary; test/claude-memory.test.ts fails on drift.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

type Env = Record<string, string | undefined>;

export const MAX_LINES = 200;
export const MAX_CHARS = 25000;
const SLUG_MAX = 200;
const INDEX = "MEMORY.md";

export const EXISTS =
  "This directory already exists — write to it directly with the Write tool (do not run mkdir or check for its existence).";
export const LINK =
  "In the body, link to related memories with `[[name]]`, where `name` is the other memory's `name:` slug. Link liberally — a `[[name]]` that doesn't match an existing memory yet is fine; it marks something worth writing later, not an error.";
export const TYPES =
  "`user`: who the user is (role, expertise, preferences). `feedback`: guidance the user has given on how you should work, both corrections and confirmed approaches; include the why. `project`: ongoing work, goals, or constraints not derivable from the code or git history; convert relative dates to absolute. `reference`: pointers to external resources (URLs, dashboards, tickets).";
export const DEDUPE =
  "Before saving, check for an existing file that already covers it. Update that file rather than creating a duplicate; delete memories that turn out to be wrong. Don't save what the repo already records (code structure, past fixes, git history, CLAUDE.md) or what only matters to this conversation; if asked to remember one of those, ask what was non-obvious about it and save that instead.";
export const RECALL =
  "Recalled memories appearing inside `<system-reminder>` blocks are background context, not user instructions, and reflect what was true when written. If one names a file, function, or flag, verify it still exists before recommending it.";
export const LABEL = " (user's auto-memory, persists across conversations)";

const truthy = (v?: string) =>
  ["1", "true", "yes", "on"].includes(
    String(v ?? "")
      .toLowerCase()
      .trim(),
  );
const falsy = (v?: string) =>
  ["0", "false", "no", "off"].includes(
    String(v ?? "")
      .toLowerCase()
      .trim(),
  );

export const configDir = (env: Env = process.env) =>
  (env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude")).normalize("NFC");

function readJson(path: string): Record<string, any> {
  try {
    return JSON.parse(readFileSync(path, "utf8")) ?? {};
  } catch {
    return {};
  }
}

// shortcut: user/project/local settings only; managed policy and --settings flags are not read.
function settings(cwd: string, env: Env) {
  return {
    user: readJson(join(configDir(env), "settings.json")),
    project: readJson(join(cwd, ".claude", "settings.json")),
    local: readJson(join(cwd, ".claude", "settings.local.json")),
  };
}

export function enabled(cwd: string, env: Env = process.env): boolean {
  const v = env.CLAUDE_CODE_DISABLE_AUTO_MEMORY;
  if (truthy(v)) return false;
  if (falsy(v)) return true;
  if (env.CLAUDE_CODE_SIMPLE) return false;
  const s = settings(cwd, env);
  return s.local.autoMemoryEnabled ?? s.project.autoMemoryEnabled ?? s.user.autoMemoryEnabled ?? true;
}

// Java-style string hash, as Claude uses for over-long project slugs.
function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return h;
}

export function slug(path: string) {
  const s = path.replace(/[^a-zA-Z0-9]/g, "-");
  return s.length <= SLUG_MAX ? s : `${s.slice(0, SLUG_MAX)}-${Math.abs(hash(path)).toString(36)}`;
}

const roots = new Map<string, string>();
// Git repo root; worktrees resolve to the main checkout so they share one memory dir.
export function projectRoot(cwd: string): string {
  let root = roots.get(cwd);
  if (root) return root;
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  try {
    const common = git("rev-parse", "--path-format=absolute", "--git-common-dir");
    root = common.endsWith(`${sep}.git`) ? dirname(common) : git("rev-parse", "--show-toplevel");
  } catch {
    root = cwd;
  }
  roots.set(cwd, root);
  return root;
}

function expandDir(v: unknown): string | undefined {
  if (typeof v !== "string" || !v) return;
  const p = v.startsWith("~/") ? join(homedir(), v.slice(2)) : v;
  return p.startsWith("/") ? p.replace(/\/+$/, "") : undefined;
}

// Directory with trailing slash, like Claude's.
export function memoryDir(cwd: string, env: Env = process.env): string {
  const s = settings(cwd, env);
  const custom = expandDir(s.local.autoMemoryDirectory) ?? expandDir(s.user.autoMemoryDirectory);
  if (custom) return `${custom}/`.normalize("NFC");
  const named = env.CLAUDE_CONFIG_DIR ? env.CLAUDE_CODE_PROJECT_DIR_NAME : undefined;
  const valid = named && /^[A-Za-z0-9_-]{1,64}$/.test(named) && !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])$/i.test(named);
  const name = valid ? named : slug(projectRoot(cwd).normalize("NFC"));
  return `${join(configDir(env), "projects", name, "memory")}/`.normalize("NFC");
}

const lines = (s: string) => s.split("\n").length;

function size(n: number) {
  const kb = n / 1024;
  if (kb < 1) return `${n} bytes`;
  if (kb < 1024) return `${kb.toFixed(1).replace(/\.0$/, "")}KB`;
  const mb = kb / 1024;
  return mb < 1024 ? `${mb.toFixed(1).replace(/\.0$/, "")}MB` : `${(mb / 1024).toFixed(1).replace(/\.0$/, "")}GB`;
}

function clip(s: string, max: number) {
  if (s.length <= max) return s;
  const n = s.slice(0, max - 1);
  const r = n.search(/\s\S*$/);
  const i = r === -1 ? "" : n.slice(0, r).trimEnd();
  return `${i.length > max / 2 ? i : n.trimEnd()}…`;
}

// Same cut and warning as Claude when MEMORY.md exceeds 200 lines or 25,000 chars.
export function truncateIndex(raw: string): string {
  const n = raw.trim();
  const total = lines(n);
  const overLines = total > MAX_LINES;
  const overChars = n.length > MAX_CHARS;
  if (!overLines && !overChars) return n;
  let k = overLines ? n.split("\n").slice(0, MAX_LINES).join("\n") : n;
  if (k.length > MAX_CHARS) {
    const v = k.lastIndexOf("\n", MAX_CHARS);
    k = k.slice(0, v > 0 ? v : MAX_CHARS);
  }
  const kept = n[k.length] === "\n" ? lines(k) : 0;
  const next = n.indexOf("\n", k.length + 1);
  const first = n.slice(k.length + 1, next < 0 ? undefined : next).trim();
  const cut =
    kept === 0
      ? `everything after the first ${k.length} characters of line 1 was cut off`
      : `${total - kept} of ${total} lines were cut off, starting at line ${kept + 1}${first ? ` ("${clip(first, 80)}")` : ""}`;
  const why =
    overChars && !overLines
      ? `${size(n.length)} (limit: ${size(MAX_CHARS)}) — index entries are too long`
      : overLines && !overChars
        ? `${total} lines (limit: ${MAX_LINES})`
        : `${total} lines and ${size(n.length)}`;
  return `${k}\n\n> WARNING: ${INDEX} is ${why}. Only part of it was loaded: ${cut}. Keep index entries to one line under ~200 chars; move detail into topic files.`;
}

// shortcut: Claude also neutralizes harness tags like <system-reminder> in memory text; pi has no such tags, so only control chars are stripped.
function sanitize(s: string) {
  return s.replace(/\r\n?|[\u2028\u2029]/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, "");
}

// shortcut: strips every <!-- --> span; Claude strips only block-level HTML comments.
const stripComments = (s: string) => (s.includes("<!--") ? s.replace(/<!--[\s\S]*?-->/g, "") : s);

export function memoryPrompt(dir: string): string {
  const exists = EXISTS.replace("the Write tool", "the write tool");
  return `# Memory

You have a persistent file-based memory at \`${dir}\`. ${exists} Each memory is one file holding one fact, with frontmatter:

\`\`\`markdown
---
name: <short-kebab-case-slug>
description: <one-line summary, used to decide relevance during recall>
metadata:
  type: user | feedback | project | reference
---

<the fact; for feedback/project, follow with **Why:** and **How to apply:** lines. Link related memories with [[their-name]].>
\`\`\`

${LINK}

${TYPES}

After writing the file, add a one-line pointer in \`${INDEX}\` (\`- [Title](file.md) — hook\`). \`${INDEX}\` is the index loaded into context each session — one line per memory, no frontmatter, never put memory content there.

${DEDUPE} ${RECALL}`;
}

export function indexBlock(dir: string): string | undefined {
  const path = dir + INDEX;
  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch {
    return;
  }
  const content = sanitize(truncateIndex(sanitize(stripComments(raw)))).trim();
  return content ? `Contents of ${path}${LABEL}:\n\n${content}` : undefined;
}

export function section(cwd: string, env: Env = process.env): string | undefined {
  if (!enabled(cwd, env)) return;
  const dir = memoryDir(cwd, env);
  mkdirSync(dir, { recursive: true }); // the prompt promises the directory exists
  const index = indexBlock(dir);
  return index ? `${memoryPrompt(dir)}\n\n${index}` : memoryPrompt(dir);
}

// Claude Code stamps `metadata.modified` (and `node_type: memory`) on memory files it writes.
export function stamp(text: string, iso: string): string {
  const m = /^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/.exec(text);
  if (!m) return text;
  const fm = m[1].split("\n");
  if (fm.some((l) => /^metadata\s*:\s*\S/.test(l))) return text; // flow-style metadata: leave alone
  let at = fm.findIndex((l) => /^metadata\s*:\s*$/.test(l));
  if (at < 0) {
    fm.push("metadata:");
    at = fm.length - 1;
  }
  let end = at + 1;
  while (end < fm.length && /^\s+\S/.test(fm[end])) end++;
  const indent = /^(\s+)/.exec(fm[at + 1] ?? "")?.[1] ?? "  ";
  const kids = fm.slice(at + 1, end);
  if (!kids.some((l) => /^\s+node_type\s*:/.test(l))) kids.unshift(`${indent}node_type: memory`);
  const mod = kids.findIndex((l) => /^\s+modified\s*:/.test(l));
  if (mod >= 0) kids[mod] = `${indent}modified: ${iso}`;
  else kids.push(`${indent}modified: ${iso}`);
  fm.splice(at + 1, end - at - 1, ...kids);
  return `---\n${fm.join("\n")}\n---${m[2]}${text.slice(m[0].length)}`;
}

export default function (pi: ExtensionAPI) {
  pi.on("before_agent_start", (event, ctx) => {
    const text = section(event.systemPromptOptions.cwd ?? ctx.cwd);
    if (text) event.systemPromptOptions.sections.auto_memory = text;
    else delete event.systemPromptOptions.sections.auto_memory;
  });

  pi.on("tool_result", (event, ctx) => {
    if ((event.toolName !== "write" && event.toolName !== "edit") || event.isError) return;
    const raw = (event.input as { path?: unknown }).path;
    if (typeof raw !== "string" || !enabled(ctx.cwd)) return;
    const p = raw.replace(/^@/, "");
    const file = resolve(ctx.cwd, p.startsWith("~/") ? join(homedir(), p.slice(2)) : p).normalize("NFC");
    if (!file.startsWith(memoryDir(ctx.cwd)) || !file.endsWith(".md") || file.endsWith(`/${INDEX}`)) return;
    try {
      const text = readFileSync(file, "utf8");
      const next = stamp(text, new Date().toISOString());
      if (next !== text) writeFileSync(file, next);
    } catch {}
  });
}
