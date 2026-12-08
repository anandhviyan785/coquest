/** Turns the public VAPID key (base64url) into the bytes PushManager.subscribe needs. */
export const vapidKeyBytes = (key: string): Uint8Array<ArrayBuffer> => {
  const base64 = key.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (key.length % 4)) % 4)
  const raw = atob(base64)
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}
