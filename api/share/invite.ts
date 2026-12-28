import { createShareHandler } from '../_lib/share-page.js'

export const config = { runtime: 'edge' }

export default createShareHandler((url) => {
  const code = url.searchParams.get('code')?.trim()
  if (!code) return null
  const segment = encodeURIComponent(code)
  // `ref` carries the invite code to the register page. It is set here, so the
  // share-tracking `ref` of the same name never replaces it.
  return { kind: 'invite', id: code, sharePath: `/share/invite?code=${segment}`, appPath: `/register?ref=${segment}` }
})
