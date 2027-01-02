import { describe, expect, it } from 'vitest'

import { EnvSlackTokenProvider } from '../slack-token'

describe('EnvSlackTokenProvider', () => {
  it('throws when SLACK_BOT_TOKEN is missing', async () => {
    const provider = new EnvSlackTokenProvider(undefined)
    await expect(provider.getBotToken('T123')).rejects.toThrow(
      'SLACK_BOT_TOKEN is not configured',
    )
  })

  it('throws when SLACK_BOT_TOKEN is blank', async () => {
    const provider = new EnvSlackTokenProvider('   ')
    await expect(provider.getBotToken('T123')).rejects.toThrow(
      'SLACK_BOT_TOKEN is not configured',
    )
  })

  it('returns the configured bot token', async () => {
    const provider = new EnvSlackTokenProvider('xoxb-test-token')
    await expect(provider.getBotToken('T123')).resolves.toBe('xoxb-test-token')
  })
})
