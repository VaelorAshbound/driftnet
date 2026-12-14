// DN-11 prototype: the wallpaper. A fixed full-screen canvas that a fragment
// shader fills ONCE; it is drawn again only when the screen size or the
// theme changes. Nothing on it moves, so scrolling over it costs nothing and
// nothing stirs at the edge of sight while you read.
//
// Without WebGL 2 the canvas stays hidden and the page keeps the plain
// colour from stage.css.
//
// What happened is written on the canvas for the ?fps=1 readout (fps.tsx):
//   data-painted  yes | flat | no | lost
//   data-why      why not, when it is "no" or "lost"
//   data-gpu      the number sizes the GPU gives a fragment shader
//   data-size, data-build-ms, data-draw-ms
import { useEffect, useRef } from "react"
import { FRAGMENT, VERTEX, type WallKind } from "./shaders"
import type { Theme } from "./types"

type Painted = { ok: true; buildMs: number } | { ok: false; why: string }

const programs = new WeakMap<
  WebGL2RenderingContext,
  Map<WallKind, WebGLProgram>
>()

// The first of a compiler's complaints, short enough for a phone's corner.
function brief(log: string | null): string {
  return (log ?? "").replace(/\s+/g, " ").trim().slice(0, 120) || "no log"
}

/** The program for one wallpaper, or why there is none. */
function build(
  gl: WebGL2RenderingContext,
  kind: WallKind
): WebGLProgram | string {
  const known = programs.get(gl) ?? new Map<WallKind, WebGLProgram>()
  programs.set(gl, known)
  const ready = known.get(kind)
  if (ready) return ready
  const program = gl.createProgram()
  for (const [type, name, source] of [
    [gl.VERTEX_SHADER, "vertex", VERTEX],
    [gl.FRAGMENT_SHADER, "fragment", FRAGMENT[kind]],
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) return `no ${name} shader`
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      return `${name} compile: ${brief(gl.getShaderInfoLog(shader))}`
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    return `link: ${brief(gl.getProgramInfoLog(program))}`
  // One triangle that covers the screen.
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW
  )
  const at = gl.getAttribLocation(program, "aPos")
  gl.enableVertexAttribArray(at)
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0)
  known.set(kind, program)
  return program
}

/**
 * The sizes this GPU gives a fragment shader's numbers. A whole number with
 * fewer than 32 bits breaks the hash; "mediump" is what it gets unasked.
 */
function gpu(gl: WebGL2RenderingContext): string {
  const of = (type: number) =>
    gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, type)
  const int = of(gl.HIGH_INT)
  const unasked = of(gl.MEDIUM_INT)
  const float = of(gl.HIGH_FLOAT)
  if (!int || !unasked || !float) return "number sizes unknown"
  return (
    `highp int ${int.rangeMin + 1} bits (mediump ${unasked.rangeMin + 1})` +
    ` · highp float ${float.precision} bits, up to 2^${float.rangeMax}`
  )
}

function context(canvas: HTMLCanvasElement): WebGL2RenderingContext | null {
  return canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    // The picture has to stay after its one frame.
    preserveDrawingBuffer: true,
    powerPreference: "low-power",
  })
}

/**
 * Fills the canvas, or says why it can't. `drawn` gets the time the GPU
 * took, once it has finished: a fence is asked now and then, between tasks,
 * because blocking on the GPU would stall the page (and Chrome's `finish()`
 * returns at once anyway).
 */
function paint(
  canvas: HTMLCanvasElement,
  kind: WallKind,
  width: number,
  height: number,
  drawn: (ms: number) => void
): Painted {
  const gl = context(canvas)
  if (!gl) return { ok: false, why: "no WebGL 2" }
  if (gl.isContextLost()) return { ok: false, why: "context lost" }
  canvas.dataset.gpu = gpu(gl)
  const start = performance.now()
  const program = build(gl, kind)
  if (typeof program === "string") return { ok: false, why: program }
  const built = performance.now()
  canvas.width = width
  canvas.height = height
  gl.viewport(0, 0, width, height)
  gl.useProgram(program)
  gl.uniform2f(gl.getUniformLocation(program, "uRes"), width, height)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
  gl.flush()
  const ask = () => {
    if (!fence || gl.isContextLost()) return
    const state = gl.clientWaitSync(fence, 0, 0)
    if (state === gl.TIMEOUT_EXPIRED) {
      setTimeout(ask, 2)
      return
    }
    gl.deleteSync(fence)
    if (state !== gl.WAIT_FAILED) drawn(performance.now() - built)
  }
  setTimeout(ask, 0)
  return { ok: true, buildMs: built - start }
}

const PROBE = 16
// Wider than our own dither (1) and than the noise some browsers add to
// what a page reads back from a canvas.
const SAME = 6

/**
 * Is the picture one flat colour? A shader that runs but goes wrong (a
 * number too small for the hash, say) paints exactly that. Reads a 16 by 16
 * grid of points back. Only a diagnosis: the canvas stays as it is.
 */
function flat(canvas: HTMLCanvasElement): boolean {
  const probe = document.createElement("canvas")
  probe.width = PROBE
  probe.height = PROBE
  const ctx = probe.getContext("2d", { willReadFrequently: true })
  if (!ctx) return false
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(canvas, 0, 0, PROBE, PROBE)
  const data = ctx.getImageData(0, 0, PROBE, PROBE).data
  for (let channel = 0; channel < 3; channel++) {
    let low = 255
    let high = 0
    for (let i = channel; i < data.length; i += 4) {
      const value = data[i] ?? 0
      if (value < low) low = value
      if (value > high) high = value
    }
    if (high - low > SAME) return false
  }
  return true
}

/** Pearl by day, the black pearl by night; "system" follows the phone. */
export function Wallpaper({ theme }: { theme: Theme }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const dark = window.matchMedia("(prefers-color-scheme: dark)")
    let frame = 0
    let last = ""
    let round = 0
    const draw = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        // Three device pixels per CSS pixel is the most a phone shows.
        const scale = Math.min(window.devicePixelRatio || 1, 3)
        const width = Math.round(canvas.clientWidth * scale)
        const height = Math.round(canvas.clientHeight * scale)
        const day = theme === "light" || (theme === "system" && !dark.matches)
        const kind: WallKind = day ? "day" : "black"
        const key = `${width}x${height}:${kind}`
        if (width === 0 || height === 0 || key === last) return
        last = key
        round += 1
        const mine = round
        delete canvas.dataset.drawMs
        delete canvas.dataset.why
        const painted = paint(canvas, kind, width, height, (ms) => {
          if (mine !== round) return
          canvas.dataset.drawMs = ms.toFixed(0)
          if (flat(canvas)) canvas.dataset.painted = "flat"
        })
        if (painted.ok) {
          canvas.dataset.painted = "yes"
          canvas.dataset.buildMs = painted.buildMs.toFixed(0)
          canvas.dataset.size = `${width}x${height}`
        } else {
          // Hidden only when it can never paint: a lost context comes back.
          canvas.dataset.painted =
            painted.why === "context lost" ? "lost" : "no"
          canvas.dataset.why = painted.why
        }
      })
    }
    // A lost context takes its programs with it: forget them, and ask for
    // the context back. The canvas stays in the page (hidden it would have
    // no size, and nothing would redraw it).
    const lost = (event: Event) => {
      event.preventDefault()
      const gl = context(canvas)
      if (gl) programs.delete(gl)
      round += 1
      delete canvas.dataset.drawMs
      canvas.dataset.painted = "lost"
      canvas.dataset.why = "context lost"
    }
    const restored = () => {
      last = ""
      draw()
    }
    const observer = new ResizeObserver(draw)
    observer.observe(canvas)
    dark.addEventListener("change", draw)
    canvas.addEventListener("webglcontextlost", lost)
    canvas.addEventListener("webglcontextrestored", restored)
    draw()
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      dark.removeEventListener("change", draw)
      canvas.removeEventListener("webglcontextlost", lost)
      canvas.removeEventListener("webglcontextrestored", restored)
    }
  }, [theme])

  return <canvas ref={ref} className="wall-canvas" aria-hidden="true" />
}
