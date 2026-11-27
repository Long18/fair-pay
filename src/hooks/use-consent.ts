import { useCallback, useSyncExternalStore } from 'react'
import {
  clearConsentState,
  isGlobalPrivacyControlEnabled,
  readConsentState,
  subscribeConsent,
  writeConsentState,
  type ConsentChoices,
  type ConsentState,
} from '@/lib/analytics/consent-gate'
import { REJECT_TRACKING_CHOICES } from '@/lib/analytics/consent-enforcement'

export type { ConsentCategory, ConsentChoices, ConsentDecision, ConsentState } from '@/lib/analytics/consent-gate'

export const DEFAULT_CONSENT_CHOICES: ConsentChoices = {
  preferences: true,
  experience: true,
  marketing: true,
}

const manageListeners = new Set<() => void>()
let isManageOpen = false

function setManageOpen(open: boolean) {
  if (isManageOpen === open) return
  isManageOpen = open
  for (const listener of manageListeners) listener()
}

function subscribeManage(listener: () => void) {
  manageListeners.add(listener)
  return () => {
    manageListeners.delete(listener)
  }
}

const getManageOpen = () => isManageOpen
const getServerConsent = () => null
const getServerManageOpen = () => false

export function toConsentChoices(state: ConsentState | null): ConsentChoices {
  if (!state) return DEFAULT_CONSENT_CHOICES
  return {
    preferences: state.preferences === 'accepted',
    experience: state.experience === 'accepted',
    marketing: state.marketing === 'accepted',
  }
}

export function isConsentFullyRejected(state: ConsentState | null): boolean {
  if (!state) return false
  return state.experience === 'rejected' && state.marketing === 'rejected'
}

/** Test-only: close the manage-cookies dialog between cases. */
export function resetConsentUiForTests() {
  setManageOpen(false)
}

export function useConsent() {
  const consent = useSyncExternalStore(subscribeConsent, readConsentState, getServerConsent)
  const manageOpen = useSyncExternalStore(subscribeManage, getManageOpen, getServerManageOpen)

  const confirmChoices = useCallback((choices: ConsentChoices) => {
    writeConsentState(choices)
    setManageOpen(false)
  }, [])

  const rejectAll = useCallback(() => confirmChoices(REJECT_TRACKING_CHOICES), [confirmChoices])
  const acceptAll = useCallback(() => confirmChoices(DEFAULT_CONSENT_CHOICES), [confirmChoices])
  const openConsentModal = useCallback(() => setManageOpen(true), [])
  const closeConsentModal = useCallback(() => setManageOpen(false), [])
  const resetConsent = useCallback(() => {
    clearConsentState()
    setManageOpen(false)
  }, [])

  const isConsentPending = consent === null
  const gpc = isGlobalPrivacyControlEnabled()

  return {
    consent,
    choices: toConsentChoices(consent),
    isConsentPending,
    isConsentRejected: isConsentFullyRejected(consent),
    isConsentBannerVisible: isConsentPending,
    isConsentModalOpen: manageOpen,
    isGlobalPrivacyControl: gpc,
    isAnalyticsAllowed: consent?.experience === 'accepted' && !gpc,
    isExperienceAllowed: consent?.experience === 'accepted' && !gpc,
    isMarketingAllowed: consent?.marketing === 'accepted' && !gpc,
    confirmChoices,
    acceptAll,
    rejectAll,
    openConsentModal,
    closeConsentModal,
    resetConsent,
  }
}