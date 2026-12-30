import { authorizedRequest, createSessionRenewalUnavailableError } from './httpClient'
import type { OrganizerSummary, PendingOrganizer, SwitchOrganizerContextResult } from '../types/apiResponses'

export function applyForOrganizer(name: string): Promise<{ id: string }> {
  return authorizedRequest('/organizers', { method: 'POST', body: { name } })
}

export function getMyOrganizers(): Promise<OrganizerSummary[]> {
  return authorizedRequest('/organizers/mine')
}

export function switchOrganizerContext(
  organizerId: string,
  getRefreshToken: () => string | null,
): Promise<SwitchOrganizerContextResult> {
  return authorizedRequest(`/organizers/${organizerId}/switch-context`, {
    method: 'POST',
    // 換發會輪替 Refresh Token，重試必須帶新的值
    getBody: () => {
      const refreshToken = getRefreshToken()
      if (!refreshToken) throw createSessionRenewalUnavailableError()
      return { refreshToken }
    },
  })
}

export function getPendingOrganizers(): Promise<PendingOrganizer[]> {
  return authorizedRequest('/admin/organizers?status=Pending')
}

export function approveOrganizer(organizerId: string): Promise<void> {
  return authorizedRequest(`/admin/organizers/${organizerId}/approve`, { method: 'PATCH' })
}

export function rejectOrganizer(organizerId: string): Promise<void> {
  return authorizedRequest(`/admin/organizers/${organizerId}/reject`, { method: 'PATCH' })
}
