import { globSync, readFileSync } from 'node:fs'
import { join, posix } from 'node:path'
import ts from 'typescript'
import { compileTemplate, parse } from 'vue/compiler-sfc'
import { checkMap, checkCycles, runtimeImports } from './graph-check.mjs'

const root = join(import.meta.dirname, '..')
const sources = [
  'apps/{site,pwa}/src/**/*.{vue,ts,js,mjs,css}',
  'packages/shared/**/*.{vue,ts,js,mjs,css}',
  'apps/site/render.mjs',
]
const files = globSync(sources, { cwd: root })
  .map((file) => file.replaceAll('\\', '/'))
  .sort()
const paths = new Set(files)

function importsOf(file, runtimeOnly = false) {
  let code = readFileSync(join(root, file), 'utf8')
  const dependencies = new Set()
  function add(specifier) {
    if (!specifier?.startsWith('.')) return
    const path = posix.join(posix.dirname(file), specifier)
    const target = [path, path + '.ts', path + '.js', path + '/index.ts'].find((p) => paths.has(p))
    if (target) dependencies.add(target)
  }
  if (file.endsWith('.css')) {
    for (const match of code
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .matchAll(/@import\s+(?:url\(\s*)?["']([^"']+)["']/gi))
      add(match[1])
    return [...dependencies].sort()
  }
  if (file.endsWith('.vue')) {
    const { descriptor, errors } = parse(code, { filename: file })
    if (errors.length) throw new Error(file + ' — ' + errors.join(', '))
    // vue-tsc alone can miss invalid inline event expressions after formatting.
    if (runtimeOnly && descriptor.template) {
      const template = compileTemplate({
        id: file,
        filename: file,
        source: descriptor.template.content,
        compilerOptions: { expressionPlugins: ['typescript'] },
      })
      if (template.errors.length) throw new Error(file + ' — ' + template.errors.join(', '))
    }
    const scripts = [descriptor.script, descriptor.scriptSetup]
    for (const block of [...scripts, ...descriptor.styles]) add(block?.src)
    code = scripts.map((block) => block?.content).join('\n')
  }
  // Includes type imports, re-exports and literal import() calls in the routers.
  if (runtimeOnly) {
    for (const name of runtimeImports(code)) add(name)
  } else {
    for (const ref of ts.preProcessFile(code, true, true).importedFiles) add(ref.fileName)
  }
  return [...dependencies].sort()
}

const graph = new Map(files.map((file) => [file, importsOf(file)]))
const query = process.argv[2]?.replaceAll('\\', '/').replace(/^\.\//, '')

if (query === '--check') {
  checkMap(root, graph)
  checkCycles(new Map(files.map((file) => [file, importsOf(file, true)])))
  console.log('Carte vérifiée · ' + files.length + ' fichiers · aucun cycle à l’exécution')
} else if (query === '--json') {
  console.log(JSON.stringify(Object.fromEntries(graph)))
} else if (!query || query === '--help') {
  console.log('Carte du front dans AGENTS.md · ' + files.length + ' fichiers')
  console.log('pnpm graph <fichier>    ex. pnpm graph booking.ts')
  console.log('pnpm graph --json       fichier → imports locaux')
  console.log('pnpm check:graph        carte des agents et cycles')
} else {
  const matches = files.filter((file) => file === query || file.endsWith('/' + query))
  if (matches.length !== 1) {
    console.error(matches.length ? 'Précisez le chemin\n' + matches.join('\n') : 'Fichier inconnu · ' + query)
    process.exitCode = 1
  } else {
    const [file] = matches
    const users = files.filter((source) => graph.get(source).includes(file))
    console.log(file)
    for (const source of users) console.log('  ← ' + source)
    for (const target of graph.get(file)) console.log('  → ' + target)
    console.log('← importé par   → importe   · types inclus')
  }
}
