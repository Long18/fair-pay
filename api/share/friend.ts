import { createShareHandler } from '../_lib/share-page.js'

export const config = { runtime: 'edge' }

export default createShareHandler((url) => {
  const id = url.searchParams.get('id')
  if (!id) return null
  const segment = encodeURIComponent(id)
  return { kind: 'friend', id, sharePath: `/share/friends/${segment}`, appPath: `/friends/${segment}` }
})
