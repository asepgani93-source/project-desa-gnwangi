/**
 * Desa Gunungwangi — Shared Subpage UI Utilities
 * - Automatic Dark/Light Mode Toggle & cross-tab sync
 * - Accessible Popover Toast Notifications (popover="manual" + ariaNotify fallback)
 * - Native <dialog closedby="any"> light-dismiss fallback for Safari
 * - Clean UTF-8 BOM CSV Exporter for Admin Reports
 */
(function () {
  'use strict';

  // 1. Conditional Popover API polyfill (only loaded when browser lacks native popover)
  if (typeof HTMLElement !== 'undefined' && !Object.hasOwn(HTMLElement.prototype, 'popover')) {
    const poly = document.createElement('script');
    poly.type = 'module';
    poly.src = 'https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js';
    document.head.appendChild(poly);
  }

  // 2. Theme Toggle & Color-Scheme Synchronization
  function initThemeSync() {
    const meta = document.querySelector('meta[name="color-scheme"]');
    const mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');

    // Inject theme toggle button into .topbar or .admin-bar if not already present
    let btn = document.getElementById('themeToggle');
    if (!btn) {
      const bar = document.querySelector('.topbar, .admin-bar');
      if (bar) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'themeToggle';
        btn.className = 'desa-theme-toggle';
        btn.setAttribute('aria-label', 'Ganti tema terang atau gelap');
        btn.innerHTML = '<i class="ti ti-moon"></i>';
        const actionsWrap = bar.querySelector('.topbar-actions, .links, .topbar-nav');
        if (actionsWrap) {
          actionsWrap.appendChild(btn);
        } else {
          bar.appendChild(btn);
        }
      }
    }

    const applyTheme = (mode, persist) => {
      const effective = mode || (mq && mq.matches ? 'dark' : 'light');
      document.documentElement.setAttribute('data-theme', effective);
      if (meta) meta.content = mode || 'light dark';
      if (persist) {
        try { localStorage.setItem('theme', effective); } catch (_) {}
      }
      if (btn) {
        btn.innerHTML = effective === 'dark' ? '<i class="ti ti-sun"></i>' : '<i class="ti ti-moon"></i>';
        btn.title = effective === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap';
      }
      window.dispatchEvent(new CustomEvent('desa-theme-change', { detail: { theme: effective } }));
    };

    try {
      applyTheme(localStorage.getItem('theme'), false);
    } catch (_) {
      applyTheme(null, false);
    }

    if (btn && !btn.dataset.desaThemeBound) {
      btn.dataset.desaThemeBound = '1';
      btn.addEventListener('click', () => {
        const cur = document.documentElement.getAttribute('data-theme');
        applyTheme(cur === 'dark' ? 'light' : 'dark', true);
      });
    }

    if (mq && mq.addEventListener) {
      mq.addEventListener('change', () => {
        try {
          if (!localStorage.getItem('theme')) applyTheme(null, false);
        } catch (_) {}
      });
    }

    window.addEventListener('storage', (e) => {
      if (e.key === 'theme') applyTheme(e.newValue, false);
    });
  }

  // 3. Persistent/Accessible Toast Notifications (popover="manual" + ariaNotify fallback)
  let toastRegion = null;
  let liveRegion = null;
  let pendingToasts = [];
  let toastSeq = 0;

  function ensureToastInfra() {
    if (!toastRegion) {
      toastRegion = document.getElementById('desaToastRegion');
      if (!toastRegion) {
        toastRegion = document.createElement('div');
        toastRegion.id = 'desaToastRegion';
        toastRegion.className = 'desa-toast-region';
        toastRegion.setAttribute('role', 'region');
        toastRegion.setAttribute('aria-label', 'Notifikasi');
        document.body.appendChild(toastRegion);
      }
    }
    if (!liveRegion) {
      liveRegion = document.getElementById('desaAriaLive');
      if (!liveRegion) {
        const srHeading = document.createElement('p');
        srHeading.className = 'inclusively-hidden';
        srHeading.textContent = 'Pengumuman layar';
        document.body.appendChild(srHeading);

        liveRegion = document.createElement('div');
        liveRegion.id = 'desaAriaLive';
        liveRegion.className = 'inclusively-hidden';
        liveRegion.setAttribute('aria-live', 'polite');
        document.body.appendChild(liveRegion);
      }
    }
  }

  function announceSR(text) {
    if (typeof document.ariaNotify === 'function') {
      try {
        document.ariaNotify(text);
        return;
      } catch (_) {}
    }
    ensureToastInfra();
    liveRegion.textContent = '';
    requestAnimationFrame(() => {
      liveRegion.textContent = text;
    });
  }

  function isAnyModalDialogOpen() {
    return !!document.querySelector('dialog[open]');
  }

  function repositionToasts() {
    if (!toastRegion) return;
    const active = Array.from(toastRegion.querySelectorAll('.desa-toast')).filter(
      (el) => el.matches(':popover-open') || el.classList.contains(':popover-open') || el.dataset.open === '1'
    );
    let offset = 20;
    for (let i = active.length - 1; i >= 0; i--) {
      const el = active[i];
      el.style.setProperty('--toast-offset', offset + 'px');
      offset += (el.offsetHeight || 54) + 10;
    }
  }

  function toast(message, type = 'success', options = {}) {
    if (!message) return;
    // Do not surface background toasts while a modal dialog is open; queue until closed
    if (isAnyModalDialogOpen()) {
      pendingToasts.push({ message, type, options });
      return;
    }

    ensureToastInfra();
    const prevFocus = document.activeElement;
    const id = 'desa-toast-' + (++toastSeq);
    const el = document.createElement('div');
    el.id = id;
    el.className = `desa-toast desa-toast--${type}`;
    // Use setAttribute('popover', 'manual') instead of IDL property for polyfill safety
    el.setAttribute('popover', 'manual');

    const iconName = type === 'error' ? 'ti-alert-circle' : type === 'warn' ? 'ti-alert-triangle' : 'ti-circle-check';
    const ic = document.createElement('i');
    ic.className = `ti ${iconName} desa-toast-ic`;
    ic.setAttribute('aria-hidden', 'true');

    const msgSpan = document.createElement('span');
    msgSpan.className = 'desa-toast-msg';
    msgSpan.textContent = String(message);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'desa-toast-close';
    closeBtn.setAttribute('popovertarget', id);
    closeBtn.setAttribute('popovertargetaction', 'hide');
    closeBtn.setAttribute('aria-label', 'Tutup notifikasi');
    closeBtn.innerHTML = '<i class="ti ti-x"></i>';

    el.appendChild(ic);
    el.appendChild(msgSpan);
    el.appendChild(closeBtn);
    toastRegion.appendChild(el);

    let timer = null;
    const duration = typeof options.duration === 'number' ? options.duration : (type === 'error' ? 6000 : 4200);

    const cleanup = (manualClose) => {
      if (timer) clearTimeout(timer);
      const wasFocused = el.contains(document.activeElement);
      el.dataset.open = '0';
      if (typeof el.hidePopover === 'function') {
        try { el.hidePopover(); } catch (_) {}
      }
      setTimeout(() => {
        el.remove();
        repositionToasts();
        if (manualClose || wasFocused) {
          const remaining = toastRegion.querySelector('.desa-toast-close');
          if (remaining) {
            remaining.focus();
          } else if (prevFocus && typeof prevFocus.focus === 'function' && document.contains(prevFocus)) {
            prevFocus.focus();
          }
        }
      }, 220);
    };

    closeBtn.addEventListener('click', () => cleanup(true));
    el.addEventListener('toggle', (ev) => {
      if (ev.newState === 'closed') {
        el.dataset.open = '0';
        setTimeout(() => {
          if (el.isConnected) el.remove();
          repositionToasts();
        }, 220);
      }
    });

    const scheduleDismiss = () => {
      if (duration <= 0) return;
      timer = setTimeout(() => {
        if (el.contains(document.activeElement)) {
          // Pause auto-dismiss while focus is inside the toast
          el.addEventListener('focusout', () => scheduleDismiss(), { once: true });
          return;
        }
        cleanup(false);
      }, duration);
    };

    el.dataset.open = '1';
    if (typeof el.showPopover === 'function') {
      try { el.showPopover(); } catch (_) { el.classList.add(':popover-open'); }
    } else {
      el.classList.add(':popover-open');
    }

    requestAnimationFrame(() => repositionToasts());
    announceSR(String(message));
    scheduleDismiss();
  }

  function flushPendingToasts() {
    if (!pendingToasts.length || isAnyModalDialogOpen()) return;
    const items = pendingToasts.splice(0, pendingToasts.length);
    items.forEach((item) => toast(item.message, item.type, item.options));
  }

  // 4. Native <dialog closedby="any"> setup + Safari fallback
  function initDialog(dialog) {
    if (!dialog || dialog.dataset.desaDialogInit) return;
    dialog.dataset.desaDialogInit = '1';
    if (!dialog.hasAttribute('closedby')) {
      dialog.setAttribute('closedby', 'any');
    }

    dialog.addEventListener('close', () => {
      setTimeout(flushPendingToasts, 50);
    });

    // Mandatory fallback for browsers without closedBy (e.g. Safari)
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      dialog.addEventListener('click', (event) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const inside = (
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width
        );
        if (inside) return;
        dialog.close();
      });
    }
  }

  function openDialog(idOrEl) {
    const dlg = typeof idOrEl === 'string' ? document.getElementById(idOrEl) : idOrEl;
    if (!dlg) return;
    initDialog(dlg);
    if (typeof dlg.showModal === 'function') {
      if (!dlg.open) dlg.showModal();
    } else {
      dlg.setAttribute('open', '');
    }
  }

  function closeDialog(idOrEl) {
    const dlg = typeof idOrEl === 'string' ? document.getElementById(idOrEl) : idOrEl;
    if (!dlg) return;
    if (typeof dlg.close === 'function' && dlg.open) {
      dlg.close();
    } else {
      dlg.removeAttribute('open');
      setTimeout(flushPendingToasts, 50);
    }
  }

  // 5. UTF-8 BOM CSV Exporter (Excel-friendly)
  function exportCSV(filename, headers, rows) {
    const quote = (v) => {
      const s = v === null || v === undefined ? '' : String(v);
      return '"' + s.replace(/"/g, '""').replace(/\r?\n/g, ' ') + '"';
    };
    const lines = [
      headers.map(quote).join(','),
      ...rows.map((r) => r.map(quote).join(','))
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.endsWith('.csv') ? filename : filename + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`Berhasil mengekspor ${rows.length} baris ke ${a.download}`, 'success');
  }

  // 6. Two-Step Repeated Confirmation Dialog (Delete / Update Protection)
  function confirmAction(options = {}) {
    const mode = options.mode === 'update' ? 'update' : 'delete';
    const isDelete = mode === 'delete';
    const title = options.title || (isDelete ? 'Konfirmasi Hapus Data' : 'Konfirmasi Perubahan Data');
    const message = options.message || (isDelete
      ? 'Apakah Anda yakin ingin menghapus data ini?'
      : 'Apakah Anda yakin ingin mengubah dan menyimpan perubahan data ini?');
    const itemLabel = options.itemLabel ? String(options.itemLabel).trim() : '';
    const confirmWord = String(options.confirmWord || 'HAPUS').toUpperCase();

    return new Promise((resolve) => {
      const existing = document.getElementById('desaConfirmDialog');
      if (existing) existing.remove();

      const dlg = document.createElement('dialog');
      dlg.id = 'desaConfirmDialog';
      dlg.className = 'desa-dialog desa-confirm-dialog';
      dlg.setAttribute('closedby', 'any');
      dlg.dataset.mode = mode;

      const inner = document.createElement('div');
      inner.className = 'desa-dialog-inner';
      dlg.appendChild(inner);
      document.body.appendChild(dlg);
      initDialog(dlg);

      let settled = false;
      const finish = (val) => {
        if (settled) return;
        settled = true;
        if (dlg.open && typeof dlg.close === 'function') {
          try { dlg.close(); } catch (_) {}
        }
        dlg.remove();
        setTimeout(flushPendingToasts, 50);
        resolve(val);
      };

      dlg.addEventListener('cancel', (ev) => {
        ev.preventDefault();
        finish(false);
      });
      dlg.addEventListener('close', () => finish(false));

      const escHtml = (s) => {
        const d = document.createElement('div');
        d.textContent = String(s == null ? '' : s);
        return d.innerHTML;
      };

      const renderStep = (step) => {
        const iconCls = isDelete ? 'ti-trash' : 'ti-edit';
        const step1Cls = step === 1 ? 'is-active' : 'is-done';
        const step2Cls = step === 2 ? 'is-active' : '';
        const targetHtml = itemLabel ? `<div class="desa-confirm-target">${escHtml(itemLabel)}</div>` : '';

        if (step === 1) {
          inner.innerHTML = `
            <div class="desa-confirm-steps" aria-label="Tahap konfirmasi">
              <span class="desa-confirm-step ${step1Cls}">1. Konfirmasi Awal</span>
              <i class="ti ti-chevron-right" style="color:var(--text-muted);font-size:0.85rem;"></i>
              <span class="desa-confirm-step ${step2Cls}">2. Verifikasi Akhir</span>
            </div>
            <div class="desa-confirm-head">
              <div class="desa-confirm-icon desa-confirm-icon--${mode}">
                <i class="ti ${iconCls}"></i>
              </div>
              <div style="min-width:0;flex:1;">
                <h3 class="desa-confirm-title">${escHtml(title)}</h3>
                <p class="desa-confirm-msg">${escHtml(message)}</p>
                ${targetHtml}
              </div>
            </div>
            <div class="desa-confirm-actions">
              <button type="button" class="desa-cbtn desa-cbtn-ghost" data-act="cancel">Batal</button>
              <button type="button" class="desa-cbtn ${isDelete ? 'desa-cbtn-danger' : 'desa-cbtn-warn'}" data-act="next">
                Lanjutkan (1/2) <i class="ti ti-chevron-right"></i>
              </button>
            </div>
          `;
          inner.querySelector('[data-act="cancel"]').addEventListener('click', () => finish(false));
          const nextBtn = inner.querySelector('[data-act="next"]');
          nextBtn.addEventListener('click', () => renderStep(2));
          nextBtn.focus();
        } else {
          const warnHtml = isDelete
            ? `<div class="desa-confirm-warn desa-confirm-warn--delete">
                 <i class="ti ti-alert-triangle" style="font-size:1.15rem;flex-shrink:0;margin-top:0.08rem;"></i>
                 <div><strong>Konfirmasi Ulang (Tahap 2/2):</strong> Penghapusan bersifat permanen dan data tidak dapat dikembalikan.</div>
               </div>
               <label class="desa-confirm-verify-label" for="desaConfirmWordInput">Ketik <code>${escHtml(confirmWord)}</code> untuk mengonfirmasi penghapusan:</label>
               <input type="text" id="desaConfirmWordInput" class="desa-confirm-input" autocomplete="off" spellcheck="false" placeholder="Ketik ${escHtml(confirmWord)}">`
            : `<div class="desa-confirm-warn desa-confirm-warn--update">
                 <i class="ti ti-alert-triangle" style="font-size:1.15rem;flex-shrink:0;margin-top:0.08rem;"></i>
                 <div><strong>Konfirmasi Ulang (Tahap 2/2):</strong> Data lama akan ditimpa dengan perubahan baru ini.</div>
               </div>
               <label class="desa-confirm-check">
                 <input type="checkbox" id="desaConfirmCheck">
                 <span>Saya sudah memeriksa kembali dan yakin ingin mengubah data ini.</span>
               </label>`;

          inner.innerHTML = `
            <div class="desa-confirm-steps" aria-label="Tahap konfirmasi">
              <span class="desa-confirm-step ${step1Cls}"><i class="ti ti-check"></i> 1. Konfirmasi Awal</span>
              <i class="ti ti-chevron-right" style="color:var(--text-muted);font-size:0.85rem;"></i>
              <span class="desa-confirm-step ${step2Cls}">2. Verifikasi Akhir</span>
            </div>
            <div class="desa-confirm-head">
              <div class="desa-confirm-icon desa-confirm-icon--${mode}">
                <i class="ti ti-shield-check"></i>
              </div>
              <div style="min-width:0;flex:1;">
                <h3 class="desa-confirm-title">${isDelete ? 'Yakin Hapus Data Permanen?' : 'Yakin Simpan Perubahan?'}</h3>
                <p class="desa-confirm-msg">${escHtml(message)}</p>
                ${targetHtml}
              </div>
            </div>
            ${warnHtml}
            <div class="desa-confirm-actions">
              <button type="button" class="desa-cbtn desa-cbtn-ghost" data-act="back"><i class="ti ti-chevron-left"></i> Kembali</button>
              <button type="button" class="desa-cbtn desa-cbtn-ghost" data-act="cancel">Batal</button>
              <button type="button" class="desa-cbtn ${isDelete ? 'desa-cbtn-danger' : 'desa-cbtn-primary'}" data-act="confirm" disabled>
                <i class="ti ${isDelete ? 'ti-trash' : 'ti-check'}"></i> ${isDelete ? 'Ya, Hapus Permanen (2/2)' : 'Ya, Simpan Perubahan (2/2)'}
              </button>
            </div>
          `;

          const confirmBtn = inner.querySelector('[data-act="confirm"]');
          inner.querySelector('[data-act="back"]').addEventListener('click', () => renderStep(1));
          inner.querySelector('[data-act="cancel"]').addEventListener('click', () => finish(false));
          confirmBtn.addEventListener('click', () => {
            if (!confirmBtn.disabled) finish(true);
          });

          if (isDelete) {
            const inp = inner.querySelector('#desaConfirmWordInput');
            inp.addEventListener('input', () => {
              confirmBtn.disabled = inp.value.trim().toUpperCase() !== confirmWord;
            });
            inp.addEventListener('keydown', (ev) => {
              if (ev.key === 'Enter' && !confirmBtn.disabled) {
                ev.preventDefault();
                finish(true);
              }
            });
            setTimeout(() => inp.focus(), 20);
          } else {
            const chk = inner.querySelector('#desaConfirmCheck');
            chk.addEventListener('change', () => {
              confirmBtn.disabled = !chk.checked;
            });
            setTimeout(() => chk.focus(), 20);
          }
        }
      };

      renderStep(1);
      if (typeof dlg.showModal === 'function') {
        dlg.showModal();
      } else {
        dlg.setAttribute('open', '');
      }
    });
  }

  function confirmDelete(message, itemLabel) {
    return confirmAction({
      mode: 'delete',
      title: 'Konfirmasi Hapus Data',
      message: message || 'Apakah Anda yakin ingin menghapus data ini?',
      itemLabel: itemLabel || ''
    });
  }

  function confirmUpdate(message, itemLabel) {
    return confirmAction({
      mode: 'update',
      title: 'Konfirmasi Perubahan Data',
      message: message || 'Apakah Anda yakin ingin menyimpan perubahan data ini?',
      itemLabel: itemLabel || ''
    });
  }

  // 7. Staff Session Auto-Lock (Idle Timeout Protection)
  const IDLE_KEY = 'desa_idle_timeout_min';
  let idleActive = false;
  let idleLastActivity = Date.now();
  let idleTickTimer = null;
  let idleWarnDlg = null;

  function getIdleTimeout() {
    try {
      const raw = localStorage.getItem(IDLE_KEY);
      if (raw === null) return 30; // default 30 menit
      const n = parseInt(raw, 10);
      if (Number.isNaN(n) || n < 0) return 30;
      return n;
    } catch (_) {
      return 30;
    }
  }

  function setIdleTimeout(minutes) {
    const val = Math.max(0, Math.min(240, parseInt(minutes, 10) || 0));
    try { localStorage.setItem(IDLE_KEY, String(val)); } catch (_) {}
    idleLastActivity = Date.now();
    closeIdleWarning();
    return val;
  }

  async function lockSessionNow(reason = 'manual') {
    closeIdleWarning();
    try {
      sessionStorage.removeItem('desa_staff_badge');
      sessionStorage.removeItem('desa_staff_role');
    } catch (_) {}
    try { await fetch('/api/logout', { method: 'POST' }); } catch (_) {}
    window.location.href = reason === 'timeout' ? '/admin/login?timeout=1' : '/admin/login';
  }

  function closeIdleWarning() {
    if (idleWarnDlg) {
      if (idleWarnDlg.open && typeof idleWarnDlg.close === 'function') {
        try { idleWarnDlg.close(); } catch (_) {}
      }
      idleWarnDlg.remove();
      idleWarnDlg = null;
    }
  }

  function showIdleWarning(remainingSec) {
    if (!idleWarnDlg) {
      const dlg = document.createElement('dialog');
      dlg.id = 'desaIdleWarnDialog';
      dlg.className = 'desa-dialog desa-confirm-dialog';
      dlg.innerHTML = `
        <div class="desa-dialog-inner">
          <div class="desa-confirm-head">
            <div class="desa-confirm-icon desa-confirm-icon--update"><i class="ti ti-clock"></i></div>
            <div style="flex:1;min-width:0;">
              <h3 class="desa-confirm-title">Sesi Staf Akan Dikunci Otomatis</h3>
              <p class="desa-confirm-msg">Tidak ada aktivitas terdeteksi. Demi keamanan data desa, sesi Anda akan diakhiri otomatis dalam <strong id="desaIdleCountdown">${remainingSec}</strong> detik.</p>
            </div>
          </div>
          <div class="desa-confirm-actions">
            <button type="button" class="desa-cbtn desa-cbtn-danger" id="desaIdleLogoutBtn"><i class="ti ti-logout"></i> Keluar Sekarang</button>
            <button type="button" class="desa-cbtn desa-cbtn-primary" id="desaIdleStayBtn"><i class="ti ti-check"></i> Tetap Masuk</button>
          </div>
        </div>
      `;
      document.body.appendChild(dlg);
      dlg.querySelector('#desaIdleStayBtn').addEventListener('click', () => {
        idleLastActivity = Date.now();
        closeIdleWarning();
      });
      dlg.querySelector('#desaIdleLogoutBtn').addEventListener('click', () => lockSessionNow('manual'));
      dlg.addEventListener('cancel', (ev) => {
        ev.preventDefault();
        idleLastActivity = Date.now();
        closeIdleWarning();
      });
      if (typeof dlg.showModal === 'function') dlg.showModal();
      else dlg.setAttribute('open', '');
      idleWarnDlg = dlg;
    } else {
      const cd = idleWarnDlg.querySelector('#desaIdleCountdown');
      if (cd) cd.textContent = String(remainingSec);
    }
  }

  function startStaffIdleGuard() {
    if (idleActive || !document.querySelector('.admin-bar')) return;
    idleActive = true;
    idleLastActivity = Date.now();

    let lastBump = 0;
    const bumpActivity = () => {
      if (idleWarnDlg) return; // Saat dialog countdown tampil, wajib klik Tetap Masuk
      const now = Date.now();
      if (now - lastBump > 3000) {
        lastBump = now;
        idleLastActivity = now;
      }
    };
    ['pointerdown', 'keydown', 'scroll', 'mousemove'].forEach((ev) => {
      window.addEventListener(ev, bumpActivity, { passive: true });
    });

    idleTickTimer = setInterval(() => {
      const mins = getIdleTimeout();
      if (!mins || mins <= 0) {
        closeIdleWarning();
        return;
      }
      const totalMs = mins * 60 * 1000;
      const elapsed = Date.now() - idleLastActivity;
      const remainingMs = totalMs - elapsed;
      if (remainingMs <= 0) {
        clearInterval(idleTickTimer);
        lockSessionNow('timeout');
      } else if (remainingMs <= 60000) {
        showIdleWarning(Math.ceil(remainingMs / 1000));
      } else if (idleWarnDlg) {
        closeIdleWarning();
      }
    }, 1000);
  }

  window.DesaUI = {
    toast,
    initDialog,
    openDialog,
    closeDialog,
    exportCSV,
    confirmAction,
    confirmDelete,
    confirmUpdate,
    getIdleTimeout,
    setIdleTimeout,
    lockSessionNow
  };

  function initAdminUserChip() {
    const badge = document.getElementById('userBadge');
    if (!badge) return;
    fetch('/api/auth/status')
      .then((r) => r.json())
      .then((auth) => {
        if (auth && auth.loggedIn && auth.user && (auth.user.role === 'admin' || auth.user.role === 'operator')) {
          const label = `${auth.user.nama} (${auth.user.role})`;
          badge.textContent = label;
          try {
            sessionStorage.setItem('desa_staff_badge', label);
            sessionStorage.setItem('desa_staff_role', auth.user.role);
          } catch (_) {}
          startStaffIdleGuard();
        } else {
          try {
            sessionStorage.removeItem('desa_staff_badge');
            sessionStorage.removeItem('desa_staff_role');
          } catch (_) {}
        }
      })
      .catch(() => {});
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      initThemeSync();
      initAdminUserChip();
      document.querySelectorAll('dialog').forEach(initDialog);
    });
  } else {
    initThemeSync();
    initAdminUserChip();
    document.querySelectorAll('dialog').forEach(initDialog);
  }
})();
