import {build} from 'esbuild'
import {copyFile,access} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'

const root = fileURLToPath(new URL('.', import.meta.url))
const src = join(root, 'src')
// The pre-exported district stays in place. Rebuild the browser client only.
await access(join(root, 'media', 'index.js'))
await build({
  entryPoints: [join(src,'main.js')],
  bundle: true,
  format: 'iife',
  target: ['es2021'],
  minify: true,
  loader: {'.glsl':'text'},
  legalComments: 'linked',
  outfile: join(root, 'core.js')
})
for (const file of ['index.html', 'walk.css', 'mark.svg']) {
  await copyFile(join(src, file), join(root, file))
}
console.log('Ready to open index.html')
