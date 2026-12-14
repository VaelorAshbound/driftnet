// DN-11 prototype, step 1: the wallpaper. A fixed full-screen canvas that a
// fragment shader fills ONCE; it is drawn again only when the screen size or
// the theme changes. Nothing on it moves, so scrolling over it costs nothing
// and nothing stirs at the edge of sight while you read.
//
// Without WebGL 2 the canvas stays hidden and the page keeps the plain
// colour from stage.css.
import { useEffect, useRef } from "react"
import { FRAGMENT, VERTEX, type WallKind } from "./shaders"
import type { Theme } from "./types"

type Painted = { buildMs: number }

const programs = new WeakMap<
  WebGL2RenderingContext,
  Map<WallKind, WebGLProgram>
>()

function build(
  gl: WebGL2RenderingContext,
  kind: WallKind
): WebGLProgram | null {
  const known = programs.get(gl) ?? new Map<WallKind, WebGLProgram>()
  programs.set(gl, known)
  const ready = known.get(kind)
  if (ready) return ready
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT[kind]],
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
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
 * Fills the canvas. Null when this browser can't. `drawn` gets the time the
 * GPU took, once it has finished: a fence is asked now and then, between
 * tasks, because blocking on the GPU would stall the page (and Chrome's
 * `finish()` returns at once anyway).
 */
function paint(
  canvas: HTMLCanvasElement,
  kind: WallKind,
  light: boolean,
  width: number,
  height: number,
  drawn: (ms: number) => void
): Painted | null {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    // The picture has to stay after its one frame.
    preserveDrawingBuffer: true,
    powerPreference: "low-power",
  })
  if (!gl) return null
  const start = performance.now()
  const program = build(gl, kind)
  if (!program) return null
  const built = performance.now()
  canvas.width = width
  canvas.height = height
  gl.viewport(0, 0, width, height)
  gl.useProgram(program)
  gl.uniform2f(gl.getUniformLocation(program, "uRes"), width, height)
  gl.uniform1f(gl.getUniformLocation(program, "uLight"), light ? 1 : 0)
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
  return { buildMs: built - start }
}

export function Wallpaper({ kind, theme }: { kind: WallKind; theme: Theme }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const dark = window.matchMedia("(prefers-color-scheme: dark)")
    let frame = 0
    let last = ""
    const draw = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const light = theme === "light" || (theme === "system" && !dark.matches)
        // Three device pixels per CSS pixel is the most a phone shows.
        const scale = Math.min(window.devicePixelRatio || 1, 3)
        const width = Math.round(canvas.clientWidth * scale)
        const height = Math.round(canvas.clientHeight * scale)
        const key = `${width}x${height}:${light}`
        if (width === 0 || height === 0 || key === last) return
        last = key
        delete canvas.dataset.drawMs
        const painted = paint(canvas, kind, light, width, height, (ms) => {
          canvas.dataset.drawMs = ms.toFixed(0)
        })
        canvas.dataset.painted = painted ? "yes" : "no"
        if (painted) {
          canvas.dataset.buildMs = painted.buildMs.toFixed(0)
          canvas.dataset.size = `${width}x${height}`
        }
      })
    }
    // A lost context takes its programs with it: forget them, and ask for
    // the context back.
    const lost = (event: Event) => {
      event.preventDefault()
      const gl = canvas.getContext("webgl2")
      if (gl) programs.delete(gl)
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
  }, [kind, theme])

  return <canvas ref={ref} className="wall-canvas" aria-hidden="true" />
}
