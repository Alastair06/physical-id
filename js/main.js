import { fetchHealth, fetchItems } from './api.js';
import { createDrawerController } from './drawer.js';
import {
  CATEGORIES,
  STATUS_FILTERS,
  escapeHtml,
  formatDaily,
  formatMoney,
  highlightQuery,
  showToast,
  warrantyBadgeClass
} from './formatters.js';
import { createModalsController } from './modals.js';
import { renderPanoramaView } from './panorama.js';
import { ensureVaultUnlocked, getSnapshotGeneratedAt, isStaticMode, isVaultEncrypted, lockVault } from './vault.js';

const state = {
  activeView: 'panorama',
  items: [],
  allItems: [],
  allParents: [],
  summary: {
    total_count: 0,
    active_count: 0,
    active_parent_count: 0,
    active_child_count: 0,
    active_value_yuan: 0,
    daily_total_yuan: 0,
    expiring_count: 0,
    manual_count: 0,
    manual_hit_count: 0,
    category_counts: {},
    status_counts: {},
    category_breakdown: [],
    monthly_spend: [],
    warranty_breakdown: { active: 0, expiring: 0, expired: 0, none: 0 },
    top_value_items: [],
    best_daily_items: [],
    today: ''
  },
  category: 'ALL',
  statusFilter: 'ALL',
  monthFilter: '',
  search: '',
  manualOnly: false,
  galleryCategory: 'ALL',
  gallerySort: 'value_desc',
  expandedIds: new Set(),
  selectedId: null
};

const el = {
  viewSwitcher: document.getElementById('viewSwitcher'),
  panoramaView: document.getElementById('panoramaView'),
  ledgerWorkspace: document.getElementById('ledgerWorkspace'),
  searchInput: document.getElementById('searchInput'),
  searchClearBtn: document.getElementById('searchClearBtn'),
  manualOnlyBtn: document.getElementById('manualOnlyBtn'),
  openCsvBtn: document.getElementById('openCsvBtn'),
  openCreateBtn: document.getElementById('openCreateBtn'),
  lockVaultBtn: document.getElementById('lockVaultBtn'),
  catNavList: document.getElementById('catNavList'),
  statusNavList: document.getElementById('statusNavList'),
  mobileCatChips: document.getElementById('mobileCatChips'),
  mobileStatusChips: document.getElementById('mobileStatusChips'),
  viewHeading: document.getElementById('viewHeading'),
  viewSubtitle: document.getElementById('viewSubtitle'),
  resultMeta: document.getElementById('resultMeta'),
  metricsStrip: document.getElementById('metricsStrip'),
  searchHintBar: document.getElementById('searchHintBar'),
  ledgerList: document.getElementById('ledgerList'),
  lanAccessNote: document.getElementById('lanAccessNote')
};

const modals = createModalsController({
  getParentOptions: (excludeId) =>
    state.allParents.filter((p) => p.id !== excludeId),
  getTodayIso: () => state.summary.today || new Date().toISOString().slice(0, 10),
  onChanged: async (openItemId, keepDrawerOnly = false) => {
    await loadData();
    if (openItemId && !keepDrawerOnly) {
      await drawer.open(openItemId);
    }
  }
});

const drawer = createDrawerController({
  onChanged: async (openItemId, keepDrawerOnly = false) => {
    await loadData();
    if (openItemId && !keepDrawerOnly) {
      await drawer.open(openItemId);
    }
  },
  onEdit: (item) => modals.openEditModal(item),
  onOpenManual: (item) => modals.openManualModal(item),
  onAddChild: (parentItem) =>
    modals.openCreateModal({ parent_id: parentItem.id, category: parentItem.category }),
  onSelectionChange: (id) => {
    state.selectedId = id;
    renderLedger();
  }
});

function renderNav() {
  const catCounts = state.summary.category_counts || {};
  const statusCounts = state.summary.status_counts || {};

  el.catNavList.innerHTML = CATEGORIES.map((cat) => {
    const count = catCounts[cat.code] || 0;
    return `
      <button type="button" class="nav-item ${state.category === cat.code ? 'is-active' : ''}" data-cat="${cat.code}">
        <span class="nav-item-left">
          ${cat.code !== 'ALL' ? `<span class="nav-code">${cat.code}</span>` : ''}
          <span>${cat.name}</span>
        </span>
        <span class="nav-count">${count}</span>
      </button>
    `;
  }).join('');

  el.statusNavList.innerHTML = STATUS_FILTERS.map((sf) => {
    const count = statusCounts[sf.code] || 0;
    return `
      <button type="button" class="nav-item ${state.statusFilter === sf.code ? 'is-active' : ''}" data-status="${sf.code}">
        <span>${sf.name}</span>
        <span class="nav-count">${count}</span>
      </button>
    `;
  }).join('');

  el.mobileCatChips.innerHTML = CATEGORIES.map((cat) => `
    <button type="button" class="chip-btn ${state.category === cat.code ? 'is-active' : ''}" data-cat="${cat.code}">${cat.name}</button>
  `).join('');

  el.mobileStatusChips.innerHTML = STATUS_FILTERS.map((sf) => `
    <button type="button" class="chip-btn ${state.statusFilter === sf.code ? 'is-active' : ''}" data-status="${sf.code}">${sf.name}</button>
  `).join('');
}

function renderMetrics() {
  const s = state.summary;
  el.metricsStrip.innerHTML = `
    <div class="metric-cell">
      <span class="metric-label">在役原值总额</span>
      <span class="metric-value">${formatMoney(s.active_value_yuan)}</span>
      <span class="metric-sub">已沉淀 ${s.manual_count} 份操作速查卡</span>
    </div>
    <div class="metric-cell">
      <span class="metric-label">在役件数</span>
      <span class="metric-value">${s.active_count} 件</span>
      <span class="metric-sub">${s.active_parent_count} 主件 · ${s.active_child_count} 子配件</span>
    </div>
    <div class="metric-cell">
      <span class="metric-label">日均综合成本</span>
      <span class="metric-value">${formatDaily(s.daily_total_yuan)}</span>
      <span class="metric-sub">按在役耐用品服役天数摊销</span>
    </div>
    <div class="metric-cell">
      <button type="button" class="metric-alert-btn" id="jumpExpiringBtn">
        <span class="metric-label">30 天内保修临期</span>
        <span class="metric-value ${s.expiring_count > 0 ? 'metric-alert-val' : ''}">${s.expiring_count} 件</span>
        <span class="metric-link-hint">${s.expiring_count > 0 ? '点击筛选临期设备' : '当前无临期提醒'}</span>
      </button>
    </div>
  `;

  document.getElementById('jumpExpiringBtn').addEventListener('click', () => {
    state.statusFilter = state.statusFilter === 'expiring' ? 'ALL' : 'expiring';
    loadData();
  });
}

function renderRowHtml(item, isChild, hasChildren, q) {
  const isExpanded = state.expandedIds.has(item.id);
  const isSelected = state.selectedId === item.id;
  const costSub = item.status === 'sold'
    ? `回血 ${formatMoney(item.resale_yuan)} · 净 ${formatMoney(item.net_yuan)}`
    : formatDaily(item.daily_yuan);

  const badgeHtml = item.status === 'active'
    ? `<span class="status-badge ${warrantyBadgeClass(item.warranty_state)}">${escapeHtml(item.warranty_label)}</span>`
    : `<span class="status-badge status-sold">${escapeHtml(item.status_label)}</span>`;

  const expandControl = !isChild && hasChildren
    ? `<button type="button" class="expand-btn ${isExpanded ? 'is-open' : ''}" data-expand="${item.id}" aria-label="${isExpanded ? '收起子配件' : '展开子配件'}">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"></path></svg>
      </button>`
    : (isChild ? '' : `<span class="expand-spacer" aria-hidden="true"></span>`);

  const manualBadge = q && item.hit_manual
    ? `<span class="manual-hit-tag">命中说明书</span>`
    : (item.has_manual ? `<span class="manual-pill">说明书速查卡</span>` : '');

  return `
    <div class="ledger-row ${isChild ? 'is-child' : ''} ${isSelected ? 'is-selected' : ''}" data-open-id="${item.id}">
      <div class="item-primary">
        ${expandControl}
        <div class="item-info">
          <div class="item-name-line">
            <span class="code-tag">${escapeHtml(item.asset_code)}</span>
            <span class="item-name">${escapeHtml(item.name)}</span>
          </div>
          <div class="item-sub">
            ${item.brand_model ? `<span>${escapeHtml(item.brand_model)}</span>` : ''}
            ${item.location_note ? `<span>位置：${escapeHtml(item.location_note)}</span>` : ''}
            ${manualBadge}
          </div>
        </div>
      </div>
      <div class="col-buy">
        <div class="cell-main">${escapeHtml(item.purchase_date)}</div>
        <div class="cell-sub">${escapeHtml(item.purchase_channel || '未填渠道')}</div>
      </div>
      <div class="col-cost">
        <div class="cell-main">${formatMoney(item.price_yuan)}</div>
        <div class="cell-sub">${costSub}</div>
      </div>
      <div class="col-life">
        <div class="cell-main">${item.service_days} 天</div>
        <div class="cell-sub">${escapeHtml(item.status_label)}</div>
      </div>
      <div class="col-warranty">
        <div>${badgeHtml}</div>
        <div class="cell-sub">${item.status === 'active' ? escapeHtml(item.warranty_sub) : (item.disposed_date ? `${escapeHtml(item.disposed_date)} 处置` : escapeHtml(item.warranty_sub))}</div>
      </div>
    </div>
    ${q && item.hit_manual && item.manual_snippet ? `<div class="manual-snippet"><strong>说明书命中：</strong>${highlightQuery(item.manual_snippet, q)}</div>` : ''}
  `;
}

function renderLedger() {
  const q = state.search.trim();
  const catObj = CATEGORIES.find((c) => c.code === state.category);
  const stObj = STATUS_FILTERS.find((s) => s.code === state.statusFilter);

  const headingParts = [];
  if (state.category !== 'ALL' && catObj) headingParts.push(catObj.name);
  if (state.statusFilter !== 'ALL' && stObj) headingParts.push(stObj.name);
  if (state.monthFilter) headingParts.push(`${state.monthFilter} 购置`);
  if (state.manualOnly) headingParts.push('含说明书');
  el.viewHeading.textContent = headingParts.length ? headingParts.join(' · ') : '全部家庭耐用品';
  el.resultMeta.textContent = `当前显示 ${state.items.length} 项`;

  if (q && state.summary.manual_hit_count > 0) {
    el.searchHintBar.classList.add('is-visible');
    el.searchHintBar.innerHTML = `<span>已跨字段检出 <strong>${state.items.length}</strong> 项，其中 <strong>${state.summary.manual_hit_count}</strong> 项直接命中「操作速查卡」正文。</span>`;
  } else if (state.monthFilter) {
    el.searchHintBar.classList.add('is-visible');
    el.searchHintBar.innerHTML = `<span>正在查看 <strong>${escapeHtml(state.monthFilter)}</strong> 购置的 ${state.items.length} 项物品。</span><button type="button" class="copy-btn" id="clearMonthFilterBtn">清除月份筛选</button>`;
    document.getElementById('clearMonthFilterBtn').addEventListener('click', () => {
      state.monthFilter = '';
      loadData();
    });
  } else {
    el.searchHintBar.classList.remove('is-visible');
    el.searchHintBar.innerHTML = '';
  }

  if (state.items.length === 0) {
    const isFreshEmpty = state.summary.total_count === 0;
    const readOnly = isStaticMode();
    el.ledgerList.innerHTML = `
      <div class="empty-state">
        <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#6E6E73" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="2"></rect>
          <path d="M8 10h8"></path>
          <path d="M8 14h5"></path>
        </svg>
        <h3 class="empty-title">${isFreshEmpty ? '还没有录入家庭耐用品' : '未找到匹配的实物记录'}</h3>
        <p class="empty-desc">${isFreshEmpty ? (readOnly ? '在本地看板或飞书口令录入后，重新运行「加密发布手机版.command」即可同步到此页。' : '点击下方新增第一件物品（支持拖入订单截图或电子发票 PDF），或使用标准 CSV 模板批量导入。') : '可以换个关键词检索，或清空筛选查看全部台账。'}</p>
        <div class="empty-actions">
          ${isFreshEmpty
            ? (readOnly ? '' : `<button type="button" class="btn-primary" id="emptyCreateBtn">新增第一件物品</button>
               <button type="button" class="btn-secondary" id="emptyCsvBtn">CSV 批量导入</button>`)
            : `<button type="button" class="btn-secondary" id="resetFiltersBtn">重置全部筛选</button>`}
        </div>
      </div>
    `;
    const ec = document.getElementById('emptyCreateBtn');
    if (ec) ec.addEventListener('click', () => modals.openCreateModal());
    const ev = document.getElementById('emptyCsvBtn');
    if (ev) ev.addEventListener('click', () => modals.openCsvModal());
    const rf = document.getElementById('resetFiltersBtn');
    if (rf) {
      rf.addEventListener('click', () => {
        state.category = 'ALL';
        state.statusFilter = 'ALL';
        state.monthFilter = '';
        state.manualOnly = false;
        state.search = '';
        el.searchInput.value = '';
        el.searchClearBtn.classList.remove('is-visible');
        el.manualOnlyBtn.classList.remove('is-active');
        el.manualOnlyBtn.setAttribute('aria-pressed', 'false');
        loadData();
      });
    }
    return;
  }

  const byId = new Map(state.items.map((x) => [x.id, x]));
  const childrenMap = new Map();
  const topRows = [];

  state.items.forEach((item) => {
    if (item.parent_id && byId.has(item.parent_id)) {
      const list = childrenMap.get(item.parent_id) || [];
      list.push(item);
      childrenMap.set(item.parent_id, list);
    } else {
      topRows.push(item);
    }
  });

  const forceExpand = Boolean(q) || state.statusFilter !== 'ALL' || state.manualOnly;

  el.ledgerList.innerHTML = topRows.map((item) => {
    const isOrphanChild = Boolean(item.parent_id);
    const children = (childrenMap.get(item.id) || []).sort((a, b) => a.asset_code.localeCompare(b.asset_code));
    const showChildren = children.length > 0 && (forceExpand || state.expandedIds.has(item.id));
    return `
      <div class="ledger-group">
        ${renderRowHtml(item, isOrphanChild, children.length > 0, q)}
        ${showChildren ? `<div class="children-container">${children.map((c) => renderRowHtml(c, true, false, q)).join('')}</div>` : ''}
      </div>
    `;
  }).join('');
}

function syncViewContainers() {
  const isPano = state.activeView === 'panorama';
  el.panoramaView.hidden = !isPano;
  el.ledgerWorkspace.hidden = isPano;
  if (el.viewSwitcher) {
    el.viewSwitcher.querySelectorAll('[data-view]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.view === state.activeView);
    });
  }
}

function setActiveView(viewName, skipReload = false) {
  state.activeView = viewName === 'ledger' ? 'ledger' : 'panorama';
  syncViewContainers();
  if (state.activeView === 'panorama') {
    drawPanorama();
  } else if (!skipReload) {
    renderNav();
    renderMetrics();
    renderLedger();
  }
}

function drawPanorama() {
  renderPanoramaView(el.panoramaView, {
    allItems: state.allItems,
    summary: state.summary,
    galleryCategory: state.galleryCategory,
    gallerySort: state.gallerySort,
    isStatic: isStaticMode(),
    isEncrypted: isVaultEncrypted(),
    onSelectItem: (id) => drawer.open(id),
    onDrillCategory: (cat) => {
      state.category = cat;
      state.statusFilter = 'ALL';
      state.monthFilter = '';
      state.search = '';
      el.searchInput.value = '';
      el.searchClearBtn.classList.remove('is-visible');
      setActiveView('ledger', true);
      loadData();
    },
    onDrillStatus: (st) => {
      state.category = 'ALL';
      state.statusFilter = st;
      state.monthFilter = '';
      state.search = '';
      el.searchInput.value = '';
      el.searchClearBtn.classList.remove('is-visible');
      setActiveView('ledger', true);
      loadData();
    },
    onDrillMonth: (ym) => {
      state.category = 'ALL';
      state.statusFilter = 'ALL';
      state.monthFilter = ym;
      state.search = '';
      el.searchInput.value = '';
      el.searchClearBtn.classList.remove('is-visible');
      setActiveView('ledger', true);
      loadData();
    },
    onChangeGalleryCategory: (cat) => {
      state.galleryCategory = cat;
      drawPanorama();
    },
    onChangeGallerySort: (mode) => {
      state.gallerySort = mode;
      drawPanorama();
    },
    onCreateItem: () => modals.openCreateModal(),
    onOpenCsv: () => modals.openCsvModal()
  });
}

async function loadData() {
  try {
    const data = await fetchItems({
      q: state.search.trim(),
      category: state.category,
      status: state.statusFilter,
      has_manual: state.manualOnly,
      month: state.monthFilter
    });
    state.items = data.items || [];
    state.summary = data.summary || state.summary;
    const isUnfiltered = (
      state.category === 'ALL'
      && state.statusFilter === 'ALL'
      && !state.monthFilter
      && !state.search.trim()
      && !state.manualOnly
    );
    if (isUnfiltered) {
      state.allItems = state.items;
      state.allParents = state.items.filter((x) => !x.parent_id);
    } else {
      const fullData = await fetchItems({});
      state.allItems = fullData.items || [];
      state.allParents = state.allItems.filter((x) => !x.parent_id);
    }
    if (isStaticMode()) {
      const genAt = getSnapshotGeneratedAt();
      if (isVaultEncrypted()) {
        el.viewSubtitle.textContent = `端到端加密只读镜像${genAt ? `，快照同步：${genAt}` : ''}；新增或原件请用飞书口令。`;
      } else {
        el.viewSubtitle.textContent = `只读调试镜像（未加密）${genAt ? `，快照同步：${genAt}` : ''}；正式录入真实数据后可一键恢复加密。`;
      }
    } else if (state.summary.today) {
      el.viewSubtitle.textContent = `数据及原件 100% 留存本地，支持跨说明书全文搜索，当前日期 ${state.summary.today}。`;
    }
    renderNav();
    renderMetrics();
    renderLedger();
    if (state.activeView === 'panorama') {
      drawPanorama();
    }
  } catch (err) {
    showToast(err.message || '加载台账失败', 'error', 3000);
  }
}

let searchDebounce = null;
function bindEvents() {
  el.searchInput.addEventListener('input', () => {
    state.search = el.searchInput.value;
    el.searchClearBtn.classList.toggle('is-visible', Boolean(state.search));
    if (state.search.trim() && state.activeView !== 'ledger') {
      state.monthFilter = '';
      setActiveView('ledger', true);
    }
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(loadData, 180);
  });

  el.searchClearBtn.addEventListener('click', () => {
    state.search = '';
    el.searchInput.value = '';
    el.searchClearBtn.classList.remove('is-visible');
    el.searchInput.focus();
    loadData();
  });

  el.manualOnlyBtn.addEventListener('click', () => {
    state.manualOnly = !state.manualOnly;
    el.manualOnlyBtn.classList.toggle('is-active', state.manualOnly);
    el.manualOnlyBtn.setAttribute('aria-pressed', String(state.manualOnly));
    if (state.manualOnly && state.activeView !== 'ledger') {
      setActiveView('ledger', true);
    }
    loadData();
  });

  if (el.viewSwitcher) {
    el.viewSwitcher.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-view]');
      if (!tab) return;
      setActiveView(tab.dataset.view);
    });
  }

  el.openCsvBtn.addEventListener('click', () => modals.openCsvModal());
  el.openCreateBtn.addEventListener('click', () => modals.openCreateModal());
  if (el.lockVaultBtn) el.lockVaultBtn.addEventListener('click', lockVault);

  document.addEventListener('click', (e) => {
    const catBtn = e.target.closest('[data-cat]');
    if (catBtn) {
      state.category = catBtn.dataset.cat;
      loadData();
      return;
    }
    const stBtn = e.target.closest('[data-status]');
    if (stBtn) {
      state.statusFilter = stBtn.dataset.status;
      loadData();
      return;
    }
    const expandBtn = e.target.closest('[data-expand]');
    if (expandBtn) {
      e.stopPropagation();
      const id = Number(expandBtn.dataset.expand);
      if (state.expandedIds.has(id)) state.expandedIds.delete(id);
      else state.expandedIds.add(id);
      renderLedger();
      return;
    }
    const openRow = e.target.closest('[data-open-id]');
    if (openRow) {
      drawer.open(Number(openRow.dataset.openId));
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!modals.closeAnyModal() && drawer.isOpen()) {
        drawer.close();
      }
    }
  });
}

async function init() {
  const staticMode = isStaticMode();
  if (staticMode) {
    document.body.classList.add('is-static-mode');
    el.openCreateBtn.hidden = true;
    el.openCsvBtn.hidden = true;
    el.openCreateBtn.style.display = 'none';
    el.openCsvBtn.style.display = 'none';
  }
  await ensureVaultUnlocked();
  if (staticMode) {
    el.lockVaultBtn.hidden = !isVaultEncrypted();
  }

  bindEvents();
  const params = new URLSearchParams(window.location.search);
  const qParam = params.get('q');
  const viewParam = params.get('view');
  if (qParam) {
    state.search = qParam;
    state.activeView = 'ledger';
    el.searchInput.value = qParam;
    el.searchClearBtn.classList.add('is-visible');
  } else if (viewParam === 'ledger') {
    state.activeView = 'ledger';
  }
  syncViewContainers();
  await loadData();
  try {
    const health = await fetchHealth();
    if (staticMode) {
      el.lanAccessNote.innerHTML = `手机只读模式：<br>新增请发飞书「实物：...」或「记实物」，要原件请发「发发票 编号」。`;
    } else if (health.lan_url) {
      el.lanAccessNote.innerHTML = `局域网手机访问：<br><span class="mono">${escapeHtml(health.lan_url)}</span>`;
    }
  } catch (_err) {
    // non-fatal
  }
  const itemParam = params.get('item');
  if (itemParam) {
    const match = state.items.find((x) => String(x.id) === itemParam || x.asset_code === itemParam);
    if (match) await drawer.open(match.id);
  }
}

init();
