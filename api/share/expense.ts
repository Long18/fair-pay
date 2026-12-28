import { createShareHandler } from '../_lib/share-page.js'

export const config = { runtime: 'edge' }

export default createShareHandler((url) => {
  const id = url.searchParams.get('id') || url.searchParams.get('expense_id')
  if (!id) return null
  const segment = encodeURIComponent(id)
  return { kind: 'expense', id, sharePath: `/share/expenses/${segment}`, appPath: `/expenses/show/${segment}` }
})
