import { useEffect, useRef } from 'react'
import { useApp } from '../state/AppContext'
import { claimUsername, freeVariant } from './usernames'

/**
 * Once per sign-in, reserves this account's username on the shared list. Accounts made before the list
 * existed may share a name with someone who claimed it first: they get the first free variant ("ada2").
 * Cloud accounts are kept unique by the accounts database, so this only runs for browser accounts.
 */
export function useUsernameClaim() {
  const { cloud, userId, state, rename, notify } = useApp()
  const checkedFor = useRef<string | null>(null)
  const username = state.username

  useEffect(() => {
    if (cloud || !userId || !username || checkedFor.current === userId) return
    checkedFor.current = userId
    let live = true
    const claim = async () => {
      if (await claimUsername(userId, username) !== 'taken') return
      const next = await freeVariant(userId, username)
      if (!live || !next) return
      try {
        rename(next)
        notify({ kind: 'info', title: `Your username is now ${next}`, body: `Someone else already uses ${username}. You can change it in Settings.` })
      } catch (err) {
        console.warn('Could not switch to a free username', err)
      }
    }
    void claim()
    return () => { live = false }
  }, [cloud, userId, username, rename, notify])
}
