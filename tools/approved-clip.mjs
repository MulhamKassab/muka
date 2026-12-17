#!/usr/bin/env node
// Turns a video into the clip Muka plays when you approve a prompt: small pixel
// frames drawn as SVG, and the sound as an MP3. Needs ffmpeg on the PATH (or
// FFMPEG set to its path). Nothing is downloaded: give it a file you have.
//
//   node tools/approved-clip.mjs <video> [--out <folder>] [--width 96] [--height 54] [--fps 10] [--start 0] [--length 8]
//
// --start and --length (seconds) keep one piece of the video: the meme's moment.
// Several clips make a pool: put each in its own folder under media/approved/
// (played at random when you approve) or media/denied/ (when you refuse), e.g.
// --out media/approved/knuckles.
//
// The output goes to media/approved/ beside this tools folder unless --out
// names another: meta.json, frames-000.txt, frames-001.txt... (one SVG body a
// line, each file under 3 MiB: a mod reads at most 4 MiB at once) and the sound as
// sound-000.wav, sound-001.wav... (10 seconds each: the desktop app plays a
// WAV of at most 1 MiB).
// media/ is not tracked by git: a clip is yours to keep, not the repository's.

import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync, existsSync, rmSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** The colour a pixel is drawn in: 4 bits a channel, as a 3-digit hex colour. */
export const shortHex = (r, g, b) => '#' + [r, g, b].map(v => Math.min(15, Math.round(v / 17)).toString(16)).join('')

/**
 * One frame's SVG body from its RGB bytes: one path per colour, each pixel run
 * along a row drawn as `M x y h n v 1 h -n z`. Runs of one colour join along a
 * row, so a flat area costs a few characters.
 */
export const frameBody = (rgb, width, height) => {
  const runs = new Map()
  for (let y = 0; y < height; y++) {
    let x = 0
    while (x < width) {
      const at = (y * width + x) * 3
      const colour = shortHex(rgb[at], rgb[at + 1], rgb[at + 2])
      let end = x + 1
      while (end < width) {
        const next = (y * width + end) * 3
        if (shortHex(rgb[next], rgb[next + 1], rgb[next + 2]) !== colour) break
        end += 1
      }
      const list = runs.get(colour) ?? []
      list.push(`M${x} ${y}h${end - x}v1h-${end - x}z`)
      runs.set(colour, list)
      x = end
    }
  }
  return [...runs].map(([colour, list]) => `<path fill="${colour}" d="${list.join('')}"/>`).join('')
}

/** The whole SVG document for a frame body, scaled up with crisp pixels. */
export const frameSvg = (body, width, height, scale = 4) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width * scale}" height="${height * scale}" shape-rendering="crispEdges">${body}</svg>`

/** Seconds of sound in each WAV piece, and the most bytes a piece may have. */
export const SOUND_PIECE_S = 10
export const SOUND_MAX = 1024 * 1024

/** The most characters in one frames file: a mod reads at most 4 MiB at once. */
export const FRAMES_FILE_MAX = 3 * 1024 * 1024

/** Splits frame bodies into runs whose joined text (one a line) stays at or under max characters. */
export const chunkFrames = (bodies, max) => {
  const parts = []
  let part = []
  let size = 0
  for (const body of bodies) {
    if (part.length > 0 && size + body.length + 1 > max) {
      parts.push(part)
      part = []
      size = 0
    }
    part.push(body)
    size += body.length + 1
  }
  if (part.length > 0) parts.push(part)
  return parts
}

/** The engine refuses an Svg source longer than this. */
export const SVG_MAX = 131072

const main = () => {
  const args = process.argv.slice(2)
  const flag = (name, fallback) => {
    const at = args.indexOf(`--${name}`)
    if (at < 0) return fallback
    const value = args[at + 1]
    args.splice(at, 2)
    return value
  }
  const here = dirname(fileURLToPath(import.meta.url))
  const out = resolve(flag('out', join(here, '..', 'media', 'approved')))
  const width = Number(flag('width', '96'))
  const height = Number(flag('height', '54'))
  const fps = Number(flag('fps', '10'))
  const start = Number(flag('start', '0'))
  const length = flag('length', undefined)
  const cut = [...(start > 0 ? ['-ss', String(start)] : []), ...(length !== undefined ? ['-t', String(Number(length))] : [])]
  const input = args[0]
  if (!input || !existsSync(input)) {
    console.error('Give the video file: node tools/approved-clip.mjs <video> [--out <folder>]')
    process.exit(2)
  }
  if (!(start >= 0) || (length !== undefined && !(Number(length) > 0))) {
    console.error('--start takes seconds from 0, --length seconds above 0.')
    process.exit(2)
  }
  if (![width, height].every(n => Number.isInteger(n) && n > 0 && n <= 400) || !(Number.isInteger(fps) && fps > 0 && fps <= 60)) {
    console.error('--width and --height take whole numbers from 1 to 400, --fps from 1 to 60 (the most the player takes).')
    process.exit(2)
  }
  const ffmpeg = process.env.FFMPEG || 'ffmpeg'
  const raw = spawnSync(ffmpeg, ['-v', 'error', ...cut, '-i', input, '-vf', `fps=${fps},scale=${width}:${height}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], {
    maxBuffer: 1024 * 1024 * 1024,
  })
  if (raw.status !== 0) {
    console.error(`ffmpeg could not read the frames: ${String(raw.stderr || raw.error || '').trim()}`)
    process.exit(1)
  }
  const size = width * height * 3
  const count = Math.floor(raw.stdout.length / size)
  if (count === 0) {
    console.error('The video gave no frames.')
    process.exit(1)
  }
  const bodies = []
  let longest = 0
  for (let i = 0; i < count; i++) {
    const body = frameBody(raw.stdout.subarray(i * size, (i + 1) * size), width, height)
    longest = Math.max(longest, frameSvg(body, width, height).length)
    bodies.push(body)
  }
  if (longest > SVG_MAX) {
    console.error(`A frame comes to ${longest} characters, over the ${SVG_MAX} the panel accepts: try a smaller --width and --height.`)
    process.exit(1)
  }
  mkdirSync(out, { recursive: true })
  for (const old of readdirSync(out)) if (/^(sound(-\d+)?\.(mp3|wav)|frames(-\d+)?\.txt)$/.test(old)) rmSync(join(out, old))
  spawnSync(ffmpeg, ['-v', 'error', '-y', ...cut, '-i', input, '-vn', '-ac', '1', '-ar', '22050', '-c:a', 'pcm_s16le', '-f', 'segment', '-segment_time', String(SOUND_PIECE_S), join(out, 'sound-%03d.wav')])
  const sounds = readdirSync(out).filter(n => /^sound-\d{3}\.wav$/.test(n)).sort()
  const tooBig = sounds.find(n => statSync(join(out, n)).size > SOUND_MAX)
  if (tooBig) {
    console.error(`${tooBig} is over 1 MiB, which the desktop app will not play.`)
    process.exit(1)
  }
  const framesFiles = []
  for (const part of chunkFrames(bodies, FRAMES_FILE_MAX)) {
    const name = `frames-${String(framesFiles.length).padStart(3, '0')}.txt`
    writeFileSync(join(out, name), part.join('\n'))
    framesFiles.push(name)
  }
  const hasSound = sounds.length > 0
  const meta = { fps, width, height, frames: count, framesFiles, sounds, soundPieceSeconds: SOUND_PIECE_S }
  writeFileSync(join(out, 'meta.json'), JSON.stringify(meta, null, 2))
  console.log(`${count} frames at ${fps} a second (${(count / fps).toFixed(1)} s), ${width}x${height}, largest frame ${longest} characters, sound ${hasSound ? `${sounds.length} piece(s)` : 'none'}: ${out}`)
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) main()
