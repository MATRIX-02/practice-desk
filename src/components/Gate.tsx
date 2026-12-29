import { useState, type ReactNode } from 'react'
import { Moon, Sun } from 'lucide-react'
import { Embers } from '../art/Embers'
import { LivingPicture } from '../art/LivingPicture'
import { PauseArt, Scene } from '../art/Scene'
import { posterArt } from '../art/files'
import { Wordmark } from '../layout/Wordmark'
import { applyTheme } from '../theme'

/** The sign-in screens: the poster, with the form on it. */
export function Gate({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')
  return (
    <div className="gate">
      <Scene place="gate" />
      <div className="hunter" data-aura="blue" aria-hidden><div className="hunter-frame"><LivingPicture picture={posterArt()} at={[0.5, 0.1]} /></div></div>
      <Embers count={34} />
      <header className="gate-bar">
        <Wordmark />
        <div className="flex gap-1">
          <button
            type="button"
            className="btn btn-icon btn-scene"
            aria-label={dark ? 'Switch to day' : 'Switch to night'}
            title={dark ? 'Switch to day' : 'Switch to night'}
            onClick={() => {
              setDark(!dark)
              applyTheme(dark ? 'light' : 'dark')
            }}
          >
            {dark ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
          </button>
          <PauseArt />
        </div>
      </header>
      <main className="gate-form">
        <div className="gate-words">
          <p className="display gate-line">You have been chosen as a player.</p>
          <p className="gate-sub">Your study plan is a tower of gates. Clear them, day by day, and level up.</p>
        </div>
        <div className="win opens">{children}</div>
      </main>
    </div>
  )
}
