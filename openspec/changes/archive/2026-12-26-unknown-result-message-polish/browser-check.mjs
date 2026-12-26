import { spawn } from 'node:child_process'
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const dir = mkdtempSync(join(tmpdir(), 'cdp5-'))
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--ignore-certificate-errors', '--no-first-run', '--window-size=1000,900', 'about:blank'])
const wsUrl = await new Promise((r) => chrome.stderr.on('data', (d) => { const m = /ws:\/\/\S+/.exec(String(d)); if (m) r(m[0]) }))
const ws = new WebSocket(wsUrl); await new Promise((r) => (ws.onopen = r))
let n = 0; const wait = new Map()
ws.onmessage = (e) => { const d = JSON.parse(e.data); if (d.id) { wait.get(d.id)(d); wait.delete(d.id) } }
const send = (method, params = {}, sessionId) => new Promise((r) => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params, sessionId })) })
const mock = readFileSync(process.argv[2], 'utf8')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let failed = 0; const out = []
async function open(path) {
  const t = (await send('Target.createTarget', { url: 'about:blank' })).result.targetId
  const s = (await send('Target.attachToTarget', { targetId: t, flatten: true })).result.sessionId
  await send('Page.enable', {}, s); await send('Page.addScriptToEvaluateOnNewDocument', { source: mock }, s)
  await send('Page.navigate', { url: 'https://localhost:15173' + path }, s)
  const ev = async (x) => { const r = (await send('Runtime.evaluate', { expression: `(async()=>{const $=(q)=>document.querySelector(q),btn=(t)=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===t);${x}})()`, awaitPromise: true, returnByValue: true }, s)).result; if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails.exception)); return r.result.value }
  const until = async (x, ms = 15000) => { const e = Date.now() + ms; for (;;) { if (await ev(`return !!(${x})`).catch(() => false)) return true; if (Date.now() > e) return false; await sleep(100) } }
  const check = async (name, x, ms) => { const ok = await until(x, ms); if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}`); if (!ok) out.push('   ' + (await ev('return document.body.innerText.slice(0,600)'))) }
  const shot = async (f) => writeFileSync(f, Buffer.from((await send('Page.captureScreenshot', {}, s)).result.data, 'base64'))
  const end = async () => { const u = await ev('return __S.unmocked.join()'); if (u) out.push('   未模擬：' + u) }
  return { ev, until, check, shot, end, show: async (l, x) => out.push(`   ${l}：${await ev('return ' + x)}`) }
}
const U = '未收到下單結果，訂單可能已成立。'
await Promise.all([
  (async () => { const p = await open('/orders/o1')
    await p.until(`btn('確認付款')||btn('前往付款')||btn('付款')||[...document.querySelectorAll('button')].some(b=>/付款/.test(b.textContent))`)
    await p.ev(`[...document.querySelectorAll('button')].find(b=>/付款/.test(b.textContent)).click()`)
    await p.check('付款 504 後顯示付款結果不明', `document.body.innerText.includes('未收到付款結果')`, 5000)
    await p.ev(`__S.toast=false;new MutationObserver(()=>{if($('.el-message--success'))__S.toast=true}).observe(document.body,{childList:true,subtree:true});__S.order='Paid'`)
    await p.check('到期自動查得 Paid 後訊息消失', `document.body.innerText.includes('已付款')&&!document.body.innerText.includes('未收到付款結果')`, 20000)
    await p.check('沒有補成功提示', `__S.toast===false`, 500)
    await p.show('明細查詢次數', `__S.log.filter(l=>l==='GET /orders/o1').length`); await p.end() })(),
  (async () => { const p = await open('/events/e1')
    await p.until(`$('.seat-btn')`); await p.ev(`$('.seat-btn').click()`); await p.until(`btn('下一步')&&!btn('下一步').disabled`); await p.ev(`btn('下一步').click()`)
    await p.until(`$('.confirm-step input[type=checkbox]')`); await p.ev(`$('.confirm-step input[type=checkbox]').click()`); await p.until(`!btn('確認訂單').disabled`); await p.ev(`btn('確認訂單').click();__S.queue='Expired'`)
    await p.check('下單 504 後出現結果不明', `document.body.innerText.includes('${U}')`, 8000)
    await p.check('資格到期後在加入排隊畫面頂端保留結果不明', `btn('加入排隊')&&$('.page-error').innerText.includes('${U}')`, 30000)
    const j = `const i=$('#queue-captcha-answer');i.value='TEST';i.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(r=>setTimeout(r,200));btn('加入排隊').click()`
    await p.ev(j)
    await p.check('驗證碼錯誤時兩則並列', `$('.page-error').innerText.includes('驗證碼錯誤')&&$('.page-error').innerText.includes('${U}')`, 5000)
    await p.show('頂端文字', `$('.page-error').innerText.trim()`)
    await p.ev(`__S.join='ok'`); await p.until(`!btn('加入排隊').disabled`); await p.ev(j)
    await p.check('加入成功後頂端清空並進入等待', `!btn('加入排隊')&&!$('.page-error')&&__S.queue==='Waiting'`, 8000); await p.end() })(),
  (async () => { const p = await open('/orders')
    await p.check('我的訂單 role=list', `$('.order-list').getAttribute('role')==='list'`)
    await p.check('連結描述指到存在的元素', `$('.order-card-link').getAttribute('aria-describedby').split(' ').length===2&&$('.order-card-link').getAttribute('aria-describedby').split(' ').every(i=>document.getElementById(i)?.textContent)`)
    await p.show('連結名稱／描述', `$('.order-card-link').textContent+'／'+$('.order-card-link').getAttribute('aria-describedby').split(' ').map(i=>document.getElementById(i).textContent).join(' ')`); await p.end() })(),
  (async () => { const p = await open('/admin/orders')
    await p.check('後台訂單列表時間附完整 title', `document.querySelectorAll('tbody span[title]').length===2`)
    await p.show('列表時間（文字｜title）', `[...document.querySelectorAll('tbody span[title]')].map(e=>e.textContent+'｜'+e.title).join('、')`); await p.end()
    const q = await open('/admin/orders/o1'); await q.check('後台訂單明細到期時間', `$('.held-until')?.title`); await q.show('明細時間（文字｜title）', `$('.held-until').textContent+'｜'+$('.held-until').title`); await q.end() })(),
  (async () => { const p = await open('/platform/organizers')
    await p.until(`[...document.querySelectorAll('button')].some(b=>/通過|核准/.test(b.textContent))`); await p.ev(`[...document.querySelectorAll('button')].find(b=>/通過|核准/.test(b.textContent)).click()`)
    await p.until(`$('.el-message-box')||$('.el-message')`, 3000); await p.ev(`$('.el-message-box .el-button--primary')?.click()`)
    await p.check('審核 504 且清單 500 顯示新提示', `$('.el-message')?.textContent.includes('待審核清單也更新失敗')`, 6000)
    await p.check('舊清單仍在', `document.body.innerText.includes('甲主辦')`, 1000); await p.end() })(),
]).catch((e) => { failed++; out.push('ERROR ' + e.message) })
console.log(out.join('\n')); console.log(`失敗 ${failed}`)
await send('Browser.close'); process.exit(failed ? 1 : 0)
