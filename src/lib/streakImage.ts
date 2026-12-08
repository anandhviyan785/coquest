import { BOLT_EDGE, BOLT_FILL, BOLT_PATH, FLAME_INNER_PATH as FLAME_INNER, FLAME_OUTER_PATH as FLAME_OUTER, boltAngle, flameLook, type FlameLook } from './flameLook.ts'
import { shareFileName, type WeekDay } from './streakShare.ts'

/** Instagram story size. */
export const STORY_WIDTH = 1080
export const STORY_HEIGHT = 1920

const FONT = '"Inter Variable", Inter, system-ui, sans-serif'
/** The flame grows with the streak, keeping its base where the normal flame's base is. */
const FLAME_BASE_Y = 772
/** Where the flame's base sits inside its 32 x 32 box. */
const FLAME_BASE_SHARE = 27 / 32
const FLAME_SIZE = 560
const FLAME_GROWTH = 150
const BOLT_SIZE = 120
/** Bolts sit on an oval around the flame: wide to the sides, short above, so they stay clear of the title. */
const BOLT_REACH_X = 0.66
const BOLT_REACH_Y = 0.36
const CONFETTI_COLORS = ['#FFFFFF', '#FFC800', '#CE82FF', '#58CC02', '#1CB0F6']
const CONFETTI_COUNT = 140
const RAY_COUNT = 16
/** Lightning crackles beside the flame, from day 7: kept to the sides so they never touch the title. */
const CRACKLE_PTS: ReadonlyArray<readonly [number, number]> = [[6, 0], [2.5, 8], [8, 10.5], [3.5, 18], [7, 24]]
const CRACKLE_HEIGHT = 0.15
const CRACKLE_REACH_X = 0.5
const CRACKLE_REACH_Y = 0.34
const CRACKLE_SPREAD = 0.9
const CRACKLE_GLOW = '#8FD3FF'
/** Soft light circles drifting in the sky. */
const BOKEH: ReadonlyArray<readonly [x: number, y: number, r: number]> = [[150, 420, 90], [930, 360, 120], [880, 980, 70], [190, 1120, 110], [540, 1640, 160]]

export interface StoryCard { streak: number; cheer: string; week: WeekDay[]; username: string; mascot?: SVGSVGElement | null }

/** Confetti stays in the side margins and above the footer, so it never lands on text or QUEST. */
const CONFETTI_MARGIN = 210
const CONFETTI_BOTTOM = 1540
const inConfettiZone = (x: number, y: number): boolean =>
  (x < CONFETTI_MARGIN || x > STORY_WIDTH - CONFETTI_MARGIN) && y < CONFETTI_BOTTOM

const drawBackground = (ctx: CanvasRenderingContext2D, look: FlameLook) => {
  const sky = ctx.createLinearGradient(0, 0, 0, STORY_HEIGHT)
  sky.addColorStop(0, look.sky[0])
  sky.addColorStop(0.55, look.sky[1])
  sky.addColorStop(1, look.sky[2])
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT)
  const glow = ctx.createRadialGradient(STORY_WIDTH / 2, 560, 0, STORY_WIDTH / 2, 560, 620)
  glow.addColorStop(0, 'rgba(255,255,255,0.42)')
  glow.addColorStop(0.45, 'rgba(255,255,255,0.16)')
  glow.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT)
  for (const [x, y, r] of BOKEH) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(255,255,255,0.07)'
    ctx.fill()
  }
  ctx.save()
  ctx.translate(STORY_WIDTH / 2, 760)
  ctx.fillStyle = 'rgba(255,255,255,0.12)'
  for (let i = 0; i < RAY_COUNT; i++) {
    ctx.rotate((Math.PI * 2) / RAY_COUNT)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(-90, -1500)
    ctx.lineTo(90, -1500)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
  for (let i = 0; i < CONFETTI_COUNT; i++) {
    const x = (i * 211) % STORY_WIDTH
    const y = (i * 397) % STORY_HEIGHT
    if (!inConfettiZone(x, y)) continue
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(i)
    ctx.fillStyle = CONFETTI_COLORS[i % CONFETTI_COLORS.length]
    ctx.globalAlpha = 0.75
    if (i % 2) ctx.fillRect(-9, -5, 18, 10)
    else { ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill() }
    ctx.restore()
  }
}

const drawShape = (ctx: CanvasRenderingContext2D, path: string, x: number, y: number, size: number, fill: string) => {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 32, size / 32)
  ctx.fillStyle = fill
  ctx.fill(new Path2D(path))
  ctx.restore()
}

/** The big white flame: grows with the streak, its core cools from yellow to icy blue, bolts crackle around it. */
const drawFlame = (ctx: CanvasRenderingContext2D, look: FlameLook) => {
  const size = FLAME_SIZE + FLAME_GROWTH * look.heat
  const left = STORY_WIDTH / 2 - size / 2
  const top = FLAME_BASE_Y - size * FLAME_BASE_SHARE
  ctx.save()
  ctx.shadowColor = look.evolved ? look.outer : 'rgba(255, 200, 80, 0.9)'
  ctx.shadowBlur = look.evolved ? 70 + 70 * look.heat : 50
  ctx.shadowOffsetY = 0
  drawShape(ctx, FLAME_OUTER, left, top, size, '#FFFFFF')
  ctx.restore()
  drawShape(ctx, FLAME_INNER, left, top, size, look.inner)
  const cx = STORY_WIDTH / 2
  const cy = top + size / 2
  drawCrackles(ctx, look, cx, cy, size)
  for (let i = 0; i < look.bolts; i++) {
    const angle = boltAngle(i, look.bolts)
    const x = cx + Math.cos(angle) * size * BOLT_REACH_X - BOLT_SIZE / 2
    const y = cy + Math.sin(angle) * size * BOLT_REACH_Y - BOLT_SIZE / 2
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(BOLT_SIZE / 32, BOLT_SIZE / 32)
    ctx.fillStyle = BOLT_FILL
    ctx.strokeStyle = BOLT_EDGE
    ctx.lineWidth = 1.4
    ctx.lineJoin = 'round'
    const bolt = new Path2D(BOLT_PATH)
    ctx.fill(bolt)
    ctx.stroke(bolt)
    ctx.restore()
  }
}

/** Little zig-zags of lightning on both sides of the flame, more as the streak grows. */
const drawCrackles = (ctx: CanvasRenderingContext2D, look: FlameLook, cx: number, cy: number, size: number) => {
  const perSide = Math.ceil(look.crackles / 2)
  const scale = (size * CRACKLE_HEIGHT) / 24
  for (let i = 0; i < look.crackles; i++) {
    const right = i % 2 === 0
    const step = Math.floor(i / 2)
    const t = perSide <= 1 ? 0 : step / (perSide - 1) - 0.5
    const side = t * CRACKLE_SPREAD
    const angle = right ? side : Math.PI - side
    ctx.save()
    ctx.translate(cx + Math.cos(angle) * size * CRACKLE_REACH_X, cy + Math.sin(angle) * size * CRACKLE_REACH_Y)
    ctx.rotate(angle + Math.PI / 2)
    ctx.scale(scale, scale)
    ctx.translate(-5, -12)
    ctx.strokeStyle = '#FFFFFF'
    ctx.lineWidth = 2.2
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.shadowColor = CRACKLE_GLOW
    ctx.shadowBlur = 18
    ctx.beginPath()
    CRACKLE_PTS.forEach(([x, y], k) => (k === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)))
    ctx.stroke()
    ctx.restore()
  }
}

const pill = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string) => {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, h / 2)
  ctx.fill()
}

const drawText = (ctx: CanvasRenderingContext2D, text: string, y: number, size: number, color: string, weight = 800) => {
  ctx.font = `${weight} ${size}px ${FONT}`
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(text, STORY_WIDTH / 2, y)
}

const drawWeek = (ctx: CanvasRenderingContext2D, week: WeekDay[], y: number, look: FlameLook) => {
  const gap = 128
  const start = STORY_WIDTH / 2 - (gap * (week.length - 1)) / 2
  ctx.fillStyle = 'rgba(255,255,255,0.14)'
  ctx.beginPath()
  ctx.roundRect(70, y - 76, STORY_WIDTH - 140, 200, 48)
  ctx.fill()
  week.forEach((day, i) => {
    const x = start + gap * i
    ctx.beginPath()
    ctx.arc(x, y, 46, 0, Math.PI * 2)
    ctx.fillStyle = day.lit ? '#FFFFFF' : 'rgba(255,255,255,0.25)'
    ctx.fill()
    if (day.lit) {
      drawShape(ctx, FLAME_OUTER, x - 28, y - 30, 56, look.outer)
      drawShape(ctx, FLAME_INNER, x - 28, y - 30, 56, look.inner)
    }
    ctx.font = `800 30px ${FONT}`
    ctx.fillStyle = '#FFFFFF'
    ctx.textAlign = 'center'
    ctx.fillText(day.label, x, y + 92)
  })
}

/** Loads an on-screen SVG (QUEST) as an image the canvas can draw. */
const svgToImage = (svg: SVGSVGElement): Promise<HTMLImageElement> => {
  const clone = svg.cloneNode(true) as SVGSVGElement
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }))
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => { URL.revokeObjectURL(url); resolve(img) }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not draw QUEST onto the card.')) }
    img.src = url
  })
}

/** Draws the 1080 x 1920 streak card and returns it as a PNG. */
export const drawStreakCard = async (card: StoryCard): Promise<Blob> => {
  await document.fonts?.ready
  const canvas = document.createElement('canvas')
  canvas.width = STORY_WIDTH
  canvas.height = STORY_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Your browser cannot draw images here.')
  const look = flameLook(card.streak)
  drawBackground(ctx, look)
  pill(ctx, STORY_WIDTH / 2 - 150, 56, 300, 96, 'rgba(255,255,255,0.18)')
  drawText(ctx, 'coquest', 126, 64, '#FFFFFF', 900)
  drawFlame(ctx, look)
  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)'
  ctx.shadowOffsetY = 14
  drawText(ctx, String(card.streak), 1080, card.streak >= 100 ? 300 : 360, '#FFFFFF', 900)
  ctx.restore()
  pill(ctx, STORY_WIDTH / 2 - 260, 1130, 520, 104, '#FFFFFF')
  drawText(ctx, 'DAY STREAK!', 1202, 58, look.evolved ? look.outer : '#2470E8', 900)
  if (look.evolved) drawText(ctx, look.stage.toUpperCase(), 1278, 34, 'rgba(255,255,255,0.85)', 900)
  drawText(ctx, card.cheer, look.evolved ? 1350 : 1330, 44, '#FFFFFF', 700)
  drawWeek(ctx, card.week, 1480, look)
  if (card.mascot) {
    const quest = await svgToImage(card.mascot)
    ctx.drawImage(quest, STORY_WIDTH - 360, 1622, 280, 280)
  }
  ctx.textAlign = 'left'
  ctx.font = `800 40px ${FONT}`
  ctx.fillStyle = '#FFFFFF'
  ctx.fillText(`@${card.username}`, 90, 1740)
  ctx.font = `600 34px ${FONT}`
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.fillText('learning to code on coquest', 90, 1796)
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the image.'))), 'image/png'))
}

export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled'

/** Saves the card as a PNG file. */
export const downloadCard = (blob: Blob, streak: number): void => {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = shareFileName(streak)
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Opens the device share sheet (Instagram Stories lives there on phones). Falls back to a download. */
export const shareCard = async (blob: Blob, streak: number): Promise<ShareOutcome> => {
  const file = new File([blob], shareFileName(streak), { type: 'image/png' })
  if (!navigator.canShare?.({ files: [file] })) {
    downloadCard(blob, streak)
    return 'downloaded'
  }
  try {
    await navigator.share({ files: [file], title: `${streak}-day streak on coquest` })
    return 'shared'
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
    throw error
  }
}
