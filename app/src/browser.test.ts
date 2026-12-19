/**
 * The screens run in a browser, where Node's modules do not exist: one import of them, however far
 * down, and the page stays blank. The other tests run in Node, so only this one would notice.
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const ROOT = resolve(import.meta.dirname, '..', '..')

/** What a file pulls in when it runs. Type-only imports are gone by then. */
function runtimeImports(path: string): string[] {
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, false)
  return source.statements.flatMap((node) => {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause
      const named = clause?.namedBindings && ts.isNamedImports(clause.namedBindings) ? clause.namedBindings.elements : undefined
      if (clause?.phaseModifier === ts.SyntaxKind.TypeKeyword || (named && !clause?.name && named.every((n) => n.isTypeOnly))) return []
    } else if (!ts.isExportDeclaration(node) || node.isTypeOnly) return []
    const from = (node as ts.ImportDeclaration | ts.ExportDeclaration).moduleSpecifier
    return from && ts.isStringLiteral(from) ? [from.text] : []
  })
}

describe('what the browser loads', () => {
  it('never reaches a Node module', () => {
    const entry = join(ROOT, 'app/src/main.tsx')
    const seen = new Set([entry])
    const bad: string[] = []
    for (const file of seen) {
      for (const from of runtimeImports(file)) {
        if (from.startsWith('node:')) bad.push(`${relative(ROOT, file)} imports ${from}`)
        if (!from.startsWith('.') || !/\.tsx?$/.test(from)) continue
        const next = resolve(dirname(file), from)
        if (existsSync(next)) seen.add(next)
      }
    }
    // Guards the walk itself: if it stopped following imports, it would pass on anything.
    expect(seen.size).toBeGreaterThan(30)
    expect(bad).toEqual([])
  })
})
