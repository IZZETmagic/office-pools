import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'fs';
import { dirname, join, resolve } from 'path';

// =============================================================
// Sideways scrollers inside the pool page's tabs use gesture-handler's
// =============================================================
// The pool page (`app/pool/[id].tsx`) is a sideways paging ScrollView with one
// page per tab. Anything inside a tab that also scrolls sideways is a scroller
// inside a scroller going the same way.
//
// ⚠ ON ANDROID THE OUTER ONE WINS. The pager sees the drag first and takes it,
// so a plain React Native `ScrollView horizontal` inside a tab never moves —
// the drag slides the whole tab away instead. iOS hands the drag to the
// innermost scroller, so it only ever shows on Android. Gesture-handler's
// `ScrollView` / `FlatList` sort the two out.
//
// It has bitten twice: the Form tab's entry chips and badge row (fixed with a
// comment), then the Last Man Standing season grid (Ryan, 2026-12-23: "On
// Android, the table is not scrolling left and right"). A comment in one file
// did not reach the next file, so this reads every file a tab can render.
//
// ⚠ It reads the SOURCE (the components import react-native, which does not
// resolve under plain vitest), the same technique as the other guards here.
// =============================================================

const MOBILE = resolve(process.cwd(), 'mobile');
const PAGE = 'app/pool/[id].tsx';

function read(rel: string): string {
  return readFileSync(join(MOBILE, rel), 'utf8');
}

/** A local import (`@/…` or relative) to a file under mobile/, or null for a package. */
function resolveImport(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith('@/')) base = join(MOBILE, spec.slice(2));
  else if (spec.startsWith('.')) base = resolve(dirname(join(MOBILE, from)), spec);
  else return null;
  for (const c of [`${base}.tsx`, `${base}.ts`, join(base, 'index.tsx'), join(base, 'index.ts')]) {
    if (existsSync(c)) return c.slice(MOBILE.length + 1);
  }
  return null;
}

type Import = { names: string; spec: string; typeOnly: boolean };

function importsOf(rel: string): Import[] {
  const out: Import[] = [];
  for (const m of read(rel).matchAll(/import\s+(type\s+)?([\s\S]*?)\s+from\s+'([^']+)'/g)) {
    out.push({ typeOnly: !!m[1], names: m[2], spec: m[3] });
  }
  // Re-exports, so a barrel (`components/pool-detail/index.ts`) leads on to its files.
  for (const m of read(rel).matchAll(/export\s+(type\s+)?\{[^}]*\}\s+from\s+'([^']+)'/g)) {
    out.push({ typeOnly: !!m[1], names: '', spec: m[2] });
  }
  return out;
}

/** The body of `renderTab` — what each tab page actually renders. */
function renderTabBody(): string {
  const src = read(PAGE);
  const start = src.indexOf('function renderTab(');
  const end = src.indexOf('\n  }\n', start);
  if (start < 0 || end < 0) throw new Error(`renderTab not found in ${PAGE}`);
  return src.slice(start, end);
}

/** The file each tab component comes from, following the barrel when it goes through one. */
function tabFiles(): string[] {
  const body = renderTabBody();
  const tags = new Set([...body.matchAll(/<([A-Z][A-Za-z]+)/g)].map((m) => m[1]));
  // `MemoX` is `memo(X)`, declared at the top of the page.
  const names = [...tags].map((t) => (t.startsWith('Memo') ? t.slice(4) : t));
  const pageImports = importsOf(PAGE).filter((i) => !i.typeOnly);
  const files = new Set<string>();
  for (const name of names) {
    const imp = pageImports.find((i) => new RegExp(`\\b${name}\\b`).test(i.names));
    if (!imp) continue; // declared in the page itself
    let file = resolveImport(PAGE, imp.spec);
    if (file && /index\.tsx?$/.test(file)) {
      const re = new RegExp(`export\\s*\\{[^}]*\\b${name}\\b[^}]*\\}\\s*from\\s*'([^']+)'`);
      const m = read(file).match(re);
      file = m ? resolveImport(file, m[1]) : null;
    }
    if (file) files.add(file);
  }
  return [...files];
}

/** Every local file a tab can render, following imports from the tab components down. */
function reachable(starts: string[]): Set<string> {
  const seen = new Set<string>();
  const queue = [...starts];
  while (queue.length) {
    const f = queue.pop()!;
    if (seen.has(f)) continue;
    seen.add(f);
    for (const i of importsOf(f)) {
      if (i.typeOnly) continue;
      const r = resolveImport(f, i.spec);
      if (r && !seen.has(r)) queue.push(r);
    }
  }
  return seen;
}

/** Each opening tag of `<name …>`, to its closing `>` — braces counted, so `=>` inside a prop is not the end. */
function openingTags(src: string, name: string): { line: number; tag: string }[] {
  const out: { line: number; tag: string }[] = [];
  const re = new RegExp(`<${name.replace('.', '\\.')}\\b`, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    let depth = 0;
    let i = m.index + 1;
    for (; i < src.length; i++) {
      const c = src[i];
      if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth === 0) break;
    }
    out.push({ line: src.slice(0, m.index).split('\n').length, tag: src.slice(m.index, i + 1) });
  }
  return out;
}

const PLAIN = ['ScrollView', 'FlatList', 'SectionList'];
/** React Native's `Animated` and Reanimated's both wrap React Native's own scroller. */
const ANIMATED = ['Animated.ScrollView', 'Animated.FlatList'];

/** Sideways scrollers in this source that are not gesture-handler's, as `line name`. */
function plainSidewaysScrollers(src: string): string[] {
  const fromGestureHandler = (n: string) =>
    new RegExp(`import\\s*\\{[^}]*\\b${n}\\b[^}]*\\}\\s*from\\s*'react-native-gesture-handler'`).test(src);
  const hits: string[] = [];
  for (const name of [...PLAIN, ...ANIMATED]) {
    if (PLAIN.includes(name) && fromGestureHandler(name)) continue;
    for (const { line, tag } of openingTags(src, name)) {
      if (/\bhorizontal\b(?!\s*=\s*\{\s*false\s*\})/.test(tag)) hits.push(`${line} ${name}`);
    }
  }
  return hits;
}

describe('sideways scrollers inside pool tabs use gesture-handler', () => {
  const tabs = tabFiles();
  const files = reachable(tabs);

  it('finds the tabs and what they render (the scan is not looking at nothing)', () => {
    expect(tabs).toContain('components/pool-detail/LmsEntriesTab.tsx');
    expect(tabs).toContain('components/pool-detail/FormTab.tsx');
    expect(tabs).toContain('components/pool-detail/SettingsTab.tsx');
    expect(files.size).toBeGreaterThan(tabs.length);
  });

  it('flags a plain one and passes gesture-handler’s (the detector works)', () => {
    const plain = `import { ScrollView } from 'react-native';\n<ScrollView\n  onScroll={(e) => go(e)}\n  horizontal\n>`;
    const animated = `<Animated.ScrollView horizontal pagingEnabled>`;
    const vertical = `import { ScrollView } from 'react-native';\n<ScrollView horizontal={false}>`;
    const gesture = `import { ScrollView as GestureScrollView } from 'react-native-gesture-handler';\n<GestureScrollView horizontal>`;
    const ghDirect = `import { ScrollView } from 'react-native-gesture-handler';\n<ScrollView horizontal>`;
    expect(plainSidewaysScrollers(plain)).toEqual(['2 ScrollView']);
    expect(plainSidewaysScrollers(animated)).toEqual(['1 Animated.ScrollView']);
    expect(plainSidewaysScrollers(vertical)).toEqual([]);
    expect(plainSidewaysScrollers(gesture)).toEqual([]);
    expect(plainSidewaysScrollers(ghDirect)).toEqual([]);
  });

  it('no file a pool tab renders scrolls sideways with React Native’s own scroller', () => {
    const hits = [...files]
      .sort()
      .flatMap((f) => plainSidewaysScrollers(read(f)).map((h) => `${f}:${h}`));
    expect(hits).toEqual([]);
  });
});
