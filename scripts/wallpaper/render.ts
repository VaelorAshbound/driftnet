// Renders the wallpaper's still images (DN-13 T5): each theme's shader
// (shaders.ts) drawn once in Chromium at a portrait and a landscape size,
// encoded as WebP into src/assets/wallpaper/. Vite fingerprints them, so
// they are cached for a year. Run after changing a shader or a size:
//
//   node scripts/wallpaper/render.ts
//
// The sizes: a large phone at 3x (430 x 932 CSS px) and a 1440p screen.
// The shader scales its pattern to the short side, so each shape is drawn
// at its own size rather than cropped from the other.
import { mkdir, writeFile } from "node:fs/promises"
import { chromium } from "@playwright/test"
import { FRAGMENT, VERTEX, type WallKind } from "./shaders.ts"

const OUT = new URL("../../src/assets/wallpaper/", import.meta.url)
const SHAPES = { portrait: [1290, 2796], landscape: [2560, 1440] } as const
const THEMES: Record<"day" | "night", WallKind> = { day: "day", night: "black" }
const QUALITY = Number(process.env.WALLPAPER_QUALITY ?? 0.8)

/** Runs in the page: draws one shader and returns it as WebP, base64. */
async function draw(args: {
  vertex: string
  fragment: string
  width: number
  height: number
  quality: number
}): Promise<string> {
  const canvas = new OffscreenCanvas(args.width, args.height)
  const gl = canvas.getContext("webgl2", { preserveDrawingBuffer: true })
  if (!gl) throw new Error("no WebGL 2")
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, args.vertex],
    [gl.FRAGMENT_SHADER, args.fragment],
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) throw new Error("no shader")
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(shader) ?? "compile failed")
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(program) ?? "link failed")
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW
  )
  const at = gl.getAttribLocation(program, "aPos")
  gl.enableVertexAttribArray(at)
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0)
  gl.viewport(0, 0, args.width, args.height)
  gl.uniform2f(gl.getUniformLocation(program, "uRes"), args.width, args.height)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  const blob = await canvas.convertToBlob({
    type: "image/webp",
    quality: args.quality,
  })
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ""
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

const browser = await chromium.launch({ args: ["--use-angle=swiftshader"] })
try {
  const page = await browser.newPage()
  await mkdir(OUT, { recursive: true })
  for (const [theme, kind] of Object.entries(THEMES)) {
    for (const [shape, [width, height]] of Object.entries(SHAPES)) {
      const webp = await page.evaluate(draw, {
        vertex: VERTEX,
        fragment: FRAGMENT[kind],
        width,
        height,
        quality: QUALITY,
      })
      const bytes = Buffer.from(webp, "base64")
      const name = `${theme}-${shape}.webp`
      await writeFile(new URL(name, OUT), bytes)
      console.log(
        `${name}: ${width}x${height}, ${Math.round(bytes.length / 1024)} KiB`
      )
    }
  }
} finally {
  await browser.close()
}
