// seat-map-editing 版面量測（tasks.md 4.2；AWU-AREA-NAV-OVERFLOW-001、AWU-SEATMAP-EDIT-014）。
// 以 2026-10-14-web-area-separation/measure-area-nav.js 的導覽列量測為基礎。
// 執行方式：以 Admin 登入後，在前端 dev server 的同源分頁執行本檔全文，再呼叫：
//   await measureNav('platform')、await measureNav('buyer')、await measureNav('buyer', { longName: true })
//   await measureEditPage('<50,000 席座位圖 Id>')
// 對照組（必須失敗）：measureNav('platform', { css: '.platform-nav-menu .el-menu-item{padding:0 24px!important}' })、
//   measureEditPage(id, { css: '.seat-table,.seat-table *{overflow:visible!important}' })
(() => {
  const LONG_NAME = '會'.repeat(15) + 'ABCDEFGHIJKLMNO';
  const AREAS = {
    platform: {
      paths: ['/platform/organizers', '/platform/posters', '/platform/seat-maps'],
      widths: [320, 390, 720, 721, 800, 1280],
      root: '.platform-nav',
      once: ['.area-switcher', '.platform-nav-menu', '.platform-nav-logout', '.platform-nav-area-switcher'],
    },
    buyer: {
      paths: ['/'],
      widths: [320, 361, 390, 480, 481, 1280],
      root: '.buyer-header',
      once: ['.area-switcher', '.brand', '.buyer-nav', '.buyer-actions', '.member-trigger'],
    },
  };
  // 背景分頁不觸發 requestAnimationFrame，一律用 setTimeout 等待
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const round = (value) => Math.round(value * 100) / 100;

  async function withFrame(W, path, readySelector, css, measure) {
    const frame = document.createElement('iframe');
    frame.style.cssText = `position:fixed;top:0;left:0;width:${W}px;height:900px;border:0;z-index:99999;background:#fff`;
    frame.src = path;
    document.body.appendChild(frame);
    const failReasons = [];
    try {
      await new Promise((resolve) => frame.addEventListener('load', resolve, { once: true }));
      const win = frame.contentWindow;
      const doc = frame.contentDocument;
      // 隱藏捲軸，使 media query 寬度與 clientWidth 都等於 W
      doc.documentElement.style.scrollbarWidth = 'none';
      const deadline = Date.now() + 60000;
      while (!doc.querySelector(readySelector) && Date.now() < deadline) await sleep(100);
      if (!doc.querySelector(readySelector)) failReasons.push(`等不到 ${readySelector}`);
      await sleep(1500);
      if (css) {
        const style = doc.createElement('style');
        style.textContent = css;
        doc.head.appendChild(style);
      }
      const isVisible = (el) => {
        const style = win.getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
      };
      if (doc.documentElement.clientWidth !== W) failReasons.push(`clientWidth=${doc.documentElement.clientWidth}`);
      if (!win.matchMedia(`(width: ${W}px)`).matches) failReasons.push(`media query 寬度不等於 ${W}`);
      if (win.location.pathname !== path) failReasons.push(`pathname=${win.location.pathname}`);
      const data = await measure({ win, doc, isVisible, failReasons });
      return { W, path, ...data, pass: failReasons.length === 0, failReasons };
    } finally {
      frame.remove();
    }
  }

  window.measureNav = async (area, { longName = false, css = '', widths, paths } = {}) => {
    const config = AREAS[area];
    const results = [];
    for (const W of widths ?? config.widths) {
      for (const path of paths ?? config.paths) {
        results.push(await withFrame(W, path, config.root, css, async ({ win, doc, isVisible, failReasons }) => {
          const nav = doc.querySelector(config.root);
          if (!nav || doc.querySelectorAll(config.root).length !== 1) {
            failReasons.push(`${config.root} 命中數不為 1`);
            return {};
          }
          const one = (selector) => {
            const found = nav.querySelectorAll(selector);
            if (found.length !== 1) failReasons.push(`${selector} 命中數=${found.length}`);
            else if (!isVisible(found[0])) failReasons.push(`${selector} 不可見`);
            return found[0];
          };
          const required = Object.fromEntries(config.once.map((selector) => [selector, one(selector)]));
          if (failReasons.length > 0) return {};
          const trigger = required['.member-trigger'];
          if (longName) {
            trigger.textContent = LONG_NAME;
            await sleep(300);
            if (trigger.textContent !== LONG_NAME) failReasons.push('長名稱未注入成功');
          }

          let maxRight = -Infinity;
          let minLeft = Infinity;
          for (const el of [nav, ...nav.querySelectorAll('*')].filter((item) => item instanceof win.HTMLElement && isVisible(item))) {
            const rect = el.getBoundingClientRect();
            const style = win.getComputedStyle(el);
            // 會員名稱只在確實以 ellipsis 截斷時豁免
            const isTruncated = el === trigger && style.overflowX === 'hidden' && style.textOverflow === 'ellipsis';
            const right = isTruncated ? rect.right : Math.max(rect.right, rect.left + el.scrollWidth);
            maxRight = Math.max(maxRight, right);
            minLeft = Math.min(minLeft, rect.left);
            if (!isTruncated && el.scrollWidth > el.clientWidth && el.clientWidth > 0) {
              failReasons.push(`內容溢出 ${el.className}：${el.scrollWidth} > ${el.clientWidth}`);
            }
          }
          if (maxRight > W || minLeft < 0) failReasons.push(`超出視窗：left=${round(minLeft)} right=${round(maxRight)}`);

          if (area === 'platform') {
            const navRect = nav.getBoundingClientRect();
            const items = [...nav.querySelectorAll('.platform-nav-menu .el-menu-item')];
            const labels = items.map((item) => item.textContent.trim());
            if (labels.join() !== '主辦方審核,海報管理,座位圖管理') failReasons.push(`選單項目=${labels}`);
            for (const item of items) {
              const rect = item.getBoundingClientRect();
              const range = doc.createRange();
              range.selectNodeContents(item);
              const text = range.getBoundingClientRect();
              const inside = isVisible(item) && rect.left >= navRect.left && rect.right <= navRect.right && rect.bottom <= navRect.bottom
                && text.left >= rect.left && text.right <= rect.right && text.top >= rect.top && text.bottom <= rect.bottom;
              if (!inside) failReasons.push(`選單項目「${item.textContent.trim()}」未完整可見`);
            }
            const menu = required['.platform-nav-menu'].getBoundingClientRect();
            const logout = required['.platform-nav-logout'].getBoundingClientRect();
            const switcher = required['.platform-nav-area-switcher'].getBoundingClientRect();
            const isMenuAbove = menu.bottom <= logout.top && menu.bottom <= switcher.top;
            const isSameRow = menu.top < logout.bottom && logout.top < menu.bottom && menu.top < switcher.bottom && switcher.top < menu.bottom;
            if (W <= 720 ? !isMenuAbove : !isSameRow) failReasons.push('選單與登出的列關係不符');
            const contentRight = navRect.right - parseFloat(win.getComputedStyle(nav).paddingRight);
            const rightGap = round(Math.abs(contentRight - switcher.right));
            if (rightGap > 1) failReasons.push(`切換選單右緣差=${rightGap}`);
            return { maxRight: round(maxRight), menuItemsRight: round(items.at(-1).getBoundingClientRect().right), isMenuAbove, isSameRow, rightGap };
          }

          const lineCount = (el) => {
            const range = doc.createRange();
            range.selectNodeContents(el);
            return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
          };
          const lines = {
            member: lineCount(trigger),
            brand: lineCount(required['.brand']),
            activity: lineCount(one('.buyer-nav .nav-link')),
            orders: lineCount(one('.buyer-actions > .nav-link')),
          };
          for (const [name, count] of Object.entries(lines)) {
            if ((name === 'member' || W >= 361) && count !== 1) failReasons.push(`${name} 行數=${count}`);
          }
          if (trigger.scrollHeight > trigger.clientHeight) failReasons.push(`會員名稱上下被裁切 ${trigger.scrollHeight} > ${trigger.clientHeight}`);
          const headerBottom = nav.getBoundingClientRect().bottom;
          const maxBottom = Math.max(...[...nav.querySelectorAll('*')].filter(isVisible).map((el) => el.getBoundingClientRect().bottom));
          if (maxBottom > headerBottom) failReasons.push(`元素底緣 ${round(maxBottom)} > 頂列底緣 ${round(headerBottom)}`);
          return { longName, maxRight: round(maxRight), lines, headerBottom: round(headerBottom), maxBottom: round(maxBottom) };
        }));
      }
    }
    return results;
  };

  window.measureEditPage = async (seatMapId, { css = '' } = {}) =>
    withFrame(320, `/platform/seat-maps/${seatMapId}`, '.seat-table .el-table__row', css, async ({ doc, isVisible, failReasons }) => {
      const identity = doc.querySelector('.identity')?.textContent ?? '';
      const total = doc.querySelector('.seat-pagination')?.textContent ?? '';
      if (!/50,?000/.test(identity)) failReasons.push(`不是 50,000 席：${identity}`);
      const outOfView = [];
      const checkControls = () => {
        const controls = [...doc.querySelectorAll('.seatmap-content :is(input, button, .el-select, .el-input-number, .el-radio, .el-pager li), .back-to-list')]
          .filter((el) => !el.closest('.seat-table') && isVisible(el));
        for (const el of controls) {
          const rect = el.getBoundingClientRect();
          if (rect.left < 0 || rect.right > 320) outOfView.push(`${el.className || el.tagName}：${round(rect.left)}～${round(rect.right)}`);
        }
        return controls.length;
      };
      const fixedModeControls = checkControls();
      doc.querySelector('.rows-mode input[value="perRow"]')?.click();
      await sleep(500);
      if (!doc.querySelector('.rows-per-row')) failReasons.push('未切換到依每排座位數');
      const perRowModeControls = checkControls();
      if (fixedModeControls < 20 || perRowModeControls < 20) failReasons.push('可量測的控制項過少');
      if (outOfView.length > 0) failReasons.push(`超出視窗：${outOfView.join('、')}`);
      const { scrollWidth, clientWidth } = doc.documentElement;
      if (scrollWidth > clientWidth) failReasons.push(`頁面水平捲軸 ${scrollWidth} > ${clientWidth}`);
      const rows = doc.querySelectorAll('.seat-table .el-table__row').length;
      if (rows < 1 || rows > 100) failReasons.push(`資料列=${rows}`);
      return { identity, total: total.slice(0, 20), scrollWidth, clientWidth, rows, fixedModeControls, perRowModeControls };
    });
})();
