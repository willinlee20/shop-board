/* =========================================================================
   工作留言板  app.js
   三重龍門 × 西門 ── 客戶預訂單 / 任務交接 / 例行工作
   資料庫：Google Sheet「進銷存總表－dragon2gates_bot」
   ========================================================================= */

/* ----------------------------- 版本 ------------------------------------ */
const APP_VERSION = '6.3';          // 每次改版都會更新，畫面右上角看得到
const APP_DATE = '2027-01-02';

/* ----------------------------- 設定區 -----------------------------------
   要改的東西都在這裡，下面的程式不用動。
   ----------------------------------------------------------------------- */
const CONFIG = {
  // Google Cloud OAuth 用戶端 ID（與 pnl-dashboard 同一個 Google Cloud 專案）
  CLIENT_ID: '936097912364-ulp0rghvnlef9ep52sv2nm260a2qbp86.apps.googleusercontent.com',

  // 進銷存總表的試算表 ID
  SPREADSHEET_ID: '1OZsbv9IWADz0FfBxQIaDuAXXhW5U40SRzOhjIRIPIww',

  // 留言板要寫在哪個工作表（不存在時程式會自動建立）
  BOARD_SHEET: '留言板',

  // 產品庫存工作表：程式會自動找名稱含「產品」或「Products」的工作表
  PRODUCT_SHEET_KEYWORDS: ['產品', 'product'],

  // 門市：label = 畫面顯示 / col = 庫存表的欄位標題
  STORES: [
    { label: '三重龍門', col: '三重店' },
    { label: '西門',     col: '西門店' }
  ],

  SLOTS: ['13:00-15:00', '15:00-17:00', '17:00-19:00', '19:00-22:00'],
  SOURCES: ['店內', '網路', '親友'],

  ROUTINES: [
    '明天的麻煩倒垃圾喔！今天沒有倒到垃圾',
    '明天要記得盤點喔！',
    '明天要記得清潔環境喔',
    '玻璃很髒，明天該擦囉！'
  ],

  // 庫存表的欄位標題（若日後欄位改名，改這裡即可）
  H: {
    code: '產品編號', name: '產品名稱', spec: '產品規格',
    category: '分類',       // ← 在庫存表新增這一欄，品項選單就會多一層分類分頁
    reserve: '預定專區', warehouse: '總倉數量', total: '總數',
    safety: '安全庫存值', price: '售價'
  },

  POLL_SECONDS: 45          // 每幾秒自動抓一次新留言
};

const TYPES = { ORDER: '客戶預訂單', STOCKUP: '備貨', PURCHASE: '進貨需求', SCRAP: '報廢',
                TASK: '任務交接', ROUTINE: '例行工作' };
/** 進貨需求可以不指定門市（公司層級的需求） */
const NO_STORE = '不指定';
const STATUS = { OPEN: '待處理', DONE: '已完成', CANCEL: '已取消' };
const STOCK = { RESERVED: '已預留', SHIPPED: '已出庫', TRANSFERRED: '已轉入門市', RESTORED: '已還原',
                SCRAPPED: '已報廢扣除', UNSCRAPPED: '報廢已復原',
                RECEIVED: '已入庫（總倉）', MANUAL: '待倉庫主管手動入庫',
                FAILED: '未扣', NA: '不適用' };
/** 報廢原因：選一個最接近的，細節寫在說明欄 */
const SCRAP_REASONS = ['破損／瑕疵', '過期', '試抽／教育訓練', '遺失／短少', '客訴換貨', '盤點差異', '其他'];

const BOARD_HEADERS = [
  'id', '類型', '建立時間', '建立者', '門市', '狀態',
  '客戶名稱', '客戶來源', '取貨日期', '取貨時段',
  '品項明細', '金額', '備註', '例行工作項目',
  '完成時間', '完成者', '品項JSON', '庫存異動JSON', '庫存狀態',
  '最後修改時間', '最後修改者', '修改紀錄', '關聯單號',
  '折扣', '未折金額', '收款方式', '建立者Email'
];
const C = {}; BOARD_HEADERS.forEach((h, i) => C[h] = i);   // 欄位 → 索引
// 從欄位數算出來，新增欄位時不會忘了改（寫死的話多一欄就整列讀不到）
const BOARD_LAST_COL = (i => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = (i - m - 1) / 26; } return s; })(BOARD_HEADERS.length - 1);
/** 預訂單的收款方式（跟銷售模組的 SALES.PAYWAY 一致，出納對帳用） */
const PAY_WAYS = ['現金', '匯款'];

/* ---- 備註小標籤 ---------------------------------------------------------
   每一種單的備註欄上面都有這排勾選，勾了就在備註最前面加上【標籤】。
   存的還是原本的備註欄，不用多開欄位，卡片、試算表、查詢通通看得到。
   注意：這只是「做記號」，不會動到任何金額；
   網路單品項那個同名的「保固換貨」是<b>性質</b>，那個才會讓品項不計價。  */
const NOTE_TAGS = ['保固換貨', '點數換購', '搭贈', '補差價', '銷售紀錄補登'];
/**
 * 前四個標籤只是做記號，不影響任何金額或庫存。
 * 「銷售紀錄補登」不一樣——它只出現在<b>來店銷售單</b>，
 * 勾了之後那張單<b>完全不扣庫存</b>（貨早就賣出去了，只是補打單），
 * 但業績、金額、日期照記。
 */
const BACKFILL_TAG = '銷售紀錄補登';
const BASIC_TAGS = NOTE_TAGS.filter(t => t !== BACKFILL_TAG);

/** 備註字串 → { tags:[勾選的標籤], text:'剩下的文字' } */
function splitNote(note) {
  let s = String(note == null ? '' : note);
  const tags = [];
  for (;;) {
    const m = /^【([^】]*)】\s*/.exec(s);
    if (!m || !NOTE_TAGS.includes(m[1]) || tags.includes(m[1])) break;
    tags.push(m[1]);
    s = s.slice(m[0].length);
  }
  return { tags, text: s };
}
/** { 勾選的標籤, 文字 } → 存進備註欄的字串（標籤一律照固定順序排在最前面） */
function joinNote(tags, text) {
  const t = NOTE_TAGS.filter(x => (tags || []).includes(x)).map(x => `【${x}】`).join('');
  const body = String(text == null ? '' : text).trim();
  return (t && body) ? `${t} ${body}` : (t || body);
}
/** 備註欄上面那排勾選（六種表單共用） */
function noteTagsField(id, checked, list) {
  return `<div class="tag-picks" id="${id}">
    ${(list || BASIC_TAGS).map(t => `<label class="tag-pick${t === BACKFILL_TAG ? ' backfill' : ''}${(checked || []).includes(t) ? ' on' : ''}">
      <input type="checkbox" value="${esc(t)}"${(checked || []).includes(t) ? ' checked' : ''}><span>${esc(t)}</span></label>`).join('')}
  </div>`;
}
/** 接線：勾／取消時更新 state（onPick 收到新的標籤陣列） */
function wireNoteTags(id, getTags, onPick) {
  const host = document.getElementById(id);
  if (!host) return;
  host.querySelectorAll('input[type="checkbox"]').forEach(cb => cb.onchange = () => {
    const v = cb.value;
    const cur = (getTags() || []).slice();
    const next = cb.checked ? (cur.includes(v) ? cur : cur.concat(v)) : cur.filter(x => x !== v);
    cb.closest('.tag-pick').classList.toggle('on', cb.checked);
    onPick(NOTE_TAGS.filter(x => next.includes(x)));
  });
}
/** 這張單有沒有勾「銷售紀錄補登」 */
const hasBackfill = tags => (tags || []).includes(BACKFILL_TAG);

/* ----------------------------- 狀態 ------------------------------------ */
const S = {
  token: null, tokenExp: 0, user: null,
  boardTitle: null, productTitle: null,
  products: null,          // { title, cols, rows:[], byRow:Map }
  board: [],               // [{ _row, id, 類型, ... }]
  filterStore: '全部',
  busy: false, pollTimer: null
};

/* ----------------------------- 小工具 ---------------------------------- */
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, m =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const money = n => 'NT$' + Number(n || 0).toLocaleString('zh-TW');

function colLetter(i) {                       // 0 → A
  let s = '', n = i + 1;
  while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
  return s;
}
function nowStr() {
  const d = new Date(), p = x => String(x).padStart(2, '0');
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function todayStr() {
  const d = new Date(), p = x => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
/**
 * 數量欄：左右各一顆 −／＋ 按鈕，按一下加減 1，中間還是可以直接打字。
 * app.js 和 sales.js 的每個「數量」都用這個，所以按鈕行為到處一樣。
 */
/** 單價之類的數字輸入（不需要 −／＋ 按鈕） */
function numIn2(cls, val, ph, extra) {
  return `<input type="number" inputmode="decimal" class="${cls}" min="0" step="1"
    value="${val ?? ''}" placeholder="${ph || ''}" ${extra || ''}>`;
}
function qtyIn(cls, val, ph, min, extra) {
  const lo = min === undefined ? 0 : min;
  return `<span class="stp">
    <button type="button" class="sb" data-step="-1" tabindex="-1" aria-label="減一">−</button>
    <input type="number" inputmode="numeric" class="${cls}" min="${lo}" step="1"
      value="${val ?? ''}" placeholder="${ph || ''}" ${extra || ''}>
    <button type="button" class="sb" data-step="1" tabindex="-1" aria-label="加一">＋</button>
  </span>`;
}
// −／＋ 用事件委派處理：改完值再自己發一次 input 事件，
// 這樣原本綁在輸入框上的計算（小計、庫存不足提示、總金額）完全不用改
document.addEventListener('click', e => {
  const b = e.target.closest('.stp .sb');
  if (!b) return;
  const inp = b.parentElement.querySelector('input');
  if (!inp || inp.disabled || inp.readOnly) return;
  const lo = inp.min === '' ? 0 : (Number(inp.min) || 0);
  const next = Math.max(lo, (Number(inp.value) || 0) + Number(b.dataset.step));
  inp.value = (next === 0 && lo === 0) ? '' : String(next);   // 歸零就留白，顯示灰色的 0
  inp.dispatchEvent(new Event('input', { bubbles: true }));
});

/** 把儲存格內容轉數字；"$1,700" → 1700，公式 "=A1+1" → null */
function toNum(v) {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return v;
  const s = String(v).trim();
  if (s.startsWith('=')) return null;
  const n = parseFloat(s.replace(/[^0-9.\-]/g, ''));
  return isNaN(n) ? 0 : n;
}
function isFormula(v) { return typeof v === 'string' && v.trim().startsWith('='); }

function toast(msg, kind) {
  const el = document.createElement('div');
  el.className = 'toast' + (kind ? ' ' + kind : '');
  el.textContent = msg;
  $('toastHost').appendChild(el);
  setTimeout(() => el.remove(), kind === 'bad' ? 6000 : 3200);
}

/* --------------------- 庫存來源 / 去向（總倉 + 各門市） ------------------ */
/** 可選的庫存位置，預設第一個（總倉） */
function srcOptions() {
  return [{ col: CONFIG.H.warehouse, label: '總倉' },
          ...CONFIG.STORES.map(s => ({ col: s.col, label: s.label }))];
}
const DEFAULT_SRC = () => CONFIG.H.warehouse;
const UNCAT = '未分類';            // 分類欄空白時歸在這裡
const ALL_CAT = '__ALL__';         // 「全部」分頁
/** 欄位標題 → 畫面顯示的名字（三重店 → 三重龍門） */
function srcLabel(col) {
  const hit = srcOptions().find(o => o.col === col);
  return hit ? hit.label : (col || '總倉');
}
/** 門市名稱 → 庫存欄位標題 */
function storeCol(label) {
  const s = CONFIG.STORES.find(x => x.label === label);
  return s ? s.col : CONFIG.H.warehouse;
}

/* ----------------------------- 登入 ------------------------------------ */
let tokenClient = null;
const SCOPE_SHEETS = 'https://www.googleapis.com/auth/spreadsheets';
const SCOPES = SCOPE_SHEETS +
  ' https://www.googleapis.com/auth/userinfo.email' +
  ' https://www.googleapis.com/auth/userinfo.profile';

function initAuth() {
  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: CONFIG.CLIENT_ID,
    scope: SCOPES,
    callback: resp => {
      if (resp.error || !resp.access_token) {
        gateError('登入沒有完成：' + (resp.error_description || resp.error || '未知原因'));
        $('loginBtn').disabled = false;
        return;
      }

      // 必須真的拿到「試算表」權限，否則後面讀寫會被 Google 擋掉
      const hasSheets = !google.accounts.oauth2.hasGrantedAllScopes
        || google.accounts.oauth2.hasGrantedAllScopes(resp, SCOPE_SHEETS);
      if (!hasSheets) {
        if (!S.consentTried) {                      // 第一次遇到 → 強制跳出同意畫面再要一次
          S.consentTried = true;
          gateError('需要你授權「Google 試算表」的存取權，請在接下來的畫面按「繼續 / 允許」。');
          setTimeout(() => tokenClient.requestAccessToken({ prompt: 'consent' }), 400);
          return;
        }
        gateError('這次登入沒有授權到 Google 試算表的權限，所以讀不到庫存。\n\n'
          + '請再按一次登入，在 Google 的畫面上把「查看、編輯、建立及刪除你所有的 Google 試算表」勾起來，再按「繼續」。');
        $('loginBtn').disabled = false;
        return;
      }

      S.token = resp.access_token;
      S.scope = resp.scope || '';
      S.tokenExp = Date.now() + (Number(resp.expires_in || 3600) - 120) * 1000;
      sessionStorage.setItem('sb_tok', JSON.stringify({ t: S.token, e: S.tokenExp, s: S.scope }));
      afterLogin();
    }
  });

  // 這個分頁之前登入過、而且權限是完整的，就直接進去
  try {
    const c = JSON.parse(sessionStorage.getItem('sb_tok') || 'null');
    if (c && c.e > Date.now() + 60000 && String(c.s || '').includes('spreadsheets')) {
      S.token = c.t; S.tokenExp = c.e; S.scope = c.s; afterLogin(); return;
    }
  } catch (e) { /* ignore */ }

  $('loginBtn').disabled = false;
}

function login() { gateError(null); tokenClient.requestAccessToken({ prompt: '' }); }

/** 重新授權：清掉舊 token，強制跳出 Google 同意畫面 */
function reauth() {
  sessionStorage.removeItem('sb_tok');
  S.consentTried = true;
  S.token = null;
  tokenClient.requestAccessToken({ prompt: 'consent' });
}

function logout() {
  sessionStorage.removeItem('sb_tok');
  if (S.token && google.accounts.oauth2.revoke) google.accounts.oauth2.revoke(S.token, () => {});
  location.reload();
}

function gateError(msg) {
  const el = $('gateErr');
  if (!msg) { el.classList.add('hidden'); return; }
  el.textContent = msg; el.classList.remove('hidden');
}

async function afterLogin() {
  try {
    const me = await fetch('https://www.googleapis.com/oauth2/v3/userinfo',
      { headers: { Authorization: 'Bearer ' + S.token } }).then(r => r.ok ? r.json() : null);
    S.user = me || { name: '（未知帳號）', email: '' };
  } catch (e) { S.user = { name: '（未知帳號）', email: '' }; }

  $('uName').textContent = S.user.name || S.user.email || '';
  if (S.user.picture) $('uAvatar').src = S.user.picture;
  $('gate').classList.add('hidden');
  $('app').classList.remove('hidden');

  try {
    await bootstrap();
  } catch (err) {
    $('loadingBox').classList.add('hidden');
    $('listWrap').innerHTML =
      `<div class="empty"><b style="color:var(--bad)">讀取失敗</b><br><br>
       <span style="font-size:13px;white-space:pre-wrap">${esc(err.message)}</span>
       ${err.needAuth ? `<br><br><button class="btn btn-primary" onclick="reauth()">重新授權 Google 試算表</button>` : ''}
       </div>`;
  }
}

/* ----------------------------- Sheets API ------------------------------ */
async function api(path, opts = {}, retry = true) {
  if (!S.token) throw new Error('尚未登入');
  const r = await fetch('https://sheets.googleapis.com/v4/spreadsheets/' + path, {
    ...opts,
    headers: { Authorization: 'Bearer ' + S.token, 'Content-Type': 'application/json', ...(opts.headers || {}) }
  });
  if (r.status === 401 && retry) {                // token 過期 → 靜默換一張
    await new Promise(res => {
      tokenClient.callback = resp => {
        if (resp.access_token) {
          S.token = resp.access_token;
          S.tokenExp = Date.now() + (Number(resp.expires_in || 3600) - 120) * 1000;
          sessionStorage.setItem('sb_tok', JSON.stringify({ t: S.token, e: S.tokenExp }));
        }
        res();
      };
      tokenClient.requestAccessToken({ prompt: '' });
    });
    return api(path, opts, false);
  }
  if (!r.ok) {
    let detail = '';
    try { const j = await r.json(); detail = j.error && j.error.message ? j.error.message : ''; } catch (e) {}
    if (r.status === 403) {
      if (/insufficient authentication scopes|SCOPE_INSUFFICIENT|ACCESS_TOKEN_SCOPE/i.test(detail)) {
        sessionStorage.removeItem('sb_tok');
        const e = new Error('登入時沒有授權到「Google 試算表」的存取權，所以讀不到庫存。\n'
          + '（這不是試算表權限的問題，是 Google 登入範圍的問題）\n\n'
          + '請按下面的按鈕重新授權，並在 Google 畫面上按「繼續 / 允許」。');
        e.needAuth = true;
        throw e;
      }
      throw new Error('這個 Google 帳號沒有存取這份試算表的權限。\n請確認 ' + (S.user?.email || '此帳號') + ' 已被加入「進銷存總表」的編輯者。\n\n' + detail);
    }
    if (r.status === 404) throw new Error('找不到試算表，請檢查 app.js 的 SPREADSHEET_ID。\n\n' + detail);
    throw new Error(`Google Sheets 回應錯誤（${r.status}）\n${detail}`);
  }
  return r.json();
}

const rangeOf = (title, a1) => encodeURIComponent(`'${title.replace(/'/g, "''")}'!${a1}`);

async function readRange(title, a1, render) {
  const q = render ? `?valueRenderOption=${render}` : '';
  const j = await api(`${CONFIG.SPREADSHEET_ID}/values/${rangeOf(title, a1)}${q}`);
  return j.values || [];
}
async function writeRanges(data) {          // data:[{range,values}]
  if (!data.length) return;
  return api(`${CONFIG.SPREADSHEET_ID}/values:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({ valueInputOption: 'RAW', data })
  });
}
async function appendRow(title, values) {
  return api(`${CONFIG.SPREADSHEET_ID}/values/${rangeOf(title, 'A1')}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
    method: 'POST', body: JSON.stringify({ values: [values] })
  });
}

/* ----------------------------- 啟動流程 -------------------------------- */
async function bootstrap() {
  const fields = '?fields=sheets.properties(sheetId,title)';
  let sheets = (await api(CONFIG.SPREADSHEET_ID + fields)).sheets || [];
  const find = t => sheets.find(s => s.properties.title === t);

  S.productTitle = sheets.map(s => s.properties.title).find(t =>
    CONFIG.PRODUCT_SHEET_KEYWORDS.some(k => t.toLowerCase().includes(k.toLowerCase())));
  if (!S.productTitle) throw new Error('在這份試算表找不到產品庫存工作表。\n現有工作表：'
    + sheets.map(s => s.properties.title).join('、'));

  if (!find(CONFIG.BOARD_SHEET)) {
    await api(`${CONFIG.SPREADSHEET_ID}:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify({ requests: [{ addSheet: { properties: { title: CONFIG.BOARD_SHEET } } }] })
    });
    sheets = (await api(CONFIG.SPREADSHEET_ID + fields)).sheets || [];
    toast('已在試算表建立「' + CONFIG.BOARD_SHEET + '」工作表', 'ok');
  }
  S.boardTitle = CONFIG.BOARD_SHEET;
  S.boardSheetId = find(CONFIG.BOARD_SHEET).properties.sheetId;

  // 標題列若缺欄位（例如程式更新後多了「修改紀錄」）就自動補上
  const hdr = (await readRange(S.boardTitle, `A1:${BOARD_LAST_COL}1`))[0] || [];
  if (BOARD_HEADERS.some((h, i) => String(hdr[i] || '') !== h)) {
    await writeRanges([{ range: `'${S.boardTitle}'!A1:${BOARD_LAST_COL}1`, values: [BOARD_HEADERS] }]);
  }

  $('subhead').dataset.base = `三重龍門 × 西門　·　庫存來源：${S.productTitle}`;

  await loadProducts();
  await loadBoard();
  if (window.initSales) await window.initSales(sheets);      // 銷售紀錄模組
  $('loadingBox').classList.add('hidden');
  render();
  startPoll();
}

/** 讀庫存表：用標題列自動對應欄位，欄位順序變動也不會壞 */
/**
 * 標題比對用：把所有空白都拿掉（半形、全形、換行都算）。
 * 有人為了排版在標題格裡打了空格（例如「   分 類」），
 * 光用 trim() 只去得掉前後，中間那個去不掉，欄位就整個認不出來——
 * 分類分頁會消失，如果被動到的是「產品名稱」，整張庫存表都會讀不進來。
 */
const normHead = s => String(s == null ? '' : s).replace(/[\s　]+/g, '');

async function loadProducts() {
  const rows = await readRange(S.productTitle, 'A1:Z', 'FORMULA');
  let hi = -1;
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    if ((rows[i] || []).some(c => normHead(c) === normHead(CONFIG.H.name))) { hi = i; break; }
  }
  if (hi < 0) throw new Error(`在「${S.productTitle}」找不到標題列（需要有一欄叫「${CONFIG.H.name}」）`);

  const cols = {};
  (rows[hi] || []).forEach((c, i) => { const k = normHead(c); if (k && cols[k] === undefined) cols[k] = i; });

  const need = [CONFIG.H.name, CONFIG.H.spec, CONFIG.H.reserve, ...CONFIG.STORES.map(s => s.col)];
  const miss = need.filter(h => cols[h] === undefined);
  if (miss.length) throw new Error(`「${S.productTitle}」缺少欄位：${miss.join('、')}`);

  const list = [], byRow = new Map(), byName = new Map(), names = [];
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const name = String(r[cols[CONFIG.H.name]] ?? '').trim();
    if (!name) continue;
    const spec = String(r[cols[CONFIG.H.spec]] ?? '').trim();
    const nums = {}, formula = {};
    Object.keys(cols).forEach(h => {
      const raw = r[cols[h]];
      nums[h] = toNum(raw) ?? 0;
      formula[h] = isFormula(raw);
    });
    const rawCat = cols[CONFIG.H.category] !== undefined
      ? String(r[cols[CONFIG.H.category]] ?? '').trim() : '';
    const p = {
      sheetRow: i + 1, name, spec,
      cat: rawCat || UNCAT,
      label: spec ? `${name}　${spec}` : name,
      nums, formula,
      price: nums[CONFIG.H.price] || 0
    };
    list.push(p); byRow.set(p.sheetRow, p);
    if (!byName.has(name)) { byName.set(name, []); names.push(name); }
    byName.get(name).push(p);
  }

  // 分類（依照試算表由上到下的順序）
  const cats = [], byCat = new Map();
  for (const p of list) {
    if (!byCat.has(p.cat)) { byCat.set(p.cat, []); cats.push(p.cat); }
    const arr = byCat.get(p.cat);
    if (!arr.includes(p.name)) arr.push(p.name);
  }
  // 只有在庫存表真的有「分類」欄、而且有填東西時，才啟用分類分頁
  const hasCats = cols[CONFIG.H.category] !== undefined && cats.some(c => c !== UNCAT);

  S.products = { title: S.productTitle, cols, rows: list, byRow, byName, names, cats, byCat, hasCats };

  const sub = $('subhead');
  if (sub) {
    const catNote = hasCats ? `　·　${cats.length} 個分類：${cats.join('、')}` : '　·　尚未設定分類欄';
    sub.textContent = (sub.dataset.base || '三重龍門 × 西門') + `　·　${list.length} 個品項${catNote}`;
  }
}

async function loadBoard() {
  const rows = await readRange(S.boardTitle, `A2:${BOARD_LAST_COL}`);
  S.board = rows.map((r, i) => {
    const o = { _row: i + 2 };
    BOARD_HEADERS.forEach((h, ci) => o[h] = r[ci] ?? '');
    return o;
  }).filter(o => o.id);
}

function startPoll() {
  clearInterval(S.pollTimer);
  S.pollTimer = setInterval(async () => {
    if (S.busy || document.querySelector('.modal')) return;
    try { await loadBoard(); render(); } catch (e) { /* 靜默 */ }
  }, CONFIG.POLL_SECONDS * 1000);
}

async function refreshAll(msg) {
  S.busy = true;
  try {
    await loadProducts(); await loadBoard(); render();
    // 銷售模組要自己決定重抓什麼（例如業績分析那一頁要重算），不然按「更新」不會動
    if (window.onAfterRefresh) await window.onAfterRefresh();
    if (msg) toast(msg, 'ok');
  }
  finally { S.busy = false; }
}

/* ========================= 庫存計算（核心邏輯） =========================
   一張預訂單的生命週期：

   1) 建立預訂單 ── 把貨「預留」起來
        取貨門市庫存  -N（門市不夠的部分，從總倉數量補）
        預定專區      +N
        → 總數不變。貨還在公司，只是被這張單佔住了。

   2) 客戶取貨，按「確認完成」── 真正出貨
        預定專區      -N
        → 總數減少 N。

   3) 客戶取消，按「取消預訂」── 貨放回去
        預定專區      -N
        原本扣的門市/總倉  +N（照當初的紀錄原路還回）
   ===================================================================== */

/**
 * 算出這張單要從哪裡扣多少（不寫入，只回傳計畫，用來預覽＋記錄）
 * items: [{ row, qty, price, src }]　src = 庫存欄位標題，預設總倉
 */
function planReserve(items) {
  const used = new Map();                       // row|src → 這張單已經規劃扣掉的量
  const plan = [];
  for (const it of items) {
    // 品項的身分是「名稱＋規格」，列號只是拿來對照的。
    // 找不到就標成 missing 丟回去，讓 submitForm 擋下來，不可以默默跳過（會漏扣庫存）
    const p = findProduct(it);
    if (!p) {
      plan.push({ row: it.row, name: it.name || '', spec: it.spec || '', qty: it.qty,
                  price: it.price || 0, src: it.src || DEFAULT_SRC(), short: 0, missing: true });
      continue;
    }
    const row = p.sheetRow;                     // 一律用現在的列號，不用單子上舊的
    const src = it.src || DEFAULT_SRC();
    const k = row + '|' + src;
    const u = used.get(k) || 0;
    const avail = (p.nums[src] || 0) - u;
    used.set(k, u + it.qty);
    plan.push({
      row, name: p.name, spec: p.spec, qty: it.qty,
      price: it.price || 0, src,
      short: Math.max(it.qty - Math.max(avail, 0), 0)   // 來源不夠的數量
    });
  }
  return plan;
}

/** 舊格式（storeCol/fromStore/fromWh）轉成新格式（src/qty），保持舊單可以正常取消或完成 */
function normPlan(plan) {
  const out = [];
  for (const p of (plan || [])) {
    if (p.src) { out.push(p); continue; }
    if (p.fromStore) out.push({ ...p, src: p.storeCol, qty: p.fromStore });
    if (p.fromWh) out.push({ ...p, src: CONFIG.H.warehouse, qty: p.fromWh });
    if (!p.fromStore && !p.fromWh) out.push({ ...p, src: p.storeCol || CONFIG.H.warehouse });
  }
  return out;
}

/** 品項有可能因為庫存表插入列而位移，優先用「產品名稱＋規格」重新定位 */
/**
 * 從存下來的品項紀錄找回產品。
 * 一定要「產品名稱＋規格」優先、列號只當備援——庫存表插過列之後，
 * 舊紀錄裡的列號會指到別的產品，直接用列號會抓成完全不同的東西。
 */
/**
 * 用「產品名稱＋規格」找出這個品項現在在庫存表的哪一列。
 * 列號只是快取：庫存表插入／刪除列之後，同一個列號會指到完全不同的產品。
 * 所以只要這筆資料有記產品名稱，就一定用名稱＋規格找，
 * 找不到就回 null（讓上層擋下來），**絕對不可以退回去用列號猜**——
 * 猜錯的話會把客人訂的東西換成別的產品，而且庫存也會扣錯。
 */
const normName = s => String(s || '').replace(/\s+/g, '').toLowerCase();
function findProduct(i) {
  if (!i) return null;
  if (i.name) {
    const P = S.products;
    const list = P.byName.get(i.name);
    if (list) {
      const hit = list.find(x => String(x.spec || '') === String(i.spec || ''));
      if (hit) return hit;
    }
    // 名稱或規格的空白、大小寫被改過（例如「小蠻牛 煙彈」被改成「小蠻牛煙彈」）時，
    // 把空白拿掉、不分大小寫再找一次。這還是靠名稱認產品，不是用列號猜。
    if (!P.byKey) {
      P.byKey = new Map();
      (P.rows || []).forEach(x => {
        const k = normName(x.name) + '\u0000' + normName(x.spec);
        if (!P.byKey.has(k)) P.byKey.set(k, x);
      });
    }
    return P.byKey.get(normName(i.name) + '\u0000' + normName(i.spec)) || null;
  }
  // 沒有記名稱的舊資料，只能靠列號
  return i.row ? (S.products.byRow.get(i.row) || null) : null;
}
function resolveRow(p) {
  const hit = findProduct(p);
  return hit ? hit.sheetRow : p.row;
}

/**
 * 把一張單的庫存計畫套用到庫存表：
 *   reserve  建立單子     來源 −N、預定專區 +N（總數不變）
 *   ship     客人取貨     預定專區 −N（總數 −N，真正出庫）
 *   shipAt   客人取貨     目的地 −N（貨已經轉進門市了，從門市扣，總數 −N）
 *   transfer 備貨完成     預定專區 −N、目的地 +N（總數不變，只是換位置）
 *   restore  取消         預定專區 −N、目的地 +N（沒指定就退回原來源）
 * 寫入前會重新讀一次庫存，避免蓋掉別人剛改的數字。
 */
async function applyPlan(plan, mode, dest) {
  plan = normPlan(plan);
  if (!plan.length) return;
  await loadProducts();
  const m = new Map();
  const add = (row, h, v) => {
    if (!v || !h) return;
    const d = m.get(row) || {}; d[h] = (d[h] || 0) + v; m.set(row, d);
  };
  for (const p of plan) {
    const row = resolveRow(p);
    const src = p.src || DEFAULT_SRC();
    if (mode === 'reserve') {
      add(row, src, -p.qty);
      add(row, CONFIG.H.reserve, +p.qty);
    } else if (mode === 'ship') {
      add(row, CONFIG.H.reserve, -p.qty);
    } else if (mode === 'shipAt') {
      // 貨已經被跟單備貨單轉進門市了，取貨完成要從**門市**扣，不是從預定專區
      add(row, dest || src, -p.qty);
    } else if (mode === 'transfer' || mode === 'restore') {
      add(row, CONFIG.H.reserve, -p.qty);
      add(row, dest || src, +p.qty);
    } else if (mode === 'sell' || mode === 'scrap') {
      // 銷售單 / 報廢：直接從來源扣掉（不經過預定專區），總數會真的變少
      add(row, src, -p.qty);
    } else if (mode === 'unsell' || mode === 'unscrap' || mode === 'receive') {
      // 退貨入庫 / 銷售單作廢 / 報廢復原 / 進貨入庫：把貨加進來
      add(row, src, +p.qty);
    }
  }
  await writeDeltas(m);
}

/** 把欄位增減量真正寫進庫存表 */
async function writeDeltas(deltas) {            // deltas: Map(row → {欄位: 增減})
  const { cols, byRow, title } = S.products;
  const data = [];
  for (const [row, d] of deltas) {
    const p = byRow.get(row);
    if (!p) continue;
    for (const h of Object.keys(d)) {
      if (!d[h]) continue;
      if (cols[h] === undefined) continue;
      if (p.formula[h]) { console.warn('欄位是公式，跳過寫入', h, row); continue; }
      data.push({ range: `'${title}'!${colLetter(cols[h])}${row}`, values: [[(p.nums[h] || 0) + d[h]]] });
    }
    // 「總數」若是手打的數字就幫它重算；若是公式就不動
    if (cols[CONFIG.H.total] !== undefined && !p.formula[CONFIG.H.total]) {
      const parts = [...CONFIG.STORES.map(s => s.col), CONFIG.H.reserve, CONFIG.H.warehouse];
      let t = 0;
      parts.forEach(h => { t += (p.nums[h] || 0) + (d[h] || 0); });
      data.push({ range: `'${title}'!${colLetter(cols[CONFIG.H.total])}${row}`, values: [[t]] });
    }
  }
  await writeRanges(data);
}

/**
 * 修改單子時，算出「舊計畫 → 新計畫」的差額。
 * 不要用「先全部還原、再全部重新預留」——只要其中一步沒跑到（例如舊的
 * 庫存異動JSON 是空的、或庫存狀態不是「已預留」），沒動到的品項就會被重複扣。
 * 改成只動真正有變的量：沒改的品項差額是 0，完全不會被碰到。
 */
function planDelta(oldPlan, newPlan) {
  // 舊單可能把來源寫成門市名稱（三重龍門）而不是庫存欄位（三重店），
  // 沒對齊的話同一個品項會被當成兩筆，舊的退不掉、新的又扣一次。
  const srcCol = s => {
    if (!s) return DEFAULT_SRC();
    if (S.products.cols[s] !== undefined) return s;      // 已經是欄位標題
    const byLabel = srcOptions().find(o => o.label === s);
    return byLabel ? byLabel.col : s;
  };
  const key = p => resolveRow(p) + '|' + srcCol(p.src);
  const bag = new Map();                       // key → {row,name,spec,src,old,new}
  const put = (p, field) => {
    const k = key(p);
    const e = bag.get(k) || { row: resolveRow(p), name: p.name, spec: p.spec,
                              src: srcCol(p.src), old: 0, new: 0 };
    e[field] += Number(p.qty) || 0;
    bag.set(k, e);
  };
  normPlan(oldPlan).forEach(p => put(p, 'old'));
  normPlan(newPlan).forEach(p => put(p, 'new'));

  const more = [], less = [];                  // more：要多預留　less：要退回來
  for (const e of bag.values()) {
    const d = e.new - e.old;
    if (d > 0) more.push({ row: e.row, name: e.name, spec: e.spec, src: e.src, qty: d });
    else if (d < 0) less.push({ row: e.row, name: e.name, spec: e.spec, src: e.src, qty: -d });
  }
  return { more, less };
}

/** 依差額調整庫存：多的再預留、少的退回來。一次寫入，不會有中間狀態 */
async function applyDelta(delta) {
  if (!delta.more.length && !delta.less.length) return;
  await loadProducts();
  const m = new Map();
  const add = (row, h, v) => {
    if (!v || !h) return;
    const d = m.get(row) || {}; d[h] = (d[h] || 0) + v; m.set(row, d);
  };
  for (const p of delta.more) {                // 來源 −N、預定專區 +N
    const row = resolveRow(p);
    add(row, p.src || DEFAULT_SRC(), -p.qty);
    add(row, CONFIG.H.reserve, +p.qty);
  }
  for (const p of delta.less) {                // 預定專區 −N、退回來源 +N
    const row = resolveRow(p);
    add(row, CONFIG.H.reserve, -p.qty);
    add(row, p.src || DEFAULT_SRC(), +p.qty);
  }
  await writeDeltas(m);
}

/** 差額的說明文字 */
function deltaText(delta) {
  const out = [];
  delta.less.forEach(p => out.push(`・${`${p.name} ${p.spec || ''}`.trim()} ×${p.qty}　預定專區 −${p.qty} → ${srcLabel(p.src)} +${p.qty}（退回）`));
  delta.more.forEach(p => out.push(`・${`${p.name} ${p.spec || ''}`.trim()} ×${p.qty}　${srcLabel(p.src)} −${p.qty} → 預定專區 +${p.qty}（多預留）`));
  return out.length ? out.join('\n') : '（沒有品項或數量變動，庫存不會動）';
}

/** 把計畫轉成人看得懂的文字，用在確認視窗 */
function planText(plan, mode, dest) {
  return normPlan(plan).map(p => {
    const name = `${p.name} ${p.spec || ''}`.trim();
    const src = srcLabel(p.src || DEFAULT_SRC());
    if (mode === 'reserve') return `・${name} ×${p.qty}　${src} −${p.qty} → 預定專區 +${p.qty}`;
    if (mode === 'ship') return `・${name} ×${p.qty}　預定專區 −${p.qty}（出庫，總數減少）`;
    if (mode === 'shipAt') return `・${name} ×${p.qty}　${srcLabel(dest || p.src)} −${p.qty}（出庫，總數減少）`;
    if (mode === 'sell') return `・${name} ×${p.qty}　${src} −${p.qty}（出售，總數減少）`;
    if (mode === 'scrap') return `・${name} ×${p.qty}　${src} −${p.qty}（報廢，總數減少）`;
    if (mode === 'unscrap') return `・${name} ×${p.qty}　${src} +${p.qty}（報廢復原，加回去）`;
    if (mode === 'receive') return `・${name} ×${p.qty}　${src} +${p.qty}（進貨入庫，總數增加）`;
    if (mode === 'unsell') return `・${name} ×${p.qty}　${src} +${p.qty}（回補庫存）`;
    return `・${name} ×${p.qty}　預定專區 −${p.qty} → ${srcLabel(dest || p.src)} +${p.qty}`;
  }).join('\n');
}

/* ----------------------------- 畫面渲染 -------------------------------- */
function render() {
  const store = S.filterStore;
  // 「不指定」的進貨需求是全公司的事，篩哪一間門市都要看得到
  const rows = S.board.filter(r => store === '全部' || r['門市'] === store || r['門市'] === NO_STORE);
  const open = rows.filter(r => r['狀態'] === STATUS.OPEN);

  // 待取貨的預訂單：依取貨日期＋時段從最早排到最晚
  const orders = open.filter(r => r['類型'] === TYPES.ORDER)
    .sort((a, b) => (a['取貨日期'] + a['取貨時段']).localeCompare(b['取貨日期'] + b['取貨時段']));
  // 待備貨：依日期排序
  const stockups = open.filter(r => r['類型'] === TYPES.STOCKUP)
    .sort((a, b) => String(a['取貨日期']).localeCompare(String(b['取貨日期'])));
  // 待進貨：依需求日期排序
  const buys = open.filter(r => r['類型'] === TYPES.PURCHASE)
    .sort((a, b) => String(a['取貨日期']).localeCompare(String(b['取貨日期'])));
  // 報廢正常情況下送出就完成了，會留在這裡的都是「庫存還沒扣成功」的，要醒目
  const scraps = open.filter(r => r['類型'] === TYPES.SCRAP).reverse();
  // 交接事項：最新的在最上面
  const notes = open.filter(r => r['類型'] !== TYPES.ORDER && r['類型'] !== TYPES.STOCKUP
    && r['類型'] !== TYPES.SCRAP && r['類型'] !== TYPES.PURCHASE).reverse();
  const closed = rows.filter(r => r['狀態'] !== STATUS.OPEN).reverse().slice(0, 40);

  $('pendingCount').textContent = `待處理 ${open.length}`;

  let html = '';
  if (!open.length) {
    html += `<div class="empty">目前沒有待處理的留言 🎉<br><span style="font-size:13px">交接班時記得看一下這裡</span></div>`;
  }
  if (orders.length) {
    html += `<div class="sec-title">待取貨預訂單（${orders.length}）· 依取貨時間排序</div>` + orders.map(cardHTML).join('');
  }
  if (stockups.length) {
    html += `<div class="sec-title">待備貨（${stockups.length}）· 依日期排序</div>` + stockups.map(cardHTML).join('');
  }
  if (buys.length) {
    html += `<div class="sec-title">待進貨（${buys.length}）· 依需求日期排序</div>` + buys.map(cardHTML).join('');
  }
  if (scraps.length) {
    html += `<div class="sec-title">報廢：庫存還沒扣成功（${scraps.length}）· 請處理</div>` + scraps.map(cardHTML).join('');
  }
  if (notes.length) {
    html += `<div class="sec-title">交接事項 / 例行工作（${notes.length}）</div>` + notes.map(cardHTML).join('');
  }
  if (closed.length) {
    html += `<div class="sec-title">已完成 / 已取消（最近 ${closed.length} 筆）</div>` + closed.map(cardHTML).join('');
  }
  $('listWrap').innerHTML = html;
}

function parseJSON(s, fb) { try { return JSON.parse(s); } catch (e) { return fb; } }

/**
 * 這張備貨單是不是「只是提醒送貨、自己不管庫存」的跟單？
 * 判斷標準是**有沒有自己的庫存紀錄**，不能只看有沒有關聯單號——
 * 小賣店取的補貨單也有關聯單號，但它是真的要把貨從總倉調到門市的。
 */
const noteOnlyStockup = r =>
  !!String(r['關聯單號'] || '').trim() && !normPlan(parseJSON(r['庫存異動JSON'], [])).length;

/**
 * 這張備貨單是不是「跟著某張預訂單開的」？是的話回傳那張預訂單。
 * v4.9 起這種跟單會真的把貨從預定專區轉進門市，轉完預訂單就改成從門市扣，
 * 所以這兩張單的庫存狀態必須一起動——不能各自為政。
 * 小賣店取的補貨單關聯的是銷售分頁的單號，在留言板上找不到，所以回 null。
 */
function orderStockup(r) {
  if (r['類型'] !== TYPES.STOCKUP) return null;
  const link = String(r['關聯單號'] || '').trim();
  if (!link) return null;
  return (S.board || []).find(x => x.id === link && x['類型'] === TYPES.ORDER) || null;
}
/** 這張預訂單的貨已經被備貨單轉進門市了嗎？是的話取貨完成要從門市扣 */
const atStoreAlready = r => r['類型'] === TYPES.ORDER && r['庫存狀態'] === STOCK.TRANSFERRED;

/** 這張預訂單還沒處理完的跟單備貨單（還沒按備貨完成的那張） */
const openCompanionOf = o => (S.board || []).find(x =>
  x['類型'] === TYPES.STOCKUP && x['狀態'] === STATUS.OPEN
  && String(x['關聯單號'] || '').trim() === o.id);

/**
 * 預訂單改了品項之後，把跟單備貨單的品項同步過去。
 * 不同步的話，備貨單按「備貨完成」會搬舊的數量，兩張單就對不起來了。
 * 總倉的品項全部被改掉時，這張備貨單就沒事做了，直接取消。
 */
/**
 * 預訂單結束了（取貨完成或取消），把還開著的跟單備貨單一起收掉。
 * 留著它最危險：貨已經出庫或退回去了，誰再按一次「備貨完成」就會憑空搬一批貨。
 */
async function closeCompanion(order, why) {
  const cmp = openCompanionOf(order);
  if (!cmp) return;
  await updateBoardRow(cmp, {
    狀態: STATUS.CANCEL, 完成時間: nowStr(), 完成者: userName(), 庫存狀態: STOCK.NA,
    修改紀錄: (cmp['修改紀錄'] ? cmp['修改紀錄'] + '\n' : '')
      + `${nowStr()} ${userName()}：預訂單 ${order.id} ${why}，這張備貨單自動收起（庫存未動）`
  });
}

async function syncCompanion(order, newPlan) {
  const cmp = openCompanionOf(order);
  if (!cmp) return;
  const wh = normPlan(newPlan).filter(p => (p.src || DEFAULT_SRC()) === CONFIG.H.warehouse);
  if (!wh.length) {
    await updateBoardRow(cmp, {
      狀態: STATUS.CANCEL, 完成時間: nowStr(), 完成者: userName(),
      修改紀錄: (cmp['修改紀錄'] ? cmp['修改紀錄'] + '\n' : '')
        + `${nowStr()} ${userName()}：預訂單改成不從總倉出貨了，這張備貨單自動取消（庫存未動）`
    });
    return;
  }
  await updateBoardRow(cmp, {
    品項明細: wh.map(p => `${p.name} ${p.spec} ×${p.qty}（總倉出）`).join('\n'),
    品項JSON: JSON.stringify(wh.map(p =>
      ({ row: p.row, name: p.name, spec: p.spec, qty: p.qty, price: 0, src: p.src }))),
    庫存異動JSON: JSON.stringify(wh.map(p =>
      ({ row: p.row, name: p.name, spec: p.spec, qty: p.qty, src: p.src }))),
    修改紀錄: (cmp['修改紀錄'] ? cmp['修改紀錄'] + '\n' : '')
      + `${nowStr()} ${userName()}：跟著預訂單 ${order.id} 的修改一起更新品項`
  });
}

function cardHTML(r) {
  const t = r['類型'], done = r['狀態'] !== STATUS.OPEN;
  const tagCls = t === TYPES.ORDER ? 'tag-order' : t === TYPES.STOCKUP ? 'tag-stock'
    : t === TYPES.PURCHASE ? 'tag-buy' : t === TYPES.SCRAP ? 'tag-scrap'
      : t === TYPES.TASK ? 'tag-task' : 'tag-routine';
  let title = '', body = '';

  if (t === TYPES.ORDER) {
    const items = parseJSON(r['品項JSON'], []);
    title = `${esc(r['客戶名稱'] || '（未填客戶）')}`;
    body = `<dl class="kv">
        <dt>客戶來源</dt><dd>${esc(r['客戶來源'] || '—')}</dd>
        <dt>取貨時間</dt><dd><b>${esc(r['取貨日期'] || '—')}</b>　${esc(r['取貨時段'] || '')}</dd>
        <dt>收款方式</dt><dd><b>${esc(ordPayWay(r))}</b></dd>
        ${r['備註'] ? `<dt>備註</dt><dd>${esc(r['備註'])}</dd>` : ''}
      </dl>
      <div class="items">
        ${items.map(i => `<div class="it"><b>${esc(i.name)}${i.spec ? '　' + esc(i.spec) : ''}</b>
            ${i.src ? `<span class="src">${esc(srcLabel(i.src))} 出</span>` : ''}
            <span>× ${i.qty}</span><span>${money(i.price * i.qty)}</span></div>`).join('')}
        <div class="it sum"><span>${ordDisc(r) ? '銷貨金額' : '合計'}</span><span>${money(r['金額'])}</span></div>
      </div>
      ${ordDisc(r) ? `<div class="disc-line">商品合計 ${money(Number(r['未折金額']) || (Number(r['金額']) || 0) + ordDisc(r))}　折扣 <b>− ${money(ordDisc(r))}</b>　→　銷貨金額 <b>${money(r['金額'])}</b></div>` : ''}`;
    if (r['庫存狀態'] === STOCK.FAILED) {
      body += `<div class="note bad">⚠ 這張單的庫存還沒扣成功（可能是當時網路中斷）。請按下面的「重試扣庫存」。</div>`;
    } else if (!done && r['庫存狀態'] === STOCK.RESERVED) {
      body += `<div class="note">已從庫存預留這些貨（放在「預定專區」）。客戶取貨後按「確認取貨完成」才會真正出庫。</div>`;
    }
  } else if (t === TYPES.STOCKUP) {
    const items = parseJSON(r['品項JSON'], []);
    const noteOnly = noteOnlyStockup(r);
    title = String(r['關聯單號'] || '').trim() ? `送貨到 ${esc(r['門市'])}` : `備貨 → ${esc(r['門市'])}`;
    body = `<dl class="kv">
        <dt>備貨日期</dt><dd><b>${esc(r['取貨日期'] || '—')}</b></dd>
        ${r['備註'] ? `<dt>備註</dt><dd>${esc(r['備註'])}</dd>` : ''}
      </dl>
      <div class="items">
        ${items.map(i => `<div class="it"><b>${esc(i.name)}${i.spec ? '　' + esc(i.spec) : ''}</b>
            <span class="src">${esc(srcLabel(i.src))} 出</span><span>× ${i.qty}</span></div>`).join('')}
      </div>`;
    if (String(r['關聯單號'] || '').trim()) {
      body = `<div class="alert-box big">🚚 從總倉調度，請協助備貨
        <span>${noteOnly
          ? `貨在總倉，取件在 ${esc(r['門市'])}。請把下面的貨送到門市。`
          : `${esc(r['門市'])} 的貨已經賣掉了，請從總倉補這些貨過去。`}</span></div>` + body;
    }
    if (r['庫存狀態'] === STOCK.FAILED) {
      body += `<div class="note bad">⚠ 這張備貨單的庫存還沒扣成功。請按下面的「重試扣庫存」。</div>`;
    } else if (noteOnly) {
      /* 不動庫存的送貨提醒單有兩種來源：
         · 關聯單號找得到留言板上的預訂單 → v4.8 以前的預訂單跟單
         · 找不到（關聯的是銷售分頁的單號）→ 小賣勾了「請協助從總倉備貨」 */
      if (!done) body += orderStockup(r)
        ? `<div class="note">這張單<b>不會動庫存</b>——貨已經在預訂單送出時預留好了。
            送到門市後按「已送達」就好，客人取貨請到那張預訂單按「確認取貨完成」。</div>`
        : `<div class="note">這張單<b>不會動庫存</b>——那張小賣單已經<b>直接從總倉扣掉</b>了，
            ${esc(r['門市'])} 的數字從頭到尾沒有動。把貨送到門市交給小賣之後，按「已送達」就好。</div>`;
    } else if (!done && orderStockup(r)) {
      body += `<div class="note">貨現在掛在「預定專區」。送到 ${esc(r['門市'])} 之後按「備貨完成」，
        就會轉進 ${esc(r['門市'])} 的庫存（總數不變），之後客人取貨就從門市扣。
        <b>品項要改請去改那張預訂單</b>，這裡改會對不起來。</div>`;
    } else if (!done && r['庫存狀態'] === STOCK.RESERVED) {
      body += `<div class="note">貨已經從來源移到「預定專區」等著送出。實際送到門市後按「備貨完成」，就會轉進 ${esc(r['門市'])} 的庫存（總數不變）。</div>`;
    }
  } else if (t === TYPES.PURCHASE) {
    const items = parseJSON(r['品項JSON'], []);
    const pieces = items.reduce((s, i) => s + (Number(i.qty) || 0), 0);
    title = items.length ? `進貨需求 ${pieces} 件` : '進貨需求';
    body = `<dl class="kv">
        <dt>需求日期</dt><dd><b>${esc(r['取貨日期'] || '—')}</b></dd>
        ${r['客戶名稱'] ? `<dt>客戶</dt><dd><b>${esc(r['客戶名稱'])}</b></dd>` : ''}
        ${r['備註'] ? `<dt>備註</dt><dd style="white-space:pre-wrap">${esc(r['備註'])}</dd>` : ''}
      </dl>
      ${items.length ? `<div class="items">
        ${items.map(i => `<div class="it"><b>${esc(i.name)}${i.spec ? '　' + esc(i.spec) : ''}</b>
            <span>× ${i.qty}</span></div>`).join('')}
        <div class="it sum"><span>共需要</span><span>${pieces} 件</span></div>
      </div>` : `<div class="note">沒有填現有品項——需求寫在備註裡（公司現有庫存外的產品）。</div>`}`;
    if (r['庫存狀態'] === STOCK.RECEIVED) {
      body += `<div class="note">📦 已確認<b>與需求相同並直接入庫</b>，貨已經加進<b>總倉</b>了。</div>`;
    } else if (r['庫存狀態'] === STOCK.MANUAL) {
      body += `<div class="note bad">⚠ 實際進貨跟需求<b>不一樣</b>，這張單<b>沒有自動入庫</b>——
        請<b>倉庫主管手動把正確的數量加進庫存表</b>。</div>`;
    } else if (!done) {
      body += `<div class="note">貨到了之後按「✓ 確認完成」，可以選擇<b>直接入庫到總倉</b>，或是交給倉庫主管手動處理。</div>`;
    }
  } else if (t === TYPES.SCRAP) {
    const items = parseJSON(r['品項JSON'], []);
    const pieces = items.reduce((s, i) => s + (Number(i.qty) || 0), 0);
    const from = [...new Set(items.map(i => srcLabel(i.src)))].join('、') || '原來源';
    title = `報廢 ${pieces} 件`;
    body = `<dl class="kv">
        <dt>報廢日期</dt><dd><b>${esc(r['取貨日期'] || '—')}</b></dd>
        <dt>報廢原因</dt><dd><b>${esc(r['客戶來源'] || '—')}</b></dd>
        ${r['備註'] ? `<dt>說明</dt><dd>${esc(r['備註'])}</dd>` : ''}
      </dl>
      <div class="items">
        ${items.map(i => `<div class="it"><b>${esc(i.name)}${i.spec ? '　' + esc(i.spec) : ''}</b>
            <span class="src">${esc(srcLabel(i.src))} 扣</span><span>× ${i.qty}</span></div>`).join('')}
        <div class="it sum"><span>共報廢</span><span>${pieces} 件</span></div>
      </div>`;
    if (r['庫存狀態'] === STOCK.FAILED) {
      body += `<div class="note bad">⚠ 這張報廢單的庫存<b>還沒扣成功</b>（可能是當時網路中斷）。請按下面的「重試扣庫存」。</div>`;
    } else if (r['庫存狀態'] === STOCK.SCRAPPED) {
      body += `<div class="note bad">這批貨已經從 <b>${esc(from)}</b> 扣掉了，總數已經減少，而且沒有任何營收。
        打錯的話按「↩ 復原報廢」可以原路加回去。</div>`;
    } else if (r['庫存狀態'] === STOCK.UNSCRAPPED) {
      body += `<div class="note">↩ 這張報廢<b>已經復原</b>，貨已經加回 ${esc(from)}。</div>`;
    }
  } else if (t === TYPES.TASK) {
    title = '任務交接';
    body = `<div style="white-space:pre-wrap">${esc(r['備註'] || '（無內容）')}</div>`;
  } else {
    title = '例行工作';
    const list = String(r['例行工作項目'] || '').split('\n').filter(Boolean);
    body = `<ul style="margin:0;padding-left:20px">${list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`
      + (r['備註'] ? `<div style="margin-top:8px;color:var(--ink-2)">${esc(r['備註'])}</div>` : '');
  }

  let statusTag = r['狀態'] === STATUS.DONE ? '<span class="tag tag-done">已完成</span>'
    : r['狀態'] === STATUS.CANCEL ? '<span class="tag tag-cancel">已取消</span>' : '';
  if (!done && (t === TYPES.ORDER || t === TYPES.STOCKUP) && r['取貨日期']) {
    const d = r['取貨日期'], today = todayStr();
    const word = t === TYPES.ORDER ? '取貨' : '備貨';
    if (d < today) statusTag = `<span class="tag tag-alert">已過${word}日</span>`;
    else if (d === today) statusTag = `<span class="tag tag-routine">今天${word}</span>`;
  }

  // 修改紀錄（可收合）
  const chgLines = String(r['修改紀錄'] || '').split('\n').filter(Boolean);
  if (chgLines.length) {
    body += `<details class="chg"><summary>修改紀錄（${chgLines.length} 次）</summary>
      ${chgLines.map(x => `<div>${esc(x)}</div>`).join('')}</details>`;
  }

  const edit = `<button class="btn btn-sm" data-act="edit" data-id="${esc(r.id)}">✎ 修改</button>`;
  let actions = '';
  if (t === TYPES.SCRAP) {
    // 報廢沒有「修改」——改數字等於改庫存，太容易出錯。要改就先復原，再重開一張
    if (r['庫存狀態'] === STOCK.FAILED) {
      actions = `<button class="btn btn-sm btn-primary" data-act="retry" data-id="${esc(r.id)}">重試扣庫存</button>
        <button class="btn btn-sm btn-danger" data-act="cancel" data-id="${esc(r.id)}">取消這張報廢單</button>`;
    } else if (r['庫存狀態'] === STOCK.SCRAPPED) {
      actions = `<button class="btn btn-sm btn-danger" data-act="unscrap" data-id="${esc(r.id)}">↩ 復原報廢（庫存加回）</button>`;
    } else if (r['狀態'] === STATUS.CANCEL) {
      actions = `<button class="btn btn-sm btn-danger" data-act="del" data-id="${esc(r.id)}">🗑 刪除這筆紀錄</button>`;
    }
  } else if (t === TYPES.PURCHASE && !done) {
    actions = `<button class="btn btn-sm btn-ok" data-act="receive" data-id="${esc(r.id)}">✓ 確認完成</button>
      ${edit}<button class="btn btn-sm btn-danger" data-act="cancel" data-id="${esc(r.id)}">取消這筆需求</button>`;
  } else if (!done) {
    if (t === TYPES.STOCKUP) {
      actions = r['庫存狀態'] === STOCK.FAILED
        ? `<button class="btn btn-sm btn-primary" data-act="retry" data-id="${esc(r.id)}">重試扣庫存</button>
           ${edit}<button class="btn btn-sm btn-danger" data-act="cancel" data-id="${esc(r.id)}">取消備貨</button>`
        : `<button class="btn btn-sm btn-ok" data-act="transfer" data-id="${esc(r.id)}">✓ ${noteOnlyStockup(r) ? '已送達門市' : '備貨完成'}</button>
           ${edit}<button class="btn btn-sm btn-danger" data-act="cancel" data-id="${esc(r.id)}">取消備貨</button>`;
    } else if (t === TYPES.ORDER) {
      if (r['庫存狀態'] === STOCK.FAILED) {
        actions = `<button class="btn btn-sm btn-primary" data-act="retry" data-id="${esc(r.id)}">重試扣庫存</button>
                   ${edit}
                   <button class="btn btn-sm btn-danger" data-act="cancel" data-id="${esc(r.id)}">取消此單</button>`;
      } else {
        actions = `<button class="btn btn-sm btn-ok" data-act="ship" data-id="${esc(r.id)}">✓ 確認取貨完成</button>
                   ${edit}
                   <button class="btn btn-sm btn-danger" data-act="cancel" data-id="${esc(r.id)}">取消預訂</button>`;
      }
    } else {
      actions = `<button class="btn btn-sm btn-ok" data-act="finish" data-id="${esc(r.id)}">✓ 已處理完成</button>${edit}`;
    }
  } else if (r['狀態'] === STATUS.CANCEL) {
    actions = `<button class="btn btn-sm btn-danger" data-act="del" data-id="${esc(r.id)}">🗑 刪除這筆紀錄</button>`;
  }

  return `<article class="card ${done ? 'is-done' : ''}">
    <div class="card-top">
      <span class="tag ${tagCls}">${esc(t)}</span>
      <span class="tag tag-store">${esc(r['門市'])}</span>
      <h3 class="card-title">${title}</h3>
      ${statusTag}
    </div>
    <div class="card-body">${body}</div>
    <div class="card-foot">
      <span class="meta">${esc(r['建立者'])}　${esc(r['建立時間'])}
        ${done && r['完成時間'] ? `　·　${esc(r['狀態'])}：${esc(r['完成者'])} ${esc(r['完成時間'])}` : ''}
        ${r['最後修改者'] ? `<br>✎ 最後修改：${esc(r['最後修改者'])}　${esc(r['最後修改時間'])}` : ''}</span>
      ${actions}
    </div>
  </article>`;
}

/* ----------------------------- 動作處理 -------------------------------- */
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const r = S.board.find(x => x.id === b.dataset.id);
  if (!r) return;
  if (S.busy) return;
  const act = b.dataset.act;

  if (act === 'edit') { openForm(r.id); return; }

  if (act === 'ship') {
    const plan = parseJSON(r['庫存異動JSON'], []);
    // 貨已經被跟單備貨單轉進門市的話，要從門市扣，不能再去扣預定專區（那裡已經空了）
    const atStore = atStoreAlready(r);
    const shipMode = atStore ? 'shipAt' : 'ship';
    const shipDest = atStore ? storeCol(r['門市']) : null;
    /* 業務是誰：照 email 去查業務同仁名單。查得到就直接用，
       查不到（舊單沒記 email、或名單裡沒這個人）就跳一排名字讓人選——
       以前這裡會把 Google 帳號的顯示名稱（Mini Hsu）直接寫進試算表。 */
    const known = window.orderStaff ? window.orderStaff(r) : '';
    const list = window.staffList ? window.staffList() : [];
    const needPick = !known && list.length;
    const mine = String(r['建立者Email'] || '').trim().toLowerCase() === userEmail().toLowerCase()
      && !!userEmail();
    const res = await confirmModal({
      title: '確認客人已取貨？',
      lines: `<p>客戶：<b>${esc(r['客戶名稱'])}</b></p>
              <p style="font-size:15px">應收 <b>${money(r['金額'])}</b>${
                ordDisc(r) ? `<span style="font-size:13px;font-weight:400;color:var(--ink-3)">（已折 ${money(ordDisc(r))}）</span>` : ''
              }　·　收款 <b>${esc(ordPayWay(r))}</b></p>
              ${needPick ? '' : mine
                ? `<p style="font-size:13.5px;color:var(--ink-3)">業務會記 <b>${esc(known)}</b>（這張單就是你開的）。</p>`
                : `<div class="alert-box">業務會記 <b>${esc(known || r['建立者'] || '（未填）')}</b>（當初開單的人），<b>不是你</b>。
                    你按確認只是幫忙出貨，系統會另外記下出貨的人是 ${esc(userName())}。</div>`}
              <p style="color:var(--ink-2);font-size:14px">${atStore
                ? `這批貨之前已經由備貨單轉進 <b>${esc(r['門市'])}</b>，所以會從<b>門市</b>扣掉，總數才會真正減少：`
                : '按下確定後會從庫存的「預定專區」扣掉，總數才會真正減少：'}</p>
              <pre class="pre">${esc(planText(plan, shipMode, shipDest))}</pre>
              ${needPick
                ? `<div class="warn-box">這張單的開單者是 <b>${esc(r['建立者'] || '（未填）')}</b>，
                     <b>在業務同仁名單裡找不到對應的人</b>（舊單沒記 email，或名單還沒加這個人）。<br>
                     <b>請選這筆業績要算誰的：</b></div>`
                : ''}`,
      choices: needPick ? { name: 'staff', require: true, options: list.map(n => ({ v: n, label: n })) } : null,
      okText: '確定，已取貨'
    });
    if (!res) return;
    const staff = needPick ? res.staff : known;
    await doAction(b, async () => {
      await applyPlan(plan, shipMode, shipDest);
      await updateBoardRow(r, { 狀態: STATUS.DONE, 完成時間: nowStr(), 完成者: userName(), 庫存狀態: STOCK.SHIPPED });
      // 貨已經出去了，還開著的跟單備貨單要收掉，不然有人再按一次會憑空搬貨
      try { await closeCompanion(r, '已取貨完成'); } catch (err) { console.warn('收起跟單備貨單失敗', err); }
      let extra = '';
      if (window.createShopSaleFromOrder) {
        try { await window.createShopSaleFromOrder(r, staff); extra = '，並開了一張來店銷售單'; }
        catch (err) { console.warn('自動建立來店銷售單失敗', err); extra = '（來店銷售單建立失敗，請手動補開）'; }
      }
      toast('已完成並扣除庫存' + extra, 'ok');
    });
  }

  if (act === 'cancel') {
    const plan = normPlan(parseJSON(r['庫存異動JSON'], []));
    const companion = orderStockup(r);        // 跟著預訂單開的備貨單
    const atStore = atStoreAlready(r);        // 預訂單的貨已經轉進門市了
    /* 這兩種情況取消時「不能動庫存」：
       · 跟單備貨單：貨是那張預訂單預留的，這裡退回去會把預訂單的貨洗掉
       · 已轉進門市的預訂單：貨就在門市架上，取消等於變回一般庫存，不用再搬 */
    const reserved = r['庫存狀態'] === STOCK.RESERVED && !companion;
    const isStock = r['類型'] === TYPES.STOCKUP;
    const isScrap = r['類型'] === TYPES.SCRAP;
    const isBuy = r['類型'] === TYPES.PURCHASE;
    const backHome = [...new Set(plan.map(p => srcLabel(p.src)))].join('、') || '原來源';
    const res = await confirmModal({
      title: isBuy ? '要取消這筆進貨需求嗎？' : isScrap ? '要取消這張報廢單嗎？'
        : isStock ? '要取消這張備貨單嗎？' : '要取消這張預訂單嗎？',
      lines: `<p>${isBuy ? (r['客戶名稱'] ? '客戶：<b>' + esc(r['客戶名稱']) + '</b>' : '門市：<b>' + esc(r['門市']) + '</b>')
                : isScrap ? '報廢原因：<b>' + esc(r['客戶來源'] || '—') + '</b>'
                : isStock ? '備貨去向：<b>' + esc(r['門市']) + '</b>'
                : '客戶：<b>' + esc(r['客戶名稱'] || '（無）') + '</b>'}</p>` +
        (reserved
          ? `<p style="color:var(--ink-2);font-size:14px">預定專區的貨要退回哪裡？（預設退回原來源：${esc(backHome)}）</p>`
          : companion
          ? `<div class="alert-box">這張是配合預訂單 <b>${esc(companion['客戶名稱'] || companion.id)}</b> 開的備貨單。
               貨是<b>那張預訂單</b>預留在「預定專區」的，取消這張<b>不會動到庫存</b>。<br>
               如果整筆訂單都不要了，請去取消<b>那張預訂單</b>，貨才會退回去。</div>`
          : atStore
          ? `<div class="alert-box">這張單的貨<b>已經由備貨單轉進 ${esc(r['門市'])}</b> 了。
               取消不會動庫存——那批貨就留在 ${esc(r['門市'])}，變成門市的一般庫存可以賣。<br>
               如果要把貨送回總倉，請另外開一張備貨單處理。</div>`
          : `<p style="color:var(--ink-2);font-size:14px">這張單的庫存還沒扣，取消不會動到庫存。</p>`),
      choices: reserved ? {
        name: 'dest',
        options: [{ v: '', label: `原來源（${backHome}）` },
                  ...srcOptions().map(o => ({ v: o.col, label: o.label }))]
      } : null,
      preview: reserved ? dest => `<pre class="pre">${esc(planText(plan, 'restore', dest || null))}</pre>` : null,
      okText: '確定取消',
      danger: true
    });
    if (!res) return;
    await doAction(b, async () => {
      if (reserved) await applyPlan(plan, 'restore', res.dest || null);
      await updateBoardRow(r, {
        狀態: STATUS.CANCEL, 完成時間: nowStr(), 完成者: userName(),
        // 本來就沒扣成功的單（庫存狀態＝未扣）不要假裝「已還原」，維持原樣才看得出真相
        庫存狀態: reserved ? STOCK.RESTORED : (r['庫存狀態'] || STOCK.NA),
        修改紀錄: (r['修改紀錄'] ? r['修改紀錄'] + '\n' : '')
          + `${nowStr()} ${userName()}：取消${isBuy ? '進貨需求' : isScrap ? '報廢' : isStock ? '備貨' : '預訂'}`
          + (reserved ? `，庫存退回 ${res.dest ? srcLabel(res.dest) : backHome}`
            : companion ? `（庫存未動，貨由預訂單 ${companion.id} 持有）`
            : atStore ? `（庫存未動，貨留在 ${r['門市']} 成為一般庫存）`
            : '（庫存未動）')
      });
      // 預訂單取消了 → 還開著的跟單備貨單要一起收掉，不然它還會想搬一批不存在的貨
      if (r['類型'] === TYPES.ORDER) {
        try { await closeCompanion(r, '已取消'); } catch (err) { console.warn('收起跟單備貨單失敗', err); }
      }
      toast(reserved ? '已取消，庫存已退回 ' + (res.dest ? srcLabel(res.dest) : backHome) : '已取消（庫存未動）', 'ok');
    });
  }

  // 備貨完成 → 把預定專區的貨轉進對應門市（總數不變）
  if (act === 'transfer') {
    const plan = normPlan(parseJSON(r['庫存異動JSON'], []));
    const dest = storeCol(r['門市']);
    const linked = noteOnlyStockup(r);            // v4.8 以前的跟單：沒記庫存，不動庫存
    const ord = linked ? null : orderStockup(r);  // v4.9 起的跟單：真的把貨轉進門市
    const ok = await confirmModal({
      title: linked || ord ? '貨已經送到門市了？' : '備貨已經送到門市了？',
      lines: linked
        ? orderStockup(r)
          ? `<p>去向：<b>${esc(r['門市'])}</b>　（配合預訂單 ${esc(r['關聯單號'])}）</p>
             <p style="color:var(--ink-2);font-size:14px">這張是舊版的送貨提醒單，<b>不會動到庫存</b>。
             貨還是留在「預定專區」，等客人來取貨時，請到那張預訂單按「確認取貨完成」。</p>`
          : `<p>去向：<b>${esc(r['門市'])}</b>　（配合小賣單 ${esc(r['關聯單號'])}）</p>
             <p style="color:var(--ink-2);font-size:14px">這張是送貨提醒單，<b>不會動到庫存</b>。
             那張小賣單送出時就已經<b>直接從總倉扣掉</b>了，${esc(r['門市'])} 的數字從頭到尾沒有動。
             貨送到門市交給小賣之後，按下面的「已送達」就好。</p>`
        : ord
        ? `<p>去向：<b>${esc(r['門市'])}</b>　（配合預訂單 ${esc(ord['客戶名稱'] || ord.id)}）</p>
           <p style="color:var(--ink-2);font-size:14px">按下確定後，這批貨會從「預定專區」<b>轉進 ${esc(r['門市'])} 的庫存</b>
           （總數不變，只是換位置），門市的數字就會跟架上的貨對起來：</p>
           <pre class="pre">${esc(planText(plan, 'transfer', dest))}</pre>
           <div class="alert-box">轉進門市之後，那張預訂單的「確認取貨完成」會改成<b>從 ${esc(r['門市'])} 扣</b>，
             不再從預定專區扣。<br>
             要注意的是：這批貨會變成 ${esc(r['門市'])} 的<b>一般庫存</b>，架上有人要買同一支的話，
             請先確認不是客人訂的那幾盒。</div>`
        : `<p>去向：<b>${esc(r['門市'])}</b></p>
           ${!plan.length && r['庫存狀態'] === STOCK.RESERVED
             ? `<div class="warn-box">⚠ 這張單標著「已預留」，但<b>沒有記錄當初扣了哪些貨</b>（庫存異動JSON 是空的）。<br>
                 按下確定只會把單子標成完成，<b>庫存不會有任何變動</b>，「預定專區」那些數量會留在原地。<br>
                 請先找負責人確認這批貨當初是怎麼扣的，再決定要不要按。</div>`
             : `<p style="color:var(--ink-2);font-size:14px">按下確定後，這些貨會從「預定專區」轉進 ${esc(r['門市'])} 的庫存。
                 <b>總數不會變</b>，只是換了位置。</p>
                <pre class="pre">${esc(planText(plan, 'transfer', dest))}</pre>`}`,
      okText: linked ? '確定，已送達' : '確定，已入庫'
    });
    if (!ok) return;
    await doAction(b, async () => {
      if (!linked) await applyPlan(plan, 'transfer', dest);
      await updateBoardRow(r, {
        狀態: STATUS.DONE, 完成時間: nowStr(), 完成者: userName(),
        庫存狀態: linked ? STOCK.NA : STOCK.TRANSFERRED
      });
      // 跟單把貨轉進門市了 → 預訂單也要改成「已轉入門市」，
      // 不然客人取貨時會再去扣預定專區（那裡已經空了），數字就會變成負的
      if (ord) {
        await updateBoardRow(ord, {
          庫存狀態: STOCK.TRANSFERRED,
          修改紀錄: (ord['修改紀錄'] ? ord['修改紀錄'] + '\n' : '')
            + `${nowStr()} ${userName()}：備貨單 ${r.id} 已把貨從預定專區轉進 ${r['門市']}，取貨完成改從 ${r['門市']} 扣`
        });
      }
      toast(linked ? '已標記送達 ' + r['門市'] : '備貨完成，已轉入 ' + r['門市'], 'ok');
    });
  }

  // 進貨需求確認完成：兩個選項——直接入庫，或交給倉庫主管手動處理
  if (act === 'receive') {
    const items = parseJSON(r['品項JSON'], []);
    const plan = items.length
      ? normPlan(items.map(i => ({ row: i.row, name: i.name, spec: i.spec, qty: i.qty, src: CONFIG.H.warehouse })))
      : [];
    const res = await confirmModal({
      title: '這筆進貨需求處理完了？',
      lines: `<p>${r['客戶名稱'] ? '客戶：<b>' + esc(r['客戶名稱']) + '</b>　' : ''}${esc(r['門市'])}　${esc(r['取貨日期'] || '')}</p>
        ${r['備註'] ? `<pre class="pre">${esc(r['備註'])}</pre>` : ''}
        ${plan.length ? '' : `<div class="alert-box">這張單<b>沒有填現有品項</b>（需求寫在備註），
          所以沒有東西可以自動入庫。請選第二個選項，由倉庫主管處理。</div>`}
        <p style="font-size:14px;color:var(--ink-2)">實際進貨跟這張需求單一樣嗎？</p>`,
      choices: {
        name: 'how',
        options: [
          { v: 'in', label: '與實際進貨需求相同，請直接入庫', off: !plan.length,
            offNote: '這張單沒有填現有品項，沒有東西可以入庫' },
          { v: 'manual', label: '與實際進貨不相同，請倉庫主管手動入庫' }
        ]
      },
      preview: how => how === 'in'
        ? `<p style="font-size:14px;color:var(--ink-2)">這些貨會<b>加進總倉</b>（總數增加）：</p>
           <pre class="pre">${esc(planText(plan, 'receive'))}</pre>`
        : `<div class="alert-box">這張單會標成完成，但<b>庫存一個數字都不會動</b>。<br>
             請<b>倉庫主管依照實際到貨的數量，手動把庫存加進庫存表</b>。<br>
             卡片上會留紅字提醒，之後查得到是誰按的。</div>`,
      okText: '確定'
    });
    if (!res) return;
    const putIn = res.how === 'in' && plan.length;
    await doAction(b, async () => {
      if (putIn) await applyPlan(plan, 'receive');
      await updateBoardRow(r, {
        狀態: STATUS.DONE, 完成時間: nowStr(), 完成者: userName(),
        庫存狀態: putIn ? STOCK.RECEIVED : STOCK.MANUAL,
        修改紀錄: (r['修改紀錄'] ? r['修改紀錄'] + '\n' : '')
          + `${nowStr()} ${userName()}：${putIn ? '與需求相同，已直接入庫總倉' : '與實際進貨不同，待倉庫主管手動入庫'}`
      });
      toast(putIn ? '已入庫到總倉' : '已標記完成，請倉庫主管手動入庫', 'ok');
    });
  }

  if (act === 'finish') {
    await doAction(b, async () => {
      await updateBoardRow(r, { 狀態: STATUS.DONE, 完成時間: nowStr(), 完成者: userName(), 庫存狀態: STOCK.NA });
      toast('已標記完成', 'ok');
    });
  }

  if (act === 'retry') {
    const scrap = r['類型'] === TYPES.SCRAP;
    await doAction(b, async () => {
      await applyPlan(parseJSON(r['庫存異動JSON'], []), scrap ? 'scrap' : 'reserve');
      await updateBoardRow(r, scrap
        ? { 狀態: STATUS.DONE, 完成時間: nowStr(), 完成者: userName(), 庫存狀態: STOCK.SCRAPPED }
        : { 庫存狀態: STOCK.RESERVED });
      toast(scrap ? '報廢庫存已扣除' : '庫存已預留完成', 'ok');
    });
  }

  // 報廢打錯了：把貨原路加回去，單子標成已取消
  if (act === 'unscrap') {
    const plan = normPlan(parseJSON(r['庫存異動JSON'], []));
    if (!plan.length) return alert('這張報廢單沒有記錄扣了哪些貨，沒辦法自動復原。請找負責人手動調整庫存。');
    const ok = await confirmModal({
      title: '復原這張報廢單？',
      lines: `<p>原因：<b>${esc(r['客戶來源'] || '—')}</b>　${esc(r['取貨日期'] || '')}　${esc(r['門市'])}</p>
        <p style="font-size:14px;color:var(--ink-2)">按下確定後，這些貨會<b>原路加回庫存</b>：</p>
        <pre class="pre">${esc(planText(plan, 'unscrap'))}</pre>
        <div class="alert-box">請先確認<b>貨真的還在、也清點過了</b>再按。按錯的話庫存會多算。
          復原後這張報廢單會標成「已取消」留在紀錄裡。</div>`,
      okText: '確定，復原報廢',
      danger: true
    });
    if (!ok) return;
    await doAction(b, async () => {
      await applyPlan(plan, 'unscrap');
      await updateBoardRow(r, {
        狀態: STATUS.CANCEL, 完成時間: nowStr(), 完成者: userName(), 庫存狀態: STOCK.UNSCRAPPED,
        修改紀錄: (r['修改紀錄'] ? r['修改紀錄'] + '\n' : '')
          + `${nowStr()} ${userName()}：復原報廢，庫存已加回`
      });
      toast('已復原報廢，庫存已加回', 'ok');
    });
  }

  // 永久刪除（只開放給已取消的紀錄）
  if (act === 'del') {
    if (r['狀態'] !== STATUS.CANCEL) return alert('只有「已取消」的紀錄才能刪除。');
    const ok1 = await confirmModal({
      title: '永久刪除這筆紀錄？',
      lines: `<p>${esc(r['類型'])}　${esc(r['門市'])}</p>
              <p>客戶：<b>${esc(r['客戶名稱'] || '（無）')}</b>${r['金額'] ? '　' + money(r['金額']) : ''}</p>
              <p style="font-size:14px;color:var(--ink-2)">建立者 ${esc(r['建立者'])}　${esc(r['建立時間'])}</p>
              <div class="warn-box">這會把試算表「留言板」裡的這一列整列刪掉，<b>無法復原</b>。<br>
              庫存已經在取消時還原過了，刪除不會再動到庫存。</div>`,
      okText: '我確定，刪除',
      danger: true
    });
    if (!ok1) return;
    const ok2 = await confirmModal({
      title: '最後確認',
      lines: `<p>真的要刪除「<b>${esc(r['客戶名稱'] || r['類型'])}</b>」這筆已取消的紀錄嗎？</p>
              <p style="font-size:14px;color:var(--ink-2)">刪掉後就查不到了。若只是想留著看，按「取消」即可。</p>`,
      okText: '永久刪除',
      danger: true
    });
    if (!ok2) return;
    await doAction(b, async () => {
      await deleteBoardRow(r);
      toast('已刪除這筆紀錄', 'ok');
    });
  }
});

/** 整列刪除留言板的某一筆（刪除前先確認位置沒被別人動過） */
async function deleteBoardRow(r) {
  const check = await readRange(S.boardTitle, `A${r._row}`);
  if (String((check[0] || [])[0] || '') !== r.id) {
    throw new Error('這筆紀錄在試算表的位置已經變動（可能有人同時在操作）。\n請按右上角「↻ 更新」後再試一次。');
  }
  await api(`${CONFIG.SPREADSHEET_ID}:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({
      requests: [{
        deleteDimension: {
          range: { sheetId: S.boardSheetId, dimension: 'ROWS', startIndex: r._row - 1, endIndex: r._row }
        }
      }]
    })
  });
}

/**
 * 通用確認視窗。
 * 取消 → 回傳 null；確定 → 回傳物件（有 choices 時帶著選中的值，例如 { dest: '三重店' }）
 */
function confirmModal({ title, lines, okText, danger, choices, preview }) {
  return new Promise(res => {
    const host = document.createElement('div');
    const chipsHTML = choices ? `<div class="field" style="margin-bottom:10px">
        <div class="chips" id="cmChips">
          ${(() => {
            const first = choices.require ? -1
              : choices.value !== undefined
                ? choices.options.findIndex(o => o.v === choices.value)
                : choices.options.findIndex(o => !o.off);
            return choices.options.map((o, i) =>
              `<button class="chip ${i === first ? 'on' : ''}${o.off ? ' off' : ''}"
                 data-v="${esc(o.v)}"${o.off ? ' disabled title="' + esc(o.offNote || '這個選項現在不能用') + '"' : ''}
                >${esc(o.label)}</button>`).join('');
          })()}
        </div>
      </div>` : '';
    host.innerHTML = `<div class="modal">
      <div class="sheet" style="max-width:460px">
        <div class="sheet-head"><h2>${esc(title)}</h2></div>
        <div class="sheet-body">${lines}${chipsHTML}<div id="cmPreview"></div></div>
        <div class="sheet-foot">
          <button class="btn" data-no>取消</button>
          <button class="btn ${danger ? 'btn-danger-solid' : 'btn-primary'}" data-yes>${esc(okText || '確定')}</button>
        </div>
      </div></div>`;
    document.body.appendChild(host);

    // choices.value 可以指定預選；choices.require = true 代表沒選就不給按確定
    let picked = choices
      ? (choices.value !== undefined ? choices.value
        : choices.require ? null
          : (choices.options.find(o => !o.off) || choices.options[0]).v)
      : undefined;
    const okBtn = host.querySelector('[data-yes]');
    const syncOk = () => { if (choices && choices.require) okBtn.disabled = (picked === null || picked === ''); };
    syncOk();
    const drawPreview = () => {
      const el = host.querySelector('#cmPreview');
      if (preview && el) el.innerHTML = preview(picked);
    };
    if (choices) {
      host.querySelectorAll('#cmChips .chip').forEach(c => c.onclick = () => {
        if (c.disabled) return;
        picked = c.dataset.v;
        host.querySelectorAll('#cmChips .chip').forEach(x => x.classList.toggle('on', x === c));
        syncOk(); drawPreview();
      });
    }
    drawPreview();

    const done = v => { host.remove(); res(v); };
    host.querySelector('[data-no]').onclick = () => done(null);
    okBtn.onclick = () => {
      if (choices && choices.require && (picked === null || picked === '')) return;
      done(choices ? { [choices.name]: picked } : {});
    };
    host.querySelector('.modal').onclick = ev => { if (ev.target.classList.contains('modal')) done(null); };
  });
}

function userName() { return (S.user && (S.user.name || S.user.email)) || '未知'; }
/** 登入的 Google 帳號 email——業務名單是靠這個對的，顯示名稱不可靠 */
function userEmail() { return String((S.user && S.user.email) || '').trim(); }

async function doAction(btn, fn) {
  S.busy = true; btn.disabled = true; const old = btn.textContent; btn.textContent = '處理中…';
  try { await fn(); await refreshAll(); }
  catch (err) { alert('操作失敗：\n\n' + err.message); }
  finally { S.busy = false; btn.disabled = false; btn.textContent = old; }
}

/** 更新留言板某一列的部分欄位 */
async function updateBoardRow(r, patch) {
  const data = [];
  for (const k of Object.keys(patch)) {
    const ci = C[k];
    if (ci === undefined) continue;
    data.push({ range: `'${S.boardTitle}'!${colLetter(ci)}${r._row}`, values: [[patch[k]]] });
    r[k] = patch[k];
  }
  await writeRanges(data);
}

/* ----------------------------- 新增作業表單 ---------------------------- */
let FORM = null;

function openForm(editId) {
  const r = editId ? S.board.find(x => x.id === editId) : null;

  if (r) {
    FORM = {
      editId: r.id,
      type: r['類型'],
      store: r['門市'] || CONFIG.STORES[0].label,
      source: r['客戶來源'] || CONFIG.SOURCES[0],
      slot: r['取貨時段'] || CONFIG.SLOTS[0],
      cName: r['客戶名稱'] || '',
      date: r['取貨日期'] || todayStr(),
      note: splitNote(r['備註']).text,
      noteTags: splitNote(r['備註']).tags,
      discount: ordDisc(r) ? String(ordDisc(r)) : '',
      payWay: ordPayWay(r),
      taskText: r['類型'] === TYPES.TASK ? (r['備註'] || '') : '',
      routines: String(r['例行工作項目'] || '').split('\n').filter(Boolean)
    };
    // 品項一律用「名稱＋規格」找回來，不能信單子上記的列號
    const parsed = parseJSON(r['品項JSON'], []).map(i => {
      const hit = findProduct(i);
      return { name: hit ? hit.name : (i.name || ''), spec: hit ? hit.spec : (i.spec || ''),
               row: hit ? hit.sheetRow : i.row,
               qty: i.qty, price: i.price || 0, src: i.src || i.storeCol || DEFAULT_SRC(),
               cat: hit ? hit.cat : null, missing: !hit };
    });
    const lost = parsed.filter(x => x.missing);
    if (lost.length) {
      FORM = null;
      return alert('這筆留言有品項在庫存表找不到，為了避免庫存算錯，先不開放修改：\n\n'
        + lost.map(x => `・${x.name} ${x.spec}`).join('\n')
        + '\n\n可能是產品被改名或刪除了。請先確認庫存表，或取消這張單重開一張。');
    }
    // 預訂單整張單一個來源：沿用單子上原本的來源（第一個品項的）
    FORM.orderSrc = (parsed[0] || {}).src || DEFAULT_SRC();
    FORM.groups = groupsFromItems(parsed);
  } else {
    FORM = {
      editId: null, type: TYPES.ORDER, store: CONFIG.STORES[0].label,
      source: CONFIG.SOURCES[0], slot: CONFIG.SLOTS[0], routines: [],
      reason: SCRAP_REASONS[0],
      discount: '', payWay: PAY_WAYS[0], noteTags: [],
      orderSrc: S.lastSrc || DEFAULT_SRC(), groups: [newGroup()]
    };
  }

  const host = $('modalHost');
  host.innerHTML = `<div class="modal" id="modal">
    <div class="sheet">
      <div class="sheet-head">
        <h2>${r ? '修改' + esc(FORM.type) : '新增作業'}</h2>
        <button class="btn btn-ghost" id="closeForm">✕</button>
      </div>
      <div class="sheet-body">
        ${r ? `<div class="edit-hint">正在修改 ${esc(r['建立者'])} 於 ${esc(r['建立時間'])} 建立的這筆留言。<br>
                 送出後會記錄「${esc(userName())}」修改了哪些欄位。作業類型不能更改。</div>`
            : `<div class="field">
                 <label>作業類型</label>
                 <div class="chips" id="typeChips">
                   ${Object.values(TYPES).map(t => `<button class="chip ${t === TYPES.ORDER ? 'on' : ''}" data-type="${t}">${t}</button>`).join('')}
                 </div>
               </div>`}
        <div id="storeRow">${storeRowHTML()}</div>
        <div id="formBody"></div>
      </div>
      <div class="sheet-foot">
        <button class="btn" id="cancelForm">取消</button>
        <button class="btn btn-primary" id="submitForm">${r ? '儲存修改' : '送出作業'}</button>
      </div>
    </div></div>`;

  $('closeForm').onclick = $('cancelForm').onclick = closeForm;
  $('submitForm').onclick = submitForm;
  if ($('typeChips')) {
    host.querySelectorAll('#typeChips .chip').forEach(c => c.onclick = () => {
      FORM.type = c.dataset.type;
      host.querySelectorAll('#typeChips .chip').forEach(x => x.classList.toggle('on', x === c));
      // 進貨需求可以選「不指定」，其他類型不行，所以門市那一列也要重畫
      if (!storeOptions().includes(FORM.store)) FORM.store = storeOptions()[0];
      const row = $('storeRow');
      if (row) { row.innerHTML = storeRowHTML(); wireStoreChips(); }
      renderFormBody();
    });
  }
  wireStoreChips();
  renderFormBody();
}
function closeForm() { $('modalHost').innerHTML = ''; FORM = null; }

/** 這個類型可以選哪些門市（只有進貨需求多一個「不指定」） */
function storeOptions() {
  const list = CONFIG.STORES.map(s => s.label);
  return FORM && FORM.type === TYPES.PURCHASE ? list.concat(NO_STORE) : list;
}
function storeRowHTML() {
  const opt = FORM && FORM.type === TYPES.PURCHASE;
  return `<div class="field">
    <label>對應門市${opt ? '<span class="opt-note">選填</span>' : ' <span class="req">*</span>'}</label>
    <div class="chips" id="storeChips">
      ${storeOptions().map(x => `<button class="chip ${x === FORM.store ? 'on' : ''}" data-store="${esc(x)}">${esc(x)}</button>`).join('')}
    </div>
    ${opt ? '<div class="hint-row">哪一間要的就選哪一間；全公司共用的需求選「不指定」</div>' : ''}
  </div>`;
}
function wireStoreChips() {
  document.querySelectorAll('#storeChips .chip').forEach(c => c.onclick = () => {
    FORM.store = c.dataset.store;
    document.querySelectorAll('#storeChips .chip').forEach(x => x.classList.toggle('on', x === c));
    if (FORM.type === TYPES.ORDER) renderFormBody();
  });
}
/** 備貨用：一個群組 = 一支產品 + 一個出貨來源 + 各規格的數量 */
function newGroup() {
  return { cat: S.lastCat || null, name: '', src: S.lastSrc || DEFAULT_SRC(), qty: {}, price: {} };
}
/** 預訂單整張單只有一個出貨來源（備貨單才是一個產品一個來源） */
const oneSrc = () => FORM && FORM.type === TYPES.ORDER;
/** 進貨需求：貨是從外面進來的，沒有「從哪裡出」，也不用填單價 */
const isPurchase = () => FORM && FORM.type === TYPES.PURCHASE;
const formSrc = () => (FORM && FORM.orderSrc) || DEFAULT_SRC();

function renderFormBody() {
  const b = $('formBody');

  if (FORM.type === TYPES.STOCKUP) {
    b.innerHTML = `
      <div class="field"><label>備貨日期 <span class="req">*</span></label>
        <input type="date" id="fDate" value="${FORM.date || todayStr()}"></div>
      <div class="field"><label>備貨品項 <span class="req">*</span></label>
        <div id="groupRows"></div>
        <button class="btn add-item" id="addGroup">＋ 增加另一個產品</button>
        <div class="total-bar"><span>合計</span><span id="gTotal">0 項 · 0 件</span></div>
      </div>
      <div class="field"><label>備註</label>
        ${noteTagsField('noteTags', FORM.noteTags)}
        <textarea id="fNote" placeholder="例如：週三送貨車一起帶過去">${esc(FORM.note || '')}</textarea></div>`;
    FORM.date = FORM.date || todayStr();
    $('fDate').oninput = e => FORM.date = e.target.value;
    $('fNote').oninput = e => FORM.note = e.target.value;
    wireNoteTags('noteTags', () => FORM.noteTags, t => FORM.noteTags = t);
    $('addGroup').onclick = () => { FORM.groups.push(newGroup()); renderGroups(); };
    renderGroups();
    return;
  }

  // ───── 報廢：負向扣庫存，送出就直接從來源扣掉，不經過預定專區 ─────
  if (FORM.type === TYPES.SCRAP) {
    b.innerHTML = `
      <div class="scrap-warn">⚠ 報廢是<b>直接把貨從庫存扣掉</b>
        <span>總數會真的變少，而且沒有任何營收。請先清點確認，再送出。按錯了可以在卡片上「復原報廢」把貨加回去。</span></div>
      <div class="field"><label>報廢日期 <span class="req">*</span></label>
        <input type="date" id="fDate" value="${FORM.date || todayStr()}"></div>
      <div class="field"><label>報廢原因 <span class="req">*</span></label>
        <div class="chips" id="scrapChips">
          ${SCRAP_REASONS.map(x => `<button class="chip${x === FORM.reason ? ' on' : ''}" data-reason="${esc(x)}">${esc(x)}</button>`).join('')}
        </div></div>
      <div class="field"><label>報廢品項 <span class="req">*</span></label>
        <div id="groupRows"></div>
        <button class="btn add-item" id="addGroup">＋ 增加另一個產品</button>
        <div class="total-bar"><span>合計</span><span id="gTotal">0 項 · 0 件</span></div>
      </div>
      <div class="field"><label>說明 <span class="req">*</span></label>
        <textarea id="fNote" placeholder="例如：客人退回的煙彈外盒進水，無法再販售">${esc(FORM.note || '')}</textarea></div>`;
    FORM.date = FORM.date || todayStr();
    $('fDate').oninput = e => FORM.date = e.target.value;
    $('fNote').oninput = e => FORM.note = e.target.value;
    b.querySelectorAll('#scrapChips .chip').forEach(c => c.onclick = () => {
      FORM.reason = c.dataset.reason;
      b.querySelectorAll('#scrapChips .chip').forEach(x => x.classList.toggle('on', x === c));
    });
    $('addGroup').onclick = () => { FORM.groups.push(newGroup()); renderGroups(); };
    renderGroups();
    return;
  }

  // ───── 進貨需求：全部欄位都選填，品項或備註有一個就能送 ─────
  if (FORM.type === TYPES.PURCHASE) {
    b.innerHTML = `
      <div class="field"><label>需求日期<span class="opt-note">選填</span></label>
        <input type="date" id="fDate" value="${FORM.date || todayStr()}"></div>
      <div class="field"><label>客戶聯繫資訊<span class="opt-note">選填</span></label>
        <input type="text" id="fName" placeholder="客人姓名／電話，例如：王先生 0912xxxxxx" value="${esc(FORM.cName || '')}">
        <div class="hint-row">有客人在等的話填這裡，貨到了才知道要通知誰</div></div>
      <div class="field"><label>進貨品項<span class="opt-note">選填</span></label>
        <div id="groupRows"></div>
        <button class="btn add-item" id="addGroup">＋ 增加另一個產品</button>
        <div class="hint-row" style="margin-top:6px">公司現有的產品選這裡；<b>找不到的新產品不用填，直接寫在下面備註</b>。</div>
        <div class="total-bar" style="margin-top:8px"><span>合計</span><span id="gTotal">0 項 · 0 件</span></div>
      </div>
      <div class="field"><label>備註<span class="opt-note">選填</span></label>
        ${noteTagsField('noteTags', FORM.noteTags)}
        <textarea id="fNote" placeholder="公司現有庫存外產品請填這裡">${esc(FORM.note || '')}</textarea></div>
      <div class="hint-row"><b>品項和備註至少要填一個</b>才能送出。其他欄位都可以空白。</div>`;
    FORM.date = FORM.date || todayStr();
    $('fDate').oninput = e => FORM.date = e.target.value;
    $('fName').oninput = e => FORM.cName = e.target.value;
    $('fNote').oninput = e => FORM.note = e.target.value;
    wireNoteTags('noteTags', () => FORM.noteTags, t => FORM.noteTags = t);
    $('addGroup').onclick = () => { FORM.groups.push(newGroup()); renderGroups(); };
    renderGroups();
    return;
  }

  if (FORM.type === TYPES.TASK) {
    b.innerHTML = `<div class="field">
        <label>交接內容 <span class="req">*</span></label>
        <textarea id="fTask" placeholder="例如：客人訂的小海豚煙彈明天到貨，到貨後打電話給他">${esc(FORM.taskText || '')}</textarea>
      </div>`;
    $('fTask').oninput = e => FORM.taskText = e.target.value;
    return;
  }
  if (FORM.type === TYPES.ROUTINE) {
    b.innerHTML = `<div class="field">
        <label>要交辦的例行工作（可多選） <span class="req">*</span></label>
        <div class="checks" id="fRoutines">
          ${CONFIG.ROUTINES.map((x, i) => `<label class="check ${FORM.routines.includes(x) ? 'on' : ''}">
              <input type="checkbox" data-i="${i}" ${FORM.routines.includes(x) ? 'checked' : ''}><span>${esc(x)}</span></label>`).join('')}
        </div>
      </div>
      <div class="field"><label>補充說明（可不填）</label>
        ${noteTagsField('noteTags', FORM.noteTags)}
        <textarea id="fRNote" placeholder="其他要提醒的事">${esc(FORM.note || '')}</textarea></div>`;
    b.querySelectorAll('#fRoutines input').forEach(cb => cb.onchange = () => {
      const v = CONFIG.ROUTINES[+cb.dataset.i];
      cb.checked ? FORM.routines.push(v) : FORM.routines = FORM.routines.filter(x => x !== v);
      cb.closest('.check').classList.toggle('on', cb.checked);
    });
    $('fRNote').oninput = e => FORM.note = e.target.value;
    wireNoteTags('noteTags', () => FORM.noteTags, t => FORM.noteTags = t);
    return;
  }

  // ───── 客戶預訂單 ─────
  b.innerHTML = `
    <div class="field"><label>客戶名稱 <span class="req">*</span></label>
      <input type="text" id="fName" placeholder="王先生 / 0912xxxxxx" value="${esc(FORM.cName || '')}"></div>
    <div class="field"><label>客戶來源 <span class="req">*</span></label>
      <div class="chips" id="srcChips">
        ${CONFIG.SOURCES.map(s => `<button class="chip ${s === FORM.source ? 'on' : ''}" data-v="${s}">${s}</button>`).join('')}
      </div></div>
    <div class="field"><label>預計取貨日期 <span class="req">*</span></label>
      <input type="date" id="fDate" value="${FORM.date || todayStr()}"></div>
    <div class="field"><label>取貨時間範圍 <span class="req">*</span></label>
      <div class="chips" id="slotChips">
        ${CONFIG.SLOTS.map(s => `<button class="chip ${s === FORM.slot ? 'on' : ''}" data-v="${s}">${s}</button>`).join('')}
      </div></div>
    <div class="field"><label>這張單的貨從哪裡出 <span class="req">*</span></label>
      <select id="fOrderSrc">
        ${srcOptions().map(o => `<option value="${esc(o.col)}"${formSrc() === o.col ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}
      </select>
      <div class="hint-row">整張單統一從這裡出；要從不同地方調貨的品項請另外開一張。下面規格表的庫存數字也是看這裡。</div></div>
    <div class="field"><label>預訂品項 <span class="req">*</span></label>
      <div id="groupRows"></div>
      <button class="btn add-item" id="addGroup">＋ 增加另一個產品</button>
      <div class="hint-row" style="margin-top:6px">選好產品名稱，下面就會列出它的所有規格，要訂的填數量和單價。</div>
      <div class="total-bar" style="margin-top:8px"><span>預訂金額合計</span><span id="fTotal">NT$0</span></div>
      <div class="disc-row">
        <span class="dl">折扣<i>直接減多少錢，沒折扣就留空</i></span>
        <input type="number" inputmode="decimal" id="fDisc" min="0" step="1"
          value="${esc(FORM.discount ?? '')}" placeholder="0">
      </div>
      <div class="total-bar net" id="netBar"><span>銷貨金額</span><span id="fNet">NT$0</span></div>
    </div>
    <div class="field"><label>收款方式 <span class="req">*</span></label>
      <div class="chips" id="payWayChips">
        ${PAY_WAYS.map(p => `<button class="chip ${p === FORM.payWay ? 'on' : ''}" data-v="${p}">${p}</button>`).join('')}
      </div>
      <div class="hint-row">取貨結案時會原封帶到來店銷售單，出納靠這個對帳</div></div>
    <div class="field"><label>備註</label>
      ${noteTagsField('noteTags', FORM.noteTags)}
      <textarea id="fNote" placeholder="例如：客人說會晚點來、要換殼…">${esc(FORM.note || '')}</textarea></div>`;

  $('fName').oninput = e => FORM.cName = e.target.value;
  wireNoteTags('noteTags', () => FORM.noteTags, t => FORM.noteTags = t);
  $('fDisc').oninput = e => { FORM.discount = e.target.value; updateTotal(); };
  b.querySelectorAll('#payWayChips .chip').forEach(c => c.onclick = () => {
    FORM.payWay = c.dataset.v;
    b.querySelectorAll('#payWayChips .chip').forEach(x => x.classList.toggle('on', x === c));
  });
  $('fDate').oninput = e => FORM.date = e.target.value;
  $('fNote').oninput = e => FORM.note = e.target.value;
  FORM.date = FORM.date || todayStr();
  b.querySelectorAll('#srcChips .chip').forEach(c => c.onclick = () => {
    FORM.source = c.dataset.v;
    b.querySelectorAll('#srcChips .chip').forEach(x => x.classList.toggle('on', x === c));
  });
  b.querySelectorAll('#slotChips .chip').forEach(c => c.onclick = () => {
    FORM.slot = c.dataset.v;
    b.querySelectorAll('#slotChips .chip').forEach(x => x.classList.toggle('on', x === c));
  });
  $('fOrderSrc').onchange = e => { FORM.orderSrc = e.target.value; S.lastSrc = FORM.orderSrc; renderGroups(); };
  $('addGroup').onclick = () => { FORM.groups.push(newGroup()); renderGroups(); };
  renderGroups();
}

function stockText(p) {
  const parts = CONFIG.STORES.map(s => `${s.label} ${p.nums[s.col] || 0}`);
  parts.push(`總倉 ${p.nums[CONFIG.H.warehouse] || 0}`);
  const res = p.nums[CONFIG.H.reserve] || 0;
  if (res) parts.push(`已預訂 ${res}`);
  return parts.join('　/　');
}

/** 把品項清單還原成備貨用的群組（同一支產品 + 同一個來源歸成一組） */
function groupsFromItems(items) {
  const map = new Map(), out = [];
  for (const it of items) {
    const p = findProduct(it);
    if (!p) continue;
    const src = it.src || DEFAULT_SRC();
    // 預訂單整張單共用一個來源，所以只照產品分組；備貨單才要「產品＋來源」各自一組
    const k = oneSrc() ? p.name : p.name + '|' + src;
    if (!map.has(k)) {
      const g = { cat: p.cat, name: p.name, src, qty: {}, price: {} };
      map.set(k, g); out.push(g);
    }
    const g = map.get(k);
    g.qty[p.sheetRow] = (g.qty[p.sheetRow] || 0) + it.qty;
    g.price[p.sheetRow] = Number(it.price) || 0;
  }
  return out.length ? out : [newGroup()];
}

/** 把備貨群組展開成品項清單 */
function itemsFromGroups(groups) {
  const items = [];
  for (const g of (groups || [])) {
    for (const row of Object.keys(g.qty)) {
      const n = Number(g.qty[row]) || 0;
      if (n > 0) {
        const p = S.products.byRow.get(+row);
        items.push({ row: +row, name: p ? p.name : (g.name || ''), spec: p ? p.spec : '',
                     qty: n, price: Number((g.price || {})[row]) || 0,
                     src: oneSrc() ? formSrc() : isPurchase() ? DEFAULT_SRC() : (g.src || DEFAULT_SRC()) });
      }
    }
  }
  return items;
}

function groupTotals(groups) {
  const items = itemsFromGroups(groups);
  return { kinds: items.length, pieces: items.reduce((s, i) => s + i.qty, 0) };
}

function updateGroupTotal() {
  const el = $('gTotal');
  if (el) {
    const t = groupTotals(FORM.groups);
    el.textContent = `${t.kinds} 項 · ${t.pieces} 件`;
  }
  updateTotal();          // 預訂單的金額合計／折扣／銷貨金額
}

/**
 * 品項輸入（備貨單和預訂單共用）：
 * 分類 → 產品名稱 → 該產品的所有規格一次列出來，直接填數量。
 * 備貨單：每個產品各自選出貨來源，不用填價格。
 * 預訂單：整張單一個出貨來源（在上面選），每個規格要填單價。
 */
function renderGroups() {
  const host = $('groupRows');
  const P = S.products;
  const withPrice = oneSrc();                 // 預訂單才有單價欄
  const withSrc = !oneSrc() && !isPurchase(); // 備貨／報廢才要選來源

  host.innerHTML = FORM.groups.map((g, i) => {
    const cat = g.cat || S.lastCat || (P.cats[0] || ALL_CAT);
    const names = (!P.hasCats || cat === ALL_CAT) ? P.names : (P.byCat.get(cat) || []);
    const variants = g.name ? (P.byName.get(g.name) || []) : [];
    const src = oneSrc() ? formSrc() : isPurchase() ? DEFAULT_SRC() : (g.src || DEFAULT_SRC());

    const tabs = P.hasCats ? `<div class="cat-tabs">
        ${P.cats.map(c => `<button class="cat-tab${c === cat ? ' on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}
        <button class="cat-tab${cat === ALL_CAT ? ' on' : ''}" data-cat="${ALL_CAT}">全部</button>
      </div>` : '';

    const specs = variants.length ? `
      <div class="spec-list">
        <div class="spec-head"><span>規格</span><span class="sq">${esc(srcLabel(src))}</span><span class="qt">數量</span>${withPrice ? '<span class="qt pr">單價</span>' : ''}</div>
        ${variants.map(v => {
          const have = v.nums[src] || 0;
          const q = g.qty[v.sheetRow] || '';
          return `<div class="spec-row${q ? ' has' : ''}${!isPurchase() && q && q > have ? ' short' : ''}" data-row="${v.sheetRow}">
            <span class="nm">${esc(v.spec || '（無規格）')}</span>
            <span class="sq${have <= 0 ? ' zero' : ''}">${have}</span>
            ${qtyIn('gq', q, '0', 0, `data-row="${v.sheetRow}"`)}
            ${withPrice ? numIn2('gp', (g.price || {})[v.sheetRow] ?? '', String(v.price || 0), `data-row="${v.sheetRow}"`) : ''}
          </div>`;
        }).join('')}
      </div>` : (g.name ? '' : `<div class="spec-empty">選好產品名稱後，這裡會列出所有規格，直接填數量即可</div>`);

    return `<div class="group-box" data-i="${i}">
      <div class="group-top">
        <span class="group-n">產品 ${i + 1}</span>
        ${FORM.groups.length > 1 ? `<button class="del" title="刪除這個產品">✕</button>` : ''}
      </div>
      ${tabs}
      <div class="f"><label>產品名稱</label>
        <select class="gName">
          <option value="">— 請選擇（${names.length} 項）—</option>
          ${names.map(n => `<option value="${esc(n)}"${n === g.name ? ' selected' : ''}>${esc(n)}</option>`).join('')}
        </select>
      </div>
      ${specs}
      ${!withSrc ? '' : `<div class="f" style="margin-top:10px"><label>${FORM.type === TYPES.SCRAP ? '從哪裡扣掉這批貨' : '這批從哪裡出貨'}</label>
        <select class="gSrc">
          ${srcOptions().map(o => `<option value="${esc(o.col)}"${src === o.col ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}
        </select>
      </div>`}
    </div>`;
  }).join('');

  host.querySelectorAll('.group-box').forEach(box => {
    const i = +box.dataset.i, g = FORM.groups[i];

    box.querySelectorAll('.cat-tab').forEach(t => t.onclick = () => {
      g.cat = t.dataset.cat;
      S.lastCat = g.cat;
      const names = g.cat === ALL_CAT ? S.products.names : (S.products.byCat.get(g.cat) || []);
      if (g.name && !names.includes(g.name)) { g.name = ''; g.qty = {}; }
      renderGroups();
    });

    box.querySelector('.gName').onchange = e => {
      g.name = e.target.value;
      g.qty = {}; g.price = {};                 // 換產品就清掉原本填的數量和單價
      const p = (S.products.byName.get(g.name) || [])[0];
      if (p) g.cat = p.cat;
      renderGroups(); updateGroupTotal();
    };

    const srcSel = box.querySelector('.gSrc');
    if (srcSel) srcSel.onchange = e => {
      g.src = e.target.value;
      S.lastSrc = g.src;
      renderGroups();
    };

    box.querySelectorAll('.gq').forEach(inp => {
      inp.oninput = e => {
        const n = Math.max(0, +e.target.value || 0), r = e.target.dataset.row;
        if (n) {
          g.qty[r] = n;
          // 第一次填數量時自動帶入售價，同事不用每一列都打一次
          if (withPrice && g.price[r] === undefined) {
            const p = S.products.byRow.get(+r); g.price[r] = p ? p.price : 0;
          }
        } else { delete g.qty[r]; }
        const rowEl = e.target.closest('.spec-row');
        rowEl.classList.toggle('has', !!n);
        const have = Number(rowEl.querySelector('.sq').textContent) || 0;
        rowEl.classList.toggle('short', !isPurchase() && !!n && n > have);
        const pe = rowEl.querySelector('.gp');
        if (pe && n && !pe.value) pe.value = g.price[r];
        updateGroupTotal();
      };
    });

    box.querySelectorAll('.gp').forEach(inp => {
      inp.oninput = e => {
        g.price[e.target.dataset.row] = Math.max(0, +e.target.value || 0);
        updateGroupTotal();
      };
    });

    const del = box.querySelector('.del');
    if (del) del.onclick = () => { FORM.groups.splice(i, 1); renderGroups(); updateGroupTotal(); };
  });
  updateGroupTotal();
}

function syncSub(row, it) {
  const el = row.querySelector('.r2 .f:nth-child(3) input');
  if (el) el.value = money(it.qty * it.price);
}
function formTotal() {
  return itemsFromGroups(FORM.groups).reduce((s, i) => s + (i.qty * i.price), 0);
}
/** 預訂單的折扣：不能是負的，也不能大於品項合計（銷貨金額不會變負數） */
function formDisc(gross) {
  const g = gross === undefined ? formTotal() : gross;
  return Math.min(Math.max(0, Math.round(Number(FORM.discount) || 0)), Math.max(0, g));
}
function updateTotal() {
  const g = formTotal(), d = formDisc(g);
  const el = $('fTotal'); if (el) el.textContent = money(g);
  const ne = $('fNet'); if (ne) ne.textContent = money(g - d);
  const bar = $('netBar'); if (bar) bar.classList.toggle('has', d > 0);
}
// 註：sales.js 另有同名用途的 rowDisc / payWayOf（給銷售分頁用），
// 兩個檔案共用同一個全域範圍，名字不能撞，所以留言板這邊叫 ordDisc / ordPayWay
/** 留言板那一列（預訂單）的折扣 */
const ordDisc = r => Math.max(0, Number(r['折扣']) || 0);
/** 舊的預訂單沒填收款方式，一律當現金（以前只收現金） */
const ordPayWay = r => PAY_WAYS.includes(r['收款方式']) ? r['收款方式'] : PAY_WAYS[0];

async function submitForm() {
  const btn = $('submitForm');
  const t = FORM.type;
  const editing = !!FORM.editId;
  const r = editing ? S.board.find(x => x.id === FORM.editId) : null;
  if (editing && !r) return alert('找不到這筆留言，請按右上角「↻ 更新」後再試。');

  /* ── 先把這次填的內容整理成「要寫進試算表的欄位」 ── */
  const f = {};
  let plan = null;

  if (t === TYPES.TASK) {
    if (!(FORM.taskText || '').trim()) return alert('請填寫交接內容');
    f['備註'] = FORM.taskText.trim();
  } else if (t === TYPES.ROUTINE) {
    if (!FORM.routines.length) return alert('請至少勾選一項例行工作');
    f['例行工作項目'] = FORM.routines.join('\n');
    f['備註'] = joinNote(FORM.noteTags, FORM.note);
  } else if (t === TYPES.STOCKUP) {
    if (!FORM.date) return alert('請選擇備貨日期');
    const items = itemsFromGroups(FORM.groups);
    if (!items.length) return alert('請填寫備貨數量：選好產品名稱後，在要備的規格後面填數字');
    plan = planReserve(items);
    f['取貨日期'] = FORM.date;
    f['備註'] = joinNote(FORM.noteTags, FORM.note);
    f['品項明細'] = plan.map(p => `${p.name} ${p.spec} ×${p.qty}（${srcLabel(p.src)}出）`).join('\n');
    f['品項JSON'] = JSON.stringify(plan.map(p =>
      ({ row: p.row, name: p.name, spec: p.spec, qty: p.qty, price: 0, src: p.src })));
    f['庫存異動JSON'] = JSON.stringify(plan.map(p =>
      ({ row: p.row, name: p.name, spec: p.spec, qty: p.qty, src: p.src })));
  } else if (t === TYPES.PURCHASE) {
    const items = itemsFromGroups(FORM.groups);
    const note = joinNote(FORM.noteTags, FORM.note);
    // 品項和備註至少要有一個——這種單常常是「公司沒有的東西，幫我問一下」
    if (!items.length && !note.trim()) {
      return alert('進貨品項和備註至少要填一個。\n\n'
        + '公司現有的產品請在「進貨品項」選；找不到的新產品直接寫在備註就好。');
    }
    plan = items.length ? planReserve(items) : null;
    f['取貨日期'] = FORM.date || todayStr();
    f['客戶名稱'] = (FORM.cName || '').trim();
    f['備註'] = note;
    if (plan) {
      f['品項明細'] = plan.map(p => `${p.name} ${p.spec} ×${p.qty}`).join('\n');
      f['品項JSON'] = JSON.stringify(plan.map(p =>
        ({ row: p.row, name: p.name, spec: p.spec, qty: p.qty, price: 0, src: p.src })));
    }
    // 開單當下不動任何庫存，等「確認完成」選了「直接入庫」才加
    f['庫存異動JSON'] = '[]';
  } else if (t === TYPES.SCRAP) {
    if (FORM.editId) return alert('報廢單不能修改。如果打錯了，請在卡片上按「↩ 復原報廢」把庫存加回去，再重開一張。');
    if (!FORM.date) return alert('請選擇報廢日期');
    if (!FORM.reason) return alert('請選擇報廢原因');
    if (!(FORM.note || '').trim()) return alert('請填寫說明：報廢會直接扣庫存，一定要寫清楚原因，之後盤點才查得到');
    const items = itemsFromGroups(FORM.groups);
    if (!items.length) return alert('請填寫報廢數量：選好產品名稱後，在要報廢的規格後面填數字');
    plan = planReserve(items);                 // 只是拿來解析品項＋算來源夠不夠，扣法另外走 scrap
    f['取貨日期'] = FORM.date;
    f['客戶來源'] = FORM.reason;               // 借「客戶來源」欄位存報廢原因，不用動試算表
    f['備註'] = joinNote(FORM.noteTags, FORM.note);
    f['品項明細'] = plan.map(p => `${p.name} ${p.spec} ×${p.qty}（${srcLabel(p.src)}扣）`).join('\n');
    f['品項JSON'] = JSON.stringify(plan.map(p =>
      ({ row: p.row, name: p.name, spec: p.spec, qty: p.qty, price: 0, src: p.src })));
    f['庫存異動JSON'] = JSON.stringify(plan.map(p =>
      ({ row: p.row, name: p.name, spec: p.spec, qty: p.qty, src: p.src })));
  } else {
    if (!(FORM.cName || '').trim()) return alert('請填寫客戶名稱');
    if (!FORM.date) return alert('請選擇預計取貨日期');
    const items = itemsFromGroups(FORM.groups);
    if (!items.length) return alert('請填寫預訂數量：選好產品名稱後，在要訂的規格後面填數字');

    plan = planReserve(items);
    const gross = formTotal(), disc = formDisc(gross);
    f['客戶名稱'] = FORM.cName.trim();
    f['客戶來源'] = FORM.source;
    f['取貨日期'] = FORM.date;
    f['取貨時段'] = FORM.slot;
    // 「金額」一律存折扣後的銷貨金額，另存未折金額，跟銷售單同一套規則
    f['金額'] = gross - disc;
    f['折扣'] = disc;              // 沒折扣就寫 0（不是空白），修改紀錄才看得懂「250 → 0」
    f['未折金額'] = gross;
    f['收款方式'] = FORM.payWay || PAY_WAYS[0];
    f['備註'] = joinNote(FORM.noteTags, FORM.note);
    f['品項明細'] = plan.map(p => `${p.name} ${p.spec} ×${p.qty}（${srcLabel(p.src)}出）`).join('\n');
    f['品項JSON'] = JSON.stringify(plan.map(p =>
      ({ row: p.row, name: p.name, spec: p.spec, qty: p.qty, price: p.price, src: p.src })));
    f['庫存異動JSON'] = JSON.stringify(plan.map(p =>
      ({ row: p.row, name: p.name, spec: p.spec, qty: p.qty, src: p.src })));
  }
  f['門市'] = FORM.store;

  // 有品項在庫存表找不到（被改名或刪掉）就整張擋下來。
  // 寧可不讓他送出，也不能猜——猜錯會把品項換成別的產品，庫存也會扣到別人身上。
  const gone = plan ? plan.filter(p => p.missing) : [];
  if (gone.length) {
    return alert('下面這些品項在庫存表裡找不到，為了避免扣錯庫存，這張單先不送出：\n\n'
      + gone.map(p => `・${p.name} ${p.spec}`).join('\n')
      + '\n\n可能是產品在庫存表被改名或刪掉了。請先確認庫存表的「產品名稱／產品規格」，'
      + '或是把這個品項刪掉重新選一次。');
  }

  const shorts = plan ? plan.filter(p => p.short > 0) : [];
  const shortHTML = shorts.length
    ? `<div class="warn-box">⚠ 以下品項在你選的出貨來源不足，送出後庫存會變成負數：<br>
       ${shorts.map(p => `・${esc(p.name)} ${esc(p.spec)}　${esc(srcLabel(p.src))}缺 ${p.short}`).join('<br>')}<br>
       可以改從別的門市或總倉出貨，或先確認能不能調到貨。</div>`
    : '';

  /* ══════════════ 新增 ══════════════ */
  /* ── 報廢：確認 → 寫一列 → 直接從來源扣掉（不進預定專區） ── */
  if (!editing && t === TYPES.SCRAP) {
    const ok = await confirmModal({
      title: '確認報廢這些貨？',
      lines: `<div class="alert-box big">⚠ 報廢會<b>直接把貨從庫存扣掉</b>
          <span>總數會真的變少，而且沒有任何營收。請確認貨已經清點過、真的不能再賣了。</span></div>
        <p style="font-size:14px;color:var(--ink-2)">原因：<b>${esc(FORM.reason)}</b>　日期：<b>${esc(FORM.date)}</b>　門市：<b>${esc(FORM.store)}</b></p>
        <pre class="pre">${esc(planText(plan, 'scrap'))}</pre>
        <p style="font-size:14px;color:var(--ink-2)">說明：${esc((FORM.note || '').trim())}</p>
        ${shortHTML}
        <div class="alert-box">送出後這張單會直接記成<b>已完成</b>。按錯了可以在卡片上按
          「<b>↩ 復原報廢</b>」，貨會原路加回去。</div>`,
      okText: '確定，報廢扣庫存',
      danger: true
    });
    if (!ok) return;

    const id = 'M' + Date.now().toString(36).toUpperCase();
    const values = new Array(BOARD_HEADERS.length).fill('');
    values[C['id']] = id;
    values[C['類型']] = t;
    values[C['建立時間']] = nowStr();
    values[C['建立者']] = userName();
    values[C['建立者Email']] = userEmail();
    values[C['狀態']] = STATUS.OPEN;           // 扣成功才改已完成
    values[C['庫存狀態']] = STOCK.FAILED;
    Object.keys(f).forEach(k => { if (C[k] !== undefined) values[C[k]] = f[k]; });

    S.busy = true; btn.disabled = true; btn.textContent = '送出中…';
    try {
      await appendRow(S.boardTitle, values);
      try {
        await applyPlan(plan, 'scrap');
        await loadBoard();
        const nr = S.board.find(x => x.id === id);
        if (nr) await updateBoardRow(nr, {
          狀態: STATUS.DONE, 完成時間: nowStr(), 完成者: userName(), 庫存狀態: STOCK.SCRAPPED
        });
      } catch (err) {
        alert('報廢單已建立，但庫存還沒扣成功：\n' + err.message + '\n\n請在卡片上按「重試扣庫存」。');
      }
      closeForm();
      await refreshAll('已報廢，庫存已扣除');
    } catch (err) {
      alert('送出失敗：\n\n' + err.message);
    } finally {
      S.busy = false;
      if ($('submitForm')) { btn.disabled = false; btn.textContent = '送出作業'; }
    }
    return;
  }

  if (!editing) {
    let wantStockup = null;              // 要不要順便開一張「從總倉調度」的備貨單
    if (plan && t !== TYPES.PURCHASE) {
      const isStock = t === TYPES.STOCKUP;
      const fromWh = isStock ? [] : plan.filter(p => p.src === CONFIG.H.warehouse);
      const whHTML = fromWh.length ? `<div class="alert-box">🚚 <b>從總倉調度，請協助備貨</b><br>
        以下品項在總倉，不在 ${esc(FORM.store)}，客人取貨前要有人先把貨送過去：<br>
        ${fromWh.map(p => `・${esc(p.name)} ${esc(p.spec)} ×${p.qty}`).join('<br>')}
        <span style="display:block;margin-top:6px">開備貨單的話：貨送到 ${esc(FORM.store)} 後按「備貨完成」，
        系統會把貨從「預定專區」<b>轉進 ${esc(FORM.store)}</b>，門市數字就跟架上對得起來，客人取貨時從門市扣。<br>
        選「我自己去總倉拿」的話，<b>請不要再手動開一張備貨單</b>——那會把總倉扣第二次。</span></div>` : '';

      /* 手動開備貨單時的防呆：如果同一間門市已經有預訂單把同一支貨從總倉預留走了，
         很可能是有人在預訂單那邊選了「我自己去總倉拿」又跑來開這張單。
         兩張單都會扣總倉 → 總倉被扣兩次、總數短少。 */
      const dupHTML = (() => {
        if (!isStock) return '';
        const key = p => normName(p.name) + '\u0000' + normName(p.spec);
        const keys = new Set(plan.filter(p => (p.src || DEFAULT_SRC()) === CONFIG.H.warehouse).map(key));
        if (!keys.size) return '';
        const hits = (S.board || []).filter(o => o['類型'] === TYPES.ORDER
          && o['狀態'] === STATUS.OPEN && o['庫存狀態'] === STOCK.RESERVED
          && o['門市'] === FORM.store
          && normPlan(parseJSON(o['庫存異動JSON'], [])).some(p =>
            (p.src || DEFAULT_SRC()) === CONFIG.H.warehouse && keys.has(key(p))));
        if (!hits.length) return '';
        return `<div class="warn-box">⚠ <b>這些貨可能已經被預訂單預留走了</b><br>
          ${esc(FORM.store)} 還有 ${hits.length} 張預訂單，已經把同一支貨從<b>總倉</b>預留到「預定專區」：<br>
          ${hits.slice(0, 5).map(o => `・${esc(o['客戶名稱'] || o.id)}（${esc(o.id)}）`).join('<br>')}
          ${hits.length > 5 ? '<br>…還有 ' + (hits.length - 5) + ' 張' : ''}<br>
          如果你是為了那幾張單才開這張備貨單，<b>請按取消</b>——
          那張預訂單自己的備貨單就夠了，再開一張會把<b>總倉扣第二次</b>。</div>`;
      })();

      const res = await confirmModal({
        title: isStock ? '確認這張備貨單' : '確認這張預訂單',
        lines: `${whHTML}${dupHTML}
                <p style="color:var(--ink-2);font-size:14px">送出後庫存會這樣動（總數不變，貨先移到「預定專區」）：</p>
                <pre class="pre">${esc(planText(plan, 'reserve'))}</pre>
                <p style="color:var(--ink-2);font-size:14px">${isStock
                  ? '等貨實際送到 <b>' + esc(FORM.store) + '</b> 後，按「備貨完成」就會轉進該門市的庫存。'
                  : '客人取貨按「確認取貨完成」時，總數才會真正減少。'}</p>
                ${isStock ? '' : (() => {
                  const g = Number(f['未折金額']) || 0, d = Number(f['折扣']) || 0;
                  return `<p style="font-size:15px">${d
                    ? `合計 ${money(g)}　折扣 <b style="color:var(--bad)">− ${money(d)}</b><br>
                       <b style="font-size:17px">銷貨金額 ${money(g - d)}</b>`
                    : `<b>合計 ${money(g)}</b>`}
                    　·　收款 <b>${esc(f['收款方式'])}</b></p>`;
                })()}${shortHTML}`,
        choices: fromWh.length ? {
          name: 'mkStock',
          options: [{ v: '1', label: '同時開一張備貨單（建議）' },
                    { v: '', label: '不用，我自己去總倉拿' }]
        } : null,
        okText: '確定送出'
      });
      if (!res) return;
      wantStockup = fromWh.length && res.mkStock === '1' ? fromWh : null;
    }
    const id = 'M' + Date.now().toString(36).toUpperCase();
    const values = new Array(BOARD_HEADERS.length).fill('');
    values[C['id']] = id;
    values[C['類型']] = t;
    values[C['建立時間']] = nowStr();
    values[C['建立者']] = userName();
    values[C['建立者Email']] = userEmail();
    values[C['狀態']] = STATUS.OPEN;
    // 進貨需求開單當下不動庫存，所以是「不適用」，不是「未扣」
    values[C['庫存狀態']] = (plan && t !== TYPES.PURCHASE) ? STOCK.FAILED : STOCK.NA;
    Object.keys(f).forEach(k => { if (C[k] !== undefined) values[C[k]] = f[k]; });

    S.busy = true; btn.disabled = true; btn.textContent = '送出中…';
    try {
      await appendRow(S.boardTitle, values);
      if (plan && t !== TYPES.PURCHASE) {
        try {
          await applyPlan(plan, 'reserve');
          await loadBoard();
          const nr = S.board.find(x => x.id === id);
          if (nr) await updateBoardRow(nr, { 庫存狀態: STOCK.RESERVED });
        } catch (err) {
          alert('留言已送出，但庫存預留失敗：\n' + err.message + '\n\n請在卡片上按「重試扣庫存」。');
        }
      }
      if (wantStockup) {
        try { await createCompanionStockup(id, wantStockup); }
        catch (err) { alert('預訂單已送出，但自動開立備貨單失敗：\n' + err.message + '\n\n請手動開一張備貨單。'); }
      }
      closeForm();
      await refreshAll(wantStockup ? '已送出，並開了一張備貨單' : '已送出');
    } catch (err) {
      alert('送出失敗：\n\n' + err.message);
    } finally {
      S.busy = false;
      if ($('submitForm')) { btn.disabled = false; btn.textContent = '送出作業'; }
    }
    return;
  }

  /* ══════════════ 修改 ══════════════ */
  const LABEL = {
    客戶名稱: (t === TYPES.PURCHASE ? '客戶聯繫資訊' : '客戶名稱'), 客戶來源: '客戶來源',
    取貨日期: (t === TYPES.STOCKUP ? '備貨日期' : t === TYPES.PURCHASE ? '需求日期' : '取貨日期'),
    取貨時段: '取貨時段',
    金額: '銷貨金額', 折扣: '折扣', 收款方式: '收款方式',
    備註: (t === TYPES.TASK ? '交接內容' : '備註'),
    品項明細: '品項', 例行工作項目: '例行工作', 門市: (t === TYPES.STOCKUP ? '備貨去向門市' : '對應門市')
  };
  const oneLine = s => String(s).replace(/\n/g, ' ／ ');
  const changes = [], patch = {};
  for (const k of Object.keys(f)) {
    const ov = String(r[k] ?? ''), nv = String(f[k] ?? '');
    if (ov === nv) continue;
    patch[k] = f[k];
    if (LABEL[k]) changes.push(`${LABEL[k]}：${oneLine(ov) || '（空白）'} → ${oneLine(nv) || '（空白）'}`);
  }
  const itemsChanged = patch['品項明細'] !== undefined || patch['門市'] !== undefined;
  if (plan && itemsChanged) {
    patch['品項JSON'] = f['品項JSON'];
    patch['庫存異動JSON'] = f['庫存異動JSON'];
  }
  if (!changes.length) { closeForm(); return toast('沒有任何變更'); }

  let oldPlan = parseJSON(r['庫存異動JSON'], []);
  // 有些舊單的「庫存異動JSON」是空的，但庫存狀態寫著已預留——貨其實有扣。
  // 這種情況要拿「品項JSON」當作已經扣掉的量，否則系統會以為什麼都沒扣，
  // 把原本就在單子上的品項再扣一次（＝重複扣庫存）。
  if (!oldPlan.length && r['庫存狀態'] === STOCK.RESERVED) {
    oldPlan = parseJSON(r['品項JSON'], []);
  }
  /* 貨已經轉進門市的單，不能用「預定專區」那套差額邏輯去改品項——
     applyDelta 會去加減預定專區，但貨早就不在那裡了，一改數字就全錯。
     所以品項／門市鎖住，其他欄位（備註、取貨日期、收款方式…）照樣可以改。 */
  /* 跟單備貨單的品項是跟著預訂單走的，單獨改這裡會讓兩張單對不起來
     （貨的量是預訂單預留的，這張單一改就會重複加減預定專區）。 */
  const cmp = orderStockup(r);
  if (itemsChanged && cmp) {
    alert('這張備貨單是配合預訂單「' + (cmp['客戶名稱'] || cmp.id) + '」開的，品項要跟那張單一致。\n\n'
      + '要改品項請去改**那張預訂單**，這張單的備註、備貨日期還是可以改。');
    return;
  }
  if (itemsChanged && atStoreAlready(r)) {
    alert('這張單的貨已經由備貨單轉進 ' + r['門市'] + ' 了，沒辦法直接改品項或門市。\n\n'
      + '要改的話請先取消這張單（貨會留在 ' + r['門市'] + ' 當一般庫存），再重新開一張。\n'
      + '備註、取貨日期、收款方式這些還是可以改。');
    return;
  }
  // 貨還在「預定專區」等著的單才需要動庫存；已出庫、已還原、不適用的都不動。
  const holding = r['庫存狀態'] !== STOCK.SHIPPED
                && r['庫存狀態'] !== STOCK.RESTORED
                && r['庫存狀態'] !== STOCK.TRANSFERRED
                && r['庫存狀態'] !== STOCK.NA;
  const rework = !!(plan && itemsChanged && holding && t !== TYPES.PURCHASE);
  const delta = rework ? planDelta(oldPlan, plan) : { more: [], less: [] };
  const hasDelta = !!(delta.more.length || delta.less.length);

  const ok = await confirmModal({
    title: '確認修改內容',
    lines: `<p style="font-size:14px;color:var(--ink-2)">這些變更會存進留言板，並記下是「${esc(userName())}」改的：</p>
      <pre class="pre">${esc(changes.join('\n'))}</pre>
      ${rework ? `<p style="font-size:14px;color:var(--ink-2)">庫存<b>只會動有變的部分</b>，沒改到的品項完全不會被碰到：</p>
        <pre class="pre">${esc(deltaText(delta))}</pre>${hasDelta ? shortHTML : ''}` : ''}`,
    okText: '確定儲存'
  });
  if (!ok) return;

  S.busy = true; btn.disabled = true; btn.textContent = '儲存中…';
  try {
    if (rework) {
      await applyDelta(delta);
      if (r['庫存狀態'] !== STOCK.RESERVED) patch['庫存狀態'] = STOCK.RESERVED;
    }
    patch['最後修改時間'] = nowStr();
    patch['最後修改者'] = userName();
    patch['修改紀錄'] = (r['修改紀錄'] ? r['修改紀錄'] + '\n' : '')
      + `${nowStr()} ${userName()}：${changes.join('；')}`;
    await updateBoardRow(r, patch);
    // 預訂單改了品項 → 跟單備貨單要跟著改，不然它會搬錯數量
    if (rework && r['類型'] === TYPES.ORDER) {
      try { await syncCompanion(r, plan); }
      catch (err) { console.warn('同步跟單備貨單失敗', err); }
    }
    closeForm();
    await refreshAll('已儲存修改');
  } catch (err) {
    alert('儲存失敗：\n\n' + err.message);
  } finally {
    S.busy = false;
    if ($('submitForm')) { btn.disabled = false; btn.textContent = '儲存修改'; }
  }
}

/**
 * 預訂單有品項從總倉出貨時，自動開一張「跟單備貨單」提醒把貨送到門市。
 * 這張單【不動庫存】——貨已經在預訂單送出時移到預定專區了，再扣一次會重複。
 */
/**
 * 小賣店取單勾了「請協助從總倉備貨」時，順便開一張<b>真的會動庫存</b>的備貨單。
 *
 * 跟預訂單那張提醒用的跟單完全不一樣：
 * 小賣店取是直接從<b>門市</b>扣貨賣掉的，總倉一毛都沒動，
 * 所以這張單要真的把貨從總倉調到門市，門市的數字才補得回來。
 *   送出時   總倉 −N、預定專區 +N（總數不變）
 *   備貨完成 預定專區 −N、門市 +N（總數不變）
 * 整套跑完：總倉 −N、門市 ±0、總數 −N（就是賣掉的那 N 個）。
 */
window.createRestockOrder = async function (opt) {
  const src = CONFIG.H.warehouse;
  const want = (opt.items || [])
    .filter(i => i.row && Number(i.qty) > 0)
    .map(i => ({ row: i.row, name: i.name, spec: i.spec, qty: Number(i.qty), src }));
  if (!want.length) return null;
  const plan = planReserve(want);
  const gone = plan.filter(p => p.missing);
  if (gone.length) throw new Error('這些品項在庫存表找不到：' + gone.map(p => `${p.name} ${p.spec}`).join('、'));

  const id = 'S' + Date.now().toString(36).toUpperCase();
  const v = new Array(BOARD_HEADERS.length).fill('');
  const set = (k, x) => { if (C[k] !== undefined) v[C[k]] = x; };
  set('id', id); set('類型', TYPES.STOCKUP);
  set('建立時間', nowStr()); set('建立者', userName());
  set('門市', opt.store); set('狀態', STATUS.OPEN);
  set('取貨日期', opt.date || todayStr());
  set('品項明細', plan.map(p => `${p.name} ${p.spec} ×${p.qty}（總倉出）`).join('\n'));
  set('品項JSON', JSON.stringify(plan.map(p =>
    ({ row: p.row, name: p.name, spec: p.spec, qty: p.qty, price: 0, src: p.src }))));
  set('庫存異動JSON', JSON.stringify(plan.map(p =>
    ({ row: p.row, name: p.name, spec: p.spec, qty: p.qty, src: p.src }))));
  /* opt.noteOnly：這張備貨單**不碰庫存**，只是提醒有人把貨從總倉送到門市。
     小賣勾「請協助從總倉備貨」就是這種——那張銷售單已經直接把總倉扣掉了，
     門市架上的貨根本沒被動到，這裡再搬一次會變成重複。 */
  if (opt.noteOnly) {
    set('庫存異動JSON', '[]');                 // 空的 → 完成或取消時都不會動庫存
    set('庫存狀態', STOCK.NA);
  } else {
    set('庫存狀態', STOCK.FAILED);            // 扣成功再改成「已預留」
  }
  set('關聯單號', opt.saleId || '');
  set('備註', opt.note || '');
  await appendRow(S.boardTitle, v);
  if (!opt.noteOnly) {
    await applyPlan(plan, 'reserve');
    await loadBoard();
    const nr = (S.board || []).find(x => x.id === id);
    if (nr) await updateBoardRow(nr, { 庫存狀態: STOCK.RESERVED });
  } else {
    await loadBoard();
  }
  render();          // 留言板那邊馬上看得到，不用等下一次自動更新
  return { id, plan };
};

async function createCompanionStockup(orderId, whItems) {
  const values = new Array(BOARD_HEADERS.length).fill('');
  const id = 'S' + Date.now().toString(36).toUpperCase();
  values[C['id']] = id;
  values[C['類型']] = TYPES.STOCKUP;
  values[C['建立時間']] = nowStr();
  values[C['建立者']] = userName();
  values[C['門市']] = FORM.store;
  values[C['狀態']] = STATUS.OPEN;
  values[C['取貨日期']] = FORM.date || todayStr();
  values[C['品項明細']] = whItems.map(p => `${p.name} ${p.spec} ×${p.qty}（總倉出）`).join('\n');
  values[C['品項JSON']] = JSON.stringify(whItems.map(p =>
    ({ row: p.row, name: p.name, spec: p.spec, qty: p.qty, price: 0, src: p.src })));
  // 記下要搬哪些貨。貨是預訂單剛剛預留到「預定專區」的那一批，這張單不會再扣一次，
  // 按「備貨完成」時才把它從預定專區轉進門市（總數不變，只是換位置）。
  values[C['庫存異動JSON']] = JSON.stringify(whItems.map(p =>
    ({ row: p.row, name: p.name, spec: p.spec, qty: p.qty, src: p.src })));
  values[C['庫存狀態']] = STOCK.RESERVED;
  values[C['關聯單號']] = orderId;
  values[C['備註']] = `配合預訂單「${(FORM.cName || '').trim()}」（${orderId}）從總倉調度到 ${FORM.store}。`
    + `貨已由預訂單預留在「預定專區」，這張單不會再扣一次。`
    + `貨送到門市後按「備貨完成」，會從「預定專區」轉進 ${FORM.store}，客人取貨時就從 ${FORM.store} 扣。`;
  await appendRow(S.boardTitle, values);
}

/* ----------------------------- 事件綁定 -------------------------------- */
/* ----------------------------- 3D Tilt --------------------------------- */
/**
 * 方塊按鈕跟著滑鼠微微傾斜。
 * 用事件代理掛在 document 上，所以畫面重畫幾次都不用重新綁，也不會累積監聽器。
 * 只認 .tilt 這個 class，CSS 那邊用 --rx / --ry 兩個變數畫出來。
 */
const TILT_MAX = 6;                // 最大傾斜角度（度）。想更明顯就調大
const TILT_SEL = '.pos-btn, .pf-k, .stage-bar .stg';
(function initTilt() {
  // 沒有滑鼠的裝置（手機平板）不做傾斜，使用者說要減少動態效果也不做
  if (!window.matchMedia) return;
  if (!matchMedia('(hover:hover) and (pointer:fine)').matches) return;
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;

  let cur = null;
  const clear = el => {
    if (!el) return;
    el.style.removeProperty('--rx');
    el.style.removeProperty('--ry');
    el.classList.remove('is-tilting');
  };
  document.addEventListener('pointermove', e => {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    const el = e.target.closest && e.target.closest(TILT_SEL);
    if (el !== cur) { clear(cur); cur = el; if (el) el.classList.add('is-tilting'); }
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    // −0.5 ~ +0.5：游標在方塊裡的相對位置
    const dx = (e.clientX - r.left) / r.width - 0.5;
    const dy = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty('--ry', (dx * TILT_MAX * 2).toFixed(2) + 'deg');
    el.style.setProperty('--rx', (-dy * TILT_MAX * 2).toFixed(2) + 'deg');
  }, { passive: true });
  // 滑出視窗、捲動、按下去都要歸位，不然按鈕會卡在斜的
  const reset = () => { clear(cur); cur = null; };
  document.addEventListener('pointerleave', reset, { passive: true });
  document.addEventListener('pointerdown', reset, { passive: true });
  window.addEventListener('blur', reset);
  window.addEventListener('scroll', reset, { passive: true });
})();

window.addEventListener('DOMContentLoaded', () => {
  $('loginBtn').disabled = true;
  $('loginBtn').onclick = login;
  $('logoutBtn').onclick = logout;
  $('refreshBtn').onclick = () => refreshAll('已更新');
  $('newBtnTop').onclick = openForm;
  document.querySelectorAll('#storeSeg button').forEach(b => b.onclick = () => {
    S.filterStore = b.dataset.store;
    document.querySelectorAll('#storeSeg button').forEach(x => x.classList.toggle('on', x === b));
    render();
  });

  // 顯示版本，並檢查 index.html 與 app.js 是不是同一版
  const verEl = $('appVer');
  if (verEl) {
    verEl.textContent = 'v' + APP_VERSION;
    verEl.title = `版本 ${APP_VERSION}（${APP_DATE}）`;
  }
  const htmlVer = (document.querySelector('meta[name="app-version"]') || {}).content;
  if (htmlVer && htmlVer !== APP_VERSION) {
    setTimeout(() => {
      if (verEl) { verEl.textContent = 'v' + APP_VERSION + ' ⚠'; verEl.classList.add('bad'); }
      toast(`檔案版本不一致：index.html 是 v${htmlVer}、app.js 是 v${APP_VERSION}。請確認兩個檔案都有上傳，並重新整理。`, 'bad');
    }, 800);
  }

  // 等 Google 登入程式庫載入
  let tries = 0;
  const wait = setInterval(() => {
    if (window.google && google.accounts && google.accounts.oauth2) { clearInterval(wait); initAuth(); }
    else if (++tries > 60) { clearInterval(wait); gateError('無法載入 Google 登入程式庫，請檢查網路後重新整理。'); }
  }, 100);
});

/* ===================== 加到手機桌面（PWA） ==========================
   Android 的 Chrome 有正式的安裝 API，按鈕可以直接跳安裝視窗。
   iPhone 沒有——Apple 不開放任何網頁 API 去加桌面捷徑，只能由使用者
   自己在 Safari 按「分享 → 加入主畫面」。所以 iPhone 這邊只能給步驟，
   這不是程式寫不出來，是 iOS 本來就不給。                             */
(function () {
  let deferred = null;                       // Android 攔下來的安裝事件
  const isiOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isSafari = () => /^((?!chrome|android|crios|fxios|edgios).)*safari/i.test(navigator.userAgent);
  const installed = () => window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true;

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW 註冊失敗', e));
    });
  }

  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();                      // 先攔下來，等使用者按我們的按鈕
    deferred = e;
    const b = document.getElementById('pwaBtn');
    if (b && !installed()) b.classList.remove('hidden');
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    const b = document.getElementById('pwaBtn');
    if (b) b.classList.add('hidden');
  });

  document.addEventListener('DOMContentLoaded', () => {
    const b = document.getElementById('pwaBtn');
    if (!b) return;
    // 已經是從桌面開的就不用再顯示了
    if (!installed()) b.classList.remove('hidden');
    b.onclick = async () => {
      if (deferred) {                        // Android：直接叫系統的安裝視窗
        deferred.prompt();
        try { await deferred.userChoice; } catch (e) {}
        deferred = null;
        b.classList.add('hidden');
        return;
      }
      showAddToHome();                       // 其他：給步驟
    };
  });

  function showAddToHome() {
    const host = document.getElementById('modalHost');
    if (!host) return;
    const ios = isiOS();
    // iPhone 上 Safari 和 Chrome 都可以加到主畫面（Chrome 從 2023 年起就支援了），
    // 只有 LINE、FB 那種 App 內建的瀏覽器不行。兩邊差在分享鈕的位置不一樣。
    const steps = ios
      ? (isSafari()
        ? `<ol class="pwa-steps">
             <li>按畫面<b>最下面中間</b>的分享鈕 <b>⬆️</b>（方框往上的箭頭）</li>
             <li>往下滑，找到 <b>「加入主畫面」</b></li>
             <li>右上角按 <b>「加入」</b></li>
           </ol>
           <div class="hint-row">加完桌面就會有一個貓咪圖示，點下去就是這個儀錶板，
             而且沒有網址列，用起來跟 App 一樣。</div>`
        : `<ol class="pwa-steps">
             <li>按<b>分享鈕 ⬆️</b>（方框往上的箭頭，在<b>網址列旁邊</b>；
               找不到的話按 <b>⋯</b> 選單裡面也有）</li>
             <li>往下滑，找到 <b>「加入主畫面」</b></li>
             <li>右上角按 <b>「加入」</b></li>
           </ol>
           <div class="hint-row">加完桌面就會有一個貓咪圖示，點下去就是這個儀錶板，
             而且沒有網址列，用起來跟 App 一樣。<br>
             如果你是從 <b>LINE 或 FB 點連結</b>進來的，那種內建瀏覽器沒有這個功能——
             先按「⋯」→「<b>用其他瀏覽器開啟</b>」再照上面做。</div>`)
      : `<ol class="pwa-steps">
           <li>按瀏覽器右上角的 <b>⋮</b></li>
           <li>選 <b>「加到主畫面」</b> 或 <b>「安裝應用程式」</b></li>
           <li>按 <b>「安裝」／「新增」</b></li>
         </ol>
         <div class="hint-row">如果選單裡找不到，表示這個瀏覽器不支援，
           請改用 <b>Chrome</b> 開這個網址。</div>`;

    host.innerHTML = `<div class="modal"><div class="sheet" style="max-width:440px">
      <div class="sheet-head"><h2>加到手機桌面</h2>
        <button class="btn btn-ghost" id="pwaClose">✕</button></div>
      <div class="sheet-body">
        <div class="pwa-ico">
          <img src="icons/icon-192.png" alt="">
          <div><b>西門龍門</b>加完之後桌面會出現這個圖示，<br>點一下就直接進儀錶板，不用再找網址。</div>
        </div>
        ${steps}
        <div class="hint-row" style="margin-top:12px">網址：<b>${location.origin + location.pathname}</b></div>
      </div>
      <div class="sheet-foot"><button class="btn btn-primary" id="pwaOk">知道了</button></div>
    </div></div>`;
    const close = () => { host.innerHTML = ''; };
    document.getElementById('pwaClose').onclick = close;
    document.getElementById('pwaOk').onclick = close;
  }
})();
