import * as THREE from 'three'
import gsap from 'gsap'

// The browser owns labels, hit testing and keyboard input. Only the machined
// surfaces move here, so there is no frame loop while the dial is at rest.
export function createDial(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true })
  if (!gl) return null
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
  renderer.setSize(440, 440, false)
  const camera = new THREE.OrthographicCamera(-1.04, 1.04, 1.04, -1.04, 0.1, 10)
  camera.position.set(0, -0.32, 5)
  camera.lookAt(0, 0, 0)
  const scene = new THREE.Scene()
  const rotor = new THREE.Group()
  scene.add(rotor)
  scene.add(new THREE.AmbientLight(0xffffff, 0.7))
  const light = new THREE.DirectionalLight(0xfff9ec, 2.4)
  light.position.set(-2, 4, 3)
  scene.add(light)
  const rim = new THREE.DirectionalLight(0xe1edff, 1.2)
  rim.position.set(3, -1, 1)
  scene.add(rim)

  // Profiles are radius and height from the back of the housing to the face.
  function lathe(profile: number[][], color: number, parent: THREE.Object3D = scene) {
    const geometry = new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), 160)
    const surface = new THREE.Mesh(geometry, new THREE.MeshPhongMaterial({ color, shininess: 28, specular: 0x515151 }))
    surface.rotation.x = Math.PI / 2
    parent.add(surface)
  }
  lathe([[1, -0.15], [1, 0], [0.98, 0.035], [0.89, 0.035]], 0x545456)
  lathe([[0.95, 0], [0.95, 0.08], [0.915, 0.125], [0.87, 0.135], [0.85, 0.11], [0.85, 0.06]], 0x444445, rotor)
  lathe([[0.86, 0.07], [0.85, 0.085], [0.64, 0.085], [0.62, 0.05]], 0x252527)
  lathe([[0.64, 0.05], [0.62, 0.12], [0.6, 0.14], [0.57, 0.14]], 0x474747)
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.59, 128), new THREE.MeshBasicMaterial({ color: 0x141415 }))
  face.position.z = 0.14
  scene.add(face)

  const ridges = new THREE.InstancedMesh(new THREE.BoxGeometry(0.017, 0.06, 0.06), new THREE.MeshPhongMaterial({ color: 0x757575 }), 144)
  const ticks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 61)
  const part = new THREE.Object3D()
  function place(mesh: THREE.InstancedMesh, i: number, angle: number, radius: number, z: number) {
    part.rotation.z = -angle
    part.position.set(radius * Math.sin(angle), radius * Math.cos(angle), z)
    part.updateMatrix()
    mesh.setMatrixAt(i, part.matrix)
  }
  const sweep = Math.PI * 5 / 3
  for (let i = 0; i < ridges.count; i++) place(ridges, i, i * 2 * Math.PI / ridges.count, 0.925, 0.095)
  rotor.add(ridges)
  for (let i = 0; i < ticks.count; i++) {
    const major = i % 5 === 0
    part.scale.set(major ? 0.023 : 0.015, major ? 0.126 : 0.068, 0.01)
    place(ticks, i, (i / 60 - 0.5) * sweep, major ? 0.748 : 0.777, 0.089)
  }
  scene.add(ticks)
  const pointer = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.145, 0.016), new THREE.MeshBasicMaterial({ color: 0xffc146 }))
  pointer.position.set(0, 0.887, 0.145)
  rotor.add(pointer)

  const position = { fraction: 0 }
  const bright = new THREE.Color(0x57dfcd)
  const major = new THREE.Color(0xd2d2d2)
  const minor = new THREE.Color(0x777779)
  function draw() {
    rotor.rotation.z = (0.5 - position.fraction) * sweep
    for (let i = 0; i < ticks.count; i++) {
      ticks.setColorAt(i, i < position.fraction * 60 ? bright : i % 5 === 0 ? major : minor)
    }
    ticks.instanceColor!.needsUpdate = true
    renderer.render(scene, camera)
  }
  return {
    set(fraction: number, animate: boolean) {
      gsap.killTweensOf(position)
      // During a timed session the hand advances by a fraction of a pixel
      // per second. Draw that step once, reserving tweens for larger changes.
      if (animate && Math.abs(position.fraction - fraction) > 0.005) {
        gsap.to(position, { fraction, ease: 'power3.out', duration: 0.28, onUpdate: draw })
      } else {
        position.fraction = fraction
        draw()
      }
    },
    dispose() {
      gsap.killTweensOf(position)
      scene.traverse((object) => {
        if (object instanceof THREE.InstancedMesh) object.dispose()
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose()
          object.material.dispose()
        }
      })
      renderer.dispose()
    },
  }
}
