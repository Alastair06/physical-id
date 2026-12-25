import {
  CATEGORIES,
  escapeHtml,
  formatDaily,
  formatMoney,
  warrantyBadgeClass
} from './formatters.js';

const CATEGORY_ICON_SVG = {
  SM: '<rect x="3" y="4" width="18" height="12" rx="2"></rect><path d="M8 20h8M12 16v4"></path>',
  JD: '<rect x="4" y="3" width="16" height="18" rx="2"></rect><circle cx="12" cy="13" r="4"></circle><path d="M8 7h2M14 7h2"></path>',
  JJ: '<path d="M5 12h14v5H5z"></path><path d="M7 12V8a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v4M6 17v3M18 17v3"></path>',
  YD: '<circle cx="12" cy="12" r="9"></circle><path d="M3.6 9h16.8M3.6 15h16.8M12 3a15 15 0 0 1 0 18"></path>',
  WJ: '<rect x="2" y="7" width="20" height="10" rx="5"></rect><path d="M6 12h4M8 10v4M15.5 11h.01M18 13h.01"></path>',
  SH: '<path d="M6 8h12l-1 12H7L6 8z"></path><path d="M9 8V6a3 3 0 0 1 6 0v2"></path>',
  SJ: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"></path>',
  QT: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"></path><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"></path>'
};

function getCategoryIcon(code, size = 34) {
  const path = CATEGORY_ICON_SVG[code] || CATEGORY_ICON_SVG.QT;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

function renderCoverHtml(item, isStatic) {
  const channelLabel = item.purchase_channel ? escapeHtml(item.purchase_channel) : escapeHtml(item.category_name);
  if (!isStatic && item.cover_attachment_id) {
    return `
      <div class="gallery-cover has-photo">
        <img class="gallery-cover-img" src="/api/attachments/${item.cover_attachment_id}/download?inline=1" alt="${escapeHtml(item.name)}" loading="lazy">
        <span class="gallery-cover-code">${escapeHtml(item.asset_code)}</span>
      </div>
    `;
  }
  return `
    <div class="gallery-cover">
      <span class="gallery-cover-code">${escapeHtml(item.asset_code)}</span>
      <div class="gallery-cover-icon">${getCategoryIcon(item.category, 38)}</div>
      <span class="gallery-cover-channel">${channelLabel}</span>
    </div>
  `;
}

function renderRankList(list, valueRenderer, emptyText) {
  if (!list || list.length === 0) {
    return `<div class="pano-rank-empty">${escapeHtml(emptyText)}</div>`;
  }
  return list.map((it, idx) => `
    <button type="button" class="pano-rank-row" data-pano-open="${it.id}">
      <span class="pano-rank-idx num">${idx + 1}</span>
      <span class="pano-rank-name">
        <span class="pano-rank-title">${escapeHtml(it.name)}</span>
        <span class="pano-rank-meta">${escapeHtml(it.asset_code)} · ${escapeHtml(it.category_name)}</span>
      </span>
      <span class="pano-rank-val num">${valueRenderer(it)}</span>
    </button>
  `).join('');
}

function sortGalleryItems(items, sortMode) {
  const arr = [...items];
  if (sortMode === 'date_desc') {
    arr.sort((a, b) => b.purchase_date.localeCompare(a.purchase_date) || b.id - a.id);
  } else if (sortMode === 'daily_asc') {
    arr.sort((a, b) => {
      const az = a.price_cents > 0 ? 0 : 1;
      const bz = b.price_cents > 0 ? 0 : 1;
      return az - bz || a.daily_yuan - b.daily_yuan || b.service_days - a.service_days;
    });
  } else {
    arr.sort((a, b) => (b.price_cents || 0) - (a.price_cents || 0) || b.purchase_date.localeCompare(a.purchase_date));
  }
  return arr;
}

export function renderPanoramaView(container, opts) {
  const {
    allItems,
    summary,
    galleryCategory,
    gallerySort,
    isStatic,
    isEncrypted,
    onSelectItem,
    onDrillCategory,
    onDrillStatus,
    onDrillMonth,
    onChangeGalleryCategory,
    onChangeGallerySort,
    onCreateItem,
    onOpenCsv
  } = opts;

  if (!summary || summary.total_count === 0) {
    container.innerHTML = `
      <div class="empty-state pano-empty">
        <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#6E6E73" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="2"></rect>
          <path d="M8 10h8"></path>
          <path d="M8 14h5"></path>
        </svg>
        <h3 class="empty-title">还没有录入家庭耐用品</h3>
        <p class="empty-desc">${isStatic ? '在本地看板或飞书口令录入后，重新运行发布脚本即可同步到此页。' : '录入第一件物品后，这里会自动呈现家庭资产全景、品类价值构成及实物橱窗画廊。'}</p>
        ${isStatic ? '' : `
          <div class="empty-actions">
            <button type="button" class="btn-primary" id="panoEmptyCreateBtn">新增第一件物品</button>
            <button type="button" class="btn-secondary" id="panoEmptyCsvBtn">CSV 批量导入</button>
          </div>
        `}
      </div>
    `;
    const ec = document.getElementById('panoEmptyCreateBtn');
    if (ec) ec.addEventListener('click', onCreateItem);
    const ev = document.getElementById('panoEmptyCsvBtn');
    if (ev) ev.addEventListener('click', onOpenCsv);
    return;
  }

  const wb = summary.warranty_breakdown || { active: 0, expiring: 0, expired: 0, none: 0 };
  const activeTotal = Math.max(1, summary.active_count || 0);
  const pctActive = Math.round(((wb.active || 0) * 100) / activeTotal);
  const pctExpiring = Math.round(((wb.expiring || 0) * 100) / activeTotal);
  const pctOther = Math.max(0, 100 - pctActive - pctExpiring);

  const catBreakdown = summary.category_breakdown || [];
  const monthlySpend = summary.monthly_spend || [];
  const maxMonthVal = Math.max(1, ...monthlySpend.map((m) => Number(m.value_yuan || 0)));

  const subtitleText = isStatic
    ? (isEncrypted
      ? `端到端加密只读镜像${summary.generated_at ? `，快照同步：${summary.generated_at}` : ''}`
      : `只读调试镜像（未加密）${summary.generated_at ? `，快照同步：${summary.generated_at}` : ''}`)
    : `数据及原件 100% 留存本地，基准日期 ${summary.today || ''}。点击任意品类、月份或橱窗卡片即可穿透查看。`;

  const catChips = CATEGORIES.filter(
    (c) => c.code === 'ALL' || (summary.category_counts && summary.category_counts[c.code] > 0)
  );

  const galleryPool = galleryCategory === 'ALL'
    ? allItems
    : allItems.filter((it) => it.category === galleryCategory);
  const sortedGallery = sortGalleryItems(galleryPool, gallerySort);

  // Derive top purchase channels directly from active items
  const channelMap = new Map();
  allItems.filter((it) => it.status === 'active').forEach((it) => {
    const ch = (it.purchase_channel || '未填渠道').trim();
    const cur = channelMap.get(ch) || { name: ch, count: 0, value_cents: 0 };
    cur.count += 1;
    cur.value_cents += it.price_cents || 0;
    channelMap.set(ch, cur);
  });
  const topChannels = Array.from(channelMap.values())
    .sort((a, b) => b.value_cents - a.value_cents || b.count - a.count)
    .slice(0, 6);

  container.innerHTML = `
    <div class="pano-header">
      <div>
        <h2 class="page-title">家庭资产全景总览</h2>
        <p class="page-desc">${escapeHtml(subtitleText)}</p>
      </div>
      <div class="result-meta num">共建档 ${summary.total_count} 项 · 速查卡 ${summary.manual_count} 份</div>
    </div>

    <section class="metrics-strip pano-metrics" aria-label="核心资产统计">
      <div class="metric-cell">
        <span class="metric-label">在役原值总额</span>
        <span class="metric-value">${formatMoney(summary.active_value_yuan)}</span>
        <span class="metric-sub">覆盖 ${catBreakdown.length} 个在役品类</span>
      </div>
      <div class="metric-cell">
        <span class="metric-label">在役件数</span>
        <span class="metric-value">${summary.active_count} 件</span>
        <span class="metric-sub">${summary.active_parent_count} 主件 · ${summary.active_child_count} 子配件</span>
      </div>
      <div class="metric-cell">
        <span class="metric-label">日均综合成本</span>
        <span class="metric-value">${formatDaily(summary.daily_total_yuan)}</span>
        <span class="metric-sub">按在役耐用品服役天数摊销</span>
      </div>
      <div class="metric-cell">
        <button type="button" class="metric-alert-btn" id="panoJumpExpiringBtn">
          <span class="metric-label">维保健康一览</span>
          <span class="metric-value ${summary.expiring_count > 0 ? 'metric-alert-val' : ''}">${summary.expiring_count > 0 ? `临期 ${summary.expiring_count} 件` : `在保 ${wb.active || 0} 件`}</span>
          <div class="warranty-health-bar" aria-hidden="true">
            <span class="wh-ok" style="width:${pctActive}%;"></span>
            <span class="wh-warn" style="width:${pctExpiring}%;"></span>
            <span class="wh-muted" style="width:${pctOther}%;"></span>
          </div>
          <span class="metric-sub">在保 ${wb.active || 0} · 临期 ${wb.expiring || 0} · 过保/无记录 ${(wb.expired || 0) + (wb.none || 0)}</span>
        </button>
      </div>
    </section>

    <section class="pano-panels" aria-label="结构分布概览">
      <div class="pano-panel">
        <div class="pano-panel-head">
          <h3 class="pano-panel-title">品类价值构成</h3>
          <span class="pano-panel-hint">点击任意行直钻明细</span>
        </div>
        <div class="cat-bar-list">
          ${catBreakdown.map((b, idx) => `
            <button type="button" class="cat-bar-row" data-drill-cat="${escapeHtml(b.category)}">
              <div class="cat-bar-top">
                <span class="cat-bar-label">
                  <span class="code-tag">${escapeHtml(b.category)}</span>
                  <span class="cat-bar-name">${escapeHtml(b.category_name)}</span>
                  <span class="cat-bar-count">${b.count} 件</span>
                </span>
                <span class="cat-bar-nums num">
                  <strong>${formatMoney(b.value_yuan)}</strong>
                  <span class="cat-bar-pct">${Number(b.share_pct).toFixed(1)}%</span>
                </span>
              </div>
              <div class="cat-bar-track">
                <div class="cat-bar-fill ${idx === 0 ? 'is-lead' : ''}" style="width:${Math.max(2, Number(b.share_pct))}%;"></div>
              </div>
            </button>
          `).join('')}
        </div>
        ${topChannels.length ? `
          <div class="channel-summary">
            <h4 class="pano-rank-heading">主要购买渠道</h4>
            <div class="channel-pill-list">
              ${topChannels.map((ch) => `
                <span class="channel-pill">
                  <span>${escapeHtml(ch.name)}</span>
                  <span class="channel-pill-meta">${ch.count} 件 · ${formatMoney(Math.round(ch.value_cents) / 100)}</span>
                </span>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>

      <div class="pano-panel">
        <div class="pano-panel-head">
          <h3 class="pano-panel-title">近期购置节奏</h3>
          <span class="pano-panel-hint">点击柱条筛选当月</span>
        </div>
        <div class="month-chart">
          ${monthlySpend.map((m) => {
            const hPct = Math.max(8, Math.round((Number(m.value_yuan || 0) * 100) / maxMonthVal));
            return `
              <button type="button" class="month-col" data-drill-month="${escapeHtml(m.month)}" title="${escapeHtml(m.month)}：${m.count} 件，${formatMoney(m.value_yuan)}">
                <span class="month-val num">${m.value_yuan >= 1000 ? `${(m.value_yuan / 1000).toFixed(1)}k` : Math.round(m.value_yuan)}</span>
                <span class="month-track">
                  <span class="month-bar" style="height:${hPct}%;"></span>
                </span>
                <span class="month-lbl num">${escapeHtml(m.label)}</span>
              </button>
            `;
          }).join('')}
        </div>

        <div class="pano-ranks">
          <div class="pano-rank-col">
            <h4 class="pano-rank-heading">高价值主力</h4>
            ${renderRankList(summary.top_value_items, (it) => formatMoney(it.price_yuan), '暂无记录')}
          </div>
          <div class="pano-rank-col">
            <h4 class="pano-rank-heading">日均最值</h4>
            ${renderRankList(summary.best_daily_items, (it) => formatDaily(it.daily_yuan), '暂无记录')}
          </div>
        </div>
      </div>
    </section>

    <section class="gallery-section" aria-label="实物橱窗画廊">
      <div class="gallery-head">
        <div>
          <h3 class="gallery-title">实物橱窗画廊</h3>
          <p class="gallery-desc">${isStatic ? '纯文字只读排版封面，原件照片留存本机。' : '详情抽屉中上传「实物照片」后，卡片会自动换用真实封面图。'}</p>
        </div>
        <div class="gallery-controls">
          <div class="chip-scroll gallery-chips" role="tablist" aria-label="橱窗品类筛选">
            ${catChips.map((c) => `
              <button type="button" class="chip-btn ${galleryCategory === c.code ? 'is-active' : ''}" data-gallery-cat="${c.code}">${escapeHtml(c.name)}</button>
            `).join('')}
          </div>
          <select id="gallerySortSelect" class="field-select gallery-sort" aria-label="橱窗排序">
            <option value="value_desc" ${gallerySort === 'value_desc' ? 'selected' : ''}>价值由高到低</option>
            <option value="date_desc" ${gallerySort === 'date_desc' ? 'selected' : ''}>购买时间最新</option>
            <option value="daily_asc" ${gallerySort === 'daily_asc' ? 'selected' : ''}>日均成本最低</option>
          </select>
        </div>
      </div>

      <div class="gallery-grid">
        ${sortedGallery.map((item) => {
          const badgeHtml = item.status === 'active'
            ? `<span class="status-badge ${warrantyBadgeClass(item.warranty_state)}">${escapeHtml(item.warranty_label)}</span>`
            : `<span class="status-badge status-sold">${escapeHtml(item.status_label)}</span>`;
          return `
            <article class="gallery-card" data-pano-open="${item.id}" tabindex="0" role="button" aria-label="查看 ${escapeHtml(item.name)}">
              ${renderCoverHtml(item, isStatic)}
              <div class="gallery-card-body">
                <h4 class="gallery-card-name">${escapeHtml(item.name)}</h4>
                <div class="gallery-card-meta num">
                  <span>${escapeHtml(item.purchase_date)}</span>
                  <span>服役 ${item.service_days} 天</span>
                  ${item.has_manual ? `<span class="manual-pill">速查卡</span>` : ''}
                </div>
                <div class="gallery-card-foot">
                  <div>
                    <div class="gallery-card-price num">${formatMoney(item.price_yuan)}</div>
                    <div class="gallery-card-daily num">${item.status === 'sold' ? `净 ${formatMoney(item.net_yuan)}` : formatDaily(item.daily_yuan)}</div>
                  </div>
                  ${badgeHtml}
                </div>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    </section>
  `;

  // Image error fallback to clean gallery icon placeholder (zero broken images)
  container.querySelectorAll('.gallery-cover-img').forEach((img) => {
    img.addEventListener('error', () => {
      const parent = img.parentElement;
      if (parent) {
        parent.classList.remove('has-photo');
        img.remove();
      }
    }, { once: true });
  });

  const expBtn = document.getElementById('panoJumpExpiringBtn');
  if (expBtn) {
    expBtn.addEventListener('click', () => {
      onDrillStatus(summary.expiring_count > 0 ? 'expiring' : 'active');
    });
  }

  container.querySelectorAll('[data-drill-cat]').forEach((btn) => {
    btn.addEventListener('click', () => onDrillCategory(btn.dataset.drillCat));
  });

  container.querySelectorAll('[data-drill-month]').forEach((btn) => {
    btn.addEventListener('click', () => onDrillMonth(btn.dataset.drillMonth));
  });

  container.querySelectorAll('[data-gallery-cat]').forEach((btn) => {
    btn.addEventListener('click', () => onChangeGalleryCategory(btn.dataset.galleryCat));
  });

  const sortSelect = document.getElementById('gallerySortSelect');
  if (sortSelect) {
    sortSelect.addEventListener('change', () => onChangeGallerySort(sortSelect.value));
  }

  container.querySelectorAll('[data-pano-open]').forEach((card) => {
    card.addEventListener('click', () => onSelectItem(Number(card.dataset.panoOpen)));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSelectItem(Number(card.dataset.panoOpen));
      }
    });
  });
}
