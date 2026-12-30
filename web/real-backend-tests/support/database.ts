import { setTimeout as sleep } from 'node:timers/promises'
import { runCompose } from './environment.ts'

const GUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// 資料庫以整數儲存，順序同 Domain 的 enum
const ORDER_STATUSES = ['Pending', 'Paid', 'Cancelled'] as const
const TICKET_STATUSES = ['Issued', 'Redeemed', 'Voided'] as const

export interface StoredOrder {
  id: string
  status: (typeof ORDER_STATUSES)[number]
  itemQuantity: number
  /** Tickets 的實際列數；「我的訂單」的張數來自品項數量，重複出票時看不出來 */
  ticketCount: number
}

interface OrderRow extends Omit<StoredOrder, 'status'> {
  status: number
}

const ORDER_COLUMNS = `json_build_object(
  'id', o."Id",
  'status', o."Status",
  'itemQuantity', (SELECT coalesce(sum(i."Quantity"), 0) FROM "OrderItems" i WHERE i."OrderId" = o."Id"),
  'ticketCount', (SELECT count(*) FROM "Tickets" t JOIN "OrderItems" i ON i."Id" = t."OrderItemId" WHERE i."OrderId" = o."Id"))`

/** 唯讀查詢。SQL 固定寫在本檔，條件值只經 psql 變數 :'id' 傳入。 */
async function queryRows(sql: string, id: string): Promise<string[]> {
  if (!GUID_PATTERN.test(id)) throw new Error('查詢條件不是 GUID')
  const output = await runCompose(
    [
      'exec', '-T', 'db', 'sh', '-c',
      'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -q -At "$@" -f -',
      'psql', '-v', `id=${id}`,
    ],
    `BEGIN READ ONLY;\n${sql};\nCOMMIT;\n`,
  )
  return output === '' ? [] : output.split(/\r?\n/)
}

function toStoredOrder(row: string): StoredOrder {
  const order = JSON.parse(row) as OrderRow
  return { ...order, status: ORDER_STATUSES[order.status] }
}

export async function readOrdersOfBuyer(buyerId: string): Promise<StoredOrder[]> {
  const rows = await queryRows(
    `SELECT ${ORDER_COLUMNS} FROM "Orders" o WHERE o."BuyerId" = :'id'::uuid ORDER BY o."CreatedAtUtc"`,
    buyerId,
  )
  return rows.map(toStoredOrder)
}

export async function readOrder(orderId: string): Promise<StoredOrder> {
  const [row] = await queryRows(`SELECT ${ORDER_COLUMNS} FROM "Orders" o WHERE o."Id" = :'id'::uuid`, orderId)
  if (!row) throw new Error(`資料庫沒有訂單 ${orderId}`)
  return toStoredOrder(row)
}

export async function readTicketStatus(ticketId: string): Promise<(typeof TICKET_STATUSES)[number]> {
  const [row] = await queryRows(`SELECT "Status" FROM "Tickets" WHERE "Id" = :'id'::uuid`, ticketId)
  if (row === undefined) throw new Error(`資料庫沒有票券 ${ticketId}`)
  return TICKET_STATUSES[Number(row)]
}

/**
 * 恢復後端後，被暫停的請求仍在陸續處理；每秒讀一次，連續 5 秒不變才回傳（design.md 決策 5）。
 * read 可以是資料庫或 API 查詢，失敗時直接往外拋，不可當作「沒有變化」。
 */
export async function waitUntilStable<T>(read: () => Promise<T>): Promise<T> {
  const deadline = performance.now() + 60_000
  let value = await read()
  let unchangedSince = performance.now()
  while (performance.now() - unchangedSince < 5_000) {
    if (performance.now() > deadline) throw new Error('後端狀態在 60 秒內沒有穩定下來')
    await sleep(1_000)
    const next = await read()
    if (JSON.stringify(next) !== JSON.stringify(value)) unchangedSince = performance.now()
    value = next
  }
  return value
}
