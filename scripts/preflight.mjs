import { readFileSync, readdirSync, existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import path from 'node:path'

const read = (f) => readFileSync(f, 'utf8')
const pkg = JSON.parse(read('package.json'))
assert.equal(pkg.private, true)
const license = read('LICENSE').trim()
assert.equal(pkg.license, 'MIT')
assert.ok(license.startsWith('MIT License\n') || license.startsWith('MIT License\r\n'))
assert.ok(license.includes('Copyright (c) 2026 zakuzakuro22-boop'))
assert.deepEqual(Object.keys(pkg.dependencies), ['fraction.js'])
const lock = JSON.parse(read('package-lock.json'))
assert.equal(lock.packages[''].license, pkg.license)
assert.equal(lock.packages['node_modules/fraction.js'].version, '5.3.4')
assert.equal(lock.packages['node_modules/fraction.js'].license, 'MIT')
for (const [key, dep] of Object.entries(lock.packages)) {
  if (!key) continue
  assert.ok(['MIT', 'Apache-2.0'].includes(dep.license), 'review license: ' + key)
  assert.ok(dep.resolved.startsWith('https://registry.npmjs.org/'), 'review source: ' + key)
  assert.ok(dep.integrity.startsWith('sha512-'), 'review integrity: ' + key)
}
for (const source of ['node_modules/fraction.js/LICENSE', 'node_modules/esbuild/LICENSE.md']) {
  const notice = read(source).trim().replaceAll('\r\n', '\n')
  assert.ok(notice.startsWith('MIT License\n'))
  for (const file of [
    'dist/cuespindle.global.js',
    'dist/THIRD_PARTY_NOTICES.txt',
    'THIRD_PARTY_NOTICES.md',
  ]) {
    assert.ok(
      read(file).replaceAll('\r\n', '\n').includes(notice),
      'license missing for ' + source + ' in ' + file,
    )
  }
}
const siteFiles = [
  'index.html',
  'style.css',
  'app.js',
  'cuespindle.global.js',
  'THIRD_PARTY_NOTICES.txt',
  'LICENSE.txt',
]
assert.deepEqual(readdirSync('_site').sort(), siteFiles.sort())
for (const file of ['cuespindle.global.js', 'THIRD_PARTY_NOTICES.txt']) {
  assert.equal(read('_site/' + file), read('dist/' + file))
}
assert.equal(read('_site/LICENSE.txt'), read('LICENSE'))
assert.ok(read('_site/cuespindle.global.js').includes(license.replaceAll('\r\n', '\n')))
const files = []
function visit(dir) {
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const f = path.posix.join(dir, item.name)
    if (['.git', 'node_modules', '.cache', '.local'].includes(f)) continue
    assert.ok(!item.isSymbolicLink(), 'review link: ' + f)
    if (item.isDirectory()) visit(f)
    else files.push(f)
  }
}
visit('.')
const suspect = {
  credential:
    /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:gh[pousr]_\w{25,}|github_pat_\w{30,}|sk-[\w-]{24,}|(?:AKIA|ASIA)[A-Z0-9]{16}|AIza[\w-]{33,}|npm_\w{24,}|xox[baprs]-[\w-]{12,})/,
  assignment:
    /(?:api[_-]?key|auth[_-]?token|password|client[_-]?secret|access[_-]?key)["']?\s*[:=]\s*["'][^\s"']{6,}/i,
  credentialURL: /https?:\/\/[^\s/"'<>]{1,100}@[a-z\d.-]+/i,
  profile: /(?:[a-z]:[\\/]+Users[\\/]+|\/(?:home|Users)\/)[^\\/\s]+/i,
  email: /[\w.+-]{1,64}@[\w.-]{1,96}\.[A-Za-z]{2,12}\b/,
  provider:
    /(?:AIza[\w-]{33,}|glpat-[\w-]{16,}|eyJ[\w-]{10,}\.eyJ[\w-]{8,}\.[\w-]{10,}|Bearer [\w.-]{20,})/,
  asset: /;base64,[a-z0-9+/]{20,}|iVBORw0KGgo[A-Za-z0-9+/]{10,}/i,
}
let links = 0
for (const f of files) {
  assert.ok(
    /\.(?:md|txt|m?js|ts|json|html|css|yml)$|^(?:LICENSE|\.gitignore|\.gitattributes)$/.test(f),
    'review file: ' + f,
  )
  assert.ok(
    !/(^|\/)(?:\.env|.*\.(?:pem|key|p12|pfx)|credentials[.-]|secrets?[.-])/i.test(f),
    'review filename: ' + f,
  )
  const s = read(f)
  assert.ok(!s.includes('\0') && !s.includes('\ufffd'), 'binary or encoding: ' + f)
  for (const [key, pattern] of Object.entries(suspect))
    assert.ok(!pattern.test(s), 'review ' + key + ' in ' + f)
  if (f.endsWith('.md'))
    for (const [, url] of s.matchAll(/\]\(([^)]+)\)/g)) {
      if (url.startsWith('https://')) continue
      assert.ok(existsSync(path.resolve(path.dirname(f), url)), 'broken link in ' + f)
      links++
    }
}
console.log(
  'PASS local review:',
  files.length,
  'text files,',
  links,
  'local references,',
  Object.keys(lock.packages).length - 1,
  'locked entries',
)
