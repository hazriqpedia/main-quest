import { dataPaths } from '../../core/paths.ts'
import { lifeFacts } from './pipeline.ts'

try {
  const paths = dataPaths()
  console.log(JSON.stringify(lifeFacts(paths), null, 2))
  console.log(`Written: ${paths.lifeFacts}`)
} catch (error) {
  console.error((error as Error).message)
  process.exitCode = 1
}
