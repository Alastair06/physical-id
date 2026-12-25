import {
  getStaticHealth,
  getStaticItemDetail,
  isStaticMode,
  queryStaticItems
} from './vault.js';

function readOnlyReject() {
  return Promise.reject(new Error('手机网页镜像为只读模式，新增或修改请使用飞书口令或本地看板'));
}

async function requestJson(url, options = {}) {
  const resp = await fetch(url, options);
  let payload = null;
  try {
    payload = await resp.json();
  } catch (_err) {
    payload = null;
  }
  if (!resp.ok || (payload && payload.ok === false)) {
    const msg = (payload && (payload.error || payload.detail)) || `请求失败（HTTP ${resp.status}）`;
    const err = new Error(msg);
    err.status = resp.status;
    throw err;
  }
  return payload;
}

export function fetchHealth() {
  if (isStaticMode()) return Promise.resolve(getStaticHealth());
  return requestJson('/api/health').then((r) => r.data);
}

export function fetchItems(params = {}) {
  if (isStaticMode()) return Promise.resolve(queryStaticItems(params));
  const qs = new URLSearchParams();
  if (params.q) qs.set('q', params.q);
  if (params.category && params.category !== 'ALL') qs.set('category', params.category);
  if (params.status && params.status !== 'ALL') qs.set('status', params.status);
  if (params.has_manual) qs.set('has_manual', 'true');
  if (params.month) qs.set('month', params.month);
  return requestJson(`/api/items?${qs.toString()}`).then((r) => r.data);
}

export function fetchItemDetail(itemId) {
  if (isStaticMode()) return Promise.resolve(getStaticItemDetail(itemId));
  return requestJson(`/api/items/${itemId}`).then((r) => r.data);
}

export function createItem(payload) {
  if (isStaticMode()) return readOnlyReject();
  return requestJson('/api/items', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
}

export function updateItem(itemId, payload) {
  if (isStaticMode()) return readOnlyReject();
  return requestJson(`/api/items/${itemId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
}

export function deleteItem(itemId) {
  if (isStaticMode()) return readOnlyReject();
  return requestJson(`/api/items/${itemId}`, { method: 'DELETE' });
}

export function uploadAttachment(itemId, attType, file) {
  if (isStaticMode()) return readOnlyReject();
  const fd = new FormData();
  fd.append('att_type', attType);
  fd.append('file', file);
  return requestJson(`/api/items/${itemId}/attachments`, { method: 'POST', body: fd });
}

export function extractItemCover(itemId) {
  if (isStaticMode()) return readOnlyReject();
  return requestJson(`/api/items/${itemId}/extract-cover`, { method: 'POST' });
}

export function deleteAttachment(attId) {
  if (isStaticMode()) return readOnlyReject();
  return requestJson(`/api/attachments/${attId}`, { method: 'DELETE' });
}

export function saveManual(itemId, payload) {
  if (isStaticMode()) return readOnlyReject();
  return requestJson(`/api/items/${itemId}/manual`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
}

export function parseOrderFile(file) {
  if (isStaticMode()) return readOnlyReject();
  const fd = new FormData();
  fd.append('file', file);
  return requestJson('/api/ai/parse-order', { method: 'POST', body: fd });
}

export function parseManualFile(file) {
  if (isStaticMode()) return readOnlyReject();
  const fd = new FormData();
  fd.append('file', file);
  return requestJson('/api/ai/parse-manual', { method: 'POST', body: fd });
}

export function importCsvFile(file, dryRun = true) {
  if (isStaticMode()) return readOnlyReject();
  const fd = new FormData();
  fd.append('dry_run', dryRun ? 'true' : 'false');
  fd.append('file', file);
  return requestJson(`/api/import/csv?dry_run=${dryRun ? 'true' : 'false'}`, { method: 'POST', body: fd });
}
