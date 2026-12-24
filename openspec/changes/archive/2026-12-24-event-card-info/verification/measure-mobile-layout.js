// tasks 3.2 的量測：在 https://localhost:5173 的頁面主控台執行。375×667 iframe 內把第一張卡片的活動名稱與場館換成 40 字。
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function measureEventCard(){
 const f=document.createElement('iframe');f.style.cssText='position:fixed;left:0;top:0;width:375px;height:667px;z-index:9999;background:#fff;border:0';f.src='/';document.body.append(f)
 for(let i=0;i<60&&!f.contentDocument?.querySelector('.event-card');i++)await wait(200)
 await wait(500)
 const d=f.contentDocument,root=d.documentElement,card=d.querySelector('.event-card')
 const selectors={'活動名稱':'h2','場館':'.venue','票價':'.price','販售狀態':'.sales-status'}
 const check=()=>{const bad=[],cw=root.clientWidth
  if(root.scrollWidth>cw||d.body.scrollWidth>cw)bad.push(`頁面橫向捲動 ${Math.max(root.scrollWidth,d.body.scrollWidth)}>${cw}`)
  for(const [name,selector] of Object.entries(selectors)){const els=card.querySelectorAll(selector)
   if(els.length!==1){bad.push(`${name} 數量 ${els.length}`);continue}
   const e=els[0],r=e.getBoundingClientRect()
   if(!(r.width>0&&r.height>0))bad.push(name+' 不可見')
   if(r.left<0||r.right>cw)bad.push(`${name} 超出視窗`)
   if(e.scrollWidth>e.clientWidth||e.scrollHeight>e.clientHeight)bad.push(name+' 裁切或溢出')
   if(name==='活動名稱'||name==='場館'){const lh=parseFloat(f.contentWindow.getComputedStyle(e).lineHeight)||parseFloat(f.contentWindow.getComputedStyle(e).fontSize)*1.5
    if(r.height<=lh*1.5)bad.push(name+' 只有一行')}}
  return bad.length?'FAIL '+bad.join('；'):'PASS'}
 const title=card.querySelector('h2'),venue=card.querySelector('.venue'),out=[]
 title.textContent='長'.repeat(40);venue.textContent='館'.repeat(40);await wait(100)
 out.push('iframe 寬 '+f.clientWidth,'正常 '+check())
 title.textContent='A'.repeat(40);venue.textContent='B'.repeat(40);await wait(100);out.push('無空白英文 '+check())
 for(const e of [title,venue]){e.style.whiteSpace='nowrap';out.push(`對照：${e.className||'h2'} 不換行 `+check());e.style.whiteSpace=''}
 venue.remove();out.push('對照：移除場館 '+check())
 f.remove();return out.join('\n')
}
await measureEventCard()
