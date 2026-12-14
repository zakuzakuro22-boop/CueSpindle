import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const read = async (file) => (await readFile(file, 'utf8')).replaceAll('\r\n', '\n').trim()
const pkg = JSON.parse(await read('package.json'))
const license = await read('LICENSE')
const fraction = await read('node_modules/fraction.js/LICENSE')
const esbuild = await read('node_modules/esbuild/LICENSE.md')
assert.ok(fraction.includes('Copyright (c) 2025 Robert Eisele'))
assert.ok(esbuild.includes('Copyright (c) 2020 Evan Wallace'))
const notices = [
  'Fraction.js ' + pkg.dependencies['fraction.js'] + '\n' + fraction,
  'esbuild ' + pkg.devDependencies.esbuild + ' (generated helpers)\n' + esbuild,
]
const banner = ['FrameSync Engine ' + pkg.version + '\n' + license, ...notices]
  .map((s) => '/*! ' + s + '\n*/')
  .join('\n')
const { metafile } = await build({
  entryPoints: ['dist/index.js'],
  bundle: true,
  metafile: true,
  outfile: 'dist/framesync.global.js',
  globalName: 'FrameSync',
  format: 'iife',
  target: 'es2022',
  legalComments: 'inline',
  banner: { js: banner },
})
const inputs = Object.keys(metafile.inputs).sort()
assert.deepEqual(inputs, ['dist/index.js', 'dist/time.js', 'node_modules/fraction.js/dist/fraction.mjs'])
console.log('Browser inputs:', inputs.join(', '))
await writeFile('dist/THIRD_PARTY_NOTICES.txt', notices.join('\n\n') + '\n')
