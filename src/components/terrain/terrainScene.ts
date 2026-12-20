import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import gsap from 'gsap'

// Study Terrain: the plan as a contour landscape. One column per scheduled day (x = weekday,
// z = plan week). Column height and shade follow completion. A ripple ("wave") runs out from
// today; days with reviews due pulse gold as it passes. Renders on demand.

export interface TerrainDay {
  date: string
  week: number // 0-based plan week
  col: number // 0..6, Monday first
  done: number
  total: number
  status: 'todo' | 'started' | 'revisit' | 'done'
  late: boolean
  isToday: boolean
  reviewDue: boolean
}

export interface TerrainCallbacks {
  onHover(day: TerrainDay | null, x: number, y: number): void
  onPick(day: TerrainDay): void
  onWeekChange?(week: number): void
}

const SPACING = 1.15
const COLS = 7

interface Palette {
  bg: THREE.Color
  ink: THREE.Color
  paper: THREE.Color
  mid: THREE.Color
  gold: THREE.Color
  teal: THREE.Color
  red: THREE.Color
}

function cssColor(name: string, fallback: string): THREE.Color {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback
  // Resolve any CSS colour (including oklch) through a canvas.
  const c = document.createElement('canvas').getContext('2d')!
  c.fillStyle = '#000'
  c.fillStyle = v
  c.fillRect(0, 0, 1, 1)
  const [r, g, b] = c.getImageData(0, 0, 1, 1).data
  return new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace)
}

function readPalette(): Palette {
  return {
    bg: cssColor('--paper', '#f7f7f7'),
    ink: cssColor('--ink', '#1b1b1b'),
    paper: cssColor('--paper-raised', '#fdfdfd'),
    mid: cssColor('--track', '#e6e6e6'),
    gold: cssColor('--amber', '#f2b31b'),
    teal: cssColor('--teal', '#3dbbb0'),
    red: cssColor('--danger', '#c0392b'),
  }
}

/** Deterministic smooth noise so the landscape is organic but stable between visits. */
function noise(x: number, z: number) {
  return Math.sin(x * 0.9 + z * 0.37) * 0.5 + Math.sin(z * 0.61 - x * 0.43) * 0.35 + Math.sin(x * 1.7 + z * 1.3) * 0.15
}

export class TerrainScene {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera: THREE.PerspectiveCamera
  private controls: OrbitControls
  private cells!: THREE.InstancedMesh
  private ground!: THREE.Mesh
  private beacon!: THREE.Mesh
  private days: TerrainDay[] = []
  private weeks = 1
  private heights: number[] = []
  private palette: Palette
  private uniforms = {
    uWaveRadius: { value: -10 },
    uWaveOrigin: { value: new THREE.Vector2(0, 0) },
    uTime: { value: 0 },
    uSelWeek: { value: -1 },
    uInk: { value: new THREE.Color() },
    uPaper: { value: new THREE.Color() },
    uBg: { value: new THREE.Color() },
    uGold: { value: new THREE.Color() },
    uTeal: { value: new THREE.Color() },
    uFogNear: { value: 18 },
    uFogFar: { value: 60 },
  }
  private raycaster = new THREE.Raycaster()
  private pointer = new THREE.Vector2(2, 2)
  private dirty = true
  private raf = 0
  private animating = 0
  private hovered = -1
  private disposed = false
  private ro: ResizeObserver
  private mo: MutationObserver
  readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  constructor(
    private canvas: HTMLCanvasElement,
    private cb: TerrainCallbacks,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200)
    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.enableDamping = !this.reducedMotion
    this.controls.dampingFactor = 0.08
    this.controls.minPolarAngle = 0.25
    this.controls.maxPolarAngle = 1.25
    this.controls.minDistance = 6
    this.controls.maxDistance = 48
    this.controls.enablePan = true
    this.controls.screenSpacePanning = false
    this.controls.addEventListener('change', () => this.invalidate())
    this.palette = readPalette()
    this.applyPalette()

    canvas.addEventListener('pointermove', this.onMove)
    canvas.addEventListener('pointerleave', this.onLeave)
    canvas.addEventListener('click', this.onClick)
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(canvas)
    this.mo = new MutationObserver(() => {
      this.palette = readPalette()
      this.applyPalette()
      if (this.days.length) this.colorCells()
      this.invalidate()
    })
    this.mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    this.resize()
    this.loop()
  }

  private applyPalette() {
    const p = this.palette
    this.scene.background = p.bg
    this.uniforms.uInk.value.copy(p.ink)
    this.uniforms.uPaper.value.copy(p.paper)
    this.uniforms.uBg.value.copy(p.bg)
    this.uniforms.uGold.value.copy(p.gold)
    this.uniforms.uTeal.value.copy(p.teal)
  }

  private cellPos(d: { col: number; week: number }) {
    return new THREE.Vector3((d.col - (COLS - 1) / 2) * SPACING, 0, (d.week - (this.weeks - 1) / 2) * SPACING)
  }

  /** Ground elevation: smoothed weekly completion plus gentle noise (the "survey" contours). */
  private elevation(x: number, z: number) {
    const w = z / SPACING + (this.weeks - 1) / 2
    let acc = 0
    let wsum = 0
    for (let k = Math.max(0, Math.floor(w) - 3); k <= Math.min(this.weeks - 1, Math.ceil(w) + 3); k++) {
      const g = Math.exp(-((k - w) ** 2) / 4)
      acc += (this.heights[k] ?? 0) * g
      wsum += g
    }
    const progress = wsum ? acc / wsum : 0
    return progress * 1.6 + noise(x * 0.6, z * 0.35) * 0.35
  }

  setData(days: TerrainDay[], weeks: number) {
    this.days = days
    this.weeks = Math.max(1, weeks)
    const perWeek = Array.from({ length: this.weeks }, () => ({ d: 0, t: 0 }))
    for (const d of days) {
      perWeek[d.week].d += d.done
      perWeek[d.week].t += d.total
    }
    this.heights = perWeek.map((w) => (w.t ? w.d / w.t : 0))
    this.buildGround()
    this.buildCells()
    const today = days.find((d) => d.isToday) ?? days.find((d) => d.status !== 'done') ?? days[0]
    if (today) this.focusWeek(today.week, false)
    this.invalidate()
  }

  private buildGround() {
    if (this.ground) {
      this.scene.remove(this.ground)
      this.ground.geometry.dispose()
      ;(this.ground.material as THREE.Material).dispose()
    }
    const width = COLS * SPACING + 10
    const depth = this.weeks * SPACING + 14
    const geo = new THREE.PlaneGeometry(width, depth, 90, Math.min(400, Math.round(depth * 6)))
    geo.rotateX(-Math.PI / 2)
    const pos = geo.attributes.position as THREE.BufferAttribute
    const h = new Float32Array(pos.count)
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const edge = Math.min(1, Math.max(0, (Math.abs(x) - (COLS * SPACING) / 2) / 4))
      const y = this.elevation(x, z) * (1 - edge * 0.6) - edge * 0.8
      pos.setY(i, y)
      h[i] = y
    }
    geo.setAttribute('aHeight', new THREE.BufferAttribute(h, 1))
    geo.computeVertexNormals()
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      extensions: { derivatives: true } as never,
      vertexShader: /* glsl */ `
        attribute float aHeight;
        varying float vH;
        varying vec3 vWorld;
        varying vec3 vNormal;
        varying float vDepth;
        void main() {
          vH = aHeight;
          vec4 w = modelMatrix * vec4(position, 1.0);
          vWorld = w.xyz;
          vNormal = normalize(mat3(modelMatrix) * normal);
          vec4 mv = viewMatrix * w;
          vDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uInk; uniform vec3 uPaper; uniform vec3 uBg; uniform vec3 uTeal;
        uniform float uWaveRadius; uniform vec2 uWaveOrigin; uniform float uFogNear; uniform float uFogFar;
        uniform float uSelWeek;
        varying float vH; varying vec3 vWorld; varying vec3 vNormal; varying float vDepth;
        void main() {
          float k = 6.0;
          float f = vH * k;
          float d = abs(fract(f - 0.5) - 0.5) / fwidth(f);
          float line = 1.0 - min(d, 1.0);
          float major = 1.0 - min(abs(fract(vH * 1.5 - 0.5) - 0.5) / fwidth(vH * 1.5), 1.0);
          float light = 0.78 + 0.22 * max(dot(normalize(vNormal), normalize(vec3(0.4, 1.0, 0.3))), 0.0);
          vec3 base = mix(uBg, uPaper, 0.55) * light;
          vec3 col = mix(base, uInk, line * 0.16 + major * 0.22);
          float dist = distance(vWorld.xz, uWaveOrigin);
          float ring = smoothstep(0.9, 0.0, abs(dist - uWaveRadius)) * step(0.0, uWaveRadius);
          col = mix(col, uTeal, ring * 0.55);
          float fog = smoothstep(uFogNear, uFogFar, vDepth);
          gl_FragColor = vec4(mix(col, uBg, fog), 1.0);
          #include <colorspace_fragment>
        }`,
    })
    this.ground = new THREE.Mesh(geo, mat)
    this.scene.add(this.ground)
  }

  private buildCells() {
    if (this.cells) {
      this.scene.remove(this.cells)
      this.cells.geometry.dispose()
      ;(this.cells.material as THREE.Material).dispose()
    }
    if (this.beacon) {
      this.scene.remove(this.beacon)
      this.beacon.geometry.dispose()
      ;(this.beacon.material as THREE.Material).dispose()
    }
    const geo = new THREE.BoxGeometry(0.82, 1, 0.82)
    geo.translate(0, 0.5, 0)
    const n = this.days.length
    const due = new Float32Array(n)
    const week = new Float32Array(n)
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute float aDue; attribute float aWeek;
        varying vec3 vColor; varying vec3 vNormal; varying vec3 vWorld; varying float vDue; varying float vWeek; varying float vDepth;
        void main() {
          vColor = instanceColor;
          vDue = aDue; vWeek = aWeek;
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vWorld = w.xyz;
          vNormal = normalize(mat3(modelMatrix * instanceMatrix) * normal);
          vec4 mv = viewMatrix * w;
          vDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uGold; uniform vec3 uTeal; uniform vec3 uBg; uniform vec3 uInk;
        uniform float uWaveRadius; uniform vec2 uWaveOrigin; uniform float uTime; uniform float uSelWeek;
        uniform float uFogNear; uniform float uFogFar;
        varying vec3 vColor; varying vec3 vNormal; varying vec3 vWorld; varying float vDue; varying float vWeek; varying float vDepth;
        void main() {
          vec3 n = normalize(vNormal);
          float diff = max(dot(n, normalize(vec3(0.45, 1.0, 0.35))), 0.0);
          float top = step(0.9, n.y);
          vec3 col = vColor * (0.62 + 0.38 * diff) + top * 0.04;
          float dist = distance(vWorld.xz, uWaveOrigin);
          float reached = step(0.0, uWaveRadius) * step(dist, uWaveRadius);
          float pulse = 0.65 + 0.35 * sin(uTime * 5.0 - dist * 1.5);
          col = mix(col, uGold, vDue * reached * pulse);
          float ring = smoothstep(0.8, 0.0, abs(dist - uWaveRadius)) * step(0.0, uWaveRadius);
          col = mix(col, uTeal, ring * 0.45);
          float sel = 1.0 - step(0.5, abs(vWeek - uSelWeek));
          col = mix(col, mix(col, uInk, 0.25), sel * (1.0 - top) * 0.6);
          float fog = smoothstep(uFogNear, uFogFar, vDepth);
          gl_FragColor = vec4(mix(col, uBg, fog), 1.0);
          #include <colorspace_fragment>
        }`,
    })
    this.cells = new THREE.InstancedMesh(geo, mat, n)
    const m = new THREE.Matrix4()
    this.days.forEach((d, i) => {
      const p = this.cellPos(d)
      const ground = this.elevation(p.x, p.z)
      const frac = d.total ? d.done / d.total : 0
      const height = 0.14 + frac * 0.9 + (d.status === 'revisit' ? 0.25 : 0)
      m.compose(new THREE.Vector3(p.x, ground - 0.05, p.z), new THREE.Quaternion(), new THREE.Vector3(1, height, 1))
      this.cells.setMatrixAt(i, m)
      due[i] = d.reviewDue ? 1 : 0
      week[i] = d.week
    })
    geo.setAttribute('aDue', new THREE.InstancedBufferAttribute(due, 1))
    geo.setAttribute('aWeek', new THREE.InstancedBufferAttribute(week, 1))
    this.colorCells()
    this.scene.add(this.cells)

    // Today beacon: a thin teal pin above today's column.
    const today = this.days.find((d) => d.isToday)
    if (today) {
      const p = this.cellPos(today)
      const bgeo = new THREE.CylinderGeometry(0.035, 0.035, 2.2, 8)
      bgeo.translate(0, 1.1, 0)
      const bmat = new THREE.MeshBasicMaterial({ color: this.palette.teal })
      this.beacon = new THREE.Mesh(bgeo, bmat)
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), bmat)
      tip.position.y = 2.25
      this.beacon.add(tip)
      this.beacon.position.set(p.x, this.elevation(p.x, p.z) + 0.2, p.z)
      this.scene.add(this.beacon)
    }
  }

  private colorCells() {
    const p = this.palette
    const c = new THREE.Color()
    this.days.forEach((d, i) => {
      if (d.status === 'done') c.copy(p.ink)
      else if (d.status === 'revisit') c.copy(p.gold)
      else if (d.late) c.copy(p.mid).lerp(p.red, 0.18)
      else if (d.status === 'started') c.copy(p.paper).lerp(p.ink, 0.35)
      else c.copy(p.paper)
      this.cells.setColorAt(i, c)
    })
    if (this.cells.instanceColor) this.cells.instanceColor.needsUpdate = true
    if (this.beacon) ((this.beacon.material as THREE.MeshBasicMaterial).color = p.teal)
  }

  focusWeek(week: number, animate = true) {
    const w = Math.max(0, Math.min(this.weeks - 1, week))
    this.uniforms.uSelWeek.value = w
    const target = this.cellPos({ col: 3, week: w })
    target.y = this.elevation(target.x, target.z)
    const camPos = new THREE.Vector3(target.x + 7.5, target.y + 7.5, target.z + 9.5)
    gsap.killTweensOf([this.controls.target, this.camera.position])
    if (!animate || this.reducedMotion) {
      this.controls.target.copy(target)
      this.camera.position.copy(camPos)
      this.controls.update()
      this.invalidate()
    } else {
      this.animating++
      const done = () => {
        this.animating = Math.max(0, this.animating - 1)
      }
      gsap.to(this.controls.target, { x: target.x, y: target.y, z: target.z, duration: 1.1, ease: 'power3.inOut', onUpdate: () => this.invalidate() })
      gsap.to(this.camera.position, { x: camPos.x, y: camPos.y, z: camPos.z, duration: 1.1, ease: 'power3.inOut', onComplete: done })
    }
    this.cb.onWeekChange?.(w)
  }

  overview() {
    const target = new THREE.Vector3(0, 0.6, 0)
    const dist = Math.max(16, this.weeks * SPACING * 0.75)
    const camPos = new THREE.Vector3(dist * 0.55, dist * 0.7, dist * 0.6)
    this.uniforms.uSelWeek.value = -1
    gsap.killTweensOf([this.controls.target, this.camera.position])
    if (this.reducedMotion) {
      this.controls.target.copy(target)
      this.camera.position.copy(camPos)
      this.controls.update()
      this.invalidate()
      return
    }
    this.animating++
    gsap.to(this.controls.target, { x: 0, y: 0.6, z: 0, duration: 1.2, ease: 'power3.inOut', onUpdate: () => this.invalidate() })
    gsap.to(this.camera.position, { x: camPos.x, y: camPos.y, z: camPos.z, duration: 1.2, ease: 'power3.inOut', onComplete: () => (this.animating = Math.max(0, this.animating - 1)) })
  }

  /** Send a ripple out from today. Returns how many review-due days it will reach. */
  sendWave(): number {
    const origin = this.days.find((d) => d.isToday) ?? this.days[0]
    if (!origin) return 0
    const p = this.cellPos(origin)
    this.uniforms.uWaveOrigin.value.set(p.x, p.z)
    const maxR = Math.hypot(COLS * SPACING, this.weeks * SPACING) + 4
    gsap.killTweensOf(this.uniforms.uWaveRadius)
    if (this.reducedMotion) {
      this.uniforms.uWaveRadius.value = maxR
      this.invalidate()
    } else {
      this.animating++
      this.uniforms.uWaveRadius.value = 0
      gsap.to(this.uniforms.uWaveRadius, {
        value: maxR,
        duration: Math.min(5, 1.2 + maxR * 0.06),
        ease: 'sine.out',
        onComplete: () => {
          // Keep due cells lit, then let the ring settle.
          window.setTimeout(() => (this.animating = Math.max(0, this.animating - 1)), 2500)
        },
      })
    }
    return this.days.filter((d) => d.reviewDue).length
  }

  rotateBy(dx: number, dy: number) {
    const offset = this.camera.position.clone().sub(this.controls.target)
    const sph = new THREE.Spherical().setFromVector3(offset)
    sph.theta += dx
    sph.phi = Math.max(this.controls.minPolarAngle, Math.min(this.controls.maxPolarAngle, sph.phi + dy))
    offset.setFromSpherical(sph)
    this.camera.position.copy(this.controls.target).add(offset)
    this.controls.update()
    this.invalidate()
  }

  private onMove = (e: PointerEvent) => {
    const r = this.canvas.getBoundingClientRect()
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    this.pick(e.clientX - r.left, e.clientY - r.top)
  }
  private onLeave = () => {
    this.hovered = -1
    this.canvas.style.cursor = ''
    this.cb.onHover(null, 0, 0)
  }
  private onClick = () => {
    if (this.hovered >= 0) this.cb.onPick(this.days[this.hovered])
  }
  private pick(x: number, y: number) {
    if (!this.cells) return
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const hit = this.raycaster.intersectObject(this.cells, false)[0]
    const id = hit?.instanceId ?? -1
    if (id !== this.hovered) {
      this.hovered = id
      this.canvas.style.cursor = id >= 0 ? 'pointer' : ''
    }
    this.cb.onHover(id >= 0 ? this.days[id] : null, x, y)
  }

  invalidate() {
    this.dirty = true
  }

  private resize() {
    const w = this.canvas.clientWidth
    const h = this.canvas.clientHeight
    if (!w || !h) return
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.invalidate()
  }

  private loop = () => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.loop)
    const moving = this.controls.update() // damping
    if (this.animating > 0 || moving) {
      this.uniforms.uTime.value = performance.now() / 1000
      this.dirty = true
    }
    if (this.dirty) {
      this.dirty = false
      this.renderer.render(this.scene, this.camera)
    }
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    gsap.killTweensOf([this.controls.target, this.camera.position, this.uniforms.uWaveRadius])
    this.ro.disconnect()
    this.mo.disconnect()
    this.canvas.removeEventListener('pointermove', this.onMove)
    this.canvas.removeEventListener('pointerleave', this.onLeave)
    this.canvas.removeEventListener('click', this.onClick)
    this.controls.dispose()
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.geometry) m.geometry.dispose()
      const mat = m.material as THREE.Material | THREE.Material[] | undefined
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
      else mat?.dispose()
    })
    this.renderer.dispose()
  }
}

export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}
