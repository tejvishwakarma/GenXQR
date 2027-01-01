const assert = require('node:assert/strict')
const path = require('node:path')
const { n8n } = require('../package.json')

for (const file of [...n8n.nodes, ...n8n.credentials]) {
  const name = path.basename(file).split('.')[0]
  const Component = require(path.resolve(__dirname, '..', file))[name]
  const instance = new Component()
  assert.equal(instance.description?.name ?? instance.name, name, file)
  console.log('Loaded', name)
}
