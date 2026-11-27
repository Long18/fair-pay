import { applyLegacyTrackerConsent } from '@/lib/analytics'
import { analyticsManager } from '@/lib/analytics/instance'
import {
  isGlobalPrivacyControlEnabled,
  registerConsentChangeHandler,
  type ConsentChoices,
  type ConsentState,
} from '@/lib/analytics/consent-gate'
import { clearRejectedTrackerCookies } from '@/lib/analytics/consent-bypass-probe'
import { anonymousTelemetry } from '@/lib/analytics/anonymous-telemetry'
import { journeyTracking } from '@/lib/journey-tracking/manager'
import { clearJourneyStorage } from '@/lib/journey-tracking/session'
import { clearAttributionStorage } from '@/lib/utm'

/** Decline / reject tracking: app preference cookies may stay on. */
export const REJECT_TRACKING_CHOICES: ConsentChoices = {
  preferences: true,
  experience: false,
  marketing: false,
}

export function consentStateToChoices(state: ConsentState): ConsentChoices {
  return {
    preferences: state.preferences === 'accepted',
    experience: state.experience === 'accepted',
    marketing: state.marketing === 'accepted',
  }
}

export function toEffectiveConsentChoices(choices: ConsentChoices): ConsentChoices {
  if (!isGlobalPrivacyControlEnabled()) return choices
  return { ...choices, experience: false, marketing: false }
}

/** Apply cookies, attribution, journey, and analytics whenever consent changes (including Decline). */
export function applyConsentEnforcement(choices: ConsentChoices): void {
  const effective = toEffectiveConsentChoices(choices)

  if (!effective.marketing) clearAttributionStorage()
  clearRejectedTrackerCookies(effective)
  applyLegacyTrackerConsent({
    experience: effective.experience,
    marketing: effective.marketing,
  })

  if (effective.experience) {
    anonymousTelemetry.stop()
    journeyTracking.init()
    return
  }

  journeyTracking.stop()
  analyticsManager.clearUser()
  anonymousTelemetry.init()

  if (typeof window === 'undefined') return
  clearJourneyStorage(window.localStorage, window.sessionStorage)
}

export function applyConsentEnforcementFromState(state: ConsentState | null): void {
  if (!state) {
    applyConsentEnforcement(REJECT_TRACKING_CHOICES)
    return
  }
  applyConsentEnforcement(consentStateToChoices(state))
}

registerConsentChangeHandler(applyConsentEnforcementFromState)