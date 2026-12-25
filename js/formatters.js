export const CATEGORIES = [
  { code: 'ALL', name: '全部品类' },
  { code: 'SM', name: '数码' },
  { code: 'JD', name: '家电' },
  { code: 'WJ', name: '玩具模型' },
  { code: 'JJ', name: '家居' },
  { code: 'YD', name: '运动' },
  { code: 'SH', name: '生活器物' },
  { code: 'SJ', name: '书籍' },
  { code: 'QT', name: '其他' }
];

export const STATUS_FILTERS = [
  { code: 'ALL', name: '全部状态' },
  { code: 'active', name: '在役' },
  { code: 'expiring', name: '保修临期' },
  { code: 'idle', name: '闲置' },
  { code: 'sold', name: '已转卖' }
];

export const STATUS_LABEL = {
  active: '在役',
  idle: '闲置',
  sold: '已转卖',
  scrapped: '已报废'
};

export const ATT_TYPES = [
  { code: 'invoice', label: '电子发票' },
  { code: 'order', label: '订单截图' },
  { code: 'warranty', label: '保修卡' },
  { code: 'manual_raw', label: '说明书原件' },
  { code: 'photo', label: '实物照片（设为橱窗封面）' },
  { code: 'other', label: '其他附件' }
];

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function highlightQuery(text, query) {
  const safeText = escapeHtml(text);
  const q = (query || '').trim();
  if (!q) return safeText;
  const escapedQ = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return safeText.replace(new RegExp(escapedQ, 'ig'), (m) => `<mark>${m}</mark>`);
}

export function formatMoney(yuan) {
  return `¥${Number(yuan || 0).toLocaleString('zh-CN', { maximumFractionDigits: 2 })}`;
}

export function formatDaily(yuan) {
  return `¥${Number(yuan || 0).toFixed(2)}/天`;
}

export function formatFileSize(bytes) {
  const n = Number(bytes || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function warrantyBadgeClass(state) {
  if (state === 'active') return 'status-ok';
  if (state === 'expiring') return 'status-warn';
  return 'status-muted';
}

let toastTimer = null;
export function showToast(text, mode = 'info', duration = 2200) {
  const el = document.getElementById('notchToast');
  if (!el) return;
  clearTimeout(toastTimer);
  el.className = 'notch-toast is-visible';
  if (mode === 'loading') {
    el.innerHTML = `<span class="toast-spinner" aria-hidden="true"></span><span>${escapeHtml(text)}</span>`;
    return;
  }
  if (mode === 'success') el.classList.add('is-success');
  if (mode === 'error') el.classList.add('is-error');
  el.textContent = text;
  toastTimer = setTimeout(() => {
    el.classList.remove('is-visible');
  }, duration);
}

export async function copyTextWithFeedback(text, btn) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
  } catch (_err) {
    // ignore clipboard restrictions
  }
  const orig = btn.dataset.origLabel || btn.textContent;
  btn.dataset.origLabel = orig;
  btn.classList.add('is-copied');
  btn.textContent = '已复制';
  showToast(`已复制：${text}`, 'success', 1500);
  setTimeout(() => {
    btn.classList.remove('is-copied');
    btn.textContent = orig;
  }, 1600);
}
