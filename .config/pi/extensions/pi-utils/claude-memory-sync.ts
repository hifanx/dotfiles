// Extracts the Claude Code auto-memory prompt pieces that claude-memory.ts mirrors, so drift after a
// Claude Code update fails test/claude-memory.test.ts. Usage: node claude-memory-sync.ts [--write]
import { execFileSync } from "node:child_process";
import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const SNAPSHOT = join(import.meta.dirname, "test", "claude-memory.snapshot.json");

export function claudeBinary(): string | undefined {
  try {
    return realpathSync(execFileSync("sh", ["-c", "command -v claude"], { encoding: "utf8" }).trim());
  } catch {
    return undefined;
  }
}

// Scans a template literal starting at its opening backtick; `${...}` holes become `${}` so
// minified identifiers do not count as drift.
function template(src: string, start: number): { text: string; end: number } {
  let i = start + 1;
  let text = "`";
  while (i < src.length) {
    const c = src[i];
    if (c === "\\") {
      text += src.slice(i, i + 2);
      i += 2;
    } else if (c === "`") {
      return { text: text + "`", end: i + 1 };
    } else if (c === "$" && src[i + 1] === "{") {
      i = skipExpr(src, i + 2);
      text += "${}";
    } else {
      text += c;
      i++;
    }
  }
  throw new Error("unterminated template");
}

function skipExpr(src: string, i: number): number {
  let depth = 1;
  while (i < src.length) {
    const c = src[i];
    if (c === "`") i = template(src, i).end;
    else if (c === '"' || c === "'") {
      i++;
      while (src[i] !== c) i += src[i] === "\\" ? 2 : 1;
      i++;
    } else {
      if (c === "{") depth++;
      else if (c === "}" && --depth === 0) return i + 1;
      i++;
    }
  }
  throw new Error("unterminated expression");
}

export function extract(bin: string) {
  // The binary also holds bytecode string pools; keep only NUL-free JS source modules.
  const src = readFileSync(bin)
    .toString("latin1")
    .split("\0")
    .filter((s) => s.length > 1000 && s.includes("// Version: "))
    .map((s) => Buffer.from(s, "latin1").toString("utf8"))
    .join("\n");
  const at = (anchor: string) => {
    const i = src.indexOf(anchor);
    if (i < 0) throw new Error(`claude-memory-sync: anchor not found: ${anchor}`);
    return i;
  };
  const lit = (anchor: string) => {
    const i = at(anchor);
    return src.slice(src.lastIndexOf('"', i) + 1, src.indexOf('"', i));
  };
  const tpl = (anchor: string, count = 1) => {
    const out: string[] = [];
    let i = src.lastIndexOf("`", at(anchor));
    for (let n = 0; n < count; n++) {
      const t = template(src, i);
      out.push(t.text);
      i = src.indexOf("`", t.end);
    }
    return out.join(" | ");
  };
  const find = (re: RegExp) => {
    const m = re.exec(src);
    if (!m) throw new Error(`claude-memory-sync: pattern not found: ${re.source}`);
    return m;
  };
  const limits = find(/="MEMORY\.md",[\w$]+=(\d+),[\w$]+=(\d+),/);
  const slug = find(
    /var [\w$]+=(\d+);function [\w$]+\(e\)\{return Math\.abs\(([\w$]+)\(e\)\)\.toString\((\d+)\)\}function [\w$]+\(e\)\{return e\.replace\(\/\[\^a-zA-Z0-9\]\/g,"-"\)\}/,
  );
  const hashName = slug[2].replace(/\$/g, "\\$");
  const javaHash = new RegExp(
    `function ${hashName}\\((\\w)\\)\\{let (\\w)=0;for\\(let (\\w)=0;\\3<\\1\\.length;\\3\\+\\+\\)\\2=\\(\\2<<5\\)-\\2\\+\\1\\.charCodeAt\\(\\3\\)\\|0;return \\2\\}`,
  ).test(src);
  return {
    version: /\/\/ Version: (\S+)/.exec(src)?.[1],
    literals: {
      exists: lit("This directory already exists \\u2014 write to it directly"),
      link: lit("In the body, link to related memories with"),
      types: lit("`user`: who the user is (role, expertise, preferences)."),
      dedupe: lit("Before saving, check for an existing file that already covers it."),
      recall: lit("Recalled memories appearing inside `<system-reminder>` blocks"),
      label: lit(" (user's auto-memory, persists across conversations)"),
    },
    templates: {
      prompt: tpl("Each memory is one file holding one fact, with frontmatter:"),
      pointer: tpl("After writing the file, add a one-line pointer in"),
      warning: tpl("Only part of it was loaded:"),
      cut: tpl("lines were cut off, starting at line"),
      first: tpl("characters of line 1 was cut off"),
      size: tpl("index entries are too long", 3),
      contents: tpl("`Contents of ${o.path}${"),
    },
    limits: { lines: Number(limits[1]), chars: Number(limits[2]) },
    slug: { max: Number(slug[1]), radix: Number(slug[3]), javaHash },
  };
}

if (import.meta.main) {
  const bin = claudeBinary();
  if (!bin) throw new Error("claude not found on PATH");
  const now = extract(bin);
  if (process.argv.includes("--write")) writeFileSync(SNAPSHOT, JSON.stringify(now, null, 2) + "\n");
  else console.log(JSON.stringify(now, null, 2));
}
