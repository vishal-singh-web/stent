const bytenode = require('bytenode')
const fs = require('node:fs')
const path = require('node:path')

async function main() {
  const mainFile = path.resolve(__dirname, '../out/main/index.cjs')
  const bytecodeFile = path.resolve(__dirname, '../out/main/index.jsc')

  if (!fs.existsSync(mainFile)) {
    throw new Error('Build output not found. Run npm run build before npm run protect:main.')
  }

  await bytenode.compileFile({
    filename: mainFile,
    output: bytecodeFile,
    electron: true,
    compileAsModule: true
  })

  fs.writeFileSync(
    mainFile,
    [
      "'use strict'",
      "require('bytenode')",
      "require('./index.jsc')",
      ''
    ].join('\n')
  )

  console.log(`Protected Electron main process: ${path.relative(process.cwd(), bytecodeFile)}`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
