// admin-venue-event-ux 版面量測腳本（design.md 決策 13、tasks.md 5.2）。
//
// 【前提】
// - 使用者已登入並切換到核准的主辦方；至少一個有座位圖的場館。
// - 活動列表第一頁有尚未開賣、販售中、已停售的活動各一筆，其中一筆有座位制與計數制票種。
//
// 【操作】
// 1. 以 claude-in-chrome 開啟 https://localhost:5173（本機沒有憑證檔時為 http）任一同源頁面，分頁保持在前景。
// 2. 需要驗證失敗能力時，先執行 window.__verifyLayoutOptions = { inject: '<選項>' }；一般量測設為 {} 或不設定。
//    可加 widths、scopes 只跑部分項目（例如 { scopes: ['ticket-drawer'], widths: [375] }）以縮短失敗能力驗證；
//    此時 summary 的 isPartial 為 true，不可當成完整結果。
// 3. 以 javascript_tool 執行本檔全文。腳本在背景執行（約 1～3 分鐘）並立即回傳提示字串。
// 4. 輪詢 window.__verifyLayout.done；完成後讀取 window.__verifyLayout.summary()，
//    再分批讀取 JSON.stringify(window.__verifyLayout.results.slice(0, 15))、slice(15, 30)……
//
// 【注入選項 inject】除特別註明外，對應斷言應該全部 FAIL：
//   'wide-element'     頁面插入 3000px 元素 → CURRENT-004 與 LAYOUT-003 的整頁溢出
//   'small-text'       量測範圍插入 12px 文字 → LAYOUT-002 字級
//   'low-contrast'     量測範圍插入淺灰文字 → LAYOUT-002 對比
//   'overlay-offscreen' 抽屜與對話框移出視窗 → LAYOUT-003 的覆蓋層位置
//   'wrap-sales-window' 允許販售期間折行並縮窄欄位 → SALES-008-line
//   'skip-open'        不開啟抽屜與對話框就量測 → 所有覆蓋層項目
//   'wrong-width'      iframe 寬度比指定值多 10px → 全部項目
//   'wrong-path'       iframe 載入其他路徑 → 全部項目
//
// 每一項預先登記為 FAIL（未產生結果），量到才改寫；找不到元件只記 FAIL，不讓例外中斷整輪量測。
(() => {
  const INJECTIONS = [
    'wide-element', 'small-text', 'low-contrast', 'overlay-offscreen', 'wrap-sales-window',
    'skip-open', 'wrong-width', 'wrong-path',
  ];
  const inject = window.__verifyLayoutOptions?.inject ?? null;
  if (inject !== null && !INJECTIONS.includes(inject)) return `未知的 inject 選項：${inject}`;
  if (window.__verifyLayout && !window.__verifyLayout.done) return '上一輪量測尚未結束';

  const WIDTHS = [1440, 721, 375];
  const onlyWidths = window.__verifyLayoutOptions?.widths ?? null;
  const onlyScopes = window.__verifyLayoutOptions?.scopes ?? null;
  const isSelected = (width, scope) => (!onlyWidths || onlyWidths.includes(width)) && (!onlyScopes || onlyScopes.includes(scope));
  const VENUES = '/admin/venues';
  const EVENTS = '/admin/events';
  const EVENT_CREATE = '/admin/events/new';
  const OVERLAYS = ['ticket-drawer', 'venue-dialog-step1', 'venue-dialog-step2', 'seatmap-dialog'];
  const OVERLAY_PATHS = {
    'ticket-drawer': EVENTS,
    'venue-dialog-step1': VENUES,
    'venue-dialog-step2': VENUES,
    'seatmap-dialog': VENUES,
  };

  const results = [];
  const byKey = new Map();
  function plan(id, width, scope) {
    if (!isSelected(width, scope)) return;
    const entry = { id, width, scope, status: 'FAIL', selector: null, hits: null, minHits: null, actual: '未產生結果', expected: null };
    results.push(entry);
    byKey.set(`${id}|${width}|${scope}`, entry);
  }
  for (const width of [1440, 721]) plan('CURRENT-001', width, VENUES);
  for (const scope of [VENUES, EVENTS]) plan('CURRENT-004', 721, scope);
  for (const scope of [VENUES, EVENTS, EVENT_CREATE]) plan('LAYOUT-001', 1440, scope);
  for (const width of WIDTHS) {
    for (const scope of [VENUES, EVENTS, ...OVERLAYS]) {
      plan('LAYOUT-002-font', width, scope);
      plan('LAYOUT-002-contrast', width, scope);
    }
  }
  for (const scope of [VENUES, EVENTS, ...OVERLAYS]) plan('LAYOUT-003', 375, scope);
  for (const width of WIDTHS) plan('SALES-008-line', width, EVENTS);

  function record(id, width, scope, isPass, detail) {
    const entry = byKey.get(`${id}|${width}|${scope}`);
    if (entry) Object.assign(entry, detail, { status: isPass ? 'PASS' : 'FAIL' });
  }

  function failScope(width, scope, reason) {
    for (const entry of results) {
      if (entry.width === width && entry.scope === scope) Object.assign(entry, { status: 'FAIL', actual: reason });
    }
  }

  const state = {
    done: false,
    inject,
    // 分頁被遮住或切到背景時過場會停住，量到的是中間值；為 true 時結果不可採信，須重跑
    wasHidden: document.visibilityState !== 'visible',
    results,
    summary() {
      const failed = results.filter((r) => r.status === 'FAIL');
      return JSON.stringify({
        done: state.done,
        inject,
        isPartial: Boolean(onlyWidths || onlyScopes),
        wasHidden: state.wasHidden,
        durationMs: state.durationMs,
        total: results.length,
        pass: results.length - failed.length,
        fail: failed.length,
        failed: failed.map((r) => `${r.id} ${r.width} ${r.scope}`),
      });
    },
  };
  window.__verifyLayout = state;
  const markHidden = () => { if (document.visibilityState !== 'visible') state.wasHidden = true; };
  document.addEventListener('visibilitychange', markHidden);

  // 背景分頁不會觸發 requestAnimationFrame，一律用 setTimeout 等待
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const TRANSITION_WAIT_MS = 800;

  async function waitFor(predicate, timeoutMs = 10000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const value = predicate();
      if (value) return value;
      await sleep(100);
    }
    return null;
  }

  async function openFrame(width, targetPath) {
    const frame = document.createElement('iframe');
    const actualWidth = inject === 'wrong-width' ? width + 10 : width;
    frame.style.cssText = `position:fixed;top:0;left:0;width:${actualWidth}px;height:900px;border:0;z-index:99999;background:#fff`;
    frame.src = inject === 'wrong-path' ? '/my-organizers' : targetPath;
    document.body.appendChild(frame);
    const loaded = await Promise.race([
      new Promise((resolve) => frame.addEventListener('load', () => resolve(true), { once: true })),
      sleep(15000).then(() => false),
    ]);
    if (!loaded) return { frame, error: 'iframe 載入逾時' };
    const win = frame.contentWindow;
    const doc = frame.contentDocument;
    // 隱藏捲軸（仍可捲動），模擬手機的覆蓋式捲軸不佔寬度
    doc.documentElement.style.scrollbarWidth = 'none';
    // SPA 要先換發 Token 才渲染後台，之後再等列表 API 回來
    await waitFor(() => doc.querySelector('.admin-content > *'), 15000);
    await waitFor(() => !doc.querySelector('.el-loading-mask'));
    await sleep(1500);

    const problems = [];
    const clientWidth = doc.documentElement.clientWidth;
    if (win.innerWidth !== width || clientWidth !== width) {
      problems.push(`innerWidth=${win.innerWidth}、clientWidth=${clientWidth}，應為 ${width}`);
    }
    if (win.location.pathname !== targetPath) problems.push(`pathname=${win.location.pathname}，應為 ${targetPath}`);
    return { frame, win, doc, error: problems.join('；') || null };
  }

  function isVisible(win, el) {
    if (!el) return false;
    const style = win.getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
  }

  const visibleAll = (win, root, selector) => [...root.querySelectorAll(selector)].filter((el) => isVisible(win, el));
  const findButton = (win, root, text) => visibleAll(win, root, 'button').find((b) => b.textContent.trim().includes(text));

  function describe(el) {
    const classes = [...el.classList].map((name) => `.${name}`).join('');
    const text = el.textContent.trim().replace(/\s+/g, ' ').slice(0, 20);
    return `${el.tagName.toLowerCase()}${classes}「${text}」`;
  }

  // 由 canvas 轉成 RGBA，任何 CSS 色彩語法（含 oklch、color()）都能比較
  const canvasContext = Object.assign(document.createElement('canvas'), { width: 1, height: 1 })
    .getContext('2d', { willReadFrequently: true });
  function toRgba(color) {
    canvasContext.clearRect(0, 0, 1, 1);
    canvasContext.fillStyle = color;
    canvasContext.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = canvasContext.getImageData(0, 0, 1, 1).data;
    return { r, g, b, a: a / 255 };
  }

  const blend = (top, bottom) => ({
    r: top.r * top.a + bottom.r * (1 - top.a),
    g: top.g * top.a + bottom.g * (1 - top.a),
    b: top.b * top.a + bottom.b * (1 - top.a),
    a: 1,
  });

  function effectiveBackground(win, el) {
    const layers = [];
    for (let node = el; node; node = node.parentElement) {
      const color = toRgba(win.getComputedStyle(node).backgroundColor);
      if (color.a > 0) layers.push(color);
      if (color.a >= 1) break;
    }
    return layers.reverse().reduce((bottom, top) => blend(top, bottom), { r: 255, g: 255, b: 255, a: 1 });
  }

  function contrastRatio(a, b) {
    const luminance = ({ r, g, b: blue }) => {
      const [x, y, z] = [r, g, blue].map((v) => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * x + 0.7152 * y + 0.0722 * z;
    };
    const [high, low] = [luminance(a), luminance(b)].sort((m, n) => n - m);
    return (high + 0.05) / (low + 0.05);
  }

  // 只取本身直接含文字的元素，避免同一段文字在每層父元素重複計算
  function textElements(win, root) {
    return [root, ...root.querySelectorAll('*')].filter((el) => {
      if (!(el instanceof win.HTMLElement) || !isVisible(win, el)) return false;
      if (['SCRIPT', 'STYLE', 'OPTION'].includes(el.tagName)) return false;
      return [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim() !== '');
    });
  }

  function injectIntoScope(doc, root) {
    if (inject !== 'small-text' && inject !== 'low-contrast') return;
    const node = doc.createElement('p');
    node.textContent = '注入的測試文字';
    node.style.cssText = inject === 'small-text' ? 'font-size:12px' : 'font-size:14px;color:#cccccc;background:#ffffff';
    root.appendChild(node);
  }

  // requirements：量測前必須存在的元件與最少數量，未達即 FAIL，避免量到空畫面而通過
  function measureText({ win, doc }, width, scope, root, requirements) {
    injectIntoScope(doc, root);
    const missing = requirements.filter((r) => r.hits < r.minHits);
    const elements = textElements(win, root);
    const sized = elements.filter((el) => !el.closest('.el-tag, .el-pagination'));
    // 停用中的控制項不受 WCAG 對比要求；狀態標籤一律要量
    const contrasted = elements.filter((el) => el.closest('.el-tag') || !el.closest(':disabled, .is-disabled'));

    const tooSmall = sized
      .map((el) => ({ el, size: parseFloat(win.getComputedStyle(el).fontSize) }))
      .filter(({ size }) => !(size >= 14))
      .map(({ el, size }) => `${describe(el)} ${size}px`);
    const tooFaint = contrasted
      .map((el) => {
        const background = effectiveBackground(win, el);
        const ratio = contrastRatio(blend(toRgba(win.getComputedStyle(el).color), background), background);
        return { el, ratio };
      })
      .filter(({ ratio }) => !(ratio >= 4.5))
      .map(({ el, ratio }) => `${describe(el)} ${ratio.toFixed(2)}:1`);

    const selector = requirements.map((r) => `${r.selector} ${r.hits}/${r.minHits}`).join('; ');
    const report = (id, checked, violations, expected) => record(id, width, scope,
      missing.length === 0 && checked.length > 0 && violations.length === 0,
      {
        selector,
        hits: checked.length,
        minHits: 1,
        expected,
        actual: missing.length > 0
          ? `缺少：${missing.map((r) => `${r.selector} ${r.hits}/${r.minHits}`).join('、')}`
          : violations.length > 0 ? `${violations.length} 處：${violations.slice(0, 6).join(' | ')}` : '沒有違反',
      });
    report('LAYOUT-002-font', sized, tooSmall, '>= 14px');
    report('LAYOUT-002-contrast', contrasted, tooFaint, '>= 4.5:1');
  }

  const requirement = (win, root, selector, minHits) => ({ selector, minHits, hits: visibleAll(win, root, selector).length });

  function measureNav({ win, doc }, width) {
    const items = visibleAll(win, doc, '.admin-nav-menu .el-menu-item');
    const marked = items.filter((el) => el.getAttribute('aria-current') === 'page');
    const others = items.filter((el) => el.getAttribute('aria-current') !== 'page');
    const style = (el) => {
      const s = win.getComputedStyle(el);
      return { fontWeight: Number(s.fontWeight), borderWidth: parseFloat(s.borderBottomWidth), borderStyle: s.borderBottomStyle, borderColor: s.borderBottomColor };
    };
    let isPass = items.length >= 4 && marked.length === 1 && others.length >= 3 && marked[0].textContent.trim() === '場館管理';
    if (isPass) {
      const current = style(marked[0]);
      isPass = others.map(style).every((other) => current.fontWeight >= 600 && current.fontWeight > other.fontWeight
        && current.borderColor !== other.borderColor)
        && current.borderWidth >= 1 && current.borderStyle !== 'none' && toRgba(current.borderColor).a > 0;
    }
    record('CURRENT-001', width, VENUES, isPass, {
      selector: '.admin-nav-menu .el-menu-item[aria-current="page"]',
      hits: marked.length,
      minHits: 1,
      expected: '僅「場館管理」標示；字重 >= 600 且大於其他項；底線寬 >= 1px、顏色可見且不同於其他項',
      actual: JSON.stringify({ marked: marked.map((el) => ({ text: el.textContent.trim(), ...style(el) })), other: others[0] ? style(others[0]) : null }),
    });
  }

  function measureOverflow({ win, doc }, id, width, scope) {
    const { scrollWidth, clientWidth } = doc.documentElement;
    const content = visibleAll(win, doc, '.admin-content > *').length;
    const menuItems = visibleAll(win, doc, '.admin-nav-menu .el-menu-item').length;
    const minMenuItems = id === 'CURRENT-004' ? 4 : 0;
    record(id, width, scope, content >= 1 && menuItems >= minMenuItems && scrollWidth <= clientWidth, {
      selector: id === 'CURRENT-004' ? '.admin-nav-menu .el-menu-item' : '.admin-content > *',
      hits: id === 'CURRENT-004' ? menuItems : content,
      minHits: id === 'CURRENT-004' ? minMenuItems : 1,
      expected: `scrollWidth <= clientWidth`,
      actual: `scrollWidth=${scrollWidth}、clientWidth=${clientWidth}`,
    });
  }

  function measureContentWidth({ win, doc }, width, scope, expectedWidth) {
    const contents = visibleAll(win, doc, '.admin-content');
    const hasPage = visibleAll(win, doc, '.admin-content > *').length >= 1;
    let actual = null;
    if (contents[0]) {
      // 規格的寬度不含內距；用外框扣內距，不受 box-sizing 影響
      const style = win.getComputedStyle(contents[0]);
      actual = contents[0].getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    }
    record('LAYOUT-001', width, scope, contents.length === 1 && hasPage && Math.abs(actual - expectedWidth) < 0.5, {
      selector: '.admin-content', hits: contents.length, minHits: 1, expected: `${expectedWidth}px`, actual: `${actual}px`,
    });
  }

  async function expandVenueSeats({ win, doc }) {
    const page = () => doc.querySelector('.venue-list-page');
    const rows = visibleAll(win, doc, '.venue-list-page .el-table__body tr.el-table__row');
    for (const row of rows) {
      row.click();
      await sleep(500);
      await waitFor(() => !doc.querySelector('.el-loading-mask'));
      const expandIcon = await waitFor(() => visibleAll(win, page(), '.seat-map-summary .el-table__expand-icon')[0], 1500);
      if (!expandIcon) continue;
      expandIcon.click();
      await waitFor(() => doc.querySelector('.seat-map-summary .seat-chip'));
      await sleep(TRANSITION_WAIT_MS);
      return;
    }
  }

  async function expandEventTicketTypes({ win, doc }) {
    const icons = visibleAll(win, doc, '.admin-event-list-page .el-table__expand-icon');
    for (const icon of icons) icon.click();
    await sleep(500);
    await waitFor(() => !doc.querySelector('.el-loading-mask'));
    await sleep(TRANSITION_WAIT_MS);
  }

  async function measureVenuesPage(context, width) {
    const { win, doc } = context;
    if (width !== 375) measureNav(context, width);
    if (width === 721) measureOverflow(context, 'CURRENT-004', width, VENUES);
    if (width === 1440) measureContentWidth(context, width, VENUES, 1280);
    await expandVenueSeats(context);
    if (width === 375) measureOverflow(context, 'LAYOUT-003', width, VENUES);
    const root = doc.querySelector('.venue-list-page');
    if (!root) return;
    measureText(context, width, VENUES, root, [
      requirement(win, root, '.el-table__body tr.el-table__row', 1),
      requirement(win, root, '.seat-chip', 1),
    ]);
  }

  // 販售期間須在一行內且不超出儲存格；另代入格式函式可能產生的各種文案，不依賴資料庫剛好有跨年活動
  function measureSalesWindow({ win, doc }, width) {
    const samples = [
      '12/22 00:00 – 12/23 00:00',
      '2026/12/30 10:00 – 2027/01/02 10:00',
      '未設定 – 未設定（活動開始時停售）',
      '2026/12/30 10:00 – 未設定（活動開始時停售）',
    ];
    const spans = visibleAll(win, doc, '.admin-event-list-page .sales-window');
    const problems = [];
    const check = (span) => {
      if (inject === 'wrap-sales-window') span.style.cssText = 'white-space:normal;display:inline-block;max-width:100px';
      const range = doc.createRange();
      range.selectNodeContents(span);
      const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
      const cell = span.closest('.cell');
      const cellRight = cell.getBoundingClientRect().right - parseFloat(win.getComputedStyle(cell).paddingRight);
      const overflow = range.getBoundingClientRect().right - cellRight;
      if (lines !== 1 || overflow > 0.5) problems.push(`「${span.textContent}」${lines} 行、超出 ${overflow.toFixed(1)}px`);
    };
    spans.forEach(check);
    if (spans[0]) {
      const original = spans[0].textContent;
      for (const sample of samples) {
        spans[0].textContent = sample;
        check(spans[0]);
      }
      spans[0].textContent = original;
    }
    record('SALES-008-line', width, EVENTS, spans.length >= 1 && problems.length === 0, {
      selector: '.sales-window',
      hits: spans.length,
      minHits: 1,
      expected: '列表各列與 4 種代入文案皆為 1 行且不超出儲存格',
      actual: problems.length > 0 ? problems.join(' | ') : `${spans.length} 列與 ${samples.length} 種文案皆 1 行`,
    });
  }

  async function measureEventsPage(context, width) {
    const { win, doc } = context;
    if (width === 721) measureOverflow(context, 'CURRENT-004', width, EVENTS);
    if (width === 1440) measureContentWidth(context, width, EVENTS, 1280);
    measureSalesWindow(context, width);
    await expandEventTicketTypes(context);
    if (width === 375) measureOverflow(context, 'LAYOUT-003', width, EVENTS);
    const root = doc.querySelector('.admin-event-list-page');
    if (!root) return;
    const tagTexts = visibleAll(win, root, '.el-table__body .el-tag').map((el) => el.textContent.trim());
    const ticketRows = visibleAll(win, root, '.el-table__expanded-cell .el-table__body tr.el-table__row');
    measureText(context, width, EVENTS, root, [
      requirement(win, root, '.el-table__body tr.el-table__row', 3),
      { selector: '票種清單列', minHits: 2, hits: ticketRows.length },
      ...['尚未開賣', '販售中', '已停售'].map((label) => ({
        selector: `.el-tag「${label}」`, minHits: 1, hits: tagTexts.filter((t) => t === label).length,
      })),
    ]);
  }

  const openDialog = (win, doc) => visibleAll(win, doc, '.el-dialog').at(-1) ?? null;
  const openDrawer = (win, doc) => visibleAll(win, doc, '.el-drawer:not(.admin-nav-drawer)').at(-1) ?? null;

  async function clickAndWaitFor(win, button, getOverlay) {
    if (!button || inject === 'skip-open') return null;
    button.click();
    const overlay = await waitFor(getOverlay, 3000);
    await sleep(TRANSITION_WAIT_MS);
    await waitFor(() => !overlay?.querySelector('.el-loading-mask'));
    // 載入完成後按鈕由停用轉為可用，顏色仍在過場，立即量對比會得到中間值
    await sleep(TRANSITION_WAIT_MS);
    return overlay ? getOverlay() : null;
  }

  function fillByLabel(win, root, label, value) {
    const item = visibleAll(win, root, '.el-form-item')
      .find((el) => el.querySelector('.el-form-item__label')?.textContent.includes(label));
    const input = item?.querySelector('input') ?? visibleAll(win, root, `input[aria-label*="${label}"], input[placeholder*="${label}"]`)[0];
    if (!input) return false;
    Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new win.Event('input', { bubbles: true }));
    input.dispatchEvent(new win.Event('change', { bubbles: true }));
    return true;
  }

  // 只加入一個批次讓分區表格出現，不送出表單
  async function addSampleBatch(win, dialog) {
    fillByLabel(win, dialog, '分區代碼', 'ZZ');
    fillByLabel(win, dialog, '起始號碼', '1');
    fillByLabel(win, dialog, '結束號碼', '2');
    await sleep(200);
    findButton(win, dialog, '加入')?.click();
    await sleep(TRANSITION_WAIT_MS);
  }

  async function openOverlay(context, scope) {
    const { win, doc } = context;
    if (scope === 'ticket-drawer') {
      // 先展開票種清單，挑票種最多的活動，抽屜才看得到「已建立」的分區
      await expandEventTicketTypes(context);
      const rows = visibleAll(win, doc, '.admin-event-list-page .el-table__body tr.el-table__row')
        .filter((row) => !row.closest('.el-table__expanded-cell') && findButton(win, row, '建立票種'));
      const ticketCount = (row) => row.nextElementSibling?.querySelectorAll('.el-table__expanded-cell tr.el-table__row').length ?? 0;
      const row = rows.sort((a, b) => ticketCount(b) - ticketCount(a))[0];
      return clickAndWaitFor(win, row && findButton(win, row, '建立票種'), () => openDrawer(win, doc));
    }
    if (scope === 'seatmap-dialog') {
      const rows = visibleAll(win, doc, '.venue-list-page .el-table__body tr.el-table__row');
      const button = rows.map((row) => findButton(win, row, '新增座位圖')).find(Boolean);
      const dialog = await clickAndWaitFor(win, button, () => openDialog(win, doc));
      if (dialog) await addSampleBatch(win, dialog);
      return dialog;
    }
    const dialog = await clickAndWaitFor(win, findButton(win, doc, '建立場館'), () => openDialog(win, doc));
    if (!dialog || scope === 'venue-dialog-step1') return dialog;
    fillByLabel(win, dialog, '場館名稱', '量測用場館（不送出）');
    await sleep(200);
    const next = findButton(win, dialog, '下一步');
    if (!next) return null;
    next.click();
    await sleep(TRANSITION_WAIT_MS);
    if (!findButton(win, dialog, '加入')) return null;
    await addSampleBatch(win, dialog);
    return dialog;
  }

  function overlayRequirements(win, overlay, scope) {
    if (scope === 'ticket-drawer') {
      return [requirement(win, overlay, '.el-form-item__label', 2), { selector: 'input[type="radio"]', minHits: 1, hits: overlay.querySelectorAll('input[type="radio"]').length }];
    }
    if (scope === 'venue-dialog-step1') return [requirement(win, overlay, '.el-form-item__label', 1)];
    return [requirement(win, overlay, '.el-form-item__label', 3), requirement(win, overlay, '.el-table__body tr.el-table__row', 1)];
  }

  async function measureOverlay(context, width, scope) {
    const { win, doc } = context;
    const overlay = await openOverlay(context, scope);
    const selector = scope === 'ticket-drawer' ? '.el-drawer:not(.admin-nav-drawer)' : '.el-dialog';
    if (!overlay) {
      failScope(width, scope, `沒有開啟 ${selector}（找不到入口、步驟按鈕或覆蓋層）`);
      return;
    }
    if (inject === 'overlay-offscreen') {
      overlay.style.transform = `translateX(${width}px)`;
      await sleep(TRANSITION_WAIT_MS);
    }
    measureText(context, width, scope, overlay.querySelector('.el-dialog__body, .el-drawer__body') ?? overlay,
      overlayRequirements(win, overlay, scope));
    if (width !== 375) return;

    const rect = overlay.getBoundingClientRect();
    const body = overlay.querySelector('.el-dialog__body, .el-drawer__body');
    const isInside = rect.width > 0 && rect.left >= -0.5 && rect.right <= width + 0.5
      && (scope !== 'ticket-drawer' || (rect.top >= -0.5 && rect.bottom <= win.innerHeight + 0.5));
    const isBodyContained = body !== null && body.scrollWidth <= body.clientWidth;
    const pageOverflow = doc.documentElement.scrollWidth > doc.documentElement.clientWidth;
    record('LAYOUT-003', width, scope, isInside && isBodyContained && !pageOverflow, {
      selector,
      hits: 1,
      minHits: 1,
      expected: `外框在 0～${width}px 內、內容不橫向溢出、整頁無水平捲動`,
      actual: JSON.stringify({
        left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
        bodyScrollWidth: body?.scrollWidth, bodyClientWidth: body?.clientWidth, pageOverflow,
      }),
    });
  }

  async function withFrame(width, path, scopes, run) {
    if (!scopes.some((scope) => isSelected(width, scope))) return;
    let context = null;
    try {
      context = await openFrame(width, path);
      if (context.error) {
        for (const scope of scopes) failScope(width, scope, context.error);
        return;
      }
      if (inject === 'wide-element') {
        const wide = context.doc.createElement('div');
        wide.style.cssText = 'width:3000px;height:1px';
        context.doc.querySelector('.admin-content')?.appendChild(wide);
        await sleep(200);
      }
      await run(context);
    } catch (error) {
      for (const entry of results) {
        if (entry.width === width && scopes.includes(entry.scope) && entry.actual === '未產生結果') {
          entry.actual = `量測時發生例外：${error?.message ?? error}`;
        }
      }
    } finally {
      context?.frame.remove();
    }
  }

  (async () => {
    const startedAt = Date.now();
    for (const width of WIDTHS) {
      await withFrame(width, VENUES, [VENUES], (context) => measureVenuesPage(context, width));
      await withFrame(width, EVENTS, [EVENTS], (context) => measureEventsPage(context, width));
      for (const scope of OVERLAYS) {
        await withFrame(width, OVERLAY_PATHS[scope], [scope], (context) => measureOverlay(context, width, scope));
      }
    }
    await withFrame(1440, EVENT_CREATE, [EVENT_CREATE],
      (context) => measureContentWidth(context, 1440, EVENT_CREATE, 1080));
    state.durationMs = Date.now() - startedAt;
    state.done = true;
    document.removeEventListener('visibilitychange', markHidden);
  })();

  return `量測已在背景開始（inject=${inject ?? '無'}，共 ${results.length} 項）；輪詢 window.__verifyLayout.done`;
})();
