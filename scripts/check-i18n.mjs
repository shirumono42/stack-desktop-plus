// Checks the Japanese translation against the source.
//   node scripts/check-i18n.mjs [path-prefix ...]
// Errors: a t()/tNode() key without a translation, a non-literal key, two
// dictionaries disagreeing, or mismatched {placeholders}.
// "possible untranslated" lists UI text outside t(); add `i18n-ignore` in a
// comment on that line when it is meant to stay as it is.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('..', import.meta.url));
const only = process.argv.slice(2).map((p) => p.replaceAll('\\', '/'));

/** Names that read the same in Japanese. */
const KEEP = new Set([
  'Stack', 'Splice', 'MIDI', 'BPM', 'Tailscale', 'Funnel', 'FFmpeg', 'DM Mono',
  'Tauri 2 · React 18 · SQLite · Rust',
]);
const TEXT_PROPS = new Set([
  'title', 'aria-label', 'placeholder', 'label', 'description', 'alt', 'hint', 'hints', 'body',
  'message', 'subtitle', 'heading', 'tooltip',
]);

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const rel = (path) => relative(root, path).split(sep).join('/');
const parse = (path) =>
  ts.createSourceFile(
    path,
    readFileSync(path, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    path.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
const placeholders = (s) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join(' ');
const isLiteral = (n) => ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n);

const errors = [];
const dictionary = new Map();

const dictDir = join(root, 'src/i18n/ja');
for (const path of walk(dictDir).filter((p) => !p.endsWith('index.ts'))) {
  const source = parse(path);
  const visit = (node) => {
    if (ts.isPropertyAssignment(node) && isLiteral(node.initializer)) {
      const key = ts.isComputedPropertyName(node.name) ? null : node.name.text;
      const value = node.initializer.text;
      const seen = dictionary.get(key);
      if (seen && seen.value !== value) {
        errors.push(`conflict: ${JSON.stringify(key)} is "${seen.value}" in ${seen.file} and "${value}" in ${rel(path)}`);
      }
      if (placeholders(key) !== placeholders(value)) {
        errors.push(`placeholders differ: ${rel(path)} ${JSON.stringify(key)} -> ${JSON.stringify(value)}`);
      }
      dictionary.set(key, { value, file: rel(path) });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}

const untranslated = [];
let keys = 0;

const files = walk(join(root, 'src')).filter(
  (p) =>
    /\.tsx?$/.test(p) &&
    !/\.(test|d)\.tsx?$/.test(p) &&
    !rel(p).startsWith('src/i18n/') &&
    (only.length === 0 || only.some((prefix) => rel(p).startsWith(prefix))),
);

for (const path of files) {
  const source = parse(path);
  const lines = source.text.split('\n');
  const at = (node) => source.getLineAndCharacterOfPosition(node.getStart()).line;
  const ignored = (node) => lines[at(node)].includes('i18n-ignore');

  const suspect = (node, text) => {
    const trimmed = text.replace(/&\w+;/g, ' ').trim();
    if (!/[A-Za-z]{2,}/.test(trimmed) || KEEP.has(trimmed) || ignored(node)) return;
    untranslated.push(`${rel(path)}:${at(node) + 1}: ${JSON.stringify(trimmed.slice(0, 90))}`);
  };

  /** Strings an expression can evaluate to. */
  const results = (node) => {
    if (!node) return;
    if (isLiteral(node)) suspect(node, node.text);
    else if (ts.isTemplateExpression(node)) {
      suspect(node, [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join(' '));
      node.templateSpans.forEach((s) => results(s.expression));
    } else if (ts.isConditionalExpression(node)) {
      results(node.whenTrue);
      results(node.whenFalse);
    } else if (ts.isBinaryExpression(node)) {
      const op = node.operatorToken.kind;
      if (op === ts.SyntaxKind.AmpersandAmpersandToken) results(node.right);
      else if (
        op === ts.SyntaxKind.BarBarToken ||
        op === ts.SyntaxKind.QuestionQuestionToken ||
        op === ts.SyntaxKind.PlusToken
      ) {
        results(node.left);
        results(node.right);
      }
    } else if (ts.isParenthesizedExpression(node)) results(node.expression);
    else if (ts.isArrayLiteralExpression(node)) node.elements.forEach(results);
  };

  const visit = (node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && /^(t|tNode)$/.test(node.expression.text)) {
      const [first] = node.arguments;
      if (first && isLiteral(first)) {
        keys += 1;
        if (!dictionary.has(first.text)) {
          errors.push(`missing: ${rel(path)}:${at(node) + 1} ${JSON.stringify(first.text)}`);
        }
      } else if (first && !lines[at(node)].includes('i18n-dynamic')) {
        errors.push(`non-literal key: ${rel(path)}:${at(node) + 1}`);
      }
    } else if (ts.isJsxText(node)) {
      suspect(node, node.text);
    } else if (ts.isJsxAttribute(node) && TEXT_PROPS.has(node.name.getText())) {
      const init = node.initializer;
      if (init) results(ts.isJsxExpression(init) ? init.expression : init);
    } else if (ts.isJsxExpression(node) && !ts.isJsxAttribute(node.parent)) {
      results(node.expression);
    } else if (ts.isPropertyAssignment(node) && TEXT_PROPS.has(node.name.getText().replace(/['"]/g, ''))) {
      results(node.initializer);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}

if (untranslated.length) console.log(`possible untranslated (${untranslated.length}):\n  ${untranslated.join('\n  ')}`);
if (errors.length) console.log(`errors (${errors.length}):\n  ${errors.join('\n  ')}`);
console.log(`${files.length} files, ${keys} t() calls, ${dictionary.size} translations, ${errors.length} errors, ${untranslated.length} possible untranslated`);
process.exit(errors.length ? 1 : 0);
