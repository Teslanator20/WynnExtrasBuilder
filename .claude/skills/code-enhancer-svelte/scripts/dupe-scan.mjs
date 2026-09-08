#!/usr/bin/env node
/**
 * dupe-scan — deterministic scan of a Svelte/SvelteKit codebase for duplication,
 * extraction candidates, and complexity hotspots.
 *
 *   node dupe-scan.mjs [project-root] [options]
 *
 *   --json            machine-readable output
 *   --min-lines N     minimum clone length in normalized lines (default 5)
 *   --min-copies N    minimum occurrences to report a clone (default 2)
 *   --top N           max clusters shown per section (default 12)
 *
 * No dependencies. Exit code 1 if any high-severity finding.
 *
 * This finds CANDIDATES, not verdicts. Token-level similarity cannot tell a real
 * duplicate from two things that merely rhyme, and it cannot tell whether two
 * similar components belong to domains that are about to diverge. Read every
 * cluster in context before merging anything.
 */

import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative, extname, basename, sep } from 'node:path';
import { createHash } from 'node:crypto';

// ---------------------------------------------------------------- args

const argv = process.argv.slice(2);
const root = argv[0] && !argv[0].startsWith('--') ? argv[0] : '.';
const asJson = argv.includes('--json');
const numArg = (flag, dflt) => {
  const i = argv.indexOf(flag);
  if (i === -1) return dflt;
  const n = Number(argv[i + 1]);
  return Number.isFinite(n) && n > 0 ? n : dflt;
};
const MIN_LINES = numArg('--min-lines', 5);
const MIN_COPIES = numArg('--min-copies', 2);
const TOP = numArg('--top', 12);

const SRC = existsSync(join(root, 'src')) ? join(root, 'src') : root;
const SKIP_DIRS = new Set([
  'node_modules', '.svelte-kit', 'build', 'dist', '.git', '.vercel',
  'static', 'coverage', '.turbo', '.output', 'vendor'
]);
const CODE_EXTS = new Set(['.svelte', '.ts', '.js', '.mjs']);
const STYLE_EXTS = new Set(['.css', '.postcss', '.scss']);
const ALL_EXTS = new Set([...CODE_EXTS, ...STYLE_EXTS]);

// Files that are generated, config, or otherwise not ours to dedupe.
const SKIP_FILE = (rel) =>
  /(^|[\\/])\$types(\.d)?\.ts$/.test(rel) ||
  /\.d\.ts$/.test(rel) ||
  /(^|[\\/])(vite|svelte|tailwind|postcss|playwright|vitest|eslint)\.config\./.test(rel) ||
  /\.(test|spec)\.[tj]s$/.test(rel);

// ---------------------------------------------------------------- fs

function walk(dir, out = []) {
  let entries;
  try { entries = readdirSync(dir); } catch { return out; }
  for (const name of entries) {
    if (name.startsWith('.') && name !== '.svelte-kit') continue;
    const full = join(dir, name);
    let st;
    try { st = statSync(full); } catch { continue; }
    if (st.isDirectory()) {
      if (!SKIP_DIRS.has(name)) walk(full, out);
    } else if (ALL_EXTS.has(extname(name))) {
      out.push(full);
    }
  }
  return out;
}

const allFiles = walk(SRC);
if (allFiles.length === 0) {
  console.error(`No source files found under ${SRC}. Pass the project root as the first argument.`);
  process.exit(2);
}
const files = allFiles.filter((f) => !SKIP_FILE(relative(root, f)));

const docs = [];
for (const file of files) {
  let text;
  try { text = readFileSync(file, 'utf8'); } catch { continue; }
  docs.push({ file, rel: relative(root, file).split(sep).join('/'), ext: extname(file), text });
}

const findings = [];
const add = (f) => findings.push(f);
/** Distinct source lines that sit in a redundant copy of a clone. */
let duplicatedLineCount = 0;

// ---------------------------------------------------------------- normalization

/**
 * Normalize a line so cosmetic differences (identifier names, string contents,
 * numbers, whitespace) collapse together. This is what makes "near-identical"
 * copies detectable — the interesting duplicates are almost never byte-identical.
 */
function normalize(line) {
  let s = line.trim();
  if (!s) return '';
  // strip line comments (crude, but comments should not drive clone detection)
  s = s.replace(/\/\/.*$/, '').replace(/<!--.*?-->/g, '');
  if (!s.trim()) return '';
  if (/^[/*]/.test(s)) return '';
  s = s
    .replace(/(['"`])(?:\\.|(?!\1)[^\\])*\1/g, 'S')  // string literals
    .replace(/\b\d+(\.\d+)?(px|rem|em|%|s|ms|vh|vw)?\b/g, 'N') // numbers + units
    .replace(/\s+/g, ' ')
    .trim();
  return s;
}

/** Structural normalization: also collapse identifiers. Catches renamed copies. */
function structural(line) {
  const s = normalize(line);
  if (!s) return '';
  return s.replace(/\b[A-Za-z_$][A-Za-z0-9_$]*\b/g, (w) =>
    /^(if|else|for|while|return|const|let|var|function|async|await|import|export|from|class|extends|new|typeof|instanceof|in|of|try|catch|finally|throw|switch|case|default|break|continue|interface|type|enum|as|div|span|section|article|header|footer|main|nav|ul|li|button|input|label|form|table|tr|td|th|p|h1|h2|h3|h4|h5|h6|img|a|svelte|slot|snippet|render|each|then|state|derived|effect|props|true|false|null|undefined)$/.test(w)
      ? w
      : 'I'
  );
}

const hash = (s) => createHash('sha1').update(s).digest('hex').slice(0, 12);

// ---------------------------------------------------------------- 1. clone clusters

/**
 * Sliding-window clone detection over normalized lines. Two passes:
 * "exact" (literals collapsed) and "structural" (identifiers collapsed too).
 *
 * A 40-line clone matches at 36 different window offsets, so the raw output is
 * wildly redundant. Two levels of collapsing fix that: overlapping windows of
 * the same hash are merged into one range per file, then clusters whose ranges
 * overlap an already-accepted cluster are dropped. Longest first, so the
 * reported cluster is the biggest true extent of each clone.
 */
function detectClones(mode) {
  const norm = mode === 'structural' ? structural : normalize;
  const windows = new Map(); // hash -> [{docIdx, start, end}]

  docs.forEach((doc, docIdx) => {
    if (!CODE_EXTS.has(doc.ext)) return;
    const raw = doc.text.split('\n');
    const kept = [];
    raw.forEach((line, i) => {
      const n = norm(line);
      if (n && n.length > 2 && !/^[{}()\[\];,]+$/.test(n)) kept.push({ n, line: i + 1 });
    });
    for (let i = 0; i + MIN_LINES <= kept.length; i++) {
      const slice = kept.slice(i, i + MIN_LINES);
      // Skip import-only windows; every file's header looks alike.
      if (slice.every((x) => /^import\b/.test(x.n))) continue;
      const key = hash(slice.map((x) => x.n).join('\n'));
      if (!windows.has(key)) windows.set(key, []);
      windows.get(key).push({ docIdx, start: slice[0].line, end: slice[slice.length - 1].line });
    }
  });

  const clusters = [];
  for (const [key, hits] of windows) {
    if (hits.length < MIN_COPIES) continue;
    const byDoc = new Map();
    for (const h of hits) {
      if (!byDoc.has(h.docIdx)) byDoc.set(h.docIdx, []);
      byDoc.get(h.docIdx).push(h);
    }
    const merged = [];
    for (const [docIdx, list] of byDoc) {
      list.sort((a, b) => a.start - b.start);
      let cur = null;
      for (const h of list) {
        if (cur && h.start <= cur.end) cur.end = Math.max(cur.end, h.end);
        else { cur = { docIdx, start: h.start, end: h.end }; merged.push(cur); }
      }
    }
    if (merged.length < MIN_COPIES) continue;
    clusters.push({ key, mode, occurrences: merged });
  }
  return clusters;
}

{
  // Both passes into one pool, so a structural cluster that merely restates an
  // exact one is suppressed rather than reported twice.
  const pool = [...detectClones('exact'), ...detectClones('structural')];
  const extent = (c) => c.occurrences.reduce((s, o) => s + (o.end - o.start + 1), 0);
  pool.sort((a, b) => extent(b) - extent(a) || (a.mode === 'exact' ? -1 : 1));

  const claimed = []; // {docIdx, start, end}
  const overlaps = (o) =>
    claimed.some((c) => c.docIdx === o.docIdx && o.start <= c.end && o.end >= c.start);

  const dupLines = new Set();

  for (const c of pool) {
    // Drop the cluster if most of its occurrences sit inside ground already covered.
    const fresh = c.occurrences.filter((o) => !overlaps(o));
    if (fresh.length < Math.max(MIN_COPIES, Math.ceil(c.occurrences.length * 0.6))) continue;
    for (const o of c.occurrences) claimed.push(o);

    const spans = c.occurrences.map((o) => o.end - o.start + 1);
    const span = Math.max(...spans);
    const copies = c.occurrences.length;
    const crossFile = new Set(c.occurrences.map((o) => o.docIdx)).size > 1;
    if (c.mode === 'structural' && span < MIN_LINES + 2) continue; // structural is the noisier pass
    const wasted = Math.round((spans.reduce((a, b) => a + b, 0) / copies) * (copies - 1));
    for (const o of c.occurrences.slice(1)) {
      for (let l = o.start; l <= o.end; l++) dupLines.add(`${o.docIdx}:${l}`);
    }
    const severity = wasted >= 40 ? 'high' : wasted >= 15 ? 'medium' : 'low';
    add({
      kind: c.mode === 'exact' ? 'clone' : 'clone-structural',
      severity,
      id: `${c.mode}-clone-${c.key}`,
      title:
        c.mode === 'exact'
          ? `${copies} copies of a ~${span}-line block${crossFile ? ' across files' : ' in one file'}`
          : `${copies} structurally identical ~${span}-line blocks (names differ)`,
      why:
        c.mode === 'exact'
          ? 'Repeated block. One change will need to be made in every copy.'
          : 'Same shape with different identifiers. Usually a copy-paste that was renamed, which is the hardest kind to spot by reading.',
      fix: crossFile
        ? 'Candidate for a shared component, snippet, or utility. Diff the copies explicitly before merging.'
        : 'Candidate for a {#snippet} or a local helper.',
      wasted,
      locations: c.occurrences.map((o) => `${docs[o.docIdx].rel}:${o.start}-${o.end}`),
      sample: docs[c.occurrences[0].docIdx].text
        .split('\n')
        .slice(c.occurrences[0].start - 1, c.occurrences[0].start + 2)
        .map((l) => l.trim())
        .filter(Boolean)
        .join(' ⏎ ')
        .slice(0, 150)
    });
  }

  duplicatedLineCount = dupLines.size;
}

// ---------------------------------------------------------------- 2. repeated class strings

{
  const classes = new Map(); // normalized class string -> locations
  for (const doc of docs) {
    if (doc.ext !== '.svelte') continue;
    const lines = doc.text.split('\n');
    lines.forEach((line, i) => {
      const re = /class(?:Name)?\s*=\s*["']([^"'{}]+)["']/g;
      let m;
      while ((m = re.exec(line))) {
        const tokens = m[1].trim().split(/\s+/).filter(Boolean);
        if (tokens.length < 4) continue;
        const key = tokens.slice().sort().join(' ');
        if (!classes.has(key)) classes.set(key, { tokens, locs: [] });
        classes.get(key).locs.push(`${doc.rel}:${i + 1}`);
      }
    });
  }
  for (const [, v] of classes) {
    if (v.locs.length < 3) continue;
    add({
      kind: 'class-string',
      severity: v.locs.length >= 6 ? 'medium' : 'low',
      id: `class-${hash(v.tokens.join(' '))}`,
      title: `Same ${v.tokens.length}-class string in ${v.locs.length} places`,
      why: 'Repeated class strings usually mean the element around them is a component that has not been extracted yet.',
      fix: 'Look for the component first. Only reach for a constant or @apply if the project already does that.',
      wasted: v.locs.length,
      locations: v.locs,
      sample: v.tokens.join(' ').slice(0, 150)
    });
  }
}

// ---------------------------------------------------------------- 3. duplicate function shapes

{
  const fns = new Map(); // name -> locations
  const bodies = new Map(); // structural body hash -> [{name, loc}]
  for (const doc of docs) {
    if (!CODE_EXTS.has(doc.ext)) continue;
    const lines = doc.text.split('\n');
    lines.forEach((line, i) => {
      const m =
        /^\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/.exec(line) ||
        /^\s*(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/.exec(line);
      if (!m) return;
      const name = m[1];
      if (!fns.has(name)) fns.set(name, []);
      fns.get(name).push(`${doc.rel}:${i + 1}`);
      // structural signature of the next few lines
      const body = lines.slice(i, i + 6).map(structural).filter(Boolean).join('\n');
      if (body.split('\n').length >= 3) {
        const k = hash(body);
        if (!bodies.has(k)) bodies.set(k, []);
        bodies.get(k).push({ name, loc: `${doc.rel}:${i + 1}` });
      }
    });
  }
  // SvelteKit's filename-driven API: these names are supposed to repeat.
  const FRAMEWORK_NAMES = new Set([
    'load', 'actions', 'handle', 'handleError', 'handleFetch', 'match',
    'GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD',
    'entries', 'prerender', 'ssr', 'csr', 'trailingSlash', 'config'
  ]);
  for (const [name, locs] of fns) {
    if (FRAMEWORK_NAMES.has(name)) continue;
    const distinctFiles = new Set(locs.map((l) => l.split(':')[0]));
    if (distinctFiles.size < 2) continue;
    add({
      kind: 'duplicate-name',
      severity: distinctFiles.size >= 3 ? 'high' : 'medium',
      id: `fname-${name}`,
      title: `Function "${name}" defined in ${distinctFiles.size} files`,
      why: 'The same name implemented more than once. The copies usually differ in edge-case handling.',
      fix: 'Pick the most correct implementation, move it to lib, and note any behavior differences the other call sites inherit.',
      wasted: distinctFiles.size * 5,
      locations: locs,
      sample: ''
    });
  }
  for (const [, group] of bodies) {
    const distinct = new Set(group.map((g) => g.loc.split(':')[0]));
    const names = new Set(group.map((g) => g.name));
    if (group.length < 2 || distinct.size < 2 || names.size < 2) continue;
    add({
      kind: 'duplicate-body',
      severity: 'medium',
      id: `fbody-${hash([...names].sort().join(','))}`,
      title: `Differently-named functions with the same body: ${[...names].join(', ')}`,
      why: 'Same implementation under different names. Hardest duplication to spot by reading, and the most likely to drift.',
      fix: 'Confirm they do the same job, then keep one and redirect the callers.',
      wasted: group.length * 5,
      locations: group.map((g) => g.loc),
      sample: ''
    });
  }
}

// ---------------------------------------------------------------- 4. duplicate type shapes

{
  const shapes = new Map();
  for (const doc of docs) {
    if (!CODE_EXTS.has(doc.ext)) continue;
    const re = /(?:interface\s+([A-Za-z_$][\w$]*)\s*(?:extends\s+[^{]+)?|type\s+([A-Za-z_$][\w$]*)\s*=\s*)\{([^{}]*)\}/g;
    let m;
    while ((m = re.exec(doc.text))) {
      const name = m[1] || m[2];
      const fields = m[3]
        .split(/[;\n,]/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => s.replace(/\s+/g, ''))
        .sort();
      if (fields.length < 2) continue;
      const line = doc.text.slice(0, m.index).split('\n').length;
      const key = hash(fields.join('|'));
      if (!shapes.has(key)) shapes.set(key, { fields, hits: [] });
      shapes.get(key).hits.push({ name, loc: `${doc.rel}:${line}` });
    }
  }
  for (const [, v] of shapes) {
    if (v.hits.length < 2) continue;
    const distinct = new Set(v.hits.map((h) => h.loc.split(':')[0]));
    if (distinct.size < 2) continue;
    add({
      kind: 'duplicate-type',
      severity: 'medium',
      id: `type-${hash(v.fields.join('|'))}`,
      title: `Same ${v.fields.length}-field shape declared ${v.hits.length} times (${[...new Set(v.hits.map((h) => h.name))].join(', ')})`,
      why: 'Redeclared types drift. They also hide duplication, because two functions over the same shape look unrelated.',
      fix: 'One exported type in lib/types, or derive it from the schema or API response.',
      wasted: v.hits.length * 3,
      locations: v.hits.map((h) => h.loc),
      sample: v.fields.slice(0, 4).join('; ').slice(0, 150)
    });
  }
}

// ---------------------------------------------------------------- 5. near-duplicate component names

{
  // Grouped by shared name suffix, not pairwise: eight *Card components should
  // be one finding, not the 28 pairs they would produce.
  const comps = docs.filter((d) => d.ext === '.svelte' && /^[A-Z]/.test(basename(d.rel)));
  const words = (n) =>
    basename(n, '.svelte')
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

  const groups = new Map(); // last word -> docs
  for (const d of comps) {
    const w = words(d.rel);
    if (w.length < 2) continue;
    const key = w[w.length - 1];
    if (['index', 'page', 'layout', 'error'].includes(key)) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(d);
  }

  for (const [key, group] of groups) {
    if (group.length < 2) continue;
    const sizes = group.map((d) => d.text.split('\n').length);
    const ratio = Math.min(...sizes) / Math.max(...sizes);
    if (ratio < 0.5) continue; // wildly different sizes are probably different things
    add({
      kind: 'similar-name',
      severity: group.length >= 4 ? 'medium' : 'low',
      id: `name-${key}`,
      title: `${group.length} components named *${key[0].toUpperCase() + key.slice(1)}, all of comparable size`,
      why: 'A shared name suffix plus comparable size is a weak signal for copies. Cheap to check, occasionally the biggest win in the codebase.',
      fix: 'Open them side by side. If they render the same shape, this is a component-duplication cluster.',
      wasted: group.length,
      locations: group.map((d) => `${d.rel}:1`),
      sample: ''
    });
  }
}

// ---------------------------------------------------------------- 6. complexity hotspots

{
  for (const doc of docs) {
    const lines = doc.text.split('\n');
    const n = lines.length;
    if (doc.ext === '.svelte' && n > 250) {
      add({
        kind: 'oversized',
        severity: n > 500 ? 'high' : 'medium',
        id: `size-${doc.rel}`,
        title: `${doc.rel} is ${n} lines`,
        why: 'A .svelte file past ~250 lines usually contains several components that were never separated.',
        fix: 'Split by what changes together. Look for repeated blocks inside it first.',
        wasted: Math.floor(n / 10),
        locations: [`${doc.rel}:1`],
        sample: ''
      });
    }
    if (CODE_EXTS.has(doc.ext) && doc.ext !== '.svelte' && n > 400) {
      add({
        kind: 'oversized',
        severity: 'low',
        id: `size-${doc.rel}`,
        title: `${doc.rel} is ${n} lines`,
        why: 'Long modules usually hold several unrelated concerns.',
        fix: 'Split by concern if the seams are clear.',
        wasted: Math.floor(n / 20),
        locations: [`${doc.rel}:1`],
        sample: ''
      });
    }

    // deep nesting in markup / logic
    let depth = 0;
    let maxDepth = 0;
    let maxLine = 0;
    lines.forEach((line, i) => {
      const opens = (line.match(/\{#(if|each|await|key)\b/g) || []).length;
      const closes = (line.match(/\{\/(if|each|await|key)\b/g) || []).length;
      depth += opens - closes;
      if (depth > maxDepth) { maxDepth = depth; maxLine = i + 1; }
    });
    if (maxDepth >= 4) {
      add({
        kind: 'nesting',
        severity: maxDepth >= 5 ? 'medium' : 'low',
        id: `nest-${doc.rel}`,
        title: `${maxDepth} levels of nested blocks in ${doc.rel}`,
        why: 'Deeply nested markup is hard to follow and usually hides an extractable piece.',
        fix: 'Extract the inner block into a snippet or component.',
        wasted: maxDepth,
        locations: [`${doc.rel}:${maxLine}`],
        sample: ''
      });
    }

    // prop count
    if (doc.ext === '.svelte') {
      const runeProps = /\$props\(\)/.test(doc.text);
      let count = 0;
      if (runeProps) {
        const m = /let\s*\{([^}]*)\}\s*(?::[^=]+)?=\s*\$props\(\)/.exec(doc.text);
        if (m) count = m[1].split(',').filter((s) => s.trim()).length;
      } else {
        count = (doc.text.match(/^\s*export\s+let\s+/gm) || []).length;
      }
      if (count > 8) {
        add({
          kind: 'prop-count',
          severity: count > 12 ? 'medium' : 'low',
          id: `props-${doc.rel}`,
          title: `${basename(doc.rel)} takes ${count} props`,
          why: 'A high prop count usually means one component doing two jobs, often the result of merging things that were not the same.',
          fix: 'Split it, or switch from configuration to composition.',
          wasted: count,
          locations: [`${doc.rel}:1`],
          sample: ''
        });
      }
    }
  }
}

// ---------------------------------------------------------------- 7. quality smells (line rules)

const LINE_RULES = [
  {
    id: 'any-type',
    severity: 'low',
    why: 'any is a hole in the type layer, and it hides duplication by making similar functions look unrelated.',
    fix: 'Use the real type, or unknown plus a narrow.',
    test: (l, ext) => CODE_EXTS.has(ext) && /[:<(,]\s*any\b|\bas\s+any\b/.test(l)
  },
  {
    id: 'ts-ignore',
    severity: 'medium',
    why: 'A suppressed type error, often added to make a refactor compile.',
    fix: 'Fix the error, or comment why it cannot be fixed.',
    test: (l) => /@ts-(ignore|expect-error|nocheck)/.test(l)
  },
  {
    id: 'commented-code',
    severity: 'low',
    why: 'Commented-out code. Version control is the archive.',
    fix: 'Delete it.',
    test: (l) => /^\s*\/\/\s*(const|let|var|function|if|return|import|export|await|console)\b/.test(l)
  },
  {
    id: 'console-log',
    severity: 'low',
    why: 'Debug output left in the source.',
    fix: 'Remove, or route through the project logger.',
    test: (l) => /\bconsole\.(log|debug|dir)\s*\(/.test(l)
  },
  {
    id: 'nested-ternary',
    severity: 'low',
    why: 'Nested ternaries are read wrong more often than they are read right.',
    fix: 'Use a lookup object or an {#if} chain.',
    test: (l) => (l.match(/\?[^?:]*:/g) || []).length >= 2 && !/https?:/.test(l)
  },
  {
    id: 'effect-assign-only',
    severity: 'medium',
    why: '$effect that only assigns to state is a derivation. It costs an extra pass and can loop.',
    fix: 'Use $derived or $derived.by.',
    test: (l) => /\$effect\(\s*\(\)\s*=>\s*\{?\s*\w+\s*=/.test(l)
  },
  {
    id: 'unkeyed-each',
    severity: 'medium',
    why: 'Unkeyed {#each} reuses DOM nodes wrongly on reorder. Presents as visual glitches, not errors.',
    fix: 'Add a key: {#each items as item (item.id)}',
    test: (l) => /\{#each\b/.test(l) && !/\(\s*[\w.$[\]]+\s*\)\s*\}/.test(l)
  },
  {
    id: 'caller-aware-prop',
    severity: 'medium',
    why: 'A component branching on which page or route is using it. The abstraction knows its callers.',
    fix: 'Pass the behavior the caller wants, not the caller name.',
    test: (l) =>
      /\b(page|route|context|parent|screen)Name\b/.test(l) ||
      /\b(variant|mode|context)\s*===\s*['"](dashboard|settings|home|profile|admin|list|detail)['"]/.test(l)
  },
  {
    id: 'json-clone',
    severity: 'low',
    why: 'JSON.parse(JSON.stringify(x)) loses dates, maps, and undefined.',
    fix: 'Use structuredClone.',
    test: (l) => /JSON\.parse\(\s*JSON\.stringify/.test(l)
  },
  {
    id: 'boolean-param',
    severity: 'low',
    why: 'Boolean arguments are unreadable at the call site and usually mean two functions.',
    fix: 'Split the function, or take a named option.',
    test: (l) => /\w+\(\s*(true|false)\s*,|,\s*(true|false)\s*\)/.test(l) && !/\b(test|expect|it)\(/.test(l)
  },
  {
    id: 'todo-marker',
    severity: 'low',
    why: 'Unresolved marker left in the source.',
    fix: 'Resolve it, or move it to the tracker.',
    test: (l) => /\b(TODO|FIXME|HACK|XXX)\b/.test(l)
  }
];

{
  const grouped = new Map();
  for (const doc of docs) {
    const lines = doc.text.split('\n');
    lines.forEach((line, i) => {
      if (line.length > 600) return;
      for (const rule of LINE_RULES) {
        let hit = false;
        try { hit = rule.test(line, doc.ext); } catch { hit = false; }
        if (!hit) continue;
        if (!grouped.has(rule.id)) grouped.set(rule.id, { rule, locs: [], sample: line.trim().slice(0, 130) });
        grouped.get(rule.id).locs.push(`${doc.rel}:${i + 1}`);
      }
    });
  }
  for (const [id, g] of grouped) {
    add({
      kind: 'smell',
      severity: g.rule.severity,
      id,
      title: `${id} × ${g.locs.length}`,
      why: g.rule.why,
      fix: g.rule.fix,
      wasted: g.locs.length,
      locations: g.locs,
      sample: g.sample
    });
  }
}

// ---------------------------------------------------------------- 8. project-level checks

{
  const rels = docs.map((d) => d.rel);
  const corpus = docs.map((d) => d.text).join('\n');
  const libFiles = rels.filter((r) => /(^|\/)lib\//.test(r));
  const componentFiles = rels.filter((r) => /\.svelte$/.test(r) && /^[A-Z]/.test(basename(r)));

  if (componentFiles.length >= 8 && libFiles.length === 0) {
    add({
      kind: 'project',
      severity: 'high',
      id: 'no-shared-layer',
      title: 'No src/lib layer despite many components',
      why: 'Nothing is shared, so everything is duplicated by construction.',
      fix: 'Create lib/components, lib/utils, lib/types and move the shared things there.',
      wasted: 30,
      locations: ['(whole project)'],
      sample: ''
    });
  }

  const utilLike = /\b(formatDate|formatCurrency|formatNumber|slugify|truncate|debounce|throttle|capitalize|classNames|cn)\b/g;
  const utilNames = new Map();
  for (const doc of docs) {
    const m = doc.text.match(utilLike);
    if (!m) continue;
    for (const name of new Set(m)) {
      if (!utilNames.has(name)) utilNames.set(name, new Set());
      utilNames.get(name).add(doc.rel);
    }
  }
  for (const [name, set] of utilNames) {
    const defined = docs.filter((d) =>
      new RegExp(`(function\\s+${name}\\b|const\\s+${name}\\s*=)`).test(d.text)
    );
    if (defined.length >= 2) {
      add({
        kind: 'project',
        severity: 'high',
        id: `reimplemented-${name}`,
        title: `"${name}" implemented ${defined.length} times`,
        why: 'A common utility written more than once. The copies almost always differ on edge cases.',
        fix: 'Keep the most correct one in lib/utils and redirect everything. Flag any behavior difference the other call sites inherit.',
        wasted: defined.length * 8,
        locations: defined.map((d) => `${d.rel}:1`),
        sample: ''
      });
    }
  }

  const asyncTriples = docs.filter((d) =>
    /(loading|isLoading)\s*[=:]/.test(d.text) &&
    /(error|err)\s*[=:]/.test(d.text) &&
    /(try\s*\{|\.catch\()/.test(d.text) &&
    d.ext === '.svelte'
  );
  if (asyncTriples.length >= 3) {
    add({
      kind: 'project',
      severity: 'medium',
      id: 'hand-rolled-async',
      title: `Hand-rolled loading/error state in ${asyncTriples.length} components`,
      why: 'The same async triple written per call site, usually with slightly different error handling each time.',
      fix: 'One helper (a .svelte.ts rune module or a store factory), or use SvelteKit load and {#await}.',
      wasted: asyncTriples.length * 6,
      locations: asyncTriples.map((d) => `${d.rel}:1`),
      sample: ''
    });
  }

  if (/onMount\([\s\S]{0,200}fetch\(/.test(corpus) && rels.some((r) => /\+page\.svelte$/.test(r))) {
    add({
      kind: 'project',
      severity: 'low',
      id: 'fetch-in-onmount',
      title: 'Data fetched in onMount rather than load',
      why: 'Bypasses SvelteKit load, so the same fetch-and-shape code gets repeated per component instead of shared per route.',
      fix: 'Move to +page.ts / +page.server.ts load. Often removes several duplicates at once.',
      wasted: 8,
      locations: ['(whole project)'],
      sample: ''
    });
  }
}

// ---------------------------------------------------------------- output

const ORDER = { high: 0, medium: 1, low: 2 };
findings.sort(
  (a, b) => ORDER[a.severity] - ORDER[b.severity] || (b.wasted || 0) - (a.wasted || 0)
);

const counts = { high: 0, medium: 0, low: 0 };
for (const f of findings) counts[f.severity]++;
const cloneFindings = findings.filter((f) => f.kind === 'clone' || f.kind === 'clone-structural');
// Distinct source lines sitting in a redundant copy — not a sum over clusters,
// which would double-count lines that belong to more than one clone.
const wastedLines = duplicatedLineCount;
const totalLines = docs.reduce((s, d) => s + d.text.split('\n').length, 0);

if (asJson) {
  console.log(
    JSON.stringify(
      {
        root,
        filesScanned: docs.length,
        totalLines,
        summary: { ...counts, cloneClusters: cloneFindings.length, duplicatedLines: wastedLines },
        findings
      },
      null,
      2
    )
  );
} else {
  const SECTIONS = [
    ['Clone clusters', (f) => f.kind === 'clone' || f.kind === 'clone-structural'],
    ['Duplicate definitions', (f) => ['duplicate-name', 'duplicate-body', 'duplicate-type'].includes(f.kind)],
    ['Style duplication', (f) => f.kind === 'class-string'],
    ['Extraction candidates', (f) => ['similar-name', 'oversized', 'nesting', 'prop-count'].includes(f.kind)],
    ['Quality smells', (f) => f.kind === 'smell'],
    ['Project level', (f) => f.kind === 'project']
  ];

  console.log(`\ndupe-scan — ${docs.length} files, ${totalLines} lines under ${relative(process.cwd(), SRC) || SRC}\n`);

  if (findings.length === 0) {
    console.log('  No mechanical duplication found. Do the manual pass anyway: token matching misses');
    console.log('  components that share a shape but not a spelling, and it cannot judge whether an');
    console.log('  abstraction is earned.\n');
  }

  for (const [title, pred] of SECTIONS) {
    const group = findings.filter(pred);
    if (!group.length) continue;
    console.log(`── ${title} (${group.length}) ${'─'.repeat(Math.max(0, 50 - title.length))}\n`);
    for (const f of group.slice(0, TOP)) {
      console.log(`[${f.severity.toUpperCase()}] ${f.title}`);
      console.log(`  why: ${f.why}`);
      console.log(`  fix: ${f.fix}`);
      for (const loc of f.locations.slice(0, 8)) console.log(`    ${loc}`);
      if (f.locations.length > 8) console.log(`    … and ${f.locations.length - 8} more`);
      if (f.sample) console.log(`    ~ ${f.sample}`);
      console.log('');
    }
    if (group.length > TOP) console.log(`  … and ${group.length - TOP} more in this section (--top N to show more)\n`);
  }

  const pct = totalLines ? ((wastedLines / totalLines) * 100).toFixed(1) : '0.0';
  const bucket = wastedLines > totalLines * 0.15 ? 'heavy' : wastedLines > totalLines * 0.05 ? 'moderate' : 'light';
  console.log(`${counts.high} high · ${counts.medium} medium · ${counts.low} low`);
  console.log(`${cloneFindings.length} clone clusters · ~${wastedLines} duplicated lines (${pct}% of source) → ${bucket}\n`);
  console.log('These are candidates, not verdicts. Read every cluster in context before merging:');
  console.log('similar code in two domains that will diverge should stay duplicated, and a bad');
  console.log('abstraction is more expensive than the duplication it replaces.\n');
}

process.exit(findings.some((f) => f.severity === 'high') ? 1 : 0);
