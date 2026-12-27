const fs = require('node:fs')
const dir = 'nodes/GenXQR'
fs.mkdirSync('dist/' + dir, { recursive: true })
for (const file of ['GenXQR.svg', 'GenXQR.node.json']) {
  fs.copyFileSync(dir + '/' + file, 'dist/' + dir + '/' + file)
}
