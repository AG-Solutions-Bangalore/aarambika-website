import { useEffect } from 'react'
import sharedStyles from './modules/home/components/Shared.module.css'
import { magnetize } from './lib/sheryMotion'

import HomePage from './modules/home/pages/HomePage'
import { useMotionPrefs } from './hooks/useMotionPrefs'
import { useSmoothScroll } from './hooks/useSmoothScroll'

export default function App() {
  const { reducedMotion } = useMotionPrefs()
  useSmoothScroll(reducedMotion)
  useEffect(() => { magnetize() }, [])

  return (
    <div className={sharedStyles.appShell}>


      <HomePage />

    </div>
  )
}
