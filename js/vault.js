/* 端到端加密静态镜像层（PBKDF2-SHA256 + AES-256-GCM 浏览器内存解密及实时只读检索） */

const SESSION_KEY = "physical_id_vault_session_v1";
const CATEGORY_NAMES = {
  SM: "数码",
  JD: "家电",
  JJ: "家居",
  YD: "运动",
  WJ: "玩具模型",
  SH: "生活器物",
  SJ: "书籍",
  QT: "其他",
};
const STATUS_LABELS = {
  active: "在役",
  idle: "闲置",
  sold: "已转卖",
  scrapped: "已报废",
};

let vaultData = null;
let cachedEncObj = null;

export function isStaticMode() {
  const meta = document.querySelector('meta[name="physical-app-mode"]');
  return meta?.content === "static";
}

function b64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function bytesToB64(bytes) {
  let bin = "";
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i += 1) {
    bin += String.fromCharCode(arr[i]);
  }
  return btoa(bin);
}

async function deriveKey(passphrase, saltBytes, iterations = 310000) {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    "raw",
    enc.encode(passphrase),
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: saltBytes, iterations, hash: "SHA-256" },
    baseKey,
    { name: "AES-GCM", length: 256 },
    true,
    ["decrypt"]
  );
}

async function importRawAesKey(keyB64) {
  return crypto.subtle.importKey(
    "raw",
    b64ToBytes(keyB64),
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );
}

async function decryptVaultWithKey(encObj, aesKey) {
  const iv = b64ToBytes(encObj.iv);
  const cipher = b64ToBytes(encObj.ciphertext);
  const plainBuf = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, aesKey, cipher);
  return JSON.parse(new TextDecoder().decode(plainBuf));
}

function saveSessionKey(keyB64, rememberPermanent) {
  try {
    sessionStorage.setItem(SESSION_KEY, keyB64);
    if (rememberPermanent) {
      localStorage.setItem(SESSION_KEY, JSON.stringify({ keyB64, permanent: true }));
    } else {
      localStorage.removeItem(SESSION_KEY);
    }
  } catch (_) {}
}

function loadStoredKeyB64() {
  try {
    const s = sessionStorage.getItem(SESSION_KEY);
    if (s) return s;
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return "";
    const parsed = JSON.parse(raw);
    if (parsed?.keyB64 && parsed.permanent) return parsed.keyB64;
    localStorage.removeItem(SESSION_KEY);
  } catch (_) {}
  return "";
}

async function fetchEncryptedVault() {
  if (cachedEncObj) return cachedEncObj;
  const resp = await fetch("./data/vault.enc.json", { cache: "no-store" });
  if (!resp.ok) throw new Error(`无法读取加密档案文件（HTTP ${resp.status}）`);
  const obj = await resp.json();
  cachedEncObj = obj;
  return obj;
}

export function lockVault() {
  vaultData = null;
  try {
    sessionStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(SESSION_KEY);
  } catch (_) {}
  window.location.reload();
}

export function getSnapshotGeneratedAt() {
  return (vaultData && vaultData.generated_at) || (cachedEncObj && cachedEncObj.generated_at) || "";
}

export function isVaultEncrypted() {
  return Boolean(cachedEncObj && cachedEncObj.alg !== "NONE");
}

function escapeMsg(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function ensureVaultUnlocked() {
  const lockEl = document.getElementById("vault-lock-screen");
  if (!isStaticMode()) {
    lockEl?.classList.add("is-hidden");
    return { generatedAt: "" };
  }

  let encObj;
  try {
    encObj = await fetchEncryptedVault();
  } catch (err) {
    if (lockEl) {
      lockEl.classList.remove("is-hidden");
      lockEl.innerHTML = `<div class="vault-lock-card">
        <h2 class="vault-lock-title">实物ID 手机只读镜像</h2>
        <div class="vault-lock-error">${escapeMsg(err.message)}</div>
      </div>`;
    }
    throw err;
  }

  // 调试阶段免加密直开模式
  if (encObj && encObj.alg === "NONE" && encObj.plain) {
    vaultData = encObj.plain;
    lockEl?.classList.add("is-hidden");
    return { generatedAt: getSnapshotGeneratedAt() };
  }

  const stored = loadStoredKeyB64();
  if (stored) {
    try {
      const aesKey = await importRawAesKey(stored);
      vaultData = await decryptVaultWithKey(encObj, aesKey);
      lockEl?.classList.add("is-hidden");
      return { generatedAt: getSnapshotGeneratedAt() };
    } catch (_) {
      try {
        sessionStorage.removeItem(SESSION_KEY);
        localStorage.removeItem(SESSION_KEY);
      } catch (__) {}
    }
  }

  if (!lockEl) throw new Error("缺少解锁屏容器");
  lockEl.classList.remove("is-hidden");
  const metaTime = encObj.generated_at ? `快照更新：${escapeMsg(encObj.generated_at)}` : "本地浏览器内存解密";
  lockEl.innerHTML = `
    <div class="vault-lock-card">
      <div class="vault-lock-brand">
        <div class="brand-mark" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="5" width="18" height="14" rx="2"></rect>
            <path d="M7 9h6"></path>
            <path d="M7 13h4"></path>
            <path d="M16 10v4"></path>
            <path d="M18 9v6"></path>
          </svg>
        </div>
        <span>实物ID</span>
      </div>
      <h2 class="vault-lock-title">解锁家庭耐用品档案</h2>
      <p class="vault-lock-desc">本页仅含端到端加密文字快照（发票原件留存本地），输入口令后在当前设备内存中解密查阅。${metaTime}</p>
      <form id="vaultUnlockForm" class="vault-lock-form">
        <label class="field-label" for="vaultPassInput">访问口令</label>
        <input id="vaultPassInput" class="field-input" type="password" autocomplete="current-password" placeholder="请输入本机 .env 中的口令" required>
        <label class="vault-remember">
          <input id="vaultRememberChk" type="checkbox" checked>
          <span>在这台设备上记住解锁状态</span>
        </label>
        <div id="vaultLockError" class="vault-lock-error" hidden></div>
        <button id="vaultUnlockBtn" class="btn-primary vault-unlock-btn" type="submit">解锁查阅</button>
      </form>
      <p class="vault-lock-foot">出门如需录入新物件或获取电子发票原件，请直接发飞书私聊口令。</p>
    </div>
  `;

  return new Promise((resolve) => {
    const form = document.getElementById("vaultUnlockForm");
    const input = document.getElementById("vaultPassInput");
    const remember = document.getElementById("vaultRememberChk");
    const errEl = document.getElementById("vaultLockError");
    const btn = document.getElementById("vaultUnlockBtn");

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const pass = (input.value || "").trim();
      if (!pass) return;
      errEl.hidden = true;
      btn.disabled = true;
      btn.textContent = "正在解密...";
      try {
        const salt = b64ToBytes(encObj.salt);
        const iterations = Number(encObj.iterations || 310000);
        const aesKey = await deriveKey(pass, salt, iterations);
        const decoded = await decryptVaultWithKey(encObj, aesKey);
        const rawKey = await crypto.subtle.exportKey("raw", aesKey);
        saveSessionKey(bytesToB64(rawKey), Boolean(remember.checked));
        vaultData = decoded;
        lockEl.classList.add("is-hidden");
        resolve({ generatedAt: getSnapshotGeneratedAt() });
      } catch (_) {
        errEl.textContent = "口令不正确或密文已更新，请核对后重试。";
        errEl.hidden = false;
        btn.disabled = false;
        btn.textContent = "解锁查阅";
        input.focus();
        input.select();
      }
    });
  });
}

/* Pure frontend realtime calculation matching backend/domain.py */
function todayIsoLocal() {
  const dt = new Date();
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseIso(iso) {
  const [y, m, d] = String(iso).split("-").map(Number);
  return new Date(y, m - 1, d);
}

function addMonthsClamped(iso, months) {
  const [y, m, d] = String(iso).split("-").map(Number);
  const total = m - 1 + Number(months);
  const ny = y + Math.floor(total / 12);
  const nm = ((total % 12) + 12) % 12;
  const lastDay = new Date(ny, nm + 1, 0).getDate();
  const dt = new Date(ny, nm, Math.min(d, lastDay));
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

function diffDays(startIso, endIso) {
  return Math.round((parseIso(endIso) - parseIso(startIso)) / 86400000);
}

function computeWarranty(purchaseDate, warrantyMonths, todayIso) {
  const months = Number(warrantyMonths || 0);
  if (months <= 0) {
    return {
      warranty_state: "none",
      warranty_label: "无保修记录",
      warranty_sub: "未填写保修期",
      warranty_end_date: null,
      warranty_days_left: null,
    };
  }
  const endIso = addMonthsClamped(purchaseDate, months);
  const left = diffDays(todayIso, endIso);
  if (left < 0) {
    return { warranty_state: "expired", warranty_label: "已过保", warranty_sub: `${endIso} 到期`, warranty_end_date: endIso, warranty_days_left: left };
  }
  if (left <= 30) {
    return { warranty_state: "expiring", warranty_label: left === 0 ? "今日到期" : `临期 ${left} 天`, warranty_sub: `${endIso} 到期`, warranty_end_date: endIso, warranty_days_left: left };
  }
  return { warranty_state: "active", warranty_label: "在保", warranty_sub: `剩 ${left} 天`, warranty_end_date: endIso, warranty_days_left: left };
}

function computeCost(item, todayIso) {
  const endIso = (item.status === "sold" || item.status === "scrapped") && item.disposed_date ? item.disposed_date : todayIso;
  const serviceDays = Math.max(1, diffDays(item.purchase_date, endIso) + 1);
  const netCents = item.status === "sold" ? item.price_cents - (item.resale_cents || 0) : item.price_cents;
  return {
    service_days: serviceDays,
    net_cents: netCents,
    net_yuan: Math.round(netCents) / 100,
    daily_yuan: Math.round((netCents / serviceDays)) / 100,
  };
}

function extractSnippet(manualText, q) {
  const text = String(manualText || "").replace(/#/g, "").replace(/\s+/g, " ").trim();
  const query = String(q || "").trim();
  if (!text || !query) return "";
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx < 0) return "";
  const start = Math.max(0, idx - 18);
  const end = Math.min(text.length, idx + query.length + 38);
  return `${start > 0 ? "..." : ""}${text.slice(start, end)}${end < text.length ? "..." : ""}`;
}

function hydrateItem(raw, todayIso, query, childCounts) {
  const w = computeWarranty(raw.purchase_date, raw.warranty_months, todayIso);
  const c = computeCost(raw, todayIso);
  const manualText = raw.manual ? (raw.manual.full_markdown || "") : "";
  const snippet = query ? extractSnippet(manualText, query) : "";
  return {
    ...raw,
    category_name: raw.category_name || CATEGORY_NAMES[raw.category] || raw.category,
    status_label: raw.status_label || STATUS_LABELS[raw.status] || raw.status,
    price_yuan: Math.round(raw.price_cents || 0) / 100,
    resale_yuan: Math.round(raw.resale_cents || 0) / 100,
    child_count: childCounts.get(raw.id) || 0,
    attachment_count: (raw.attachments || []).length,
    cover_attachment_id: null,
    has_manual: Boolean(manualText.trim()),
    hit_manual: Boolean(snippet),
    manual_snippet: snippet,
    ...w,
    ...c,
  };
}

export function getStaticHealth() {
  const rawItems = (vaultData && vaultData.items) || [];
  return {
    status: "ok",
    version: "1.1.0-static",
    mode: "static",
    generated_at: getSnapshotGeneratedAt(),
    item_count: rawItems.length,
    manual_count: rawItems.filter((x) => Boolean(x.manual && x.manual.full_markdown)).length,
    today: todayIsoLocal(),
    lan_url: "",
  };
}

export function queryStaticItems(params = {}) {
  const rawItems = (vaultData && vaultData.items) || [];
  const todayIso = todayIsoLocal();
  const q = String(params.q || "").trim();
  const ql = q.toLowerCase();
  const cat = String(params.category || "ALL").toUpperCase();
  const st = String(params.status || "ALL").toLowerCase();
  const manualOnly = Boolean(params.has_manual);
  const monthFilter = String(params.month || "").trim();

  const childCounts = new Map();
  rawItems.forEach((r) => {
    if (r.parent_id) childCounts.set(r.parent_id, (childCounts.get(r.parent_id) || 0) + 1);
  });

  const hydrated = rawItems
    .map((r) => hydrateItem(r, todayIso, q, childCounts))
    .sort((a, b) => (b.purchase_date.localeCompare(a.purchase_date) || b.id - a.id));

  const activeItems = hydrated.filter((x) => x.status === "active");
  const activeValueCents = activeItems.reduce((s, x) => s + (x.price_cents || 0), 0);
  const dailyTotalYuan = Math.round(activeItems.reduce((s, x) => s + x.daily_yuan, 0) * 100) / 100;
  const expiringCount = activeItems.filter((x) => x.warranty_state === "expiring").length;
  const categoryCounts = { ALL: hydrated.length };
  const statusCounts = { ALL: hydrated.length, expiring: expiringCount };
  hydrated.forEach((x) => {
    categoryCounts[x.category] = (categoryCounts[x.category] || 0) + 1;
    statusCounts[x.status] = (statusCounts[x.status] || 0) + 1;
  });

  const catAgg = new Map();
  activeItems.forEach((x) => {
    const cur = catAgg.get(x.category) || {
      category: x.category,
      category_name: CATEGORY_NAMES[x.category] || x.category,
      count: 0,
      value_cents: 0,
    };
    cur.count += 1;
    cur.value_cents += x.price_cents || 0;
    catAgg.set(x.category, cur);
  });
  const categoryBreakdown = Array.from(catAgg.values())
    .sort((a, b) => b.value_cents - a.value_cents || b.count - a.count || a.category.localeCompare(b.category))
    .map((b) => ({
      category: b.category,
      category_name: b.category_name,
      count: b.count,
      value_yuan: Math.round(b.value_cents) / 100,
      share_pct: activeValueCents > 0 ? Math.round((b.value_cents * 1000) / activeValueCents) / 10 : 0,
    }));

  const monthAgg = new Map();
  hydrated.forEach((x) => {
    const ym = String(x.purchase_date || "").slice(0, 7);
    if (ym.length !== 7 || ym[4] !== "-") return;
    const cur = monthAgg.get(ym) || { month: ym, count: 0, value_cents: 0 };
    cur.count += 1;
    cur.value_cents += x.price_cents || 0;
    monthAgg.set(ym, cur);
  });
  const monthlySpend = Array.from(monthAgg.values())
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-12)
    .map((mb) => ({
      month: mb.month,
      label: `${mb.month.slice(2, 4)}/${mb.month.slice(5, 7)}`,
      count: mb.count,
      value_yuan: Math.round(mb.value_cents) / 100,
    }));

  const warrantyBreakdown = { active: 0, expiring: 0, expired: 0, none: 0 };
  activeItems.forEach((x) => {
    warrantyBreakdown[x.warranty_state] = (warrantyBreakdown[x.warranty_state] || 0) + 1;
  });

  const toBrief = (item) => ({
    id: item.id,
    asset_code: item.asset_code,
    name: item.name,
    category_name: item.category_name,
    price_yuan: item.price_yuan,
    daily_yuan: item.daily_yuan,
    service_days: item.service_days,
  });
  const topValueItems = [...activeItems]
    .sort((a, b) => (b.price_cents || 0) - (a.price_cents || 0) || b.service_days - a.service_days)
    .slice(0, 3)
    .map(toBrief);
  const bestDailyItems = activeItems
    .filter((x) => (x.price_cents || 0) > 0)
    .sort((a, b) => a.daily_yuan - b.daily_yuan || b.service_days - a.service_days)
    .slice(0, 3)
    .map(toBrief);

  let manualHitCount = 0;
  const filtered = hydrated.filter((item) => {
    if (cat !== "ALL" && item.category !== cat) return false;
    if (manualOnly && !item.has_manual) return false;
    if (monthFilter && !String(item.purchase_date || "").startsWith(monthFilter)) return false;
    if (st === "expiring") {
      if (item.status !== "active" || item.warranty_state !== "expiring") return false;
    } else if (st !== "all" && item.status !== st) {
      return false;
    }
    if (ql) {
      const hay = [
        item.asset_code,
        item.name,
        item.brand_model,
        item.purchase_channel,
        item.serial_no,
        item.order_no,
        item.location_note,
        item.notes,
      ].join(" ").toLowerCase();
      if (!hay.includes(ql) && !item.hit_manual) return false;
      if (item.hit_manual) manualHitCount += 1;
    }
    return true;
  });

  return {
    items: filtered,
    summary: {
      total_count: hydrated.length,
      active_count: activeItems.length,
      active_parent_count: activeItems.filter((x) => !x.parent_id).length,
      active_child_count: activeItems.filter((x) => Boolean(x.parent_id)).length,
      active_value_cents: activeValueCents,
      active_value_yuan: Math.round(activeValueCents) / 100,
      daily_total_yuan: dailyTotalYuan,
      expiring_count: expiringCount,
      manual_count: hydrated.filter((x) => x.has_manual).length,
      manual_hit_count: manualHitCount,
      category_counts: categoryCounts,
      status_counts: statusCounts,
      category_breakdown: categoryBreakdown,
      monthly_spend: monthlySpend,
      warranty_breakdown: warrantyBreakdown,
      top_value_items: topValueItems,
      best_daily_items: bestDailyItems,
      today: todayIso,
      generated_at: getSnapshotGeneratedAt(),
    },
  };
}

export function getStaticItemDetail(itemId) {
  const rawItems = (vaultData && vaultData.items) || [];
  const todayIso = todayIsoLocal();
  const raw = rawItems.find((x) => Number(x.id) === Number(itemId));
  if (!raw) throw new Error("未找到对应实物记录");

  const childCounts = new Map();
  rawItems.forEach((r) => {
    if (r.parent_id) childCounts.set(r.parent_id, (childCounts.get(r.parent_id) || 0) + 1);
  });

  const detail = hydrateItem(raw, todayIso, "", childCounts);
  detail.parent = raw.parent_id
    ? rawItems.find((x) => Number(x.id) === Number(raw.parent_id)) || null
    : null;
  detail.children = rawItems
    .filter((x) => Number(x.parent_id) === Number(raw.id))
    .map((c) => hydrateItem(c, todayIso, "", childCounts))
    .sort((a, b) => a.asset_code.localeCompare(b.asset_code));
  detail.attachments = raw.attachments || [];
  detail.manual = raw.manual || null;
  detail.events = raw.events || [];
  return detail;
}
