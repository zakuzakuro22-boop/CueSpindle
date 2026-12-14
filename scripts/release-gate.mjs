import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
const read = (file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n').trim()
const pkg = JSON.parse(read('package.json'))
const lock = JSON.parse(read('package-lock.json'))
// Fail closed: a release decision is deliberately separate from passing CI.
// Hash of the approved MIT text and holder, with LF line endings and trimmed edges.
// Re-review the exact text if the holder or year changes.
const approved = '672ad2c7797db08cb56976a65abfe57dd9c43261998c0269d729bbccdd7fe095'
const current = createHash('sha256').update(read('LICENSE')).digest('hex')
const reasons = []
if (!pkg.private) reasons.push('The npm publication lock must stay on.')
if (pkg.license !== 'MIT' || lock.packages[''].license !== 'MIT')
  reasons.push('MIT has not been adopted in both manifests.')
if (current !== approved) reasons.push('The approved project license is missing or still a draft.')
for (const file of ['README.md', 'README.ja.md', 'docs/SAFETY.md', 'docs/RELEASE_NOTES_v0.1.0.md']) {
  if (read(file).includes('<!-- release:pending -->')) reasons.push('Awaiting final review: ' + file)
}
if (reasons.length) {
  console.error('NOT READY FOR PUBLICATION\n' + reasons.join('\n'))
  process.exitCode = 1
} else console.log('License and metadata checks passed. Separate owner approval is still required.')
