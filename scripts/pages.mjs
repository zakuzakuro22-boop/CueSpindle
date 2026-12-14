import { mkdir, readFile, writeFile, readdir, lstat } from 'node:fs/promises'
import assert from 'node:assert/strict'

// A flat, relative site works below a GitHub project path as well as offline.
const files = new Map([
  ['index.html', 'demo/index.html'],
  ['app.js', 'demo/app.js'],
  ['style.css', 'demo/style.css'],
  ['cuespindle.global.js', 'dist/cuespindle.global.js'],
  ['THIRD_PARTY_NOTICES.txt', 'dist/THIRD_PARTY_NOTICES.txt'],
  ['LICENSE.txt', 'LICENSE'],
])
await mkdir('_site', { recursive: true })
assert.ok((await lstat('_site')).isDirectory(), 'unexpected site directory')
for (const entry of await readdir('_site', { withFileTypes: true })) {
  assert.ok(entry.isFile() && files.has(entry.name), 'Unexpected file in _site: ' + entry.name)
}
for (const [name, source] of files) {
  let text = await readFile(source, 'utf8')
  if (name === 'index.html') {
    text = text
      .replaceAll('../dist/', './')
      .replace('../LICENSE', './LICENSE.txt')
      .replaceAll("'self' file:", "'self'")
    for (const [, url] of text.matchAll(/(?:src|href)="([^"]+)"/g)) {
      assert.ok(files.has(url.replace(/^\.\//, '')), 'unresolved site asset: ' + url)
    }
  }
  await writeFile('_site/' + name, text)
}
console.log('Prepared ' + files.size + ' files for Pages in _site/ (local only)')
