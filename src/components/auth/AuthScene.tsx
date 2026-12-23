import { isWinterSeason } from '../../lib/season'
import type { Expression } from '../../lib/types'
import { COURSES } from '../../content'
import type { CSSProperties } from 'react'
import { LangLogo } from '../LangLogo'
import { Mascot } from '../Mascot'
import type { Motion } from '../Mascot'
import { Snowfall } from '../Winter'
import { cx } from '../ui'

/** What the form is doing, so QUEST can react to it. */
export type AuthMood = 'signup' | 'login' | 'typing' | 'secret' | 'peek' | 'oops' | 'busy' | 'done'

const MOODS: Record<AuthMood, { face: Expression; motion?: Motion; line: string }> = {
  signup: { face: 'happy', motion: 'wave', line: "Hi, I'm QUEST! Ready to write your first code?" },
  login: { face: 'excited', motion: 'wave', line: 'You came back! Your path is waiting.' },
  typing: { face: 'curious', motion: 'nod', line: 'Nice to meet you!' },
  secret: { face: 'sleeping', line: "Eyes closed. I'm not looking!" },
  peek: { face: 'curious', motion: 'look', line: 'Oh, I can see it now!' },
  oops: { face: 'disappointed', motion: 'shake', line: "Hmm, something isn't right. Try once more?" },
  busy: { face: 'determined', motion: 'pump', line: 'Opening your path…' },
  done: { face: 'victorious', motion: 'dance', line: 'Now check your email!' },
}

const TOKENS: Array<{ text: string; left: string; top: string; rot: number; wide?: boolean }> = [
  { text: 'print("hi")', left: '7%', top: '16%', rot: -8, wide: true },
  { text: '</>', left: '82%', top: '14%', rot: 10 },
  { text: '{ }', left: '9%', top: '52%', rot: 9 },
  { text: 'x += 1', left: '76%', top: '46%', rot: -7 },
  { text: 'if win:', left: '66%', top: '26%', rot: 6, wide: true },
  { text: 'SELECT *', left: '16%', top: '34%', rot: -5, wide: true },
]

function Quest({ mood }: { mood: AuthMood }) {
  const { face, motion, line } = MOODS[mood]
  return (
    <div className="awake flex min-h-0 w-full flex-1 flex-col items-center justify-end lg:justify-center">
      <p key={line} className="animate-spring relative mb-2.5 max-w-[300px] shrink-0 [@container_(max-height:175px)]:hidden lg:mb-4 rounded-2xl bg-white px-4 py-2 text-center text-[14px] font-bold leading-snug text-[#1d3a78] shadow-lg lg:max-w-[340px] lg:px-5 lg:py-3 lg:text-[18px]">
        {line}
        <span className="absolute -bottom-1.5 left-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-45 rounded-[2px] bg-white" />
      </p>
      {/* Takes whatever height is left, so the page never needs to scroll. */}
      <Mascot key={mood} expression={face} motion={motion} size={250} className="h-auto max-h-[190px] min-h-0 w-auto max-w-full flex-1 lg:max-h-[262px]" />
    </div>
  )
}

/** The sky above (phones) or beside (wide screens) the log-in form. QUEST reacts to what is being typed. */
export function AuthScene({ mood }: { mood: AuthMood }) {
  return (
    <aside className="auth-sky on-sky relative isolate flex min-h-[92px] flex-1 flex-col items-center overflow-hidden px-5 pb-1 pt-3 [container-type:size] lg:min-h-0 lg:p-10">
      {isWinterSeason() && <Snowfall className="absolute" />}
      <div className="absolute inset-0 -z-10" aria-hidden="true">
        {TOKENS.map((t, i) => (
          <span key={t.text} className={cx('token', t.wide && 'hidden lg:block')} style={{ left: t.left, top: t.top, '--rot': `${t.rot}deg`, animationDelay: `${i * -1.1}s` } as CSSProperties}>{t.text}</span>
        ))}
      </div>
      <svg className="absolute inset-x-0 bottom-0 -z-10 h-14 w-full lg:h-44" viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 45C90 5 160 25 230 45S350 60 400 20V100H0z" fill="#fff" opacity="0.35" />
        <path d="M0 70C80 40 150 50 220 68s120 12 180-14V100H0z" className="fill-card" />
      </svg>

      <p className="shrink-0 text-[26px] font-extrabold lowercase leading-none tracking-tight text-white lg:self-start lg:text-[34px]">coquest</p>

      <div className="mt-2 flex min-h-0 w-full flex-1 flex-col items-center" aria-hidden="true">
        <Quest mood={mood} />
      </div>

      <div className="hidden w-full max-w-lg shrink-0 flex-col items-center pb-20 pt-4 text-center lg:flex">
        <h1 className="text-[36px] font-extrabold leading-[1.12] tracking-tight text-white">The free, fun and effective way to learn to code.</h1>
        <div className="mt-6 flex flex-wrap justify-center gap-3" aria-label="Languages you can learn">
          {COURSES.map((c) => <span key={c.id} className="press flex h-12 w-12 items-center justify-center rounded-2xl bg-white shadow-md"><LangLogo lang={c.id} size={28} /></span>)}
        </div>
      </div>
    </aside>
  )
}
