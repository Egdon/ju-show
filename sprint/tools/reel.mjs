// A local browser is used for real rendering. The encoding pass stays offline.
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
const args = process.argv.slice(2)
if (args[0] === '--encode' || args[0] === '--album') {
  if (!args[1]) throw Error('Provide the captured frame directory')
  const result = spawnSync(
    'python',
    ['tools/' + (args[0] === '--album' ? 'album.py' : 'film.py'), resolve(args[1]), ...args.slice(2)],
    {
      stdio: 'inherit',
      env: { ...process.env, OPENBLAS_NUM_THREADS: '1', OMP_NUM_THREADS: '2' },
    },
  )
  if (result.error) throw result.error
  process.exitCode = result.status ?? 1
} else {
  process.argv[2] = 'reel'
  await import('./studio.mjs')
}
