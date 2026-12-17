import { useState } from 'react'
import { useApp } from '../state/AppContext'
import { usernameProblem } from './greeting'

/** The learner's answer to "What should I call you?": starts as their username and saves as the new one. */
export function useNameAnswer() {
  const { state, rename, claimName } = useApp()
  const [name, setName] = useState(state.username)
  const [error, setError] = useState<string | null>(null)

  const change = (value: string) => {
    setName(value)
    setError(null)
  }

  /** Saves the name; false (with a message shown) when it cannot be used, here or by another player. */
  const save = async (): Promise<boolean> => {
    const problem = usernameProblem(name)
    if (problem) {
      setError(problem)
      return false
    }
    const next = name.trim()
    try {
      if (next !== state.username) {
        const taken = await claimName(next)
        if (taken) {
          setError(taken)
          return false
        }
        rename(next)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That name cannot be used. Try another one.')
      return false
    }
    return true
  }

  return { name, error, change, save }
}
