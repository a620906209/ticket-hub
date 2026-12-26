(() => {
  const S = (window.__S = { order: 'Pending', confirm: 504, queue: 'Admitted', join: 'captcha', orgList: 'ok', log: [], unmocked: [] })
  const iso = (ms) => new Date(Date.now() + ms).toISOString()
  const held = iso(9000), admitUntil = iso(14000), start = iso(30 * 864e5), created = iso(-3600e3)
  const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '')
  const token = `x.${b64({ OrganizerId: 'org-1', exp: 4102444800 })}.x`
  localStorage.setItem('ticketing.refreshToken', 'fake')
  const json = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  const page = (items) => json(200, { items, page: 1, pageSize: 20, totalCount: items.length })
  const real = window.fetch
  window.fetch = async (input, init = {}) => {
    const u = new URL(typeof input === 'string' ? input : input.url, location.href), m = init.method || 'GET'
    if (!u.pathname.startsWith('/api')) return real(input, init)
    const p = u.pathname.slice(4)
    S.log.push(`${m} ${p}`)
    if (p === '/auth/refresh') return json(200, { accessToken: token, refreshToken: 'fake' })
    if (p === '/members/me') return json(200, { id: 'm1', email: 'a@example.test', displayName: '測試', role: 'Admin', isActive: true, hasRegisteredRealName: false, realName: null, nationalIdLast4Masked: null })
    if (p === '/captcha') return json(200, { token: 'c', imageBase64: '' })
    const o = { id: 'o1', eventId: 'e1', eventTitle: '測試活動', eventStartAtUtc: start, ticketCount: 1, totalAmount: 100, status: S.order, createdAtUtc: created, heldUntilUtc: held }
    if (p === '/orders' && m === 'POST') { S.seat = 'Held'; return json(504, null) }
    if (p === '/orders') return page([o])
    if (p === '/orders/o1/confirm') return json(S.confirm, null)
    if (p === '/orders/o1') return json(200, { ...o, items: [{ id: 'i1', eventSeatId: 's1', ticketTypeId: null, seatZoneCode: 'A', seatNumber: '1', ticketTypeName: null, quantity: 1, unitPrice: 100, tickets: [] }] })
    if (p === '/events/e1') return json(200, { id: 'e1', title: '測試活動', startAtUtc: start, venueId: 'v', seatMapId: 'sm', description: null, posterUrl: null, maxTicketsPerOrder: 4, isQueueModeEnabled: true, isRealNameRequired: false, salesStartAtUtc: null, salesEndAtUtc: null, venueName: '場館', minTicketPrice: 100, maxTicketPrice: 100 })
    if (p === '/events/e1/seats') return json(200, ['1', '2'].map((n) => ({ eventSeatId: 's' + n, zoneCode: 'A', seatNumber: n, status: n === '1' ? S.seat || 'Available' : 'Available', rowLabel: null })))
    if (p === '/events/e1/ticket-types') return json(200, [{ id: 't1', zoneCode: 'A', price: 100, requiresSeat: true, availableQuantity: null }])
    if (p === '/events/e1/queue/entries/me') return json(200, { status: S.queue, waitingCount: S.queue === 'Waiting' ? 3 : null, queueModeEnabled: true, admissionExpiresAtUtc: S.queue === 'Admitted' ? admitUntil : null })
    if (p === '/events/e1/queue/entries') { if (S.join === 'captcha') return json(400, { status: 400, title: 'CaptchaInvalid', detail: '驗證碼錯誤' }); S.queue = 'Waiting'; return json(200, { id: 'q' }) }
    if (p === '/admin/orders') return page([{ ...o, buyerId: 'b', buyerDisplayName: '買家' }])
    if (p === '/admin/orders/o1') return json(200, { id: 'o1', eventId: 'e1', buyerId: 'b', status: 'Pending', heldUntilUtc: held, items: [] })
    if (p === '/admin/organizers') return S.orgList === 'ok' ? json(200, [{ id: 'g1', name: '甲主辦', createdByMemberId: 'm', createdByDisplayName: '某人', createdAtUtc: created }]) : json(500, null)
    if (p === '/admin/organizers/g1/approve') { S.orgList = 'fail'; return json(504, null) }
    S.unmocked.push(`${m} ${p}`)
    return json(500, null)
  }
})()
