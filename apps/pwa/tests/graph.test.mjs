import assert from 'node:assert/strict'
import test from 'node:test'
import { checkCycles, runtimeImports } from '../../../scripts/graph-check.mjs'

test('le graphe à l’exécution distingue les types, les réexports et les vues chargées à la demande', () => {
  const code = `
    import type { A } from './a'
    import { type B } from './b'
    export type { C } from './c'
    export { type D } from './d'
    import { type E, render } from './e'
    import View from './View.vue'
    export * from './shared'
    const lazy = () => import('./Lazy.vue')
  `
  assert.deepEqual(runtimeImports(code), ['./e', './View.vue', './shared', './Lazy.vue'])
  const graph = new Map([
    ['a', ['b', 'c']],
    ['b', ['c']],
    ['c', []],
  ])
  checkCycles(graph)
  graph.get('c').push('b')
  assert.throws(() => checkCycles(graph), /b → c → b/)
})
