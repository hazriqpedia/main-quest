import { dataPaths } from '../../core/paths.ts'
import { importHealth } from './health-import.ts'

try {
  const paths = dataPaths()
  const activity = await importHealth(paths, process.argv[2])
  const count = (key: 'walk_min' | 'strength_min' | 'sleep_min' | 'wake' | 'steps') => activity.days.filter((d) => d[key]).length
  console.log(`Imported up to ${activity.through}: ${count('walk_min')} days with walking, ${count('strength_min')} with strength work, ${count('sleep_min')} nights of sleep (${count('wake')} with a time of waking), ${count('steps')} days with steps, ${activity.weigh_ins.length} weigh-ins.`)
  console.log(`Written: ${paths.activity}`)
} catch (error) {
  console.error((error as Error).message)
  process.exitCode = 1
}
