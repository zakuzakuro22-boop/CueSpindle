import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'

for (const file of ['README.md', 'README.ja.md']) {
  const doc = readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
  const examples = [...doc.matchAll(/^```js\n([\s\S]*?)^```$/gm)]
  assert.equal(examples.length, 1, file)
  const result = spawnSync(process.execPath, ['--input-type=module'], {
    input: examples[0][1],
    encoding: 'utf8',
    timeout: 10000,
  })
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(result.stdout.trim().split(/\r?\n/), ['1001', '60000', '11 12', '125/3', 'true'])
  console.log('PASS', file, 'example, 5 outputs')
}
