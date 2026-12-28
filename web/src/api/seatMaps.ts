import { authorizedRequest } from './httpClient'
import type { SeatInput } from './admin'
import type { AdminSeatMapDetail, AdminSeatMapSummary, PagedResult } from '../types/apiResponses'

export interface SeatRowInput {
  seatId: string
  rowLabel: string
}

export function getAdminSeatMaps(page = 1): Promise<PagedResult<AdminSeatMapSummary>> {
  return authorizedRequest(`/admin/seatmaps?page=${page}`)
}

export function getAdminSeatMap(seatMapId: string): Promise<AdminSeatMapDetail> {
  return authorizedRequest(`/admin/seatmaps/${seatMapId}`)
}

export function replaceSeatMapSeats(seatMapId: string, version: number, seats: SeatInput[]): Promise<void> {
  return authorizedRequest(`/admin/seatmaps/${seatMapId}/seats`, { method: 'PUT', body: { version, seats } })
}

export function updateSeatMapRows(seatMapId: string, version: number, seats: SeatRowInput[]): Promise<void> {
  return authorizedRequest(`/admin/seatmaps/${seatMapId}/rows`, { method: 'PATCH', body: { version, seats } })
}
