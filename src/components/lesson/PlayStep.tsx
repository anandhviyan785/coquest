import { LoaderCircle, Play, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { explainError } from '../../lib/errors'
import { codeChanged } from '../../lib/lessonFlow'
import { runCode, warmRuntime } from '../../lib/runner'
import type { RunResult } from '../../lib/runner'
import type { Expression, LangId } from '../../lib/types'
import { CodeEditor } from '../CodeEditor'
import { Confetti } from '../Confetti'
import { Mascot } from '../Mascot'
import type { Motion } from '../Mascot'
import { Button, ScreenFooter, cx } from '../ui'

const IDEAS = ['Change a word inside the quotes', 'Change a number', 'Copy a line and tweak it', 'Break it on purpose and read the error']

/** What QUEST says, given the latest run. */
function reaction(result: RunResult | null, changed: boolean, runs: number): { face: Expression; motion: Motion; line: string } {
  if (!result) return { face: 'excited', motion: 'wave', line: 'Your turn to play! This is the example from before. Change anything you like, then press Run.' }
  if (result.error || result.timedOut) return { face: 'thinking', motion: 'look', line: 'Ooh, an error! That is how coders learn. Read it, fix it, and run again.' }
  if (!changed) return { face: 'curious', motion: 'nod', line: runs > 1 ? 'Same code, same result. Now change something and see what happens!' : 'It works! Now change something and run it again.' }
  return { face: 'victorious', motion: 'dance', line: 'You changed the code and made it your own. That is real coding!' }
}

const needsInput = (code: string): boolean => /\binput\s*\(|\bcin\s*>>|\bScanner\b|\bprompt\s*\(/.test(code)

function Output({ result, lang }: { result: RunResult; lang: LangId }) {
  const help = result.error ? explainError(lang, result.error) : null
  return (
    <div className="animate-pop mt-3 max-h-32 overflow-y-auto rounded-xl border-2 border-line bg-surface px-4 py-2 font-mono text-[14px]" role="status">
      {result.stdout && <pre className="whitespace-pre-wrap text-ink">{result.stdout}</pre>}
      {result.stderr && <pre className="whitespace-pre-wrap text-gold-dark">{result.stderr}</pre>}
      {result.error && <pre className="whitespace-pre-wrap text-bad">{result.error}</pre>}
      {result.timedOut && <p className="text-bad">The program ran too long. Does a loop ever end?</p>}
      {!result.stdout && !result.stderr && !result.error && !result.timedOut && <p className="font-sans text-faint">The program finished without printing anything.</p>}
      {help && <p className="mt-2 font-sans text-[14px] font-semibold text-body">{help}</p>}
    </div>
  )
}

/** A sandbox right inside the lesson: edit the worked example and run it. Nothing here is graded. */
export function PlayStep({ lang, code: original, onNext }: { lang: LangId; code: string; onNext: () => void }) {
  const [code, setCode] = useState(original)
  const [stdin, setStdin] = useState('')
  const [result, setResult] = useState<RunResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [runs, setRuns] = useState(0)
  const [ranChanged, setRanChanged] = useState(false)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    warmRuntime(lang)
    return () => { alive.current = false }
  }, [lang])

  const changed = codeChanged(code, original)
  const run = async () => {
    setBusy(true)
    try {
      const next = await runCode(lang, code, { stdin })
      if (!alive.current) return
      setResult(next)
      setRuns((n) => n + 1)
      setRanChanged(changed)
    } catch (err) {
      if (alive.current) setResult({ stdout: '', stderr: '', error: err instanceof Error ? err.message : 'The code could not run.', timedOut: false, ms: 0 })
    } finally {
      if (alive.current) setBusy(false)
    }
  }
  const success = result !== null && !result.error && !result.timedOut
  const { face, motion, line } = reaction(result, ranChanged, runs)

  return (
    <>
      <div className="step-in flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-[760px] flex-col justify-center px-4 py-4 sm:py-8">
          <div className="relative flex items-end gap-3">
            {success && ranChanged && <Confetti />}
            <Mascot key={line} expression={face} motion={motion} size={72} className="shrink-0" />
            <p key={`say-${line}`} className="animate-pop mb-2 rounded-2xl rounded-bl-sm border-2 border-line px-3 py-2 text-[15px] font-bold leading-snug text-ink sm:text-[17px]" role="status">{line}</p>
          </div>
          <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" aria-label="Ideas to try">
            {IDEAS.map((idea) => <span key={idea} className="shrink-0 rounded-full border-2 border-line px-3 py-1 text-[13px] font-semibold text-mute">{idea}</span>)}
          </div>
          <div className="mt-3"><CodeEditor lang={lang} value={code} onChange={setCode} height={170} /></div>
          {needsInput(code) && (
            <label className="mt-3 block">
              <span className="label mb-1 block text-[12px] text-faint">Input (one line for each time the program asks)</span>
              <textarea value={stdin} onChange={(e) => setStdin(e.target.value)} rows={1} spellCheck={false} className="w-full resize-none rounded-xl border-2 border-line bg-card px-4 py-2 font-mono text-[14px] text-ink outline-none focus:border-blue-line" />
            </label>
          )}
          <div className="mt-3 flex gap-3">
            <Button variant="secondary" onClick={run} disabled={busy}>
              {busy ? <LoaderCircle size={16} className="animate-spin" /> : <Play size={16} strokeWidth={3} />}Run
            </Button>
            <Button variant="ghost" onClick={() => { setCode(original); setResult(null) }} disabled={!changed}><RotateCcw size={16} strokeWidth={3} />Reset</Button>
          </div>
          {result && <Output result={result} lang={lang} />}
        </div>
      </div>
      <ScreenFooter tone={success && ranChanged ? 'good' : 'neutral'}>
        <span className={cx('text-[14px]', success && ranChanged ? 'font-bold text-ok' : 'text-faint')}>{success && ranChanged ? 'Experiment complete!' : 'Nothing here is graded. Play as much as you like.'}</span>
        <Button size="lg" className="w-full sm:w-[150px]" onClick={onNext}>Continue</Button>
      </ScreenFooter>
    </>
  )
}
