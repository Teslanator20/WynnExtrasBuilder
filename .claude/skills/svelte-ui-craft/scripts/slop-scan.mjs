#!/usr/bin/env node
/**
 * slop-scan — deterministic scan of a Svelte/SvelteKit codebase for AI design tells,
 * craft gaps, and shipping gaps.
 *
 *   node slop-scan.mjs [project-root] [--json]
 *
 * No dependencies. Exit code 1 if any high-severity finding.
 *
 * This is a starting point, not a verdict. Regex cannot tell a brand decision from a
 * default — read every hit in context and check it against DESIGN.md before "fixing" it.
 */

import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative, extname } from 'node:path';

const root = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '.';
const asJson = process.argv.includes('--json');

const SRC = existsSync(join(root, 'src')) ? join(root, 'src') : root;
const SKIP_DIRS = new Set(['node_modules', '.svelte-kit', 'build', 'dist', '.git', 'static', '.vercel']);
const EXTS = new Set(['.svelte', '.ts', '.js', '.css', '.postcss', '.scss', '.html']);

/** Line-level rules: { id, severity, why, fix, test(line) } */
const LINE_RULES = [
  // ---- tier 1 -------------------------------------------------------------
  {
    id: 'gradient-text',
    severity: 'high',
    why: 'Gradient clipped to heading text is one of the most dated AI-generated tells.',
    fix: 'Carry emphasis with weight, size, or a solid accent already in the design contract.',
    test: (l) => /bg-clip-text/.test(l) && /text-transparent/.test(l),
  },
  {
    id: 'colored-left-border',
    severity: 'high',
    why: 'A colored stripe on a card edge is the single most specific AI design tell.',
    fix: 'Express the category with a label, an icon, or the surface color instead.',
    test: (l) =>
      /\bborder-[lt]-[2-8]\b/.test(l) &&
      /\bborder-(purple|violet|indigo|blue|fuchsia|pink|cyan|emerald)-\d{3}\b/.test(l),
  },
  {
    id: 'neon-glow',
    severity: 'high',
    why: 'Large zero-offset colored shadow is decoration pretending to be depth.',
    fix: 'Use a layered neutral shadow, or nothing.',
    test: (l) =>
      /box-shadow\s*:\s*[^;]*\b0\s+0\s+([3-9]\d|\d{3})px/.test(l) ||
      /shadow-\[0_0_\d{2,}px/.test(l),
  },
  {
    id: 'vibecode-purple',
    severity: 'medium',
    why: 'The lavender-violet band that leaks out of most text-to-UI prompts.',
    fix: 'Fine IF the design contract says purple is the brand. Check that it was ever decided.',
    test: (l) =>
      /#(8b5cf6|a78bfa|7c3aed|c084fc|6d28d9|9333ea)\b/i.test(l) ||
      /\b(bg|text|border|from|to|via)-(violet|purple|fuchsia)-(400|500|600)\b/.test(l),
  },
  {
    id: 'emoji-icon',
    severity: 'high',
    why: 'Emoji as UI icons render inconsistently, ignore currentColor, and take no states.',
    fix: 'Use one real icon set, or no icon.',
    test: (l) =>
      /<(button|a|li|span|h[1-6])[^>]*>[^<]*[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(l) ||
      /(label|title|name|text)\s*[:=]\s*['"`][^'"`]*[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(l),
  },

  // ---- tier 2 -------------------------------------------------------------
  {
    id: 'glassmorphism',
    severity: 'medium',
    why: 'backdrop-blur + translucent white is the 2022 default the models never left.',
    fix: 'Use a solid surface token from the contract.',
    test: (l) => /backdrop-blur/.test(l) && /(bg-white\/\d|bg-black\/\d|rgba?\([^)]*0?\.\d)/.test(l),
  },
  {
    id: 'gradient-surface',
    severity: 'low',
    why: 'Gradients as a default surface treatment (27% of audited AI pages).',
    fix: 'One deliberate gradient is a choice; gradients everywhere is a default.',
    test: (l) => /\bbg-gradient-to-|linear-gradient\(/.test(l) && !/bg-clip-text/.test(l),
  },
  {
    id: 'hero-badge',
    severity: 'low',
    why: 'The pill above the H1 ("Now in beta", "v2.0 is here") is structural filler.',
    fix: 'Delete it, or move the information somewhere it is actually needed.',
    test: (l) => /rounded-full/.test(l) && /\b(badge|pill|eyebrow|announcement)\b/i.test(l),
  },
  {
    id: 'allcaps-eyebrow',
    severity: 'low',
    why: 'All-caps tracked-out labels above every section is a machine rhythm.',
    fix: 'Keep at most one per page, if it earns its place.',
    test: (l) => /\buppercase\b/.test(l) && /tracking-(wide|wider|widest)/.test(l),
  },
  {
    id: 'centered-hero',
    severity: 'low',
    why: 'Centered headline + centered subhead + two centered buttons is the default shape.',
    fix: 'Left-aligned reads better at length and is instantly less templated.',
    test: (l) => /<h1[^>]*\btext-center\b/.test(l),
  },

  // ---- craft --------------------------------------------------------------
  {
    id: 'transition-all',
    severity: 'medium',
    why: 'Animates properties you did not choose, including layout ones that cause jank.',
    fix: 'Name the properties: transition: opacity 150ms ease, transform 150ms ease.',
    test: (l) => /\btransition-all\b/.test(l) || /transition\s*:\s*all\b/.test(l),
  },
  {
    id: 'outline-none',
    severity: 'high',
    why: 'Removing focus outline without a replacement is the worst one-line a11y regression.',
    fix: 'Use focus-visible with a visible ring.',
    test: (l) =>
      (/outline\s*:\s*none/.test(l) || /\boutline-none\b/.test(l)) &&
      !/focus-visible/.test(l),
  },
  {
    id: 'div-onclick',
    severity: 'high',
    why: 'Not keyboard reachable, not announced by screen readers.',
    fix: 'Use <button> (or <a> for navigation).',
    test: (l) => /<div[^>]*\b(on:click|onclick)=/.test(l),
  },
  {
    id: 'important',
    severity: 'low',
    why: '!important usually means a specificity fight that should be fixed at the source.',
    fix: 'Fix the selector. (reduced-motion resets are the legitimate exception.)',
    test: (l) => /!important/.test(l) && !/(animation|transition)-duration/.test(l),
  },
  {
    id: 'img-no-dims',
    severity: 'medium',
    why: 'Images without intrinsic dimensions reflow the page on load.',
    fix: 'Add width and height (or an aspect-ratio container).',
    test: (l) => /<img\b/.test(l) && !/\bwidth=/.test(l) && !/aspect-/.test(l),
  },
  {
    id: 'img-no-alt',
    severity: 'high',
    why: 'Missing alt. Decorative images need alt="" — an explicit decision, not an omission.',
    fix: 'Add alt text, or alt="" if decorative.',
    test: (l) => /<img\b/.test(l) && !/\balt=/.test(l),
  },
  {
    id: 'unkeyed-each',
    severity: 'medium',
    why: 'Unkeyed {#each} reuses DOM nodes wrongly on reorder — causes bugs that look like glitches.',
    fix: 'Add a key: {#each items as item (item.id)}',
    test: (l) => /\{#each\b/.test(l) && !/\(\s*[\w.$[\]]+\s*\)\s*\}/.test(l),
  },
  {
    id: 'placeholder-as-label',
    severity: 'medium',
    why: 'Placeholder-only inputs lose their label the moment someone types.',
    fix: 'Add a real <label for="…">.',
    test: (l) => /<input\b/.test(l) && /placeholder=/.test(l) && !/aria-label|aria-labelledby|id=/.test(l),
  },

  // ---- copy and voice -----------------------------------------------------
  {
    id: 'em-dash-in-copy',
    severity: 'medium',
    why: 'An em dash in UI copy means the sentence carries two clauses. A label, error, or hint should not.',
    fix: 'Split it into two sentences, or cut it. Do not swap in another mark. (Long-form prose is exempt.)',
    test: (l, ext) =>
      /\u2014/.test(l) &&
      (ext === '.svelte' || ext === '.ts' || ext === '.js') &&
      !/^\s*(\/\/|\*|\/\*)/.test(l),
  },
  {
    id: 'tricolon',
    severity: 'medium',
    why: 'Three one-word sentences in a row ("Fast. Simple. Powerful.") is advertising rhythm with no evidence.',
    fix: 'Pick the one that is actually true and say how you know.',
    test: (l) => /[>"'`]\s*[A-Z]\w+\.\s+[A-Z]\w+\.\s+[A-Z]\w+\.\s*[<"'`]/.test(l),
  },
  {
    id: 'not-just-but',
    severity: 'low',
    why: 'Rhetorical escalation that adds emphasis without adding information.',
    fix: 'State the thing directly.',
    test: (l) => /(not just .{1,40},? but |it'?s not .{1,30}\.\s*it'?s |isn'?t about .{1,30}\.\s*it'?s about )/i.test(l),
  },
  {
    id: 'rhetorical-opener',
    severity: 'low',
    why: 'Nobody has ever answered "Tired of managing configs?"',
    fix: 'Lead with the fact instead of the question.',
    test: (l) => /<h[1-3][^>]*>\s*(tired of|ready to|want to|ever wondered|looking for|why not|what if)\b[^<]*\?/i.test(l),
  },
  {
    id: 'simply-just',
    severity: 'medium',
    why: '"Simply" tells someone who is stuck that their problem is easy, which is the opposite of help.',
    fix: 'Delete the word without replacement.',
    test: (l) => /[>"'`][^<"'`]*\b(simply|just) (click|type|open|enter|select|add|run|drag|press)\b/i.test(l),
  },
  {
    id: 'title-case-button',
    severity: 'low',
    why: 'Title Case On Buttons is slower to read than sentence case, and mixed casing across a nav is a visible inconsistency.',
    fix: 'Sentence case everywhere. Pick one convention and hold it.',
    test: (l) => /<button[^>]*>\s*[A-Z]\w+ [A-Z]\w+/.test(l),
  },
  {
    id: 'bare-confirm',
    severity: 'medium',
    why: '"Are you sure?" gives the decision no information. Confirmations get clicked through blind.',
    fix: 'State scope and consequence, or drop the dialog and offer undo instead.',
    test: (l) => /are you sure\??/i.test(l),
  },
  {
    id: 'exclamation-system-message',
    severity: 'low',
    why: 'Exclamation marks in system messages are the interface being pleased with itself.',
    fix: 'State the outcome: "Project created", not "Success!"',
    test: (l) => /[>"'`]\s*(success|saved|done|awesome|great|oops|welcome back)!/i.test(l),
  },

  // ---- ux gaps ------------------------------------------------------------
  {
    id: 'no-autocomplete',
    severity: 'medium',
    why: 'Email and password inputs without autocomplete break password managers and mobile autofill.',
    fix: 'Add autocomplete="email" / "current-password" / "new-password".',
    test: (l) => /<input[^>]*type=["'](email|password|tel)["']/.test(l) && !/autocomplete=/.test(l),
  },
  {
    id: 'confirm-dialog',
    severity: 'low',
    why: 'Native confirm() blocks the thread, cannot be styled, and is unreadable on mobile.',
    fix: 'Prefer an inline action with undo. If it is truly irreversible, use a real dialog.',
    test: (l) => /\b(window\.)?(confirm|alert)\s*\(/.test(l),
  },

  // ---- copy ---------------------------------------------------------------
  {
    id: 'slop-copy',
    severity: 'medium',
    why: 'Empty intensifiers signal generated copy as loudly as generated CSS.',
    fix: 'Replace with something specific and true. Read it aloud.',
    test: (l) =>
      /(seamlessly|effortlessly|supercharge|revolutioniz|unlock the power|elevate your|take .{1,20} to the next level|game.chang|blazingly fast|cutting.edge|leverage|utiliz|world.class|best.in.class|next.gener|state.of.the.art|delve|empower|streamline)/i.test(l),
  },
  {
    id: 'bare-empty-state',
    severity: 'medium',
    why: 'A bare "No items found" wastes the best onboarding surface in the app.',
    fix: 'Say what belongs here and give one action to create it.',
    test: (l) => /['">]\s*No (items|results|data|records)( found)?\.?\s*[<'"]/i.test(l),
  },
  {
    id: 'apologetic-error',
    severity: 'low',
    why: 'Apology occupies the position where the recovery path belongs.',
    fix: 'Say what happened and what to do next.',
    test: (l) => /(sorry for the inconvenience|oops!? something went wrong|an error occurred\.?["'<])/i.test(l),
  },
];

/** Project-level rules, checked once. */
const PROJECT_RULES = [
  {
    id: 'no-reduced-motion',
    severity: 'high',
    why: 'The app animates but never honours prefers-reduced-motion.',
    fix: 'Add a global @media (prefers-reduced-motion: reduce) reset in app.css.',
    check: (files, all) =>
      /(transition|animation|@keyframes)/.test(all) && !/prefers-reduced-motion/.test(all),
  },
  {
    id: 'no-focus-visible',
    severity: 'high',
    why: 'No :focus-visible anywhere — keyboard users have no idea where they are.',
    fix: 'Add visible focus rings to every interactive element.',
    check: (files, all) => !/focus-visible/.test(all),
  },
  {
    id: 'no-error-page',
    severity: 'medium',
    why: 'No +error.svelte. The default SvelteKit error page is developer-facing.',
    fix: 'Add src/routes/+error.svelte written for users.',
    check: (files) => !files.some((f) => f.endsWith('+error.svelte')),
  },
  {
    id: 'no-skip-link',
    severity: 'low',
    why: 'No skip link — keyboard users tab through the whole nav on every page.',
    fix: 'Add a skip-to-content link as the first focusable element in +layout.svelte.',
    check: (files, all) => !/skip[- ]?(to[- ])?(content|main)/i.test(all),
  },
  {
    id: 'no-tabular-nums',
    severity: 'low',
    why: 'No tabular-nums anywhere. Changing numbers will jitter the layout.',
    fix: 'Add font-variant-numeric: tabular-nums to timers, counters, prices, stats.',
    check: (files, all) => /\b(count|timer|price|total|stat)\b/i.test(all) && !/tabular.nums/.test(all),
  },
  {
    id: 'no-preload',
    severity: 'low',
    why: 'No SvelteKit preload hints. Navigations feel slower than they need to.',
    fix: 'Add data-sveltekit-preload-data="hover" on the body or nav in app.html.',
    check: (files, all) => !/sveltekit-preload/.test(all),
  },
  {
    id: 'no-text-balance',
    severity: 'low',
    why: 'No text-wrap: balance. Headings will orphan their last word at some width.',
    fix: 'text-wrap: balance on headings, text-wrap: pretty on paragraphs.',
    check: (files, all) => !/text-wrap\s*:\s*(balance|pretty)|text-balance|text-pretty/.test(all),
  },
];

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
    } else if (EXTS.has(extname(name))) {
      out.push(full);
    }
  }
  return out;
}

const files = walk(SRC);
if (files.length === 0) {
  console.error(`No source files found under ${SRC}. Pass the project root as the first argument.`);
  process.exit(2);
}

const findings = [];
let corpus = '';

for (const file of files) {
  let text;
  try { text = readFileSync(file, 'utf8'); } catch { continue; }
  corpus += text + '\n';
  const rel = relative(root, file);
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.length > 800) continue;
    for (const rule of LINE_RULES) {
      let hit = false;
      try { hit = rule.test(line, extname(file)); } catch { hit = false; }
      if (hit) {
        findings.push({
          scope: 'line',
          id: rule.id,
          severity: rule.severity,
          why: rule.why,
          fix: rule.fix,
          location: `${rel}:${i + 1}`,
          source: line.trim().slice(0, 160),
        });
      }
    }
  }
}

for (const rule of PROJECT_RULES) {
  let hit = false;
  try { hit = rule.check(files.map((f) => relative(root, f)), corpus); } catch { hit = false; }
  if (hit) {
    findings.push({
      scope: 'project',
      id: rule.id,
      severity: rule.severity,
      why: rule.why,
      fix: rule.fix,
      location: '(whole project)',
      source: '',
    });
  }
}

const order = { high: 0, medium: 1, low: 2 };
findings.sort((a, b) => order[a.severity] - order[b.severity] || a.id.localeCompare(b.id));

if (asJson) {
  console.log(JSON.stringify({ root, filesScanned: files.length, findings }, null, 2));
} else {
  const byId = new Map();
  for (const f of findings) {
    if (!byId.has(f.id)) byId.set(f.id, []);
    byId.get(f.id).push(f);
  }
  console.log(`\nslop-scan — ${files.length} files under ${relative(process.cwd(), SRC) || SRC}\n`);
  if (findings.length === 0) {
    console.log('  No mechanical tells found. Do the manual pass anyway — regex misses hierarchy,');
    console.log('  copy voice, missing states, and whether anything on the page is memorable.\n');
  } else {
    for (const [id, group] of byId) {
      const { severity, why, fix } = group[0];
      console.log(`[${severity.toUpperCase()}] ${id}  (${group.length})`);
      console.log(`  why: ${why}`);
      console.log(`  fix: ${fix}`);
      for (const f of group.slice(0, 8)) {
        console.log(`    ${f.location}${f.source ? `  ${f.source}` : ''}`);
      }
      if (group.length > 8) console.log(`    … and ${group.length - 8} more`);
      console.log('');
    }
  }
  const counts = { high: 0, medium: 0, low: 0 };
  for (const f of findings) counts[f.severity]++;
  const distinct = byId.size;
  const bucket = distinct >= 4 ? 'heavy' : distinct >= 2 ? 'mild' : 'clean';
  console.log(`${counts.high} high · ${counts.medium} medium · ${counts.low} low`);
  console.log(`${distinct} distinct patterns → ${bucket}\n`);
  console.log('Read every hit in context before changing anything. A tell that appears in');
  console.log('DESIGN.md as a deliberate brand decision is not a tell in this project.\n');
}

process.exit(findings.some((f) => f.severity === 'high') ? 1 : 0);
