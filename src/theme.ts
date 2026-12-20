export type ThemePref = 'light' | 'dark' | 'system'

export function getThemePref(): ThemePref {
  try {
    return (localStorage.getItem('pd:theme') as ThemePref) || 'system'
  } catch {
    return 'system'
  }
}

export function applyTheme(pref: ThemePref) {
  try {
    localStorage.setItem('pd:theme', pref)
  } catch {
    /* storage unavailable */
  }
  const dark = pref === 'dark' || (pref === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1b1b1b' : '#f7f7f7')
}
