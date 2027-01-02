chrome.storage.local.get({ enabled: true, muted: [], redLines: null, theme: 'dark' }, (d) => {
  if (!d.enabled || d.muted.includes(location.hostname)) return;
  if (document.getElementById('lexdetectors-ext-root')) return;

  const redLineApi = globalThis.LexDetectorsRedLines;
  let activeRedLines = redLineApi ? redLineApi.loadRedLineRules(d.redLines) : [];
  let themeMode = d.theme === 'light' ? 'light' : 'dark';
  let redactedMode = false;
  let lastAnalysis = null;
  let isOpen = false;
  let isExpanded = false;
  let activeTab = 'results'; // 'results' | 'messages' | 'rules'
  const expandedCards = new Set();

  const host = document.createElement('div');
  host.id = 'lexdetectors-ext-root';
  document.body.appendChild(host);
  const shadow = host.attachShadow({ mode: 'open' });

  shadow.innerHTML = `
    <style>
      :host {
        all: initial;
      }
      * {
        box-sizing: border-box;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      }

      .wrap {
        --bg: #0e1117;
        --surface: #151b24;
        --surface-2: #11161f;
        --hover: #1c2534;
        --border: #243042;
        --border-strong: #3a4a63;
        --text: #d6dce5;
        --text-strong: #f1f5f9;
        --muted: #8b95a5;
        --dim: #64748b;
        --accent: #2b6cb0;
        --accent-soft: #7aa2c9;
        --terracotta: #d97757;
        --red: #e06c75;
        --red-bg: rgba(224, 108, 117, 0.13);
        --amber: #d6a84f;
        --amber-bg: rgba(214, 168, 79, 0.13);
        --green: #5fb38b;
        --green-bg: rgba(95, 179, 139, 0.13);
        --shadow: 0 22px 54px rgba(0, 0, 0, 0.62);
      }

      .wrap.light {
        --bg: #f4f6f9;
        --surface: #ffffff;
        --surface-2: #eaeff5;
        --hover: #e2e8f0;
        --border: #d5dde7;
        --border-strong: #b4c0d0;
        --text: #1f2937;
        --text-strong: #0b1220;
        --muted: #4b5563;
        --dim: #64748b;
        --accent: #1d4ed8;
        --accent-soft: #1d4ed8;
        --terracotta: #c25938;
        --red: #b91c1c;
        --red-bg: rgba(185, 28, 28, 0.1);
        --amber: #a16207;
        --amber-bg: rgba(161, 98, 7, 0.1);
        --green: #0f766e;
        --green-bg: rgba(15, 118, 110, 0.1);
        --shadow: 0 20px 44px rgba(15, 23, 42, 0.2);
      }

      /* Sağ Altta Sabit LexDetectors Logo Butonu */
      .fab {
        position: fixed;
        right: 18px;
        bottom: 18px;
        z-index: 2147483647;
        width: 48px;
        height: 48px;
        border-radius: 12px;
        border: 1px solid var(--border-strong);
        background: var(--surface);
        padding: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        box-shadow: 0 10px 26px rgba(0, 0, 0, 0.36);
        transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1),
                    box-shadow 220ms ease,
                    border-color 180ms ease;
      }
      .fab:hover {
        transform: translateY(-2px) scale(1.06);
        box-shadow: 0 14px 30px rgba(0, 0, 0, 0.48);
      }
      .fab:active {
        transform: scale(0.95);
      }
      .fab svg {
        width: 30px;
        height: 30px;
        display: block;
      }
      .fab-badge {
        position: absolute;
        top: -5px;
        right: -5px;
        min-width: 19px;
        height: 19px;
        padding: 0 5px;
        border-radius: 999px;
        background: var(--red);
        color: #fff;
        font-size: 10px;
        font-weight: 700;
        display: none;
        align-items: center;
        justify-content: center;
        border: 2px solid var(--bg);
      }
      .fab-badge.show {
        display: flex;
      }

      /* Smooth Açılan & Büyüyebilen Panel */
      .panel {
        position: fixed;
        right: 18px;
        bottom: 76px;
        z-index: 2147483647;
        width: min(92vw, 370px);
        max-height: min(76vh, 490px);
        background: var(--bg);
        color: var(--text);
        border: 1px solid var(--border);
        border-radius: 14px;
        box-shadow: var(--shadow);
        display: flex;
        flex-direction: column;
        overflow: hidden;

        transform-origin: bottom right;
        opacity: 0;
        transform: translateY(14px) scale(0.84);
        pointer-events: none;
        transition:
          opacity 240ms cubic-bezier(0.22, 1, 0.36, 1),
          transform 300ms cubic-bezier(0.22, 1, 0.36, 1),
          width 300ms cubic-bezier(0.22, 1, 0.36, 1),
          max-height 300ms cubic-bezier(0.22, 1, 0.36, 1);
      }
      .panel.open {
        opacity: 1;
        transform: translateY(0) scale(1);
        pointer-events: auto;
      }
      .panel.expanded {
        width: min(94vw, 600px);
        max-height: min(86vh, 690px);
      }

      /* Üst Çubuk */
      .head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 11px 14px;
        background: var(--surface-2);
        border-bottom: 1px solid var(--border);
        flex-shrink: 0;
      }
      .head-brand {
        display: flex;
        align-items: center;
        gap: 9px;
        min-width: 0;
      }
      .head-brand svg {
        width: 22px;
        height: 22px;
        flex-shrink: 0;
      }
      .head-title {
        font-size: 13.5px;
        font-weight: 650;
        color: var(--text-strong);
        line-height: 1.1;
      }
      .head-sub {
        font-size: 10.5px;
        color: var(--muted);
        margin-top: 2px;
      }
      .head-actions {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-shrink: 0;
      }
      .icon-btn {
        background: transparent;
        color: var(--muted);
        border: 1px solid var(--border);
        border-radius: 7px;
        padding: 4px 8px;
        font-size: 11px;
        font-weight: 500;
        cursor: pointer;
        transition: background 140ms ease, color 140ms ease, border-color 140ms ease;
      }
      .icon-btn:hover {
        background: var(--hover);
        color: var(--text-strong);
        border-color: var(--border-strong);
      }
      .icon-btn.active {
        background: var(--hover);
        color: var(--text-strong);
        border-color: var(--border-strong);
      }

      /* Tarama Aksiyon Şeridi */
      .toolbar {
        display: flex;
        gap: 8px;
        padding: 10px 14px;
        border-bottom: 1px solid var(--border);
        background: var(--bg);
        flex-shrink: 0;
      }
      .btn-primary {
        flex: 1;
        background: var(--accent);
        color: #f8fafc;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 8px;
        padding: 8px 10px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        transition: opacity 140ms ease;
      }
      .btn-primary:hover { opacity: 0.92; }
      .btn-secondary {
        background: var(--surface);
        color: var(--text-strong);
        border: 1px solid var(--border);
        border-radius: 8px;
        padding: 8px 11px;
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
        transition: background 140ms ease, border-color 140ms ease;
      }
      .btn-secondary:hover {
        background: var(--hover);
        border-color: var(--border-strong);
      }

      /* Sekme Şeridi */
      .tabs {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 14px;
        border-bottom: 1px solid var(--border);
        background: var(--bg);
        flex-shrink: 0;
      }
      .tab-group {
        display: flex;
        gap: 14px;
      }
      .tab {
        background: transparent;
        border: none;
        border-bottom: 2px solid transparent;
        color: var(--muted);
        font-size: 11.5px;
        font-weight: 500;
        padding: 8px 0;
        cursor: pointer;
        transition: color 140ms ease, border-color 140ms ease;
      }
      .tab.active {
        color: var(--text-strong);
        border-bottom-color: var(--terracotta);
      }

      /* İçerik Alanı */
      .body {
        flex: 1;
        overflow-y: auto;
        padding: 12px 14px 16px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }

      .empty {
        padding: 12px 4px;
        font-size: 12.5px;
        line-height: 1.55;
        color: var(--muted);
      }
      .empty strong {
        display: block;
        color: var(--text-strong);
        font-size: 13.5px;
        margin-bottom: 6px;
      }
      .kbd {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 10.5px;
        padding: 1px 5px;
        border-radius: 4px;
        border: 1px solid var(--border);
        background: var(--surface);
        color: var(--text-strong);
      }

      /* Özet & Uyarılar */
      .summary {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 10px 12px;
        border-radius: 10px;
        background: var(--surface);
        border: 1px solid var(--border);
      }
      .score-pill {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 12px;
        font-weight: 700;
        padding: 4px 9px;
        border-radius: 999px;
      }
      .score-high { background: var(--red-bg); color: var(--red); }
      .score-medium { background: var(--amber-bg); color: var(--amber); }
      .score-safe { background: var(--green-bg); color: var(--green); }

      .meta-strip {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        font-size: 11px;
        color: var(--muted);
      }
      .meta-chip {
        background: var(--surface);
        border: 1px solid var(--border);
        padding: 3px 8px;
        border-radius: 6px;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      }
      .signal-chip {
        background: var(--amber-bg);
        color: var(--amber);
        padding: 3px 8px;
        border-radius: 6px;
        font-size: 11px;
        font-weight: 600;
      }
      .alert-box {
        background: var(--red-bg);
        color: var(--text-strong);
        border-left: 3px solid var(--red);
        border-radius: 8px;
        padding: 8px 10px;
        font-size: 11.5px;
        line-height: 1.45;
      }

      /* Risk Kartı */
      .card {
        background: var(--surface);
        border: 1px solid var(--border);
        border-left: 3px solid var(--amber);
        border-radius: 10px;
        padding: 11px 12px;
        display: flex;
        flex-direction: column;
        gap: 7px;
      }
      .card.high { border-left-color: var(--red); }
      .card.redline { border-color: var(--red); border-left-width: 3.5px; }

      .card-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        flex-wrap: wrap;
      }
      .badges {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .cat-badge {
        font-size: 11px;
        font-weight: 600;
        padding: 2px 7px;
        border-radius: 5px;
        background: var(--amber-bg);
        color: var(--amber);
      }
      .card.high .cat-badge {
        background: var(--red-bg);
        color: var(--red);
      }
      .rl-badge {
        font-size: 10px;
        font-weight: 700;
        padding: 2px 7px;
        border-radius: 5px;
        background: var(--red);
        color: #fff;
      }
      .card-links {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .link-btn {
        background: transparent;
        border: none;
        color: var(--accent-soft);
        font-size: 11px;
        font-weight: 500;
        cursor: pointer;
        padding: 2px 0;
      }
      .link-btn:hover { text-decoration: underline; }

      .plain {
        font-size: 12.5px;
        line-height: 1.5;
        color: var(--text-strong);
      }

      /* Açılır Detay & 3 Kademeli Pazarlık */
      .details {
        display: none;
        flex-direction: column;
        gap: 8px;
        padding-top: 8px;
        border-top: 1px solid var(--border);
      }
      .details.open { display: flex; }
      .quote {
        font-size: 11.5px;
        line-height: 1.45;
        color: var(--muted);
        padding-left: 9px;
        border-left: 2px solid var(--border-strong);
      }
      .detail-block {
        font-size: 11.5px;
        line-height: 1.45;
        color: var(--text);
        background: var(--surface-2);
        border-radius: 7px;
        padding: 8px 9px;
      }
      .detail-label {
        display: block;
        font-size: 10px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: var(--accent-soft);
        margin-bottom: 3px;
      }
      .tier {
        background: var(--surface-2);
        border: 1px solid var(--border);
        border-radius: 7px;
        padding: 8px 9px;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .tier-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        flex-wrap: wrap;
      }
      .tier-tag {
        font-size: 10px;
        font-weight: 700;
        padding: 2px 6px;
        border-radius: 4px;
      }
      .t-green { background: var(--green-bg); color: var(--green); }
      .t-amber { background: var(--amber-bg); color: var(--amber); }
      .t-red { background: var(--red-bg); color: var(--red); }
      .tier-diff {
        font-size: 10px;
        color: var(--muted);
      }
      .tier-text {
        font-size: 11.5px;
        line-height: 1.45;
        color: var(--text);
      }
      .mini-copy {
        background: transparent;
        border: 1px solid var(--border);
        color: var(--muted);
        border-radius: 5px;
        font-size: 10px;
        padding: 2px 6px;
        cursor: pointer;
      }
      .mini-copy:hover {
        color: var(--text-strong);
        border-color: var(--border-strong);
      }

      /* Mesaj Paketi & Kırmızı Çizgiler */
      .preset-row {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
      }
      .preset-btn {
        background: var(--surface);
        color: var(--text-strong);
        border: 1px solid var(--border);
        border-radius: 999px;
        padding: 4px 10px;
        font-size: 11px;
        font-weight: 500;
        cursor: pointer;
      }
      .preset-btn:hover {
        background: var(--hover);
        border-color: var(--border-strong);
      }
      .rule-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 8px 10px;
        border-radius: 8px;
        background: var(--surface);
        border: 1px solid var(--border);
        font-size: 12px;
      }
      .rule-item label {
        display: flex;
        align-items: center;
        gap: 8px;
        cursor: pointer;
        flex: 1;
        color: var(--text-strong);
      }
      .rule-form {
        display: flex;
        gap: 6px;
        margin-top: 2px;
      }
      .rule-input {
        flex: 1;
        background: var(--surface);
        color: var(--text-strong);
        border: 1px solid var(--border);
        border-radius: 7px;
        padding: 7px 9px;
        font-size: 12px;
        outline: none;
      }
      .msg-box {
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 9px;
        padding: 10px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .msg-pre {
        white-space: pre-wrap;
        font-size: 11.5px;
        line-height: 1.45;
        color: var(--text);
        margin: 0;
      }

      /* Alt Bilgi */
      .foot {
        padding: 8px 14px;
        border-top: 1px solid var(--border);
        background: var(--surface-2);
        font-size: 10.5px;
        color: var(--dim);
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-shrink: 0;
      }
    </style>

    <div class="wrap" id="wrap">
      <!-- Sağ Alt Sabit LexDetectors Logo Butonu -->
      <button class="fab" id="fab" type="button" title="LexDetectors Ön Kontrol (Alt+L)" aria-label="LexDetectors panelini aç">
        <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
          <rect x="4" y="4" width="40" height="40" rx="6" fill="var(--text-strong)" />
          <path d="M13 15.5V32.5H21.5" stroke="var(--bg)" stroke-width="3.8" stroke-linecap="square" stroke-linejoin="miter" />
          <path d="M25.5 15.5H29.2C33.4 15.5 36 18.6 36 24C36 29.4 33.4 32.5 29.2 32.5H25.5V15.5Z" stroke="var(--bg)" stroke-width="3.3" stroke-linejoin="miter" />
          <circle cx="30" cy="24" r="2.2" fill="#D97757" />
        </svg>
        <span class="fab-badge" id="fabBadge">0</span>
      </button>

      <!-- Smooth Açılan & Büyüyebilen Panel -->
      <div class="panel" id="panel" role="dialog" aria-label="LexDetectors Ön Kontrol">
        <div class="head">
          <div class="head-brand">
            <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
              <rect x="4" y="4" width="40" height="40" rx="6" fill="var(--text-strong)" />
              <path d="M13 15.5V32.5H21.5" stroke="var(--bg)" stroke-width="3.8" stroke-linecap="square" />
              <path d="M25.5 15.5H29.2C33.4 15.5 36 18.6 36 24C36 29.4 33.4 32.5 29.2 32.5H25.5V15.5Z" stroke="var(--bg)" stroke-width="3.3" />
              <circle cx="30" cy="24" r="2.2" fill="#D97757" />
            </svg>
            <div>
              <div class="head-title">LexDetectors</div>
              <div class="head-sub">Sözleşme & izin ön kontrolü</div>
            </div>
          </div>
          <div class="head-actions">
            <button class="icon-btn" id="themeBtn" type="button" title="Açık / koyu tema değiştir">☀</button>
            <button class="icon-btn" id="expandBtn" type="button" title="Paneli büyüt ve 3 kademeli detayları aç">Büyüt</button>
            <button class="icon-btn" id="closeBtn" type="button" aria-label="Kapat">✕</button>
          </div>
        </div>

        <div class="toolbar">
          <button class="btn-primary" id="scanSelBtn" type="button">Seçili Metni Tara</button>
          <button class="btn-secondary" id="scanPageBtn" type="button" title="Sayfadaki görünür metni tara">Sayfayı Tara</button>
        </div>

        <div class="tabs">
          <div class="tab-group">
            <button class="tab active" id="tabResults" type="button">Sonuçlar</button>
            <button class="tab" id="tabMessages" type="button">İtiraz Mesajı</button>
            <button class="tab" id="tabRules" type="button">Kırmızı Çizgiler</button>
          </div>
        </div>

        <div class="body" id="body"></div>

        <div class="foot">
          <span>Hukuki danışmanlık değildir; ön kontroldür.</span>
          <span>Alt+L · Çevrimdışı</span>
        </div>
      </div>
    </div>
  `;

  const wrap = shadow.getElementById('wrap');
  const fab = shadow.getElementById('fab');
  const fabBadge = shadow.getElementById('fabBadge');
  const panel = shadow.getElementById('panel');
  const themeBtn = shadow.getElementById('themeBtn');
  const expandBtn = shadow.getElementById('expandBtn');
  const closeBtn = shadow.getElementById('closeBtn');
  const scanSelBtn = shadow.getElementById('scanSelBtn');
  const scanPageBtn = shadow.getElementById('scanPageBtn');
  const tabResults = shadow.getElementById('tabResults');
  const tabMessages = shadow.getElementById('tabMessages');
  const tabRules = shadow.getElementById('tabRules');
  const bodyEl = shadow.getElementById('body');

  function applyTheme() {
    wrap.classList.toggle('light', themeMode === 'light');
    themeBtn.textContent = themeMode === 'light' ? '☾' : '☀';
  }
  applyTheme();

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function persistRedLines() {
    chrome.storage.local.set({ redLines: activeRedLines });
  }

  function openPanel(autoScanSelection = true) {
    isOpen = true;
    panel.classList.add('open');
    if (autoScanSelection) {
      const sel = window.getSelection()?.toString().trim() || '';
      if (sel.length >= 12) {
        runScan(sel, 'selection');
        return;
      }
    }
    renderBody();
  }

  function closePanel() {
    isOpen = false;
    panel.classList.remove('open');
  }

  function renderBody() {
    tabResults.classList.toggle('active', activeTab === 'results');
    tabMessages.classList.toggle('active', activeTab === 'messages');
    tabRules.classList.toggle('active', activeTab === 'rules');

    if (activeTab === 'rules') {
      renderRulesTab();
      return;
    }
    if (activeTab === 'messages') {
      renderMessagesTab();
      return;
    }

    if (!lastAnalysis) {
      bodyEl.innerHTML = `
        <div class="empty">
          <strong>Metni seçin veya tüm sayfayı tarayın</strong>
          1) Sayfadaki metni seçip sağ tıklayarak <b>LexDetectors ile Tara</b> diyebilir,<br/>
          2) Doğrudan <b>Sayfayı Tara</b> ile tüm sözleşme sayfasını kontrol edebilirsiniz.<br/><br/>
          Kısayol: <span class="kbd">Alt+L</span> aç/kapat · <span class="kbd">Büyüt</span> ile 3 kademeli pazarlık önerilerini açın.
        </div>
      `;
      return;
    }

    const { score, level, label, findings, contradictions, hiddenSignals, meta } = lastAnalysis;
    const scoreCls =
      level === 'high' ? 'score-high' : level === 'medium' ? 'score-medium' : 'score-safe';

    const metaChips = [];
    if (meta.amountText) metaChips.push(`<span class="meta-chip">Tutar: ${escapeHtml(meta.amountText)}</span>`);
    if (meta.termText) metaChips.push(`<span class="meta-chip">Süre: ${escapeHtml(meta.termText)}</span>`);
    if (meta.noticeText) metaChips.push(`<span class="meta-chip">İhbar: ${escapeHtml(meta.noticeText)}</span>`);

    let html = `
      <div class="summary">
        <span class="score-pill ${scoreCls}">${score}/100 · ${escapeHtml(label)}</span>
        <span style="font-size:11.5px;color:var(--muted);">${
          findings.length ? `${findings.length} dikkat gerektiren madde` : 'Riskli madde yok'
        }</span>
      </div>
    `;

    if (metaChips.length) {
      html += `<div class="meta-strip">${metaChips.join('')}</div>`;
    }

    if (contradictions && contradictions.length) {
      html += contradictions
        .map((c) => `<div class="alert-box"><strong>Çelişki Uyarısı:</strong> ${escapeHtml(c)}</div>`)
        .join('');
    }

    if (hiddenSignals && hiddenSignals.length) {
      html += `<div class="meta-strip">${hiddenSignals
        .map((s) => `<span class="signal-chip">${escapeHtml(s)}</span>`)
        .join('')}</div>`;
    }

    if (!findings.length) {
      html += `
        <div class="empty">
          <strong>Riskli madde görünmedi · Şeffaf metin</strong>
          Taranan metinde tek taraflı zam, ağır cayma bedeli, otomatik yenileme veya izinsiz veri paylaşımı sinyaline rastlanmadı.
        </div>
      `;
      bodyEl.innerHTML = html;
      return;
    }

    html += findings
      .map((f) => {
        const showDetail = isExpanded || expandedCards.has(f.id);
        const tiersHtml = (f.tiers || [])
          .map(
            (t) => `
            <div class="tier">
              <div class="tier-head">
                <div style="display:flex;align-items:center;gap:6px;">
                  <span class="tier-tag t-${t.tone}">${escapeHtml(t.label)}</span>
                  <span class="tier-diff">${escapeHtml(t.diff)}</span>
                </div>
                <button class="mini-copy" type="button" data-copy-text="${escapeHtml(t.text)}">Kopyala</button>
              </div>
              <div class="tier-text">${escapeHtml(t.text)}</div>
            </div>
          `
          )
          .join('');

        return `
          <div class="card ${f.severity === 'high' ? 'high' : ''} ${f.isRedLine ? 'redline' : ''}">
            <div class="card-top">
              <div class="badges">
                ${f.isRedLine ? `<span class="rl-badge">Kırmızı Çizgi</span>` : ''}
                <span class="cat-badge">${escapeHtml(f.categoryLabel)}</span>
              </div>
              <div class="card-links">
                <button class="link-btn" type="button" data-find-text="${escapeHtml(f.matchedTerm)}">Sayfada Bul</button>
                <button class="link-btn" type="button" data-toggle-card="${escapeHtml(f.id)}">
                  ${showDetail ? 'Gizle' : 'Detaylandır'}
                </button>
              </div>
            </div>
            <div class="plain">${escapeHtml(f.plainTurkish)}</div>
            <div class="details ${showDetail ? 'open' : ''}">
              <div class="quote">“${escapeHtml(f.originalSentence)}”</div>
              <div class="detail-block">
                <span class="detail-label">Tetikleyen İfade & Etki</span>
                <strong>${escapeHtml(f.matchedTerm)}</strong> — ${escapeHtml(f.impact)}
              </div>
              ${tiersHtml}
            </div>
          </div>
        `;
      })
      .join('');

    bodyEl.innerHTML = html;

    bodyEl.querySelectorAll('[data-toggle-card]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-toggle-card');
        if (expandedCards.has(id)) expandedCards.delete(id);
        else expandedCards.add(id);
        if (isExpanded && !expandedCards.has(id)) {
          isExpanded = false;
          panel.classList.remove('expanded');
          expandBtn.classList.remove('active');
          expandBtn.textContent = 'Büyüt';
        }
        renderBody();
      });
    });

    bodyEl.querySelectorAll('[data-find-text]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const term = btn.getAttribute('data-find-text');
        if (!term) return;
        try {
          window.find(term, false, false, true, false, false, false);
        } catch {
          // Sessiz geç
        }
      });
    });

    bodyEl.querySelectorAll('[data-copy-text]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const txt = btn.getAttribute('data-copy-text') || '';
        try {
          await navigator.clipboard.writeText(txt);
          btn.textContent = 'Kopyalandı ✓';
          setTimeout(() => (btn.textContent = 'Kopyala'), 1400);
        } catch {
          // Sessiz geç
        }
      });
    });
  }

  function renderMessagesTab() {
    if (!lastAnalysis || !lastAnalysis.findings.length) {
      bodyEl.innerHTML = `
        <div class="empty">
          <strong>Önce bir metin tarayın</strong>
          Riskli madde tespit edildiğinde burada karşı tarafa gönderebileceğiniz 3 üsluplu (Nazik Soru, Resmi Revize, İhtar Özeti) mesaj taslakları otomatik hazırlanır.
        </div>
      `;
      return;
    }

    const pack = redLineApi.buildMessagePack(lastAnalysis, redactedMode);
    let html = `
      <div class="rule-item">
        <label>
          <input type="checkbox" id="redactToggle" ${redactedMode ? 'checked' : ''} />
          <span>Sansürlü paylaşım (TCKN, IBAN, telefon gizle)</span>
        </label>
      </div>
    `;

    html += pack
      .map(
        (m) => `
        <div class="msg-box">
          <div class="tier-head">
            <strong style="font-size:12px;color:var(--text-strong);">${escapeHtml(m.label)}</strong>
            <button class="mini-copy" type="button" data-copy-msg="${escapeHtml(m.id)}">Kopyala</button>
          </div>
          <pre class="msg-pre">${escapeHtml(m.text)}</pre>
        </div>
      `
      )
      .join('');

    bodyEl.innerHTML = html;

    shadow.getElementById('redactToggle')?.addEventListener('change', (e) => {
      redactedMode = Boolean(e.target.checked);
      renderMessagesTab();
    });

    bodyEl.querySelectorAll('[data-copy-msg]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-copy-msg');
        const found = pack.find((p) => p.id === id);
        if (!found) return;
        try {
          await navigator.clipboard.writeText(found.text);
          btn.textContent = 'Kopyalandı ✓';
          setTimeout(() => (btn.textContent = 'Kopyala'), 1400);
        } catch {
          // Sessiz geç
        }
      });
    });
  }

  function renderRulesTab() {
    const presets = redLineApi?.FAMILY_REDLINE_PRESETS || [];
    const presetsHtml = presets
      .map(
        (p) =>
          `<button class="preset-btn" type="button" data-preset="${escapeHtml(p.id)}">${escapeHtml(
            p.name
          )}</button>`
      )
      .join('');

    const itemsHtml = activeRedLines
      .map(
        (r) => `
        <div class="rule-item">
          <label>
            <input type="checkbox" data-rule-toggle="${escapeHtml(r.id)}" ${r.enabled ? 'checked' : ''} />
            <span>${escapeHtml(r.label)}</span>
          </label>
          ${
            r.type === 'custom'
              ? `<button class="mini-copy" type="button" data-rule-del="${escapeHtml(r.id)}">Sil</button>`
              : ''
          }
        </div>
      `
      )
      .join('');

    bodyEl.innerHTML = `
      <div style="font-size:11.5px;color:var(--muted);">Hazır profil seç (tek tık):</div>
      <div class="preset-row">${presetsHtml}</div>
      ${itemsHtml}
      <form class="rule-form" id="addRuleForm">
        <input class="rule-input" id="newRuleKw" type="text" placeholder="Özel yasak ifade (ör. noter, tahkim)..." />
        <button class="btn-secondary" type="submit">Ekle</button>
      </form>
    `;

    bodyEl.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.getAttribute('data-preset');
        activeRedLines = redLineApi.applyFamilyRedLinePreset(pid, activeRedLines);
        persistRedLines();
        renderRulesTab();
      });
    });

    bodyEl.querySelectorAll('[data-rule-toggle]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const id = cb.getAttribute('data-rule-toggle');
        activeRedLines = activeRedLines.map((r) => (r.id === id ? { ...r, enabled: cb.checked } : r));
        persistRedLines();
      });
    });

    bodyEl.querySelectorAll('[data-rule-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-rule-del');
        activeRedLines = activeRedLines.filter((r) => r.id !== id);
        persistRedLines();
        renderRulesTab();
      });
    });

    shadow.getElementById('addRuleForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = shadow.getElementById('newRuleKw');
      const kw = (input?.value || '').trim();
      if (kw.length < 2) return;
      activeRedLines = [
        ...activeRedLines,
        {
          id: `rl_custom_${Date.now()}`,
          label: `"${kw}" ifadesi yasak`,
          keyword: kw,
          type: 'custom',
          enabled: true,
        },
      ];
      persistRedLines();
      renderRulesTab();
    });
  }

  function runScan(rawText, sourceLabel) {
    const clean = String(rawText || '').trim();
    if (clean.length < 10) {
      lastAnalysis = null;
      activeTab = 'results';
      bodyEl.innerHTML = `
        <div class="empty">
          <strong>Taranacak metin bulunamadı</strong>
          ${
            sourceLabel === 'selection'
              ? 'Önce sayfadaki sözleşme metnini fareyle seçin, ardından <b>Seçili Metni Tara</b> butonuna basın.'
              : 'Bu sayfada yeterli uzunlukta okunabilir metin bulunamadı.'
          }
        </div>
      `;
      return;
    }

    if (redLineApi && typeof redLineApi.analyzeTextDetailed === 'function') {
      lastAnalysis = redLineApi.analyzeTextDetailed(clean, activeRedLines);
      activeTab = 'results';
      expandedCards.clear();

      if (lastAnalysis.findings.length > 0) {
        fabBadge.textContent = String(lastAnalysis.findings.length);
        fabBadge.classList.add('show');
      } else {
        fabBadge.classList.remove('show');
      }
      renderBody();
    }
  }

  function scanVisiblePage() {
    const root = document.querySelector('main, article') || document.body;
    const text = (root?.innerText || '').slice(0, 32000);
    runScan(text, 'page');
  }

  // Olaylar
  fab.addEventListener('click', () => {
    if (isOpen) closePanel();
    else openPanel(true);
  });

  closeBtn.addEventListener('click', closePanel);

  themeBtn.addEventListener('click', () => {
    themeMode = themeMode === 'dark' ? 'light' : 'dark';
    chrome.storage.local.set({ theme: themeMode });
    applyTheme();
  });

  expandBtn.addEventListener('click', () => {
    isExpanded = !isExpanded;
    panel.classList.toggle('expanded', isExpanded);
    expandBtn.classList.toggle('active', isExpanded);
    expandBtn.textContent = isExpanded ? 'Küçült' : 'Büyüt';
    renderBody();
  });

  tabResults.addEventListener('click', () => {
    activeTab = 'results';
    renderBody();
  });
  tabMessages.addEventListener('click', () => {
    activeTab = 'messages';
    renderBody();
  });
  tabRules.addEventListener('click', () => {
    activeTab = 'rules';
    renderBody();
  });

  scanSelBtn.addEventListener('click', () => {
    runScan(window.getSelection()?.toString() || '', 'selection');
  });
  scanPageBtn.addEventListener('click', scanVisiblePage);

  // Klavye kısayolları: Alt+L aç/kapat, Esc kapat
  window.addEventListener('keydown', (e) => {
    if (e.altKey && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      if (isOpen) closePanel();
      else openPanel(true);
    } else if (e.key === 'Escape' && isOpen) {
      closePanel();
    }
  });

  // Sağ tık menüsü veya popup mesajlarını dinle
  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg) return;
    if (msg.type === 'LEXDETECTORS_SCAN_SELECTION') {
      openPanel(false);
      runScan(msg.text || window.getSelection()?.toString() || '', 'selection');
    } else if (msg.type === 'LEXDETECTORS_SCAN_PAGE') {
      openPanel(false);
      scanVisiblePage();
    }
  });
});
