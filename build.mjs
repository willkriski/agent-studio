import { planExample } from './src/planning.mjs'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { createLead } from './src/lead.mjs'
import { createProjectReview } from './src/project-review.mjs'
import { createReplay } from './src/replay.mjs'
import { createDispatcher } from './samples/dispatch.mjs'
import input from './samples/motion.json' with { type: 'json' }

// Bundle only reviewed, dependency-free functions and the synthetic fixture.
const read = path => readFile(new URL(path, import.meta.url), 'utf8')
const runtime = [createLead, createProjectReview, createReplay, createDispatcher, planExample]
  .map(fn => fn.toString()).join('\n')
const fixture = JSON.stringify(input).replaceAll('<', '\\u003c')
const app = [runtime, 'const input = ' + fixture, await read('web/app.js')].join('\n')
const css = await read('web/style.css')
const html = (await read('web/index.html'))
  .replace('/* style */', () => css)
  .replace('/* application */', () => app)
await mkdir('dist', { recursive: true })
await writeFile('dist/index.html', html)
console.log('Open dist/index.html in a browser.')
