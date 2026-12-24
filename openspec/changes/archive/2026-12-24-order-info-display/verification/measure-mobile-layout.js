// BW-MYORDER-INFO-005 的替代驗證（tasks 3.2）：以買家登入 https://localhost:5173 後在該頁主控台執行。
// 前提：該買家有一筆尚未到期、含座位與計數各一項的 Pending 訂單，把它的 Id 填入 ORDER_ID。
const ORDER_ID='<訂單 Id>'
const LONG='超長活動名稱測試'.repeat(5); // 40 字
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function open(path,ready){const f=document.createElement('iframe');f.style.cssText='position:fixed;left:0;top:0;width:375px;height:667px;z-index:9999;background:#fff;border:0';f.src=path;document.body.append(f);
 for(let i=0;i<60;i++){await wait(200);if(f.contentDocument?.querySelector(ready))break}await wait(500);return f}
function check(f,groups){const d=f.contentDocument,w=f.contentWindow,cw=d.documentElement.clientWidth,bad=[];
 const pages=new Set([d.documentElement,d.body]);
 if(cw!==375&&cw!==360)bad.push('iframe 寬度 '+cw);
 for(const p of pages)if(p.scrollWidth>cw)bad.push(`頁面橫向捲動 ${p.scrollWidth}>${cw}`);
 for(const [name,sel,n] of groups){const els=sel();if(els.length!==n){bad.push(`${name} 數量 ${els.length}≠${n}`);continue}
  for(const e of els){const r=e.getBoundingClientRect(),cs=w.getComputedStyle(e);
   if(!(r.width>0&&r.height>0)||cs.visibility!=='visible'||cs.opacity==='0')bad.push(name+' 不可見');
   if(r.left<0||r.right>cw)bad.push(`${name} 超出視窗 ${r.left}~${r.right}`);
   for(let a=e;a&&a!==d.body;a=a.parentElement){const o=w.getComputedStyle(a);
    if(o.overflowX!=='visible'&&a.scrollWidth>a.clientWidth)bad.push(name+' 橫向裁切');
    if(o.overflowY!=='visible'&&a.scrollHeight>a.clientHeight)bad.push(name+' 垂直裁切')}}}
 return bad.length?'FAIL '+[...new Set(bad)].slice(0,4).join('；'):'PASS'}
function listGroups(f){const d=f.contentDocument,c=[...d.querySelectorAll('.order-card')].find(x=>x.textContent.includes('前往付款'));
 const dd=t=>()=>[...c.querySelectorAll('dl>div')].filter(x=>x.querySelector('dt').textContent===t).map(x=>x.querySelector('dd'));
 const q=s=>()=>[...c.querySelectorAll(s)];
 return [['活動名稱',q('h2'),1],['狀態',q('.el-tag'),1],['活動時間',dd('活動時間'),1],['張數',dd('張數'),1],['金額',dd('金額'),1],['下單時間',dd('下單時間'),1],['保留時間',q('.order-card-held-until'),1],['倒數',q('.hold-countdown'),1],['連結',q('a'),1]]}
function detailGroups(f){const d=f.contentDocument,dd=t=>()=>[...d.querySelectorAll('.order-info>div')].filter(x=>x.querySelector('dt').textContent===t).map(x=>x.querySelector('dd'));
 const p=t=>()=>[...d.querySelectorAll('.order-item p')].filter(x=>x.textContent.startsWith(t)),b=t=>()=>[...d.querySelectorAll('button')].filter(x=>x.textContent.trim()===t);
 return [...['活動','活動時間','狀態','下單時間','訂單金額','訂單編號'].map(t=>[t,dd(t),1]),...['票種','座位','數量','單價'].map(t=>[t,p(t),2]),['確認付款',b('確認付款'),1],['取消訂單',b('取消訂單'),1]]}
async function run(label,path,ready,groupsOf,titleSel,removeSel){const f=await open(path,ready),d=f.contentDocument,g=groupsOf(f),t=titleSel(d);const out=[];
 t.textContent=LONG;await wait(100);out.push('正常 '+check(f,g));
 out.push(`名稱字數 ${t.textContent.length}、高度 ${t.getBoundingClientRect().height}`);
 if(label==='列表'){const c=t.closest('.order-card');out.push('連結高度 '+c.querySelector('a').getBoundingClientRect().height);
  const before=f.contentWindow.location.pathname;for(const e of [c,t,c.querySelector('dl'),c.querySelector('.order-card-hold')])e.click();await wait(300);out.push('點連結以外 '+before+'→'+f.contentWindow.location.pathname)}
 t.style.cssText='width:600px;flex-shrink:0';out.push('對照①加寬 '+check(f,g));
 t.style.cssText='width:120px;height:20px;overflow:hidden;white-space:nowrap';out.push('對照③裁切 '+check(f,g));t.style.cssText='';
 out.push('復原後 '+check(f,g));
 removeSel(d).remove();out.push('對照②移除 '+check(f,g));f.remove();return label+'\n  '+out.join('\n  ')}
const card=d=>[...d.querySelectorAll('.order-card')].find(x=>x.textContent.includes('前往付款'));
[await run('列表','/orders','.order-card',listGroups,d=>card(d).querySelector('h2'),d=>card(d).querySelector('.hold-countdown')),
 await run('明細','/orders/'+ORDER_ID,'.order-info',detailGroups,d=>d.querySelector('.order-info dd'),d=>[...d.querySelectorAll('button')].find(b=>b.textContent.trim()==='取消訂單'))].join('\n')
