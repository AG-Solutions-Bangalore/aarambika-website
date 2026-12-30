import clsx from 'clsx'
import gardenRevealStyles from './GardenReveal.module.css'
import { lazy, Suspense, useEffect } from 'react'
import type { IntroPhase } from '../../../lib/scroll'

export type SceneProps = {
  onReady?: (ready: boolean) => void
  onSceneReady?: () => void
  onPhase?: (phase: IntroPhase) => void
  onProgress?: (fraction: number | null) => void
  onError?: (message: string) => void
  revealed?: boolean
}

function Still({ onReady, onError }: SceneProps) {
  useEffect(() => {
    onError?.('Unable to load the 3D scene module. Please check your connection and retry.')
    onReady?.(false)
  }, [onReady, onError])
  return <div className={clsx(gardenRevealStyles.heroScene, gardenRevealStyles.gardenStill)} />
}

const Scene = lazy(() => import('./FacadeExperience')
  .then(module => ({ default: module.FacadeExperience }))
  .catch(() => ({ default: Still })))

export function Facade(props: SceneProps) {
  return <Suspense fallback={null}><Scene {...props}/></Suspense>
}
