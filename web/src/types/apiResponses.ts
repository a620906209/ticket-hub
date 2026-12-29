// 後端 Controller 用 `IActionResult` 回傳，OpenAPI 反推不出 Response schema，
// `api.generated.ts` 只有 Request 型別。這裡手寫對應的 Response DTO，見設計文件決策 4。

export interface EventSummary {
  id: string
  title: string
  startAtUtc: string
  venueId: string
  seatMapId: string
  description: string | null
  posterUrl: string | null
  maxTicketsPerOrder: number | null
  isQueueModeEnabled: boolean
  isRealNameRequired: boolean
  salesStartAtUtc: string | null
  salesEndAtUtc: string | null
  venueName: string
  // 沒有票種時兩者皆為 null
  minTicketPrice: number | null
  maxTicketPrice: number | null
}

// 對應 GET /api/events/{id}/queue/entries/me；status："NotJoined" / "Waiting" / "Admitted" / "Expired"
// （見 rate-limiting-queue design.md 決策 6）。
export interface QueueStatus {
  status: string
  waitingCount: number | null
  queueModeEnabled: boolean
  // 入場資格到期時間，只有未逾時的 Admitted 有值。
  admissionExpiresAtUtc: string | null
}

export interface EventSeat {
  eventSeatId: string
  zoneCode: string
  seatNumber: string
  status: string
  // null 代表沒有排
  rowLabel: string | null
}

export interface TicketType {
  id: string
  zoneCode: string
  price: number
  requiresSeat: boolean
  availableQuantity: number | null
}

export interface MemberProfile {
  id: string
  email: string
  displayName: string
  role: string
  isActive: boolean
  hasRegisteredRealName: boolean
  realName: string | null
  nationalIdLast4Masked: string | null
}

export interface AuthTokens {
  accessToken: string
  refreshToken: string
}

export interface PagedResult<T> {
  items: T[]
  page: number
  pageSize: number
  totalCount: number
}

export interface OrderSummary {
  id: string
  eventId: string
  eventTitle: string
  buyerId: string
  buyerDisplayName: string
  ticketCount: number
  totalAmount: number
  status: string
  createdAtUtc: string
  heldUntilUtc: string
}

export interface OrderItem {
  id: string
  eventSeatId: string | null
  ticketTypeId: string | null
  quantity: number
  unitPrice: number
}

export interface OrderDetail {
  id: string
  eventId: string
  buyerId: string
  status: string
  heldUntilUtc: string
  items: OrderItem[]
}

// 對應買家專屬訂單查詢 DTO；不共用管理端型別，以免誤以為買家端會取得 BuyerId。
export interface MyOrderSummary {
  id: string
  eventId: string
  eventTitle: string
  eventStartAtUtc: string
  ticketCount: number
  totalAmount: number
  status: string
  createdAtUtc: string
  heldUntilUtc: string
}

export interface MyTicket {
  id: string
  status: string
}

export interface MyOrderItem {
  id: string
  eventSeatId: string | null
  ticketTypeId: string | null
  seatZoneCode: string | null
  seatNumber: string | null
  ticketTypeName: string | null
  quantity: number
  unitPrice: number
  tickets: MyTicket[]
}

export interface MyOrderDetail {
  id: string
  eventId: string
  eventTitle: string
  eventStartAtUtc: string
  totalAmount: number
  status: string
  createdAtUtc: string
  heldUntilUtc: string
  items: MyOrderItem[]
}

export interface VenueSummary {
  id: string
  name: string
  eventCount: number
  seatCount: number
}

export interface SeatMapSummary {
  id: string
  seatCount: number
}

export interface VenueDetail {
  id: string
  name: string
  seatMaps: SeatMapSummary[]
}

export interface SeatDetail {
  id: string
  zoneCode: string
  seatNumber: string
  // null 代表沒有排
  rowLabel: string | null
}

export interface SeatMapDetail {
  id: string
  venueId: string
  seats: SeatDetail[]
}

// 對應 Admin 專用的 GET /api/admin/events（不是公開的 GET /api/events）。刻意跟 EventSummary
// 分開定義，不是共用一個型別加選填欄位——這兩個端點的資料來源、授權要求都不同（見
// admin-event-audit-and-sales-status design.md 決策 8），型別分開才不會讓人誤以為公開端點
// 也拿得到這些 Admin 專用欄位。
export interface AdminEventSummary {
  id: string
  title: string
  startAtUtc: string
  venueId: string
  seatMapId: string
  description: string | null
  posterUrl: string | null
  maxTicketsPerOrder: number | null
  createdByMemberId: string | null
  createdByDisplayName: string | null
  createdAtUtc: string | null
  availableSeatCount: number
  heldSeatCount: number
  soldSeatCount: number
  isRealNameRequired: boolean
  salesStartAtUtc: string | null
  salesEndAtUtc: string | null
}

// 對應 GET /api/admin/tickets/{ticketId}/holder；完整末四碼只在此回應出現，供現場比對證件
// （real-name-verification design.md 決策 4、5），前端不得快取或持久化。
export interface TicketHolder {
  ticketId: string
  ticketStatus: string
  isRealNameRequired: boolean
  holderRealName: string | null
  holderNationalIdLast4: string | null
}

// 對應 GET /api/admin/events/{eventId}/sales-report（sales-report spec.md）。unclassifiedItemCount
// 等三個欄位直接來自後端查詢結果，前端 SHALL 依 unclassifiedItemCount > 0 判斷是否顯示提示，
// 不得用 totalRevenue 減 byTicketType 加總反推筆數（見 spec.md「依票種明細排除無法歸類票種的已付款項目...」）。
export interface TicketTypeSales {
  ticketTypeId: string
  zoneCode: string
  requiresSeat: boolean
  quantitySold: number
  revenue: number
}

export interface SalesReport {
  eventId: string
  eventTitle: string
  totalRevenue: number
  totalTicketsSold: number
  byTicketType: TicketTypeSales[]
  unclassifiedItemCount: number
  unclassifiedTicketsSold: number
  unclassifiedRevenue: number
}

// status: "Pending" / "Approved" / "Rejected" / "Suspended"（見 organizer-management spec.md）。
export interface OrganizerSummary {
  id: string
  name: string
  status: string
}

export interface PendingOrganizer {
  id: string
  name: string
  createdByMemberId: string
  createdByDisplayName: string
  createdAtUtc: string
}

// 切換操作情境成功的回應。刻意不含 Refresh Token 明文（見 organizer-management design.md 決策 1）。
export interface SwitchOrganizerContextResult {
  accessToken: string
}

// GET /api/admin/posters 的列；下架相關三欄只有 isTakenDown 為 true 時有值
export interface AdminPoster {
  eventId: string
  title: string
  startAtUtc: string
  organizerName: string
  posterUrl: string
  // 買家看得到的網址（下架狀態除外）；null 代表圖片沒有存到本站
  imageUrl: string | null
  isTakenDown: boolean
  takenDownAtUtc: string | null
  takenDownByDisplayName: string | null
  takedownReason: string | null
}

// 平台管理的座位圖（seat-map-editing），與主辦方使用的 SeatMapSummary／SeatMapDetail 是不同端點
export interface AdminSeatMapSummary {
  id: string
  venueId: string
  venueName: string
  // 同一場館內的序號，由後端決定
  ordinal: number
  seatCount: number
  seatsWithoutRowCount: number
  isUsedByEvents: boolean
}

export interface AdminSeat extends SeatDetail {
  // 只供顯示，儲存時由後端重新判斷
  isRowLocked: boolean
}

export interface AdminSeatMapDetail extends AdminSeatMapSummary {
  // 編輯請求須原樣帶回，用來偵測過期的編輯
  version: number
  seats: AdminSeat[]
}
