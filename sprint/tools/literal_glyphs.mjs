import ts from 'typescript'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Include operators and CJK in runtime literals (including template chunks),
// without bloating the subset with Markdown, comments or tools.
const root = fileURLToPath(new URL('../src/', import.meta.url))
const glyphs = new Set()
function visit(node) {
  if (
    ts.isStringLiteralLike(node) ||
    ts.isTemplateHead(node) ||
    ts.isTemplateMiddle(node) ||
    ts.isTemplateTail(node)
  )
    for (const ch of node.text) if (ch.codePointAt(0) > 127 && ch.trim()) glyphs.add(ch)
  ts.forEachChild(node, visit)
}
for (const name of readdirSync(root, { recursive: true })) {
  if (!name.endsWith('.ts') || name.endsWith('.d.ts')) continue
  visit(ts.createSourceFile(name, readFileSync(join(root, name), 'utf8'), ts.ScriptTarget.ESNext))
}
process.stdout.write([...glyphs].sort().join(''))
