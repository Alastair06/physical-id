import {
  deleteAttachment,
  deleteItem,
  extractItemCover,
  fetchItemDetail,
  updateItem,
  uploadAttachment
} from './api.js';
import {
  ATT_TYPES,
  STATUS_LABEL,
  copyTextWithFeedback,
  escapeHtml,
  formatDaily,
  formatFileSize,
  formatMoney,
  showToast,
  warrantyBadgeClass
} from './formatters.js';
import { isStaticMode } from './vault.js';

export function createDrawerController({ onChanged, onEdit, onOpenManual, onAddChild, onSelectionChange }) {
  const backdrop = document.getElementById('drawerBackdrop');
  const drawer = document.getElementById('detailDrawer');
  const badgesEl = document.getElementById('drawerBadges');
  const titleEl = document.getElementById('drawerTitle');
  const brandEl = document.getElementById('drawerBrand');
  const bodyEl = document.getElementById('drawerBody');
  const closeBtn = document.getElementById('closeDrawerBtn');

  let currentItem = null;

  function isOpen() {
    return drawer.classList.contains('is-open');
  }

  function close() {
    currentItem = null;
    backdrop.classList.remove('is-open');
    drawer.classList.remove('is-open');
    onSelectionChange(null);
  }

  function renderDetail(item) {
    currentItem = item;
    const wBadgeClass = item.status === 'active' ? warrantyBadgeClass(item.warranty_state) : 'status-muted';
    const wBadgeText = item.status === 'active' ? item.warranty_label : item.status_label;
    badgesEl.innerHTML = `
      <span class="code-tag">${escapeHtml(item.asset_code)}</span>
      <button type="button" class="copy-btn" data-copy="${escapeHtml(item.asset_code)}">复制编码</button>
      <span class="status-badge ${wBadgeClass}">${escapeHtml(wBadgeText)}</span>
    `;
    titleEl.textContent = item.name;
    brandEl.textContent = [item.brand_model, item.purchase_channel].filter(Boolean).join(' · ') || item.category_name;

    const readOnly = isStaticMode();
    const hasOrderImg = !readOnly && item.attachments.some(
      (a) => a.att_type === 'order' && /\.(jpg|jpeg|png|webp|bmp)$/i.test(a.filename || '')
    );

    const archivePath = `02-原始档案/${item.archive_dir}/`;

    const relationHtml = item.parent
      ? `<section>
          <h4 class="section-title">所属主设备</h4>
          <button type="button" class="link-row" data-jump-id="${item.parent.id}">
            <span><span class="code-tag" style="margin-right:8px;">${escapeHtml(item.parent.asset_code)}</span>${escapeHtml(item.parent.name)}</span>
            <span style="font-size:14px;color:var(--blue-9);font-weight:500;">查看主件</span>
          </button>
        </section>`
      : `<section>
          <h4 class="section-title">
            <span>关联子配件（${item.children.length}）</span>
            ${readOnly ? '' : `<button type="button" class="copy-btn" id="drawerAddChildBtn">挂子配件</button>`}
          </h4>
          ${item.children.length
            ? `<div class="simple-list">
                ${item.children.map((ch) => `
                  <button type="button" class="link-row" data-jump-id="${ch.id}">
                    <span><span class="code-tag" style="margin-right:8px;">${escapeHtml(ch.asset_code)}</span>${escapeHtml(ch.name)}</span>
                    <span class="num" style="font-size:14px;color:var(--gray-11);">${formatMoney(ch.price_yuan)}</span>
                  </button>
                `).join('')}
              </div>`
            : `<p style="margin:0;font-size:14px;color:var(--gray-11);">暂无子配件，例如手柄、触控笔或卡带可挂载于此主件下。</p>`}
        </section>`;

    const manualHtml = item.manual
      ? `<div class="manual-card">
          ${item.manual.quick_ops_md ? `<div class="manual-block"><h4>常用操作要点</h4><pre>${escapeHtml(item.manual.quick_ops_md)}</pre></div>` : ''}
          ${item.manual.reset_guide_md ? `<div class="manual-block"><h4>复位及重配指引</h4><pre>${escapeHtml(item.manual.reset_guide_md)}</pre></div>` : ''}
          ${item.manual.fault_codes_md ? `<div class="manual-block"><h4>指示灯及故障码</h4><pre>${escapeHtml(item.manual.fault_codes_md)}</pre></div>` : ''}
          ${item.manual.care_tips_md ? `<div class="manual-block"><h4>清洗保养注意</h4><pre>${escapeHtml(item.manual.care_tips_md)}</pre></div>` : ''}
        </div>`
      : `<p style="margin:0;font-size:14px;color:var(--gray-11);">${readOnly ? '该物品暂未沉淀纸质说明书速查卡。' : '尚未录入纸质说明书。点击右上角「录入/提炼」可上传拍照或 PDF 自动提炼速查卡。'}</p>`;

    const attListHtml = item.attachments.length
      ? item.attachments.map((att) => `
          <div class="file-row">
            <div class="file-row-info">
              <div class="file-row-name">${escapeHtml(att.filename)}</div>
              <div class="file-meta">${escapeHtml(att.att_type_label)} · ${formatFileSize(att.size_bytes)}</div>
            </div>
            ${readOnly
              ? `<span class="file-meta">仅存本地</span>`
              : `<div class="file-row-actions">
                  <a class="copy-btn" href="/api/attachments/${att.id}/download?inline=1" target="_blank" rel="noopener">预览</a>
                  <a class="copy-btn" href="/api/attachments/${att.id}/download" download>下载</a>
                  <button type="button" class="copy-btn" data-del-att="${att.id}">删除</button>
                </div>`}
          </div>
        `).join('')
      : `<p style="margin:0;font-size:14px;color:var(--gray-11);">${readOnly ? '暂未归档附件。' : '暂未归档附件，可在下方补充电子发票、订单截图或保修卡。'}</p>`;

    const timelineHtml = item.events.length
      ? `<div class="timeline-list">
          ${item.events.slice(0, 12).map((ev) => `
            <div class="timeline-item">
              <div class="timeline-date">${escapeHtml(ev.event_date)}</div>
              <div>${escapeHtml(ev.summary)}</div>
            </div>
          `).join('')}
        </div>`
      : '';

    bodyEl.innerHTML = `
      ${readOnly
        ? `<div class="info-banner">手机端只读模式：新增或修改请用飞书口令或本地看板。</div>`
        : `<div class="drawer-action-bar">
            <button type="button" class="btn-secondary" id="drawerEditBtn">编辑档案</button>
            <button type="button" class="btn-danger" id="drawerDeleteBtn">删除物品</button>
          </div>`}

      <section>
        <h4 class="section-title">核心档案信息</h4>
        <div class="kv-grid">
          <div class="kv-item">
            <div class="kv-label">购买日期</div>
            <div class="kv-val num">${escapeHtml(item.purchase_date)}</div>
          </div>
          <div class="kv-item">
            <div class="kv-label">购买渠道</div>
            <div class="kv-val">${escapeHtml(item.purchase_channel || '未填写')}</div>
          </div>
          <div class="kv-item">
            <div class="kv-label">实付金额</div>
            <div class="kv-val num">${formatMoney(item.price_yuan)}</div>
          </div>
          <div class="kv-item">
            <div class="kv-label">日均使用成本</div>
            <div class="kv-val num">${formatDaily(item.daily_yuan)}</div>
          </div>
          <div class="kv-item">
            <div class="kv-label">保修期限</div>
            <div class="kv-val num">${item.warranty_months > 0 ? `${item.warranty_months} 个月（${escapeHtml(item.warranty_end_date)}）` : '无保修记录'}</div>
          </div>
          <div class="kv-item">
            <div class="kv-label">存放位置</div>
            <div class="kv-val">${escapeHtml(item.location_note || '未填写')}</div>
          </div>
          <div class="kv-item is-full">
            <div class="kv-label">序列号 SN</div>
            <div class="kv-val">
              <span class="mono">${escapeHtml(item.serial_no || '未记录')}</span>
              ${item.serial_no ? `<button type="button" class="copy-btn" data-copy="${escapeHtml(item.serial_no)}">复制 SN</button>` : ''}
            </div>
          </div>
          <div class="kv-item is-full">
            <div class="kv-label">订单号及备注</div>
            <div class="kv-val" style="font-weight:400;font-size:15px;">
              ${item.order_no ? `<span class="mono" style="font-size:14px;">${escapeHtml(item.order_no)}</span>` : ''}
              <span>${escapeHtml(item.notes || '无备注')}</span>
            </div>
          </div>
        </div>
      </section>

      <section>
        <h4 class="section-title">
          <span>全生命周期状态</span>
          <span class="num" style="font-size:14px;font-weight:500;color:var(--gray-11);">净成本 ${formatMoney(item.net_yuan)} · 服役 ${item.service_days} 天</span>
        </h4>
        <div class="lifecycle-box">
          <div class="seg-row" role="group" aria-label="物品状态">
            ${['active', 'idle', 'sold', 'scrapped'].map((st) => `
              <button type="button" class="seg-btn ${item.status === st ? 'is-active' : ''}" data-set-status="${st}" ${readOnly ? 'disabled' : ''}>${STATUS_LABEL[st]}</button>
            `).join('')}
          </div>
          ${item.status === 'sold' && !readOnly
            ? `<div class="resale-panel">
                <div>
                  <label class="field-label" for="resaleInput">转卖回血金额（元）</label>
                  <input id="resaleInput" class="field-input num" type="number" min="0" step="0.01" value="${item.resale_yuan || 0}">
                </div>
                <button type="button" class="btn-secondary" id="saveResaleBtn" style="height:44px;">保存回血价</button>
              </div>`
            : (item.status === 'sold' ? `<div style="margin-top:10px;font-size:14px;color:var(--gray-11);">转卖回血：${formatMoney(item.resale_yuan)}</div>` : '')}
        </div>
      </section>

      ${relationHtml}

      <section>
        <h4 class="section-title">一物一档原件目录</h4>
        <div class="archive-path-box">
          <span class="archive-path-text">${escapeHtml(archivePath)}</span>
          <button type="button" class="copy-btn" data-copy="${escapeHtml(archivePath)}">复制路径</button>
        </div>
        <div class="simple-list">${attListHtml}</div>
        ${readOnly
          ? `<div class="info-banner" style="margin-top:10px;">
              原件二进制文件仅存本机。出门需调取发票或说明书时，请在飞书私聊回复：
              <button type="button" class="copy-btn" style="margin-left:6px;" data-copy="发发票 ${escapeHtml(item.asset_code)}">复制「发发票 ${escapeHtml(item.asset_code)}」</button>
            </div>`
          : `<div class="upload-inline">
              <select id="attTypeSelect" class="field-select" style="width:auto;min-width:128px;height:40px;padding:6px 10px;font-size:14px;">
                ${ATT_TYPES.map((t) => `<option value="${t.code}">${t.label}</option>`).join('')}
              </select>
              <input id="attFileInput" type="file" hidden>
              <button type="button" class="btn-secondary" id="triggerAttUploadBtn">上传原件附件</button>
              ${hasOrderImg ? `<button type="button" class="btn-secondary" id="extractCoverBtn">从订单截封面</button>` : ''}
            </div>`}
      </section>

      <section>
        <h4 class="section-title">
          <span>操作速查卡</span>
          ${readOnly ? '' : `<button type="button" class="copy-btn" id="drawerManualBtn">${item.manual ? '编辑 / 补录' : '录入 / 提炼'}</button>`}
        </h4>
        ${manualHtml}
      </section>

      ${timelineHtml ? `<section><h4 class="section-title">档案事件轨迹</h4>${timelineHtml}</section>` : ''}
    `;

    if (!readOnly) {
      document.getElementById('drawerEditBtn').addEventListener('click', () => onEdit(item));
      document.getElementById('drawerManualBtn').addEventListener('click', () => onOpenManual(item));
      const addChildBtn = document.getElementById('drawerAddChildBtn');
      if (addChildBtn) addChildBtn.addEventListener('click', () => onAddChild(item));

      document.getElementById('drawerDeleteBtn').addEventListener('click', async () => {
        if (!window.confirm(`确认删除「${item.asset_code} ${item.name}」及其一物一档目录吗？`)) return;
        showToast('正在删除记录...', 'loading');
        try {
          await deleteItem(item.id);
          showToast(`已删除 ${item.asset_code}`, 'success', 2000);
          close();
          await onChanged(null);
        } catch (err) {
          showToast(err.message || '删除失败', 'error', 3000);
        }
      });

      const saveResaleBtn = document.getElementById('saveResaleBtn');
      if (saveResaleBtn) {
        saveResaleBtn.addEventListener('click', async () => {
          const val = document.getElementById('resaleInput').value || 0;
          showToast('正在更新回血金额...', 'loading');
          try {
            const res = await updateItem(item.id, { resale_yuan: val });
            renderDetail(res.data);
            showToast('已更新转卖回血并重算净成本', 'success', 1800);
            await onChanged(item.id, true);
          } catch (err) {
            showToast(err.message || '保存失败', 'error');
          }
        });
      }

      const triggerAttBtn = document.getElementById('triggerAttUploadBtn');
      const attFileInput = document.getElementById('attFileInput');
      triggerAttBtn.addEventListener('click', () => attFileInput.click());
      attFileInput.addEventListener('change', async () => {
        if (!attFileInput.files || !attFileInput.files[0]) return;
        const file = attFileInput.files[0];
        const attType = document.getElementById('attTypeSelect').value;
        attFileInput.value = '';
        showToast('正在上传并归档原件...', 'loading');
        try {
          await uploadAttachment(item.id, attType, file);
          showToast('原件已归档', 'success', 1800);
          await open(item.id);
          await onChanged(item.id, true);
        } catch (err) {
          showToast(err.message || '上传失败', 'error');
        }
      });

      const extractBtn = document.getElementById('extractCoverBtn');
      if (extractBtn) {
        extractBtn.addEventListener('click', async () => {
          extractBtn.disabled = true;
          showToast('正在从订单截图放大截取商品封面...', 'loading');
          try {
            await extractItemCover(item.id);
            showToast('已自动截取并设为橱窗封面', 'success', 2000);
            await open(item.id);
            await onChanged(item.id, true);
          } catch (err) {
            showToast(err.message || '截取封面失败', 'error', 2800);
          } finally {
            extractBtn.disabled = false;
          }
        });
      }

      bodyEl.querySelectorAll('[data-set-status]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const nextSt = btn.dataset.setStatus;
          if (nextSt === item.status) return;
          showToast('正在更新状态...', 'loading');
          try {
            const res = await updateItem(item.id, { status: nextSt });
            renderDetail(res.data);
            showToast(`已切换状态为「${STATUS_LABEL[nextSt]}」`, 'success', 1600);
            await onChanged(item.id, true);
          } catch (err) {
            showToast(err.message || '切换失败', 'error');
          }
        });
      });

      bodyEl.querySelectorAll('[data-del-att]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const attId = Number(btn.dataset.delAtt);
          if (!window.confirm('确认删除该原件附件吗？')) return;
          try {
            await deleteAttachment(attId);
            showToast('已删除附件', 'success', 1600);
            await open(item.id);
            await onChanged(item.id, true);
          } catch (err) {
            showToast(err.message || '删除附件失败', 'error');
          }
        });
      });
    }

    bodyEl.querySelectorAll('[data-jump-id]').forEach((btn) => {
      btn.addEventListener('click', () => open(Number(btn.dataset.jumpId)));
    });

    bodyEl.querySelectorAll('[data-copy]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        copyTextWithFeedback(btn.dataset.copy, btn);
      });
    });
  }

  badgesEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-copy]');
    if (btn) copyTextWithFeedback(btn.dataset.copy, btn);
  });

  async function open(itemId) {
    onSelectionChange(itemId);
    backdrop.classList.add('is-open');
    drawer.classList.add('is-open');
    try {
      const detail = await fetchItemDetail(itemId);
      renderDetail(detail);
    } catch (err) {
      showToast(err.message || '读取详情失败', 'error');
      close();
    }
  }

  backdrop.addEventListener('click', close);
  closeBtn.addEventListener('click', close);

  return { open, close, isOpen, getCurrentItem: () => currentItem };
}
