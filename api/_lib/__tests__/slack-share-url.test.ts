import { describe, expect, it } from 'vitest'

import { parseSlackShareUrl, SLACK_UNFURL_HOST } from '../slack-share-url'

const EXPENSE_UUID = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890'
const GROUP_UUID = '11111111-2222-3333-4444-555555555555'

describe('parseSlackShareUrl', () => {
  it('accepts canonical expense share URLs on the allowlisted host', () => {
    const result = parseSlackShareUrl(
      `https://${SLACK_UNFURL_HOST}/share/expenses/${EXPENSE_UUID}`,
    )
    expect(result).toEqual({
      kind: 'expense',
      id: EXPENSE_UUID,
      canonicalShareUrl: `https://${SLACK_UNFURL_HOST}/share/expenses/${EXPENSE_UUID}`,
    })
  })

  it('accepts canonical group share URLs on the allowlisted host', () => {
    const result = parseSlackShareUrl(
      `https://${SLACK_UNFURL_HOST}/share/groups/${GROUP_UUID}`,
    )
    expect(result).toEqual({
      kind: 'group',
      id: GROUP_UUID,
      canonicalShareUrl: `https://${SLACK_UNFURL_HOST}/share/groups/${GROUP_UUID}`,
    })
  })

  it('rejects deep-link expense and group show paths', () => {
    expect(
      parseSlackShareUrl(`https://${SLACK_UNFURL_HOST}/expenses/show/${EXPENSE_UUID}`),
    ).toBeNull()
    expect(
      parseSlackShareUrl(`https://${SLACK_UNFURL_HOST}/groups/show/${GROUP_UUID}`),
    ).toBeNull()
  })

  it('rejects wrong hosts', () => {
    expect(
      parseSlackShareUrl(`https://evil.example.com/share/expenses/${EXPENSE_UUID}`),
    ).toBeNull()
    expect(
      parseSlackShareUrl(`https://long-pay.vercel.app.evil.com/share/groups/${GROUP_UUID}`),
    ).toBeNull()
  })

  it('rejects non-uuid resource ids', () => {
    expect(
      parseSlackShareUrl(`https://${SLACK_UNFURL_HOST}/share/expenses/not-a-uuid`),
    ).toBeNull()
    expect(
      parseSlackShareUrl(`https://${SLACK_UNFURL_HOST}/share/groups/12345`),
    ).toBeNull()
  })
})
