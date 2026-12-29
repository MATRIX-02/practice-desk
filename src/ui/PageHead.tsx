import type { ReactNode } from 'react'
import type { GateLook, Place } from '../art/files'
import { Scene } from '../art/Scene'

/** A page's painting with its title, one line about it, and its actions. */
export function PageHead({ title, sub, place, gate, compact, children }: { title: ReactNode; sub?: ReactNode; place: Place; gate?: GateLook; /** For pages where the work matters more than the picture. */ compact?: boolean; children?: ReactNode }) {
  return (
    <>
      <Scene place={place} gate={gate} className={compact ? 'scene-low' : undefined} />
      <header className="page-body page-head" data-compact={compact || undefined}>
        <div>
          <h1 className="display">{title}</h1>
          {sub && <div className="page-sub">{sub}</div>}
        </div>
        {children && <div className="page-acts">{children}</div>}
      </header>
    </>
  )
}
