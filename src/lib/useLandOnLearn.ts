import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

/** Someone who logs in from the pricing page still wants the pricing page. */
const STAY_ON = ['/plans']

/** After logging in, the app always opens on the Learn path, whatever page the player had been on. */
export function useLandOnLearn(status: string): void {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const wasSignedOut = useRef(false)
  useEffect(() => {
    if (status === 'loading') return
    if (status === 'signedOut') {
      wasSignedOut.current = true
      return
    }
    if (!wasSignedOut.current) return
    wasSignedOut.current = false
    if (!STAY_ON.includes(pathname)) navigate('/learn', { replace: true })
  }, [status, pathname, navigate])
}
