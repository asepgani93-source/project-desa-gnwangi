/* ============================================================
   DESA GUNUNGWANGI — Inline SVG Icon Engine (Zero Webfont/Tofu)
   Auto-converts all <i class="ti ti-*"> into crisp inline SVGs
   ============================================================ */
(function () {

  // Inject base CSS once so webfont ::before glyphs never show tofu boxes
  if (!document.getElementById('ti-svg-engine-style')) {
    const st = document.createElement('style');
    st.id = 'ti-svg-engine-style';
    st.textContent = [
      '.ti.ti-svg-ready::before { content: none !important; display: none !important; }',
      '.ti.ti-svg-ready { display: inline-flex; align-items: center; justify-content: center; line-height: 1; vertical-align: -0.125em; font-style: normal; }',
      '.ti.ti-svg-ready > svg.ti-svg-el { width: 1em; height: 1em; display: block; flex-shrink: 0; }'
    ].join('\n');
    (document.head || document.documentElement).appendChild(st);
  }

  function extractIconName(el) {
    if (!el || !el.classList) return null;
    for (let i = 0; i < el.classList.length; i++) {
      const cls = el.classList[i];
      if (cls.startsWith('ti-') && cls !== 'ti-svg-ready' && cls !== 'ti-svg-el' && cls !== 'ti-spin') {
        return cls.slice(3);
      }
    }
    return null;
  }

  function renderIcon(el) {
    if (!el || el.nodeType !== 1) return;
    const name = extractIconName(el);
    if (!name) return;
    if (el.getAttribute('data-ti-svg') === name && el.querySelector('svg.ti-svg-el')) return;
    if (!/^[a-z0-9-]+$/.test(name)) return;

    el.setAttribute('data-ti-svg', name);
    el.classList.add('ti-svg-ready');
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<svg class="ti-svg-el" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em" focusable="false"><use href="/images/icons.svg#' + name + '"></use></svg>';
  }

  function scan(root) {
    if (!root) return;
    if (root.nodeType === 1 && root.classList && root.classList.contains('ti')) {
      renderIcon(root);
    }
    if (root.querySelectorAll) {
      const nodes = root.querySelectorAll('i.ti, span.ti');
      for (let i = 0; i < nodes.length; i++) renderIcon(nodes[i]);
    }
  }

  function startObserver() {
    scan(document.body || document.documentElement);
    const observer = new MutationObserver(function (mutations) {
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        if (m.type === 'attributes' && m.attributeName === 'class') {
          if (m.target && m.target.classList && m.target.classList.contains('ti')) {
            renderIcon(m.target);
          }
        } else if (m.type === 'childList') {
          for (let j = 0; j < m.addedNodes.length; j++) {
            const n = m.addedNodes[j];
            if (n.nodeType === 1) scan(n);
          }
        }
      }
    });
    observer.observe(document.body || document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class']
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startObserver);
  } else {
    startObserver();
  }
})();
