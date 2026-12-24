// Native API and WebGL test doubles. Execute the packaged Three.js renderer,
// capture its buffer/draw commands and composite into a real 2D HUD canvas.
// No shaders are compiled and the recorded GL surface has no GPU pixels.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createContext, runInContext } from 'node:vm'
import { createCanvas, Image } from '@napi-rs/canvas'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const imageSource = Object.getOwnPropertyDescriptor(Image.prototype, 'src').set
// A recorder is not a session archive. Bound event history in long-running
// tests and keep the monotonic GL link counter independent of these windows.
function record(list, entry, limit = 48) {
  if (list.length === limit) list.shift()
  list.push(entry)
}
const angleName = 'ANGLE_instanced_arrays'
class WebGL2RenderingContext {}

function recorder(surface, backend) {
  const webgl2 = backend === 'webgl2'
  const trace = { extensions: new Set(), draws: [], instances: [], divisors: 0, programs: 0 }
  const defaultVAO = {}
  let vao = defaultVAO,
    current,
    next = 0x10000
  const bind = (obj) => {
    vao = obj || defaultVAO
  }
  const divisor = (_, value) => {
    if (value === 1) trace.divisors++
  }
  function instanced(mode, size, type, offset, count) {
    const buffer = vao.matrix
    trace.instances.push({
      size,
      count,
      index: vao.index,
      buffer,
      transforms: buffer?.values?.slice(0, 16 * count),
    })
  }
  const extensions = {
    OES_element_index_uint: {},
    OES_standard_derivatives: {},
    EXT_blend_minmax: { MIN_EXT: 0x8007, MAX_EXT: 0x8008 },
    OES_vertex_array_object: {
      createVertexArrayOES: () => ({}),
      bindVertexArrayOES: bind,
      deleteVertexArrayOES() {},
    },
  }
  if (backend === 'angle')
    extensions[angleName] = {
      vertexAttribDivisorANGLE: divisor,
      drawElementsInstancedANGLE: instanced,
      drawArraysInstancedANGLE: (m, b, n, c) => instanced(m, n, 0, b, c),
    }
  // Three.js r160 identifies WebGL 2 by the context constructor. Expose
  // instanced drawing only via the API under test, never via both at once.
  const target = webgl2 ? new WebGL2RenderingContext() : {}
  if (webgl2)
    Object.assign(target, {
      createVertexArray: () => ({}),
      bindVertexArray: bind,
      vertexAttribDivisor: divisor,
      drawElementsInstanced: instanced,
      drawArraysInstanced: (m, b, n, c) => instanced(m, n, 0, b, c),
    })
  Object.assign(target, {
    canvas: surface,
    DYNAMIC_DRAW: 35048,
    getContextAttributes: () => ({ alpha: false }),
    isContextLost: () => false,
    getShaderPrecisionFormat: () => ({ rangeMin: 127, rangeMax: 127, precision: 23 }),
    getExtension(name) {
      trace.extensions.add(name)
      return extensions[name] ?? null
    },
    getParameter(id) {
      if (id === gl.VERSION) return webgl2 ? 'WebGL 2.0' : 'WebGL 1.0'
      if (id === gl.SCISSOR_BOX || id === gl.VIEWPORT) return [0, 0, surface.width, surface.height]
      if (id === gl.MAX_TEXTURE_SIZE || id === gl.MAX_CUBE_MAP_TEXTURE_SIZE) return 4096
      if (id === gl.MAX_VERTEX_UNIFORM_VECTORS || id === gl.MAX_FRAGMENT_UNIFORM_VECTORS) return 256
      return 16
    },
    getShaderInfoLog: () => '',
    getProgramInfoLog: () => '',
    getShaderParameter: () => true,
    shaderSource(shader, text) {
      shader.instances = /#define USE_INSTANCING\b/.test(text)
    },
    attachShader(program, shader) {
      if (shader.instances) program.instances = true
    },
    linkProgram() {
      trace.programs++
    },
    getProgramParameter(program, id) {
      if (id === gl.LINK_STATUS) return true
      if (id === gl.ACTIVE_ATTRIBUTES) return program.instances ? 2 : 1
      return 0
    },
    // Reflect only the position and matrix inputs used by these tests.
    getActiveAttrib: (_, i) =>
      i ? { name: 'instanceMatrix', type: gl.FLOAT_MAT4 } : { name: 'position', type: gl.FLOAT_VEC3 },
    getAttribLocation: (_, name) => (name === 'position' ? 0 : 1),
    bindBuffer(type, buffer) {
      if (type === gl.ELEMENT_ARRAY_BUFFER) vao.index = buffer
      else if (type === gl.ARRAY_BUFFER) current = buffer
    },
    bufferData(type, data, usage) {
      if (type === gl.ARRAY_BUFFER && usage === gl.DYNAMIC_DRAW) current.values = data.slice()
    },
    bufferSubData(type, offset, data, from = 0, length = 0) {
      if (type === gl.ARRAY_BUFFER && current.values)
        current.values.set(
          data.subarray(from, length ? from + length : data.length),
          offset / data.BYTES_PER_ELEMENT,
        )
    },
    vertexAttribPointer(location) {
      if (location === 1) vao.matrix = current
    },
    drawElements(mode, size) {
      trace.draws.push(size)
    },
    drawArrays(mode, first, size) {
      trace.draws.push(size)
    },
  })
  // Unobserved state setters are no-ops. Reject unexpected draw paths so that
  // alternate APIs cannot accidentally pass these checks.
  const live = new Map()
  for (const name of ['Buffer', 'Texture', 'Program', 'Shader', 'Framebuffer']) {
    live.set(name, new Set())
    target['create' + name] = () => {
      const item = {}
      live.get(name).add(item)
      return item
    }
    target['delete' + name] = (value) => live.get(name).delete(value)
  }
  trace.live = () => Object.fromEntries([...live].map(([key, s]) => [key, s.size]))
  const gl = new Proxy(target, {
    get(obj, key) {
      if (typeof key !== 'string') return
      if (!(key in obj)) {
        if (/^[A-Z][A-Z0-9_]*$/.test(key)) obj[key] = next++
        else if (key.startsWith('create')) obj[key] = () => ({})
        else if (/^draw|^vertexAttribDivisor/.test(key)) return
        else obj[key] = () => {}
      }
      return obj[key]
    },
  })
  return { gl, trace }
}

export const tickMicro = () => new Promise((resolve) => setImmediate(resolve))
export const platforms = [
  ['wxgame', 'wx'],
  ['bytedancegame', 'tt'],
]
export async function launch(channel, platform, backend = 'fallback', query = {}, level = 3, params = {}) {
  const base = join(dist, channel),
    screen = createCanvas(1, 1),
    surface = createCanvas(4, 4)
  const ctx = screen.getContext('2d')
  const { gl, trace } = recorder(surface, backend)
  const pending = [],
    logs = [],
    frames = [],
    words = [],
    signals = [],
    played = [],
    queries = [],
    events = {},
    touched = [],
    files = new Set(),
    contexts = []
  const storage = params.storage || new Map()
  let time = 1000,
    blits = 0,
    loadedFont = ''
  let info = { windowWidth: 360, windowHeight: 640, pixelRatio: 1, safeArea: { top: 0, bottom: 640 } }
  const gameConfig = JSON.parse(readFileSync(join(base, 'game.json'), 'utf8'))
  const packages = gameConfig.subpackages || gameConfig.subPackages
  const array = ctx.drawImage.bind(ctx),
    print = ctx.fillText.bind(ctx)
  surface.getContext = (kind, options) => {
    contexts.push([kind, options])
    if (backend === 'fallback') return null
    return kind === (backend === 'webgl2' ? 'webgl2' : 'webgl') ? gl : null
  }
  ctx.drawImage = (image, ...args) => {
    if (image === surface) blits++
    else array(image, ...args)
  }
  ctx.fillText = (t, ...args) => {
    words.push(String(t))
    print(t, ...args)
  }
  const emit = (kind, arg) => {
    for (const f of events[kind] || []) f(arg)
  }
  const read = (name) => {
    assert.ok(!name.includes('..') && !name.startsWith('/'))
    if (name.startsWith('subpackages/'))
      assert.ok(queries.includes('pkg-' + name.split('/')[1]), 'package not loaded ' + name)
    files.add(name)
    return readFileSync(join(base, name))
  }
  const api = {
    getWindowInfo: () => info,
    getDeviceInfo: () => ({}),
    getSystemInfoSync: () => ({ ...info, SDKVersion: '3.10.5' }),
    getDeviceBenchmarkInfo: ({ success }) => success({ modelLevel: level }),
    createCanvas: () => screen,
    createOffscreenCanvas: (options) => {
      assert.equal(options.type, 'webgl')
      return surface
    },
    createImage() {
      const image = new Image()
      Object.defineProperty(image, 'src', {
        set(path) {
          assert.match(
            path,
            /^(?:subpackages\/(?:harvest|tower|screw|rescue|bus)\/)?assets\/(vfx-ui|matcaps|posters|textures)\/[a-z0-9_-]+\.(?:png|jpg|webp)$/i,
          )
          pending.push(
            new Promise((resolve, reject) => {
              const fn = image.onload
              image.onload = () => {
                fn?.call(image)
                resolve()
              }
              image.onerror = reject
              imageSource.call(image, read(path))
            }),
          )
        },
      })
      return image
    },
    loadFont(path) {
      read(path)
      loadedFont = path
      return 'ImperialOblique'
    },
    getFileSystemManager: () => ({
      readFile({ filePath, success, fail }) {
        try {
          success({ data: new Uint8Array(read(filePath)).buffer })
        } catch (e) {
          fail(e)
        }
      },
    }),
    getLaunchOptionsSync: () => ({ query }),
    getStorageSync: (key) => storage.get(key),
    setStorageSync: (key, value) => {
      storage.set(key, value)
    },
    reportEvent: (name, data) => record(signals, { name, data }),
    createInnerAudioContext() {
      return {
        src: '',
        volume: 1,
        onEnded() {},
        onError() {},
        play() {
          read(this.src)
          record(played, this.src)
        },
        stop() {},
        pause() {},
        destroy() {},
      }
    },
    loadSubpackage({ name, success, fail }) {
      const p = packages.find((row) => row.name === name)
      if (!p) {
        fail(Error('no pack'))
        return
      }
      queries.push(name)
      if (params.fail === name) {
        fail(Error('offline'))
        return
      }
      try {
        runInContext(readFileSync(join(base, p.root, 'game.js'), 'utf8'), sandbox, {
          timeout: 3000,
          filename: p.root + 'game.js',
        })
        success({})
      } catch (e) {
        logs.push(e.stack)
        fail(e)
      }
    },
    vibrateShort(opts) {
      record(touched, opts.type)
    },
  }
  for (const e of [
    'TouchStart',
    'TouchMove',
    'TouchEnd',
    'TouchCancel',
    'WindowResize',
    'Show',
    'Hide',
    'MemoryWarning',
    'AudioInterruptionBegin',
    'AudioInterruptionEnd',
    'ShareAppMessage',
  ]) {
    events[e] = new Set()
    api['on' + e] = (fn) => events[e].add(fn)
    api['off' + e] = (fn) => events[e].delete(fn)
  }
  const log = (...args) =>
    logs.push(
      args
        .map((a) => a?.stack || String(a))
        .join(' ')
        .slice(0, 680),
    )
  const sandbox = createContext({
    [platform]: api,
    ...(backend === 'webgl2' ? { WebGL2RenderingContext } : {}),
    console: { log() {}, warn: log, error: log },
    requestAnimationFrame: (fn) => frames.push(fn),
    clearTimeout,
    setTimeout: (fn, n, ...args) => setTimeout(fn, n, ...args).unref(),
    performance: { now: () => time },
  })
  runInContext(readFileSync(join(base, 'game.js'), 'utf8'), sandbox, {
    timeout: 5000,
    filename: channel + '/game.js',
  })
  async function settle() {
    for (let i = 0; i < 4 || pending.length; i++) {
      await Promise.all(pending.splice(0))
      await tickMicro()
    }
  }
  function tick(framesCount = 1, ms = 36) {
    for (let i = 0; i < framesCount; i++) {
      assert.equal(frames.length, 1)
      words.length = 0
      trace.draws.length = 0
      trace.instances.length = 0
      frames.shift()((time += ms))
    }
  }
  function touch(type, x, y, id = 3) {
    emit('Touch' + type, { changedTouches: [{ identifier: id, clientX: x / 2, clientY: y / 2 }] })
  }
  function tap(x, y) {
    touch('Start', x, y)
    touch('End', x, y)
  }
  await settle()
  tick(2)
  return {
    tick,
    tap,
    touch,
    settle,
    api,
    screen,
    surface,
    words,
    queries,
    files,
    logs,
    played,
    touched,
    trace,
    signals,
    contexts,
    events,
    emit,
    loadedFont,
    storage,
    bridge: sandbox.__CAT_CORE__,
    blits: () => blits,
    state: () => JSON.parse(storage.get('ju-rescue-v2') || '{}'),
    resize({ width, height, dpr = 1, top = 0, bottom = 0 }) {
      info = {
        windowWidth: width,
        windowHeight: height,
        pixelRatio: dpr,
        safeArea: { top, bottom: height - bottom },
      }
      emit('WindowResize', info)
    },
    stats: () => ({
      calls: trace.draws.length + trace.instances.length,
      triangles: Math.floor(
        (trace.draws.reduce((a, n) => a + n, 0) + trace.instances.reduce((t, d) => t + d.size * d.count, 0)) /
          3,
      ),
      ...trace.live(),
    }),
  }
}
