import { authorizedRequest } from './httpClient'
import type { AdminPoster, PagedResult } from '../types/apiResponses'

export function getPosters(page = 1): Promise<PagedResult<AdminPoster>> {
  return authorizedRequest(`/admin/posters?page=${page}`)
}

export function takeDownPoster(eventId: string, reason: string): Promise<void> {
  return authorizedRequest(`/admin/posters/${eventId}/take-down`, { method: 'PATCH', body: { reason } })
}

export function restorePoster(eventId: string): Promise<void> {
  return authorizedRequest(`/admin/posters/${eventId}/restore`, { method: 'PATCH' })
}
