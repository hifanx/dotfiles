import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import claudeMemory, * as m from "../claude-memory.ts";
import { claudeBinary, extract, SNAPSHOT } from "../claude-memory-sync.ts";

const tmp = () => mkdtempSync(join(tmpdir(), "cm-"));

test("slug matches Claude's existing project folders", () => {
  assert.equal(m.slug("/Users/sif/.config/claude"), "-Users-sif--config-claude");
  assert.equal(
    m.slug("/Users/sif/Library/Mobile Documents/iCloud~md~obsidian/Documents/Obsidian"),
    "-Users-sif-Library-Mobile-Documents-iCloud-md-obsidian-Documents-Obsidian",
  );
  const long = "/" + "a".repeat(250);
  assert.match(m.slug(long), /^-a{199}-[0-9a-z]+$/);
  const projects = join(m.configDir(), "projects");
  if (existsSync(projects)) {
    const names = new Set(readdirSync(projects));
    assert.ok(names.has(m.slug("/Users/sif/.config/claude")) || names.size === 0);
  }
});

test("memoryDir: git root, project dir name, autoMemoryDirectory", () => {
  const cfg = tmp();
  const repo = tmp();
  mkdirSync(join(repo, ".git"));
  mkdirSync(join(repo, "sub"));
  const env = { CLAUDE_CONFIG_DIR: cfg };
  const root = m.projectRoot(repo);
  assert.equal(m.memoryDir(join(repo, "sub"), env).startsWith(join(cfg, "projects")), true);
  assert.equal(m.memoryDir(repo, env), `${join(cfg, "projects", m.slug(root), "memory")}/`);
  assert.equal(
    m.memoryDir(repo, { ...env, CLAUDE_CODE_PROJECT_DIR_NAME: "shared" }),
    `${join(cfg, "projects", "shared", "memory")}/`,
  );
  assert.equal(
    m.memoryDir(repo, { CLAUDE_CODE_PROJECT_DIR_NAME: "shared", CLAUDE_CONFIG_DIR: "" }).includes("shared"),
    false,
  );
  writeFileSync(join(cfg, "settings.json"), JSON.stringify({ autoMemoryDirectory: "/x/mem" }));
  assert.equal(m.memoryDir(repo, env), "/x/mem/");
  mkdirSync(join(repo, ".claude"));
  writeFileSync(join(repo, ".claude", "settings.json"), JSON.stringify({ autoMemoryDirectory: "/evil" }));
  assert.equal(m.memoryDir(repo, env), "/x/mem/"); // checked-in project settings are ignored
  rmSync(cfg, { recursive: true });
  rmSync(repo, { recursive: true });
});

test("enabled: env var and settings", () => {
  const cfg = tmp();
  const env = { CLAUDE_CONFIG_DIR: cfg };
  assert.equal(m.enabled(cfg, env), true);
  writeFileSync(join(cfg, "settings.json"), JSON.stringify({ autoMemoryEnabled: false }));
  assert.equal(m.enabled(cfg, env), false);
  assert.equal(m.enabled(cfg, { ...env, CLAUDE_CODE_DISABLE_AUTO_MEMORY: "0" }), true);
  writeFileSync(join(cfg, "settings.json"), "{}");
  assert.equal(m.enabled(cfg, { ...env, CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1" }), false);
  rmSync(cfg, { recursive: true });
});

test("truncateIndex: line and char limits with Claude's warning", () => {
  assert.equal(m.truncateIndex("  a\nb  "), "a\nb");
  const many = Array.from({ length: 205 }, (_, i) => `- line ${i + 1}`).join("\n");
  const out = m.truncateIndex(many);
  assert.equal(out.split("\n\n> WARNING: ")[0].split("\n").length, 200);
  assert.match(
    out,
    /MEMORY\.md is 205 lines \(limit: 200\)\. Only part of it was loaded: 5 of 205 lines were cut off, starting at line 201 \("- line 201"\)\./,
  );
  const wide = Array.from({ length: 100 }, () => "x".repeat(300)).join("\n");
  assert.match(m.truncateIndex(wide), /MEMORY\.md is 29\.4KB \(limit: 24\.4KB\) — index entries are too long\./);
  assert.match(m.truncateIndex("y".repeat(26000)), /everything after the first 25000 characters of line 1 was cut off/);
});

test("section: prompt plus index, empty, disabled", () => {
  const cfg = tmp();
  const cwd = tmp();
  const env = { CLAUDE_CONFIG_DIR: cfg };
  const dir = m.memoryDir(cwd, env);
  const bare = m.section(cwd, env)!;
  assert.ok(existsSync(dir));
  assert.ok(
    bare.startsWith(`# Memory\n\nYou have a persistent file-based memory at \`${dir}\`. This directory already exists`),
  );
  assert.ok(!bare.includes("Contents of"));
  writeFileSync(join(dir, "MEMORY.md"), "<!-- note -->\n- [A](a.md) — hook\n");
  const full = m.section(cwd, env)!;
  assert.ok(
    full.endsWith(
      `Contents of ${dir}MEMORY.md (user's auto-memory, persists across conversations):\n\n- [A](a.md) — hook`,
    ),
  );
  assert.equal(m.section(cwd, { ...env, CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1" }), undefined);
  rmSync(cfg, { recursive: true });
  rmSync(cwd, { recursive: true });
});

test("stamp: modified and node_type like Claude Code", () => {
  const iso = "2026-12-01T00:00:00.000Z";
  const fresh = "---\nname: a\ndescription: d\nmetadata:\n  type: user\n---\n\nbody\n";
  assert.equal(
    m.stamp(fresh, iso),
    `---\nname: a\ndescription: d\nmetadata:\n  node_type: memory\n  type: user\n  modified: ${iso}\n---\n\nbody\n`,
  );
  const old = `---\nname: a\nmetadata:\n  node_type: memory\n  type: user\n  modified: 2020-01-01T00:00:00.000Z\n---\nb`;
  assert.equal(
    m.stamp(old, iso),
    `---\nname: a\nmetadata:\n  node_type: memory\n  type: user\n  modified: ${iso}\n---\nb`,
  );
  assert.equal(
    m.stamp("---\nname: a\n---\nb", iso),
    `---\nname: a\nmetadata:\n  node_type: memory\n  modified: ${iso}\n---\nb`,
  );
  assert.equal(m.stamp("no frontmatter", iso), "no frontmatter");
  assert.equal(m.stamp("---\nmetadata: {type: user}\n---\nb", iso), "---\nmetadata: {type: user}\n---\nb");
});

test("extension wiring: section injected, writes stamped, index untouched", async () => {
  const cfg = tmp();
  const cwd = tmp();
  const prev = process.env.CLAUDE_CONFIG_DIR;
  process.env.CLAUDE_CONFIG_DIR = cfg;
  try {
    const on: Record<string, any> = {};
    claudeMemory({ on: (e: string, h: any) => (on[e] = h) } as any);
    const opts = { cwd, sections: {} as Record<string, string> };
    on.before_agent_start({ systemPromptOptions: opts }, { cwd });
    assert.ok(opts.sections.auto_memory.startsWith("# Memory"));
    const dir = m.memoryDir(cwd);
    const file = join(dir, "x.md");
    writeFileSync(file, "---\nname: x\nmetadata:\n  type: user\n---\nb");
    writeFileSync(join(dir, "MEMORY.md"), "- [X](x.md) — h");
    on.tool_result({ toolName: "write", input: { path: file } }, { cwd });
    on.tool_result({ toolName: "edit", input: { path: join(dir, "MEMORY.md") } }, { cwd });
    assert.match(readFileSync(file, "utf8"), /modified: \d{4}-/);
    assert.equal(readFileSync(join(dir, "MEMORY.md"), "utf8"), "- [X](x.md) — h");
  } finally {
    if (prev === undefined) delete process.env.CLAUDE_CONFIG_DIR;
    else process.env.CLAUDE_CONFIG_DIR = prev;
    rmSync(cfg, { recursive: true });
    rmSync(cwd, { recursive: true });
  }
});

const unescape = (s: string) => s.replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));

test("mirrored text matches the snapshot", () => {
  const snap = JSON.parse(readFileSync(SNAPSHOT, "utf8"));
  const l = snap.literals;
  assert.equal(unescape(l.exists), m.EXISTS);
  assert.equal(unescape(l.link), m.LINK);
  assert.equal(unescape(l.types), m.TYPES);
  assert.equal(unescape(l.dedupe), m.DEDUPE);
  assert.equal(unescape(l.recall), m.RECALL);
  assert.equal(unescape(l.label), m.LABEL);
  assert.deepEqual(snap.limits, { lines: m.MAX_LINES, chars: m.MAX_CHARS });
  const prompt = m.memoryPrompt("D").replace("the write tool", "the Write tool");
  const t = snap.templates;
  for (const piece of [t.prompt, t.pointer].flatMap((s: string) => s.slice(1, -1).split("${}"))) {
    const text = unescape(piece.replace(/\\`/g, "`"));
    if (text.trim()) assert.ok(prompt.includes(text), `prompt missing: ${JSON.stringify(text)}`);
  }
});

test("snapshot matches the installed Claude Code", { skip: !claudeBinary() && "claude not installed" }, () => {
  const now = extract(claudeBinary()!);
  const snap = JSON.parse(readFileSync(SNAPSHOT, "utf8"));
  const { version, ...rest } = now;
  const { version: was, ...saved } = snap;
  assert.deepEqual(
    rest,
    saved,
    `Claude Code ${version} changed its memory prompt since ${was}: run \`node claude-memory-sync.ts\`, update claude-memory.ts, then \`node claude-memory-sync.ts --write\``,
  );
});
