/**
 * Bot token resolution for chat.unfurl.
 * MVP: single Amanotes workspace via env. Multi-workspace → InstallationsSlackTokenProvider later.
 */

export interface SlackTokenProvider {
  getBotToken(teamId: string): Promise<string>
}

export class EnvSlackTokenProvider implements SlackTokenProvider {
  constructor(private readonly envToken = process.env.SLACK_BOT_TOKEN) {}

  async getBotToken(teamId: string): Promise<string> {
    void teamId // reserved for InstallationsSlackTokenProvider
    const token = this.envToken?.trim()
    if (!token) {
      throw new Error('SLACK_BOT_TOKEN is not configured')
    }
    return token
  }
}
