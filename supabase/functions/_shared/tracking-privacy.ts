export function isInsightsPath(path: string): boolean {
  try {
    return /^\/admin\/insights(?:\/|$)/i.test(decodeURIComponent(new URL(path, 'https://fairpay.local').pathname))
  } catch {
    return false
  }
}

export function isPrivateTrackingKey(key: string): boolean {
  const normalized = key.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase()
  return /^(?:name|user_id|ip|ip_address|raw_ip|client_ip|city|network_org|device_model)$/.test(normalized) ||
    /(?:^|_)(?:amount|email|avatar|full_name|display_name|user_name|first_name|last_name)(?:_|$)/.test(normalized)
}
