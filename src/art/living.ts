// The paintings, brought to life. One WebGL program draws a painting and moves what the artist would have moved:
// an eye burns, the eyes follow the pointer, hair and cloth lift in the wind, and the streak's fire stands behind the figure. When something is finished they smile.
// A small map beside each painting says where: red is the figure, green is hair and cloth, blue is light, alpha is the air around the figure.

/**
 * An eye with power in it. Positions are fractions of the painting. A `blaze` is an eye on fire: `size` is half the eye's width,
 * `turn` the way the flame is swept in degrees (0 to the right, 90 up) and `long` how many of those halves it reaches.
 * A `glow` is a clear, lit iris, `size` its radius; it catches fire only for the moment something is finished.
 */
export interface Eye { kind: 'blaze' | 'glow'; x: number; y: number; size: number; turn: number; long: number; hue?: 'blue' | 'violet'; iris?: Iris }

/**
 * The painted iris of a lit eye, so it can turn. The centre and the lids are fractions of the painting; the two radii, along
 * the eye and across it, are fractions of its height. `lids` runs around the opening of the eye in 12 points: the left corner first, over the top, the right corner
 * halfway, and back underneath. `white` and `colour` fill what the iris leaves behind and what the lids had hidden of it.
 */
export interface Iris { x: number; y: number; rx: number; ry: number; colour: string; white: string; lids: number[][] }

/** The same mouth, smiling: a small picture and where it lies in the painting (left, top, width, height). */
export interface Smile { image: TexImageSource; at: readonly [number, number, number, number] }

export interface Living {
  /** Where the painting sits in the canvas: left, top, width and height, as fractions of the canvas. */
  place(box: [number, number, number, number]): void
  /** The fire's colours, outer edge to core, and how high it burns: 0 is none. */
  fire(colours: [string, string, string], strength: number): void
  /** Something was finished: both eyes catch fire, the hunter smiles, and it settles. */
  surge(): void
  /** Where the pointer is, from -1 to 1 on each axis. */
  look(x: number, y: number): void
  /** What the eyes follow: a place in the canvas, as fractions of it (it may lie outside). Without one they look ahead. */
  watch(x?: number, y?: number): void
  size(width: number, height: number): void
  /** Draws one frame. `now` is in seconds. */
  draw(now: number): void
  free(): void
}

const MAX_EYES = 6
const LIDS = 12

const VERTEX = `attribute vec2 p; varying vec2 v; void main() { v = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }`

const FRAGMENT = `
precision highp float;
varying vec2 v;
uniform sampler2D uArt, uMap, uSmile;
uniform vec4 uMouth;         // where the smile lies in the painting
uniform float uGrin;
uniform vec4 uBox;           // the painting's place in the canvas
uniform float uRatio;        // the painting's width over its height
uniform float uTime, uBurn, uSurge;
uniform vec2 uLook;
uniform vec3 uF0, uF1, uF2;
uniform vec4 uEye[${MAX_EYES}];   // x, y, size, turn
uniform vec4 uTrail[${MAX_EYES}]; // length, violet, seed, 1 a lit iris or 2 an eye on fire
uniform vec4 uIris;          // the painted iris: x, y and its two radii
uniform vec2 uGaze;          // how far it has turned, in painting heights
uniform vec2 uAlong;         // the way the eye is tilted
uniform vec2 uLid[${LIDS}];     // the opening of the eye, around the iris
uniform vec3 uWhite, uColour;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
}
float cloud(vec2 p) { return noise(p) * .56 + noise(p * 2.1 + 7.3) * .29 + noise(p * 4.3 + 1.7) * .15; }

// How the painting is pushed at a point: wind through hair and cloth,
vec2 blow(vec2 q, vec4 m) {
  float gust = .55 + .45 * noise(vec2(uTime * .35, 3.));
  return vec2(
    sin(uTime * 1.7 + q.y * 13. + q.x * 6.) + .5 * sin(uTime * 3.1 + q.y * 27.),
    .45 * cos(uTime * 1.35 + q.x * 15.)
  ) * m.g * gust * .0055;
}
// and breath through the figure with a little depth.
vec2 push(vec4 m) { return vec2(0., sin(uTime * 1.15) * .0022) * m.r + uLook * mix(.003, -.004, m.a); }

// How far a point is from the middle of the iris; 1 is its rim.
float rim(vec2 p) { return length(vec2(dot(p, uAlong), dot(p, vec2(-uAlong.y, uAlong.x))) / uIris.zw); }

// How far a point is outside the eyelids; less than nothing is inside.
float lids(vec2 p) {
  vec2 a = uLid[${LIDS - 1}];
  float d = 1e3, side = 1.;
  for (int i = 0; i < ${LIDS}; i++) {
    vec2 b = uLid[i], e = a - b, w = p - b;
    vec2 near = w - e * clamp(dot(w, e) / dot(e, e), 0., 1.);
    d = min(d, dot(near, near));
    bvec3 c = bvec3(p.y >= b.y, p.y < a.y, e.x * w.y > e.y * w.x);
    if (all(c) || all(not(c))) side = -side;
    a = b;
  }
  return side * sqrt(d);
}

void main() {
  vec2 q = (v - uBox.xy) / uBox.zw;
  vec4 m = texture2D(uMap, q);
  vec2 calm = q + push(m); // the painting without the wind: what lies on the face is placed by this, so it never slides over it
  vec2 s = calm + blow(q, m);
  vec4 n = texture2D(uMap, s);
  float body = smoothstep(.35, .65, n.r);

  // The air away from the figure billows, slowly.
  float air = (1. - smoothstep(.02, .3, n.r)) * (1. - smoothstep(.25, .9, n.a));
  vec2 billow = vec2(cloud(q * 3.5 + vec2(uTime * .09, uTime * .05)) - .5, cloud(q * 3.5 + vec2(9., uTime * .12)) - .5) * .03 * air;
  vec3 art = texture2D(uArt, s + billow).rgb;

  // The lit eye turns: the iris slides behind the lids, and clean white is left where it was painted.
  float turned = uIris.z > 0. ? smoothstep(0., .12, length(uGaze) / uIris.z) : 0.;
  vec2 g0 = (s - uIris.xy) * vec2(uRatio, 1.);
  if (turned > 0. && length(g0) < uIris.z * 5.) {
    float open = smoothstep(.0003, -.0003, lids(g0)) * turned;
    if (open > 0.) {
      vec2 g1 = g0 - uGaze;
      float r = rim(g1);
      vec3 ball = texture2D(uArt, uIris.xy + g1 / vec2(uRatio, 1.)).rgb;
      // What the lids had covered was never painted: the same flat colour and dark rim go on there.
      vec3 rest = mix(uColour, uColour * vec3(.12, .3, .55), smoothstep(.82, .9, r));
      ball = mix(ball, rest, smoothstep(-.0016, -.0006, lids(g1)));
      // The upper lid throws a thin, flat shadow on what is new under it.
      vec3 shade = mix(vec3(1.), vec3(.66, .70, .86), smoothstep(-.0006, .0004, lids(g0 - vec2(0., uIris.w * .2))));
      vec3 eye = mix(art, uWhite * shade, smoothstep(1.2, 1.08, rim(g0)));
      art = mix(art, mix(eye, ball * shade, smoothstep(1.05, .99, r)), open);
    }
  }

  // The smile takes the mouth's place, feathered at its edges.
  if (uGrin > 0.) {
    vec2 g = (s - uMouth.xy) / uMouth.zw;
    vec2 rim = smoothstep(vec2(0.), vec2(.14), g) * smoothstep(vec2(0.), vec2(.14), 1. - g);
    art = mix(art, texture2D(uSmile, g).rgb, rim.x * rim.y * uGrin);
  }

  // Light in the painting swells and settles.
  art += art * n.b * (.16 + .16 * sin(uTime * 2.1 + q.y * 9.) + uSurge * .35);

  // The streak's fire: tongues that rise from behind the figure in three flat tones, as they would be inked.
  if (uBurn > 0.) {
    vec2 f = vec2(q.x * uRatio * 10., q.y * 3.1 + uTime * .8);
    f.x += (cloud(vec2(f.x * .45, f.y * 1.1) + 4.) - .5) * 3.4;
    float mass = smoothstep(.22, .8, cloud(f * .85));
    float strand = 1. - abs(2. * noise(f * vec2(1.25, .8) + vec2(0., uTime * .35)) - 1.);
    float lick = mass * .5 + strand * strand * .5;
    float heat = n.a * (.95 + uSurge * .14) + (lick - .5) * 1.1 - .60 + uBurn * .16;
    float back = 1. - body;
    float edge = smoothstep(.2, .26, heat);
    // Three inked tones, each with a little of the next bleeding in, so it is lit and not cut out.
    vec3 tone = mix(uF0 * .82, uF0, smoothstep(.2, .42, heat));
    tone = mix(tone, uF1, smoothstep(.42, .5, heat) * .85 + smoothstep(.5, .75, heat) * .15);
    tone = mix(tone, uF2, smoothstep(.74, .84, heat));
    float halo = back * smoothstep(-.5, .3, heat);
    art = mix(art, art * .5 + uF0 * .42, halo * .62 * (1. - edge));
    art = mix(art, tone, edge * back * mix(.72, 1., smoothstep(.24, .6, heat)));
    // The fire lights the figure's edge.
    art += uF1 * body * (1. - smoothstep(.5, 1., n.r)) * .5 * uBurn;
  }

  // The eyes. One burns: flame fills it from lid to lid and is swept back past the temple, torn at the end, in inked tones.
  for (int i = 0; i < ${MAX_EYES}; i++) {
    float kind = uTrail[i].w;
    if (kind < .5) continue;
    vec4 e = uEye[i];
    vec2 d = (calm - e.xy) * vec2(uRatio, 1.);
    float seed = uTrail[i].z, violet = uTrail[i].y;
    vec3 deep = mix(vec3(.02, .22, 1.), vec3(.36, .06, 1.), violet);
    vec3 mid = mix(vec3(.05, .58, 1.), vec3(.60, .28, 1.), violet);
    vec3 lit = mix(vec3(.42, .80, 1.), vec3(.88, .72, 1.), violet);
    float size = e.z, power = 1.;
    if (kind < 1.5) {
      // A clear iris, lit from within: a bright ring, a point of light and a little spill.
      float r = length(d - uGaze) / size;
      if (r < 9.) {
        float iris = smoothstep(.08, .3, art.b - art.r) * smoothstep(1.25, .95, r);
        float beat = .85 + .15 * sin(uTime * 2.2 + seed);
        art = mix(art, art * .86 + lit * .30, iris * (.75 + .25 * beat));
        art += lit * iris * exp(-pow((r - .82) / .16, 2.)) * .3 * beat;
        art += deep * exp(-r * .85) * .5 * beat;
      }
      size *= 2.5; power = smoothstep(.16, .5, uSurge);
      if (power <= 0.) continue;
    }
    vec2 dir = vec2(cos(e.w), -sin(e.w));
    vec2 up = vec2(-dir.y, dir.x) * (dir.x > 0. ? -1. : 1.);
    float u = dot(d, dir) / size, w = dot(d, up) / size;
    float reach = uTrail[i].x * (kind > 1.5 ? 1. + uSurge * .9 : power);
    if (u < -7. || u > reach + 7. || abs(w) > reach * .6 + 7.) continue;
    float x = clamp((u + 1.) / (reach + 1.), 0., 1.);
    // How far this point is from the burning eye, in half eye widths.
    float away = length(vec2(u - clamp(u, -.5, reach * .5), w - x * x * reach * .22));
    // The face falls into hard, inked shadow on the burning side, down to a point on the cheek, so the fire reads as light.
    float cheek = -1.05 - 2.3 * max(0., 1. - abs(u - .75) / 1.7);
    float dark = smoothstep(-.04, .04, w - cheek) * smoothstep(-1.5, -1.42, u + w * .12) * (1. - smoothstep(1.6, 4.5, w)) * (1. - smoothstep(2.6, 4.6, u));
    art *= mix(vec3(1.), vec3(.50, .46, .74), dark * body * power);
    art *= mix(vec3(1.), vec3(.35, .38, .7), exp(-away * away * .5) * .7 * power * mix(1., dark, body));
    float drift = noise(vec2(u * .5 - uTime * 1.7, seed)) - .5;
    // Widest just past the outer corner of the eye, then drawn out to a torn end.
    float swell = smoothstep(-1.1, .75, u) * (1. - smoothstep(.22, 1., x) * .72);
    float thick = (.66 + uSurge * .34) * swell + .02;
    float line = x * x * reach * .26 + drift * x * 1.5 + thick * .22;
    float over = (w - line) / thick;
    // Tongues lean back off the upper edge; the lower edge stays close to the lid.
    float rag = smoothstep(.1, .5, x) * (over > 0. ? 1. : .55);
    float tongue = cloud(vec2(u * .95 - w * 1.1 - uTime * 2.7, w * 1.15 + u * .25 + seed));
    float fray = noise(vec2(u * 2.7 - w * 1.4 - uTime * 5., w * 2.4 + seed * 2.));
    float f = 1. - abs(over) + (tongue - .5) * mix(.7, 4.2, rag) + (fray - .5) * mix(.3, .9, rag) - smoothstep(.45, 1., x) * 1.15;
    if (u < -1.05 || x > .995) f = -9.;
    float a0 = smoothstep(.0, .09, f), a1 = smoothstep(.2, .3, f), a2 = smoothstep(.42, .54, f - x * .3);
    float full = min(1., power * 2.);
    art = mix(art, art * .3 + deep * .7, smoothstep(-.9, .05, f) * .6 * full);
    art = mix(art, mid, a0 * full);
    art = mix(art, lit, a1 * full);
    art = mix(art, vec3(.96, 1., 1.), a2 * full);
    art += deep * exp(-away * 1.35) * (.5 + uSurge * .4) * power * (1. - a0);
  }

  // Nothing is drawn outside the painting.
  vec2 in01 = step(vec2(0.), q) * step(q, vec2(1.));
  gl_FragColor = vec4(art, 1.) * in01.x * in01.y;
}`

const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.trim().replace('#', ''), 16) || 0
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

const ease = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c) }

/** Prepares a canvas. Gives nothing when the browser cannot, and the still painting stays. */
export function bring(canvas: HTMLCanvasElement, art: TexImageSource, map: TexImageSource, ratio: number, eyes: readonly Eye[], smile?: Smile): Living | null {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' })
  if (!gl) return null
  const shader = (kind: number, text: string) => {
    const s = gl.createShader(kind)!
    gl.shaderSource(s, text)
    gl.compileShader(s)
    return s
  }
  const program = gl.createProgram()!
  gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX))
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAGMENT))
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    if (!gl.isContextLost()) console.warn('Living painting:', gl.getProgramInfoLog(program))
    return null
  }
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.bindAttribLocation(program, 0, 'p')
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0)
  gl.enableVertexAttribArray(gl.getAttribLocation(program, 'p'))
  const texture = (unit: number, source: TexImageSource) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    for (const [k, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, value)
  }
  texture(0, art)
  texture(1, map)
  if (smile) texture(2, smile.image)
  const at = (name: string) => gl.getUniformLocation(program, name)
  const u = { box: at('uBox'), time: at('uTime'), burn: at('uBurn'), grin: at('uGrin'), surge: at('uSurge'), look: at('uLook'), gaze: at('uGaze'), f0: at('uF0'), f1: at('uF1'), f2: at('uF2') }
  gl.uniform1i(at('uArt'), 0)
  gl.uniform1i(at('uMap'), 1)
  gl.uniform1i(at('uSmile'), 2)
  if (smile) gl.uniform4f(at('uMouth'), ...smile.at)
  gl.uniform1f(at('uRatio'), ratio)
  eyes.slice(0, MAX_EYES).forEach((e, i) => {
    gl.uniform4f(at(`uEye[${i}]`), e.x, e.y, e.size, (e.turn * Math.PI) / 180)
    gl.uniform4f(at(`uTrail[${i}]`), e.long, e.hue === 'violet' ? 1 : 0, i * 2.7 + 1.3, e.kind === 'blaze' ? 2 : 1)
  })
  const iris = eyes.find((e) => e.iris)?.iris
  if (iris) {
    gl.uniform4f(at('uIris'), iris.x, iris.y, iris.rx, iris.ry)
    gl.uniform3f(at('uWhite'), ...rgb(iris.white))
    gl.uniform3f(at('uColour'), ...rgb(iris.colour))
    iris.lids.forEach(([x, y], i) => gl.uniform2f(at(`uLid[${i}]`), (x - iris.x) * ratio, y - iris.y))
  }
  // An eye turns further along its lids than across them, and a tilted head has tilted eyes.
  const tilt = iris ? Math.atan2(iris.lids[LIDS / 2][1] - iris.lids[0][1], (iris.lids[LIDS / 2][0] - iris.lids[0][0]) * ratio) : 0
  const along = [Math.cos(tilt), Math.sin(tilt)]
  gl.uniform2f(at('uAlong'), along[0], along[1])

  // Nothing is drawn out of view, so a moment that happens there waits until the hunter is seen again.
  let due = false, surged = -10, clock = 0, grin = 0, close = 0
  let box: [number, number, number, number] = [0, 0, 1, 1]
  const face = eyes.length ? [eyes.reduce((n, e) => n + e.x, 0) / eyes.length, eyes.reduce((n, e) => n + e.y, 0) / eyes.length] : [0.5, 0.3]
  const aim = { x: 0, y: 0 }, eye = { x: 0, y: 0 }, gaze = { x: 0, y: 0 }
  let target: [number, number] | null = null
  return {
    place: (to) => void (box = to),
    fire(colours, strength) {
      gl.uniform3f(u.f0, ...rgb(colours[0]))
      gl.uniform3f(u.f1, ...rgb(colours[1]))
      gl.uniform3f(u.f2, ...rgb(colours[2]))
      gl.uniform1f(u.burn, strength)
    },
    surge: () => void (due = true),
    look: (x, y) => void ((aim.x = x), (aim.y = y)),
    watch: (x, y) => void (target = x === undefined || y === undefined ? null : [x, y]),
    size(width, height) {
      canvas.width = width
      canvas.height = height
      gl.viewport(0, 0, width, height)
    },
    draw(now) {
      const step = Math.min(0.1, Math.max(0, now - clock))
      clock = now
      if (due) { surged = now; due = false }
      eye.x += (aim.x - eye.x) * 0.06
      eye.y += (aim.y - eye.y) * 0.06
      const since = now - surged
      gl.uniform1f(u.surge, since < 3.4 ? ease(since / 0.14) * (since < 0.5 ? 1 : Math.exp((0.5 - since) * 1.5)) : 0)
      // The smile comes a beat after the fire and stays longer than it. The picture leans in with it.
      const pleased = since > 0.22 && since < 3
      grin = Math.min(1, Math.max(0, grin + (pleased ? step * 14 : -step * 8)))
      close += ((pleased ? 1 : 0) - close) * Math.min(1, step * (pleased ? 6 : 2.2))
      gl.uniform1f(u.grin, smile ? ease(grin) : 0)
      const k = 1 + close * 0.045
      const left = box[0] - (k - 1) * face[0] * box[2], top = box[1] - (k - 1) * face[1] * box[3]
      gl.uniform4f(u.box, left, top, box[2] * k, box[3] * k)
      if (iris) {
        // From the eye to what it follows. Near the face a small move turns the eye a lot; far away it is already turned.
        const dx = target ? ((target[0] - left - iris.x * box[2] * k) * canvas.width) / canvas.height : 0
        const dy = target ? target[1] - top - iris.y * box[3] * k : 0
        const far = Math.hypot(dx, dy, 0.3)
        const a = ((dx * along[0] + dy * along[1]) / far) * iris.rx * 0.8, b = ((dy * along[0] - dx * along[1]) / far) * iris.ry * 0.5
        // Eyes are quick.
        const quick = 1 - Math.exp(-step * 12)
        gaze.x += (a * along[0] - b * along[1] - gaze.x) * quick
        gaze.y += (a * along[1] + b * along[0] - gaze.y) * quick
        gl.uniform2f(u.gaze, gaze.x, gaze.y)
      }
      gl.uniform1f(u.time, now % 1000)
      // Scenery drifts a little with the pointer for depth. A hunter moves only their eyes, and their picture stays put.
      if (!iris) gl.uniform2f(u.look, eye.x, eye.y)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    free: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  }
}
