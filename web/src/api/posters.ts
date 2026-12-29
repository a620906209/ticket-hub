import { authorizedRequest, requestBlob } from './httpClient'
import type { AdminPoster, PagedResult } from '../types/apiResponses'

export function getPosters(page = 1): Promise<PagedResult<AdminPoster>> {
  return authorizedRequest(`/admin/posters?page=${page}`)
}

// 已下架的海報公開端點讀不到，管理員另外以登入身分讀取
export function getPosterImage(eventId: string): Promise<Blob> {
  return requestBlob(`/admin/posters/${eventId}/image`)
}

export function takeDownPoster(eventId: string, reason: string): Promise<void> {
  return authorizedRequest(`/admin/posters/${eventId}/take-down`, { method: 'PATCH', body: { reason } })
}

export function restorePoster(eventId: string): Promise<void> {
  return authorizedRequest(`/admin/posters/${eventId}/restore`, { method: 'PATCH' })
}
