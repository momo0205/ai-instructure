(() => {
  const VERSION = '1.0.0';
  const STYLE_ID = 'ptmod-cli-resume-style';
  const TOOLBAR_BTN_TESTID = 'ptmod-cli-resume-toolbar-btn';
  const MENU_ITEM_TESTID = 'ptmod-cli-resume-menu-item';
  const TOAST_ID = 'ptmod-cli-resume-toast';

  if (typeof globalThis.__ptmodCliResumeDispose === 'function') {
    try { globalThis.__ptmodCliResumeDispose(); } catch {}
  }

  let disposed = false;
  let reqSeq = 1;
  const pending = new Map();
  let lastMenuContext = { conversationId: '', at: 0 };
  let toastTimer = null;
  let feedbackTimer = null;

  globalThis.__ptmodCliResumeVersion = VERSION;
  globalThis.__ptmodCliResumeReceive = (id, payload) => {
    const entry = pending.get(id);
    if (!entry) return;
    pending.delete(id);
    clearTimeout(entry.timer);
    entry.resolve(payload);
  };

  function currentUrlConversationId() {
    const match = location.pathname.match(/^\/c\/([^/?#]+)/);
    if (!match?.[1]) return '';
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  }

  function extractConversationIdFromElement(el) {
    if (!el || typeof el.closest !== 'function') return '';
    const row = el.closest('[data-testid="conversation-row-sidebar"]');
    if (row) {
      const link = row.querySelector('a[href*="/c/"]');
      const href = link?.getAttribute('href') || '';
      const m = href.match(/\/c\/([^/?#]+)/);
      if (m?.[1]) {
        try { return decodeURIComponent(m[1]); } catch { return m[1]; }
      }
    }
    const moreBtn = el.closest('[data-testid="titlebar-more-actions"]');
    if (moreBtn) {
      return currentUrlConversationId();
    }
    return '';
  }

  function createTerminalIcon(size = 14) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.flexShrink = '0';

    const p1 = document.createElementNS(ns, 'polyline');
    p1.setAttribute('points', '4 17 10 11 4 5');
    const p2 = document.createElementNS(ns, 'line');
    p2.setAttribute('x1', '12');
    p2.setAttribute('y1', '19');
    p2.setAttribute('x2', '20');
    p2.setAttribute('y2', '19');
    svg.append(p1, p2);
    return svg;
  }

  function createCheckIcon(size = 14) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2.3');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.flexShrink = '0';

    const p = document.createElementNS(ns, 'polyline');
    p.setAttribute('points', '20 6 9 17 4 12');
    svg.append(p);
    return svg;
  }

  function ensureStyle() {
    if (!document.head || document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .ptmod-cli-resume-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        height: 28px;
        padding: 0 8px;
        margin-right: 4px;
        border-radius: 6px;
        border: 1px solid color-mix(in srgb, var(--border, rgba(128,128,128,0.28)) 85%, transparent);
        background: transparent;
        color: var(--muted-foreground, var(--foreground, inherit));
        font-size: 12px;
        font-weight: 500;
        line-height: 1;
        cursor: pointer;
        user-select: none;
        white-space: nowrap;
        transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
      }
      .ptmod-cli-resume-btn:hover {
        background: var(--secondary, rgba(128,128,128,0.14));
        color: var(--foreground, inherit);
      }
      .ptmod-cli-resume-btn[data-state="copied"] {
        color: var(--success, #16a34a);
        border-color: color-mix(in srgb, var(--success, #16a34a) 45%, transparent);
      }
      .ptmod-cli-resume-btn[data-state="error"] {
        color: var(--error, #dc2626);
        border-color: color-mix(in srgb, var(--error, #dc2626) 45%, transparent);
      }
      .ptmod-cli-resume-menuitem {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        padding: 6px 8px;
        border: none;
        border-radius: 6px;
        background: transparent;
        color: var(--foreground, inherit);
        font-size: 13px;
        line-height: 1.3;
        text-align: left;
        cursor: pointer;
        user-select: none;
      }
      .ptmod-cli-resume-menuitem:hover {
        background: var(--secondary, rgba(128,128,128,0.16));
      }
      .ptmod-cli-resume-toast {
        position: fixed;
        right: 18px;
        bottom: 18px;
        z-index: 99999;
        max-width: 460px;
        padding: 10px 12px;
        border-radius: 10px;
        border: 1px solid var(--border, rgba(128,128,128,0.28));
        background: var(--card, var(--background, #1e1e1e));
        color: var(--foreground, #f5f5f5);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.22);
        font-size: 12px;
        line-height: 1.45;
      }
      .ptmod-cli-resume-toast-title {
        font-weight: 600;
        margin-bottom: 4px;
      }
      .ptmod-cli-resume-toast-cmd {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 11px;
        opacity: 0.85;
        word-break: break-all;
      }
    `;
    document.head.append(style);
  }

  function showToast(title, detail, isError = false) {
    if (!document.body) return;
    let toast = document.getElementById(TOAST_ID);
    if (!toast) {
      toast = document.createElement('div');
      toast.id = TOAST_ID;
      toast.className = 'ptmod-cli-resume-toast';
      toast.setAttribute('role', 'status');
      document.body.append(toast);
    }
    while (toast.firstChild) toast.firstChild.remove();
    const titleEl = document.createElement('div');
    titleEl.className = 'ptmod-cli-resume-toast-title';
    titleEl.textContent = title;
    titleEl.style.color = isError ? 'var(--error, #dc2626)' : 'var(--success, #16a34a)';
    toast.append(titleEl);
    if (detail) {
      const cmdEl = document.createElement('div');
      cmdEl.className = 'ptmod-cli-resume-toast-cmd';
      cmdEl.textContent = detail;
      toast.append(cmdEl);
    }
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      document.getElementById(TOAST_ID)?.remove();
      toastTimer = null;
    }, 3200);
  }

  async function requestExport(conversationId) {
    if (typeof globalThis.__ptmodCliResumeHost !== 'function') {
      return { ok: false, error: 'Sidecar bridge unavailable' };
    }
    const id = `cli-resume-${Date.now()}-${reqSeq++}`;
    return new Promise(resolve => {
      const timer = setTimeout(() => {
        pending.delete(id);
        resolve({ ok: false, error: 'Export request timed out' });
      }, 10000);
      pending.set(id, { resolve, timer });
      try {
        globalThis.__ptmodCliResumeHost(JSON.stringify({
          id,
          method: 'exportResumeCommand',
          conversationId
        }));
      } catch (err) {
        pending.delete(id);
        clearTimeout(timer);
        resolve({ ok: false, error: err?.message || String(err) });
      }
    });
  }

  async function copyInRenderer(text) {
    try {
      if (typeof navigator?.clipboard?.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {}
    return false;
  }

  function setToolbarButtonVisual(btn, state) {
    if (!btn) return;
    btn.setAttribute('data-state', state);
    while (btn.firstChild) btn.firstChild.remove();
    const label = document.createElement('span');
    if (state === 'copied') {
      btn.append(createCheckIcon(13));
      label.textContent = '已复制';
    } else if (state === 'busy') {
      btn.append(createTerminalIcon(13));
      label.textContent = '导出中...';
    } else if (state === 'error') {
      btn.append(createTerminalIcon(13));
      label.textContent = '导出失败';
    } else {
      btn.append(createTerminalIcon(13));
      label.textContent = 'CLI 恢复';
    }
    btn.append(label);
  }

  async function triggerExport(conversationId, toolbarBtn = null) {
    const cid = conversationId || currentUrlConversationId();
    if (!cid) {
      showToast('未检测到会话 ID', '请先打开或选中一个会话', true);
      return;
    }
    if (toolbarBtn) setToolbarButtonVisual(toolbarBtn, 'busy');
    const res = await requestExport(cid);
    if (disposed) return;

    if (!res?.ok || !res.command) {
      if (toolbarBtn) {
        setToolbarButtonVisual(toolbarBtn, 'error');
        if (feedbackTimer) clearTimeout(feedbackTimer);
        feedbackTimer = setTimeout(() => setToolbarButtonVisual(toolbarBtn, 'idle'), 2000);
      }
      showToast('导出 CLI 恢复命令失败', res?.error || '未知错误', true);
      return;
    }

    if (!res.copied) {
      await copyInRenderer(res.command);
    }

    if (toolbarBtn) {
      setToolbarButtonVisual(toolbarBtn, 'copied');
      if (feedbackTimer) clearTimeout(feedbackTimer);
      feedbackTimer = setTimeout(() => setToolbarButtonVisual(toolbarBtn, 'idle'), 1800);
    }
    const statusText = res.bridged
      ? '已同步到 agy CLI 并复制恢复命令'
      : '已复制 agy CLI 恢复命令';
    showToast(statusText, res.command, false);
  }

  function ensureToolbarButton() {
    if (disposed) return;
    const toolbar = document.querySelector('[data-testid="pane-titlebar-toolbar"]');
    const cid = currentUrlConversationId();
    const existing = document.querySelector(`[data-testid="${TOOLBAR_BTN_TESTID}"]`);

    if (!toolbar || !cid) {
      existing?.remove();
      return;
    }
    if (existing && toolbar.contains(existing)) return;
    existing?.remove();

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ptmod-cli-resume-btn';
    btn.setAttribute('data-testid', TOOLBAR_BTN_TESTID);
    btn.setAttribute('title', '同步会话到 agy CLI 并复制恢复命令 (cd ... && agy --resume <id>)');
    btn.setAttribute('aria-label', '复制 CLI 恢复命令');
    setToolbarButtonVisual(btn, 'idle');
    btn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      void triggerExport(currentUrlConversationId(), btn);
    });

    const moreBtn = toolbar.querySelector('[data-testid="titlebar-more-actions"]');
    if (moreBtn && moreBtn.parentElement) {
      moreBtn.parentElement.insertBefore(btn, moreBtn);
    } else {
      toolbar.prepend(btn);
    }
  }

  function isConversationMenu(menuEl) {
    const items = [...menuEl.querySelectorAll('[role="menuitem"]')];
    if (!items.length) return false;
    return items.some(el => {
      const txt = (el.textContent || '').trim();
      const tid = el.getAttribute('data-testid') || '';
      return /复制会话|Copy (?:Conversation )?ID|导出 Markdown|Export Markdown|分支会话|Fork|重命名|Rename|归档|Archive/i.test(txt)
        || /copy|export|fork|archive/i.test(tid);
    });
  }

  function enhanceOpenMenus() {
    if (disposed) return;
    const menus = document.querySelectorAll('[role="menu"]');
    if (!menus.length) return;
    const recent = Date.now() - lastMenuContext.at < 2000;
    const targetCid = recent ? lastMenuContext.conversationId : '';

    for (const menu of menus) {
      if (menu.querySelector(`[data-testid="${MENU_ITEM_TESTID}"]`)) continue;
      if (!targetCid && !isConversationMenu(menu)) continue;
      const cid = targetCid || currentUrlConversationId();
      if (!cid) continue;

      const items = [...menu.querySelectorAll('[role="menuitem"]')];
      const item = document.createElement('button');
      item.type = 'button';
      item.setAttribute('role', 'menuitem');
      item.setAttribute('data-testid', MENU_ITEM_TESTID);
      item.className = 'ptmod-cli-resume-menuitem';
      item.append(createTerminalIcon(15));
      const label = document.createElement('span');
      label.textContent = '复制 CLI 恢复命令';
      item.append(label);

      item.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        void triggerExport(cid, null);
      });

      const anchor = items.find(el => /复制会话\s*(ID|路径)|Copy (?:Conversation )?(ID|Path)/i.test((el.textContent || '').trim()));
      if (anchor && anchor.parentElement) {
        anchor.parentElement.insertBefore(item, anchor.nextSibling);
      } else {
        menu.append(item);
      }
    }
  }

  const onCaptureInteraction = event => {
    const cid = extractConversationIdFromElement(event.target);
    if (cid) {
      lastMenuContext = { conversationId: cid, at: Date.now() };
    }
  };

  let scheduled = false;
  const scheduleSync = () => {
    if (disposed || scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      try { ensureStyle(); } catch {}
      try { ensureToolbarButton(); } catch {}
      try { enhanceOpenMenus(); } catch {}
    });
  };

  document.addEventListener('contextmenu', onCaptureInteraction, true);
  document.addEventListener('pointerdown', onCaptureInteraction, true);
  window.addEventListener('popstate', scheduleSync);

  const observer = new MutationObserver(scheduleSync);
  if (document.documentElement) {
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  ensureStyle();
  ensureToolbarButton();
  enhanceOpenMenus();

  globalThis.__ptmodCliResumeDispose = () => {
    disposed = true;
    observer.disconnect();
    document.removeEventListener('contextmenu', onCaptureInteraction, true);
    document.removeEventListener('pointerdown', onCaptureInteraction, true);
    window.removeEventListener('popstate', scheduleSync);
    if (toastTimer) clearTimeout(toastTimer);
    if (feedbackTimer) clearTimeout(feedbackTimer);
    document.querySelector(`[data-testid="${TOOLBAR_BTN_TESTID}"]`)?.remove();
    document.querySelectorAll(`[data-testid="${MENU_ITEM_TESTID}"]`).forEach(el => el.remove());
    document.getElementById(TOAST_ID)?.remove();
    document.getElementById(STYLE_ID)?.remove();
  };
})();
