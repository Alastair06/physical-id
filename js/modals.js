import {
  createItem,
  importCsvFile,
  parseManualFile,
  parseOrderFile,
  saveManual,
  updateItem
} from './api.js';
import { CATEGORIES, escapeHtml, showToast } from './formatters.js';

function bindDropzone(zoneEl, inputEl, onFile) {
  zoneEl.addEventListener('click', () => inputEl.click());
  inputEl.addEventListener('change', () => {
    if (inputEl.files && inputEl.files[0]) {
      onFile(inputEl.files[0]);
      inputEl.value = '';
    }
  });
  ['dragenter', 'dragover'].forEach((evt) => {
    zoneEl.addEventListener(evt, (e) => {
      e.preventDefault();
      zoneEl.classList.add('is-dragover');
    });
  });
  ['dragleave', 'drop'].forEach((evt) => {
    zoneEl.addEventListener(evt, (e) => {
      e.preventDefault();
      zoneEl.classList.remove('is-dragover');
    });
  });
  zoneEl.addEventListener('drop', (e) => {
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) onFile(file);
  });
}

export function createModalsController({ getParentOptions, getTodayIso, onChanged }) {
  const itemBackdrop = document.getElementById('itemModalBackdrop');
  const itemTitle = document.getElementById('itemModalTitle');
  const itemBody = document.getElementById('itemModalBody');
  const itemFooter = document.getElementById('itemModalFooter');

  const manualBackdrop = document.getElementById('manualModalBackdrop');
  const manualTitle = document.getElementById('manualModalTitle');
  const manualBody = document.getElementById('manualModalBody');
  const manualFooter = document.getElementById('manualModalFooter');

  const csvBackdrop = document.getElementById('csvModalBackdrop');
  const csvBody = document.getElementById('csvModalBody');
  const csvFooter = document.getElementById('csvModalFooter');

  let itemModalState = { mode: 'create', editId: null, stagingId: '', stagingAttType: 'order', coverStagingId: '' };
  let manualModalState = { itemId: null, stagingId: '', sourceModel: 'manual' };
  let csvModalState = { file: null, preview: null };

  function closeItemModal() { itemBackdrop.classList.remove('is-open'); }
  function closeManualModal() { manualBackdrop.classList.remove('is-open'); }
  function closeCsvModal() { csvBackdrop.classList.remove('is-open'); }

  function closeAnyModal() {
    if (csvBackdrop.classList.contains('is-open')) { closeCsvModal(); return true; }
    if (manualBackdrop.classList.contains('is-open')) { closeManualModal(); return true; }
    if (itemBackdrop.classList.contains('is-open')) { closeItemModal(); return true; }
    return false;
  }

  function renderItemFormFields(data = {}, isEdit = false) {
    const parentOpts = getParentOptions(isEdit ? data.id : null);
    const catOpts = CATEGORIES.filter((c) => c.code !== 'ALL');
    const selectedParent = data.parent_id ? String(data.parent_id) : '';
    const today = getTodayIso();

    return `
      <div class="form-grid">
        <div class="form-field is-full">
          <label class="field-label" for="fName">物品名称（必填）</label>
          <input id="fName" class="field-input" type="text" placeholder="例如：索尼 XR-75X90L 75寸液晶电视" value="${escapeHtml(data.name || '')}">
        </div>
        <div class="form-field">
          <label class="field-label" for="fCategory">品类代码</label>
          <select id="fCategory" class="field-select">
            ${catOpts.map((c) => `<option value="${c.code}" ${data.category === c.code ? 'selected' : ''}>${c.code} ${c.name}</option>`).join('')}
          </select>
        </div>
        <div class="form-field">
          <label class="field-label" for="fParent">挂载主件（子配件可选）</label>
          <select id="fParent" class="field-select" ${isEdit ? 'disabled' : ''}>
            <option value="">作为独立主件</option>
            ${parentOpts.map((p) => `<option value="${p.id}" ${selectedParent === String(p.id) ? 'selected' : ''}>${escapeHtml(p.asset_code)} ${escapeHtml(p.name)}</option>`).join('')}
          </select>
        </div>
        <div class="form-field">
          <label class="field-label" for="fBrand">品牌型号</label>
          <input id="fBrand" class="field-input" type="text" placeholder="例如：Nintendo HEG-001" value="${escapeHtml(data.brand_model || '')}">
        </div>
        <div class="form-field">
          <label class="field-label" for="fDate">购买日期</label>
          <input id="fDate" class="field-input num" type="date" value="${escapeHtml(data.purchase_date || today)}">
        </div>
        <div class="form-field">
          <label class="field-label" for="fChannel">购买渠道</label>
          <input id="fChannel" class="field-input" type="text" placeholder="京东自营 / Apple 官方商城" value="${escapeHtml(data.purchase_channel || '')}">
        </div>
        <div class="form-field">
          <label class="field-label" for="fPrice">实付金额（元）</label>
          <input id="fPrice" class="field-input num" type="number" min="0" step="0.01" value="${data.price_yuan ?? ''}">
        </div>
        <div class="form-field">
          <label class="field-label" for="fWarranty">保修月数（0 为无记录）</label>
          <input id="fWarranty" class="field-input num" type="number" min="0" step="1" value="${data.warranty_months ?? 12}">
        </div>
        <div class="form-field">
          <label class="field-label" for="fSerial">序列号 SN</label>
          <input id="fSerial" class="field-input mono" type="text" value="${escapeHtml(data.serial_no || '')}">
        </div>
        <div class="form-field">
          <label class="field-label" for="fOrder">订单号</label>
          <input id="fOrder" class="field-input mono" type="text" value="${escapeHtml(data.order_no || '')}">
        </div>
        <div class="form-field">
          <label class="field-label" for="fLocation">存放位置</label>
          <input id="fLocation" class="field-input" type="text" placeholder="例如：客厅电视柜" value="${escapeHtml(data.location_note || '')}">
        </div>
        <div class="form-field is-full">
          <label class="field-label" for="fNotes">备注说明</label>
          <textarea id="fNotes" class="field-textarea" rows="2" placeholder="可选：记录赠品、安装情况、购买背景等">${escapeHtml(data.notes || '')}</textarea>
        </div>
      </div>
    `;
  }

  function readItemFormPayload() {
    return {
      name: document.getElementById('fName').value.trim(),
      category: document.getElementById('fCategory').value,
      parent_id: document.getElementById('fParent').value || null,
      brand_model: document.getElementById('fBrand').value.trim(),
      purchase_date: document.getElementById('fDate').value,
      purchase_channel: document.getElementById('fChannel').value.trim(),
      price_yuan: document.getElementById('fPrice').value || 0,
      warranty_months: Number(document.getElementById('fWarranty').value || 0),
      serial_no: document.getElementById('fSerial').value.trim(),
      order_no: document.getElementById('fOrder').value.trim(),
      location_note: document.getElementById('fLocation').value.trim(),
      notes: document.getElementById('fNotes').value.trim()
    };
  }

  function openCreateModal(preset = {}) {
    itemModalState = { mode: 'create', editId: null, stagingId: '', stagingAttType: 'order', coverStagingId: '' };
    itemTitle.textContent = preset.parent_id ? '新增子配件' : '新增物品';
    itemBody.innerHTML = `
      <div id="orderDropzone" class="dropzone">
        <input id="orderFileInput" type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,.txt,.md" hidden>
        <strong>拖入订单截图或电子发票 PDF 自动识别</strong>
        <span>点击选择文件或直接拖拽至此，订单截图将自动截取放大商品封面</span>
      </div>
      <div id="orderParseBanner" class="info-banner" style="display:none;"></div>
      <div id="orderCoverPreview" class="cover-preview-box" hidden></div>
      <div id="itemFormWrap">${renderItemFormFields({ category: 'SM', warranty_months: 12, ...preset }, false)}</div>
    `;
    itemFooter.innerHTML = `
      <button type="button" class="btn-secondary" id="cancelItemModalBtn">取消</button>
      <button type="button" class="btn-primary" id="submitItemModalBtn">确认建档入库</button>
    `;

    bindDropzone(
      document.getElementById('orderDropzone'),
      document.getElementById('orderFileInput'),
      async (file) => {
        const banner = document.getElementById('orderParseBanner');
        banner.style.display = 'block';
        banner.className = 'info-banner';
        banner.textContent = `正在识别「${file.name}」，请稍候...`;
        showToast('正在解析凭证...', 'loading');
        try {
          const res = await parseOrderFile(file);
          const data = res.data;
          itemModalState.stagingId = data.staging_id;
          itemModalState.stagingAttType = file.name.toLowerCase().endsWith('.pdf') ? 'invoice' : 'order';
          itemModalState.coverStagingId = data.cover_staging_id || '';
          const coverBox = document.getElementById('orderCoverPreview');
          if (coverBox) {
            if (data.cover_staging_id && data.cover_preview_url) {
              coverBox.hidden = false;
              coverBox.innerHTML = `
                <img class="cover-preview-thumb" src="${escapeHtml(data.cover_preview_url)}" alt="自动截取的商品封面">
                <div class="cover-preview-info">
                  <strong>已自动截取放大商品封面（600×600）</strong>
                  <label class="cover-preview-check">
                    <input id="saveAutoCoverChk" type="checkbox" checked>
                    <span>建档时同时设为橱窗封面</span>
                  </label>
                </div>
              `;
            } else {
              coverBox.hidden = true;
              coverBox.innerHTML = '';
            }
          }
          const merged = {
            ...data.fields,
            parent_id: document.getElementById('fParent').value || preset.parent_id || ''
          };
          document.getElementById('itemFormWrap').innerHTML = renderItemFormFields(merged, false);
          banner.className = data.degraded ? 'confirm-banner' : 'info-banner';
          banner.textContent = `${data.message}（原件「${data.orig_filename}」将在点击确认建档后自动归档）`;
          showToast(data.degraded ? '已暂存原件，请人工核对' : '识别完成，请核对字段', 'success', 2200);
        } catch (err) {
          banner.className = 'confirm-banner';
          banner.textContent = err.message || '识别失败，请直接手工填写。';
          showToast(err.message || '识别失败', 'error');
        }
      }
    );

    document.getElementById('cancelItemModalBtn').addEventListener('click', closeItemModal);
    document.getElementById('submitItemModalBtn').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const payload = readItemFormPayload();
      if (!payload.name) {
        showToast('请先填写物品名称', 'error');
        document.getElementById('fName').focus();
        return;
      }
      if (itemModalState.stagingId) {
        payload.staging_id = itemModalState.stagingId;
        payload.staging_att_type = itemModalState.stagingAttType;
      }
      const coverChk = document.getElementById('saveAutoCoverChk');
      if (itemModalState.coverStagingId && (!coverChk || coverChk.checked)) {
        payload.cover_staging_id = itemModalState.coverStagingId;
      }
      btn.disabled = true;
      showToast('正在建档并创建目录...', 'loading');
      try {
        const res = await createItem(payload);
        closeItemModal();
        showToast(`已分配 ${res.data.asset_code} 并入库`, 'success', 2400);
        await onChanged(res.data.id);
      } catch (err) {
        showToast(err.message || '建档失败', 'error');
      } finally {
        btn.disabled = false;
      }
    });

    itemBackdrop.classList.add('is-open');
  }

  function openEditModal(item) {
    itemModalState = { mode: 'edit', editId: item.id, stagingId: '', stagingAttType: 'order' };
    itemTitle.textContent = `编辑 ${item.asset_code}`;
    itemBody.innerHTML = `<div id="itemFormWrap">${renderItemFormFields(item, true)}</div>`;
    itemFooter.innerHTML = `
      <button type="button" class="btn-secondary" id="cancelItemModalBtn">取消</button>
      <button type="button" class="btn-primary" id="submitItemModalBtn">保存修改</button>
    `;
    document.getElementById('cancelItemModalBtn').addEventListener('click', closeItemModal);
    document.getElementById('submitItemModalBtn').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const payload = readItemFormPayload();
      delete payload.parent_id;
      if (!payload.name) {
        showToast('物品名称不能为空', 'error');
        return;
      }
      btn.disabled = true;
      showToast('正在保存更新...', 'loading');
      try {
        await updateItem(item.id, payload);
        closeItemModal();
        showToast('已保存档案更新', 'success', 1800);
        await onChanged(item.id);
      } catch (err) {
        showToast(err.message || '保存失败', 'error');
      } finally {
        btn.disabled = false;
      }
    });
    itemBackdrop.classList.add('is-open');
  }

  function openManualModal(item) {
    const existing = item.manual || {};
    manualModalState = {
      itemId: item.id,
      stagingId: '',
      sourceModel: existing.source_model || 'manual'
    };
    manualTitle.textContent = `${item.asset_code} 操作速查卡`;
    manualBody.innerHTML = `
      <div id="manualDropzone" class="dropzone">
        <input id="manualFileInput" type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,.txt,.md" hidden>
        <strong>拖入纸质说明书关键页拍照或官网 PDF</strong>
        <span>自动提炼操作要点、复位指引、故障码与保养事项，同时归档原件</span>
      </div>
      <div id="manualParseBanner" class="info-banner" style="display:none;"></div>
      <div class="form-grid">
        <div class="form-field is-full">
          <label class="field-label" for="mTitle">速查卡标题</label>
          <input id="mTitle" class="field-input" type="text" value="${escapeHtml(existing.title || `${item.name} 操作速查卡`)}">
        </div>
        <div class="form-field is-full">
          <label class="field-label" for="mQuick">常用操作要点</label>
          <textarea id="mQuick" class="field-textarea" rows="3" placeholder="每条一行，例如：- 长按电源键 5 秒重启">${escapeHtml(existing.quick_ops_md || '')}</textarea>
        </div>
        <div class="form-field is-full">
          <label class="field-label" for="mReset">复位及重配指引</label>
          <textarea id="mReset" class="field-textarea" rows="2" placeholder="可选：记录恢复出厂、蓝牙重配步骤">${escapeHtml(existing.reset_guide_md || '')}</textarea>
        </div>
        <div class="form-field is-full">
          <label class="field-label" for="mFault">指示灯及故障码</label>
          <textarea id="mFault" class="field-textarea" rows="3" placeholder="可选：例如：- 红灯闪烁：水箱未插到底">${escapeHtml(existing.fault_codes_md || '')}</textarea>
        </div>
        <div class="form-field is-full">
          <label class="field-label" for="mCare">清洗保养注意</label>
          <textarea id="mCare" class="field-textarea" rows="2" placeholder="可选：除垢周期、清洗禁忌">${escapeHtml(existing.care_tips_md || '')}</textarea>
        </div>
      </div>
    `;
    manualFooter.innerHTML = `
      <button type="button" class="btn-secondary" id="cancelManualModalBtn">取消</button>
      <button type="button" class="btn-primary" id="submitManualModalBtn">保存并写入速查卡.md</button>
    `;

    bindDropzone(
      document.getElementById('manualDropzone'),
      document.getElementById('manualFileInput'),
      async (file) => {
        const banner = document.getElementById('manualParseBanner');
        banner.style.display = 'block';
        banner.className = 'info-banner';
        banner.textContent = `正在提炼「${file.name}」，请稍候...`;
        showToast('正在提炼说明书要点...', 'loading');
        try {
          const res = await parseManualFile(file);
          const data = res.data;
          manualModalState.stagingId = data.staging_id;
          manualModalState.sourceModel = data.source_model || 'ai_vision';
          if (data.manual.title) document.getElementById('mTitle').value = data.manual.title;
          if (data.manual.quick_ops_md) document.getElementById('mQuick').value = data.manual.quick_ops_md;
          if (data.manual.reset_guide_md) document.getElementById('mReset').value = data.manual.reset_guide_md;
          if (data.manual.fault_codes_md) document.getElementById('mFault').value = data.manual.fault_codes_md;
          if (data.manual.care_tips_md) document.getElementById('mCare').value = data.manual.care_tips_md;
          banner.className = data.degraded ? 'confirm-banner' : 'info-banner';
          banner.textContent = `${data.message}（原件「${data.orig_filename}」将在保存后自动归档）`;
          showToast(data.degraded ? '原件已暂存，请手工补充要点' : '说明书提炼完成', 'success', 2200);
        } catch (err) {
          banner.className = 'confirm-banner';
          banner.textContent = err.message || '提炼失败，可手工输入。';
          showToast(err.message || '提炼失败', 'error');
        }
      }
    );

    document.getElementById('cancelManualModalBtn').addEventListener('click', closeManualModal);
    document.getElementById('submitManualModalBtn').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      showToast('正在保存操作速查卡...', 'loading');
      try {
        await saveManual(manualModalState.itemId, {
          title: document.getElementById('mTitle').value.trim(),
          quick_ops_md: document.getElementById('mQuick').value.trim(),
          reset_guide_md: document.getElementById('mReset').value.trim(),
          fault_codes_md: document.getElementById('mFault').value.trim(),
          care_tips_md: document.getElementById('mCare').value.trim(),
          source_model: manualModalState.sourceModel,
          staging_id: manualModalState.stagingId
        });
        closeManualModal();
        showToast('操作速查卡已落盘并入库索引', 'success', 2400);
        await onChanged(manualModalState.itemId);
      } catch (err) {
        showToast(err.message || '保存速查卡失败', 'error');
      } finally {
        btn.disabled = false;
      }
    });

    manualBackdrop.classList.add('is-open');
  }

  function renderCsvModalBody() {
    const preview = csvModalState.preview;
    let previewHtml = '';
    if (preview) {
      const errHtml = preview.errors && preview.errors.length
        ? `<div class="confirm-banner">发现 ${preview.errors.length} 行异常：${preview.errors.slice(0, 5).map((e) => `第 ${e.line} 行 ${escapeHtml(e.message)}`).join('；')}</div>`
        : '';
      const tableHtml = preview.preview_rows && preview.preview_rows.length
        ? `<div class="preview-table-wrap">
            <table class="preview-table">
              <thead><tr><th>行</th><th>物品名称</th><th>品类</th><th>主件</th><th>购买日期</th><th>渠道</th><th>实付</th></tr></thead>
              <tbody>
                ${preview.preview_rows.map((r) => `
                  <tr>
                    <td class="num">${r.line}</td>
                    <td>${escapeHtml(r.name)}</td>
                    <td class="mono">${escapeHtml(r.category)}</td>
                    <td class="mono">${escapeHtml(r.parent_code || '-')}</td>
                    <td class="num">${escapeHtml(r.purchase_date)}</td>
                    <td>${escapeHtml(r.purchase_channel)}</td>
                    <td class="num">¥${escapeHtml(r.price_yuan)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>`
        : '';
      previewHtml = `
        <div class="info-banner">预检完成：可导入 <strong>${preview.valid_count}</strong> 行，异常 <strong>${preview.error_count}</strong> 行。</div>
        ${errHtml}
        ${tableHtml}
      `;
    }

    csvBody.innerHTML = `
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <a class="btn-secondary" href="/api/export/csv-template" download>下载标准导入模板</a>
        <a class="btn-secondary" href="/api/export/csv" download>导出当前全量台账</a>
      </div>
      <div id="csvDropzone" class="dropzone">
        <input id="csvFileInput" type="file" accept=".csv,text/csv" hidden>
        <strong>${csvModalState.file ? `已选择：${escapeHtml(csvModalState.file.name)}` : '选择或拖入 UTF-8 CSV 文件预检'}</strong>
        <span>建议先使用上方标准模板整理，导入前自动执行试算预检</span>
      </div>
      ${previewHtml}
    `;

    csvFooter.innerHTML = `
      <button type="button" class="btn-secondary" id="cancelCsvModalBtn">关闭</button>
      <button type="button" class="btn-primary" id="confirmCsvImportBtn" ${preview && preview.valid_count > 0 ? '' : 'disabled'}>确认批量导入</button>
    `;

    bindDropzone(
      document.getElementById('csvDropzone'),
      document.getElementById('csvFileInput'),
      async (file) => {
        csvModalState.file = file;
        showToast('正在预检 CSV...', 'loading');
        try {
          const res = await importCsvFile(file, true);
          csvModalState.preview = res.data;
          showToast(`预检完成：可导入 ${res.data.valid_count} 行`, 'success', 1800);
          renderCsvModalBody();
        } catch (err) {
          csvModalState.preview = null;
          showToast(err.message || 'CSV 预检失败', 'error');
          renderCsvModalBody();
        }
      }
    );

    document.getElementById('cancelCsvModalBtn').addEventListener('click', closeCsvModal);
    document.getElementById('confirmCsvImportBtn').addEventListener('click', async (e) => {
      if (!csvModalState.file) return;
      const btn = e.currentTarget;
      btn.disabled = true;
      showToast('正在批量导入台账...', 'loading');
      try {
        const res = await importCsvFile(csvModalState.file, false);
        const imported = res.data.imported_count || 0;
        const errs = res.data.error_count || 0;
        closeCsvModal();
        showToast(`成功导入 ${imported} 项${errs ? `（跳过 ${errs} 项异常）` : ''}`, 'success', 2600);
        await onChanged(null);
      } catch (err) {
        showToast(err.message || '批量导入失败', 'error');
      } finally {
        btn.disabled = false;
      }
    });
  }

  function openCsvModal() {
    csvModalState = { file: null, preview: null };
    renderCsvModalBody();
    csvBackdrop.classList.add('is-open');
  }

  document.getElementById('closeItemModalBtn').addEventListener('click', closeItemModal);
  document.getElementById('closeManualModalBtn').addEventListener('click', closeManualModal);
  document.getElementById('closeCsvModalBtn').addEventListener('click', closeCsvModal);

  [
    [itemBackdrop, closeItemModal],
    [manualBackdrop, closeManualModal],
    [csvBackdrop, closeCsvModal]
  ].forEach(([bd, fn]) => {
    bd.addEventListener('click', (e) => {
      if (e.target === bd) fn();
    });
  });

  return {
    openCreateModal,
    openEditModal,
    openManualModal,
    openCsvModal,
    closeAnyModal
  };
}
