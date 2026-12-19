import assert from 'node:assert/strict'
import { existsSync, globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'

// Keep Vue template imports even if the script itself never references them.
export function runtimeImports(code) {
  const imports = []
  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      const clause = node.importClause
      if (!node.moduleSpecifier || node.isTypeOnly || clause?.isTypeOnly) return
      const names = (clause?.namedBindings ?? node.exportClause)?.elements
      if (!clause?.name && names?.length && names.every((name) => name.isTypeOnly)) return
      imports.push(node.moduleSpecifier.text)
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const [name] = node.arguments
      if (name && ts.isStringLiteralLike(name)) imports.push(name.text)
    }
    ts.forEachChild(node, visit)
  }
  visit(ts.createSourceFile('module.ts', code, ts.ScriptTarget.Latest))
  return imports
}

export function checkCycles(graph) {
  const done = new Set()
  const path = []
  function visit(file) {
    if (done.has(file)) return
    const index = path.indexOf(file)
    if (index >= 0) throw new Error('Cycle détecté · ' + [...path.slice(index), file].join(' → '))
    path.push(file)
    for (const dependency of graph.get(file)) visit(dependency)
    path.pop()
    done.add(file)
  }
  for (const file of graph.keys()) visit(file)
}

export function checkMap(root, graph) {
  const doc = readFileSync(join(root, 'AGENTS.md'), 'utf8')
  const files = [...graph.keys()]
  const nodes = new Map()
  const diagram = doc.match(/\x60{3}mermaid\s+flowchart LR\s+([\s\S]+?)\x60{3}/)?.[1]
  assert(diagram, 'Schéma Mermaid introuvable dans AGENTS.md')
  const edges = diagram.replace(/(\w+)\["([^"]+)"\]/g, (_, id, label) => {
    const suffix = label.replace('Site · ', 'site/src/').replace('PWA · ', 'pwa/src/')
    const matches = files.filter((file) => file.endsWith('/' + suffix))
    assert.equal(matches.length, 1, 'Module introuvable ou ambigu · ' + label)
    nodes.set(id, matches[0])
    return id
  })
  for (const line of edges.trim().split(/\r?\n/)) {
    if (!line.trim()) continue
    const match = line.trim().match(/^(\w+)\s+-->\s+(\w+)$/)
    assert(
      match && graph.get(nodes.get(match[1]))?.includes(nodes.get(match[2])),
      'Flèche invalide · ' + line,
    )
  }
  for (const [, path] of doc.matchAll(/\]\(([^)#]+)/g)) {
    assert(existsSync(join(root, path)), 'Lien introuvable · ' + path)
  }
  const scenarios = globSync('tests/*.spec.mjs', { cwd: root })
    .map((file) => readFileSync(join(root, file), 'utf8'))
    .join('\n')
  for (const [, filter] of doc.matchAll(/« ([^»]+) »/g)) {
    assert(scenarios.includes(filter), 'Scénario introuvable · ' + filter)
  }
  for (const row of doc.split(/\r?\n/).filter((line) => line.startsWith('| ') && line.includes(']('))) {
    const tests = row.split('|').at(-2)
    for (const name of tests.split(/, | et /).map((name) => name.trim())) {
      if (name === 'build' || name.startsWith('«') || name.startsWith('[')) continue
      assert(
        existsSync(join(root, 'apps/pwa/tests', name + '.test.mjs')),
        'Test unitaire introuvable · ' + name,
      )
    }
  }
}
