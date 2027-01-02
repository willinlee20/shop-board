/* =========================================================================
   西門龍門儀錶板 ── 銷售紀錄模組 sales.js
   相依：app.js（S / CONFIG / api / applyPlan / confirmModal / toast …）
   ========================================================================= */

/* ----------------------------- 設定 ------------------------------------ */
const SALES = {
  // 銷售單分頁（沒有就自動建立）
  SHEET: {
    shop:   'ShopSales店頭銷售',
    online: 'Online網路',
    mini:   'miniSales小賣銷售',
    dist:   'Distributors經銷銷售'
  },
  LABEL: { shop: '來店', online: '網路', mini: '小賣', dist: '經銷' },

  // 名單分頁：先用分頁名稱找，找不到再用「標題列有什麼欄位」認（改名也不會壞）
  LIST_SHEET: { staff: ['Sales業務同仁list', 'Sales業務同仁名單'], mini: '', dist: '' },
  LIST_SIG: { staff: '負責業務', mini: '小賣名稱', dist: '經銷商名稱' },
  /** 業務名單 C 欄的標題：填「是」的人才看得到業績報表 */
  /* 業務同仁名單 C 欄：職位。填什麼決定看得到什麼——
       董事 → 業績分析看全部的人、可以發公告
       店長 → 業績分析只看得到自己的業績和毛利，不能發公告
       留空 → 看不到業績分析
     v5.7 以前這一欄叫「幹部」、填「是」，那種舊資料一律當董事，不會突然沒權限。 */
  ADMIN_COL: '職位',
  ADMIN_COL_OLD: '幹部',
  ROLE_FULL: '董事',
  ROLE_SELF: '店長',

  // 網路單：前台只選收款方式，系統自己推結帳狀態
  COLLECT: ['已收貨款', '貨到付款'],
  /* 小賣的收款方式（開單時選）。大部分小賣是長期合作、月底一次結，所以預設月結貨款。
     選「已收貨款」＝錢當場收到了（自取／店取常見），結帳狀態直接記已結帳；
     另外兩個都是錢還沒到手，一律記未結帳，之後到「小賣應收待結」按已結帳。 */
  MINI_COLLECT: ['月結貨款', '貨到付款', '已收貨款'],
  MINI_PAID: '已收貨款',
  COLLECT_PAID: '已收貨款',              // 選這個 → 結帳狀態直接帶「已結帳」
  COLLECT_COD:  '貨到付款',              // 網路單的預設（大部分是貨到付款）
  VOID: '已作廢',
  /* 退貨折讓：跟來店單寫在同一張分頁，金額記負的，
     業績、毛利、日結、今日銷售就會自動跟著減，不用每個報表各改一次。
     「單據性質」欄空白＝一般銷售單，填這個值＝退貨折讓。 */
  RET_TYPE: '退貨折讓',
  PAYWAY: ['現金', '匯款'],          // 來店單的收款方式，出納對帳用
  CLOSE_SHEET: 'DayClose日結',       // 每間門市每天「本日營業結束」的紀錄
  NOTICE_SHEET: 'Notices公告',       // 主管發的公告（商品政策、注意事項…）
  // 網路單：這兩種情況不扣庫存（貨不是從我們倉庫出的）
  NOSTOCK: [
    { key: 'agent', label: '本訂單廠商代出（不扣庫存）', tag: '廠商代出' },
    { key: 'order', label: '非常備商品，待調貨後出貨（不扣庫存）', tag: '待調貨' }
  ],
  // 品項性質：空字串＝正常銷售。這三種是「送出去的貨」——
  // 庫存照扣（貨真的出去了），但不算營收也不算成本。
  GIFT: ['保固換貨', '點數換贈', '公關贈品'],
  // 小賣／經銷：客人自己給寄件代號，我們只要把代號記下來就好
  CODE_WAY: '收件者提供寄件代號',
  /* 店外面交：約在店外面把貨交給客人。三種單別都有，欄位也共用一套
     （面交地址／面交時間／面交聯繫人／面交電話），不跟宅配地址、收貨人混在一起。 */
  MEETUP: '店外面交',

  // SHIP[0]=未寄出、SHIP[1]=已寄出（程式到處用索引，新的只能往後加）
  SHIP:   ['未寄出', '已寄出', '訂單已作廢'],
  SHIP_VOID: '訂單已作廢',
  PICK:   ['未取件', '已取件', '已送達', '未送達', '即將退貨', '退貨路上', '包裹異常'],
  PAY:    ['未結帳', '已結帳'],
  DONE_PICK: ['已取件', '已送達'],          // 這兩種都算貨態完成
  RETURN_PICK: ['即將退貨', '退貨路上', '包裹異常'],   // 這幾種可以按「退貨入庫」
  RETURNED: '已退貨入庫',
  SEND_WAY:      ['7-11', '全家'],
  /* 網路單自己一份寄送方式：多一個「宅配」。
     小賣的寄送還是用上面那份（小賣沒有宅配），所以不能直接往 SEND_WAY 加。 */
  ON_SEND_WAY:   ['7-11', '全家', '宅配'],
  DIST_SEND_WAY: ['7-11店到店', '全家店到店', '宅配'],
  HOME_DELIVERY: '宅配',
  PICKUP: ['三重店取', '西門店取', '寄送'],
  PICK_STORE: { '三重店取': '三重龍門', '西門店取': '西門' },
  NA: 'N/A'
};

const SH_HEAD = {
  shop: ['id', '訂單日期', '建立時間', '建立者', '門市', '負責業務', '品項明細', '金額', '成本',
         '備註', '品項JSON', '庫存異動JSON', '庫存狀態', '關聯單號', '狀態',
         '最後修改時間', '最後修改者', '修改紀錄', '封存', '收款方式', '折扣', '未折金額',
         '單據性質', '客戶名稱', '補差價'],
  online: ['id', '訂單日期', '建立時間', '建立者', '客戶名稱', '電話', '訂單內容', '價格', '運費', '成本',
           '收款方式', '寄送方式', '店名',
           '寄件狀態', '取貨狀態', '寄件代碼', '結帳狀態', '結帳日', '負責業務', '備註',
           '品項JSON', '庫存異動JSON', '結帳確認者', '封存', '狀態', '庫存狀態',
           '折扣', '未折金額', '會計確認', '會計確認者', '補差價', '宅配地址',
           '面交地址', '面交時間', '面交聯繫人', '面交電話'],
  mini: ['id', '訂單日期', '建立時間', '建立者', '銷售小賣', '客戶名稱', '小賣自取', '電話', '取貨方式',
         '訂單內容', '價格', '運費', '成本', '寄送方式', '店名',
         '寄件狀態', '取貨狀態', '寄件代碼', '結帳狀態', '結帳日', '負責業務', '獎金', '備註',
         '品項JSON', '庫存異動JSON', '結帳確認者', '封存', '狀態', '應收貨款', '庫存狀態', '收款方式',
         '面交地址', '面交時間', '面交聯繫人', '面交電話'],
  dist: ['id', '訂單日期', '建立時間', '建立者', '經銷名稱', '經銷聯絡電話', '訂單內容', '價格', '運費', '成本',
         '寄送方式', '收貨門市', '收貨人', '收貨人電話',
         '寄件狀態', '取貨狀態', '寄件代碼', '結帳狀態', '結帳日', '負責業務', '備註',
         '品項JSON', '庫存異動JSON', '結帳確認者', '封存', '狀態', '宅配地址', '庫存狀態',
         '面交地址', '面交時間', '面交聯繫人', '面交電話']
};
/** 日結分頁：一間門市一天一列 */
const CLOSE_HEAD = ['id', '門市', '營業日', '結束時間', '結束者',
                    '筆數', '金額', '成本', '現金', '匯款', '備註'];
const CLOSE_LAST = 'K';
/** 公告分頁：一則公告一列。狀態＝顯示／已收起（收起的只是不顯示，資料留著） */
const NOTICE_HEAD = ['id', '建立時間', '建立者', '建立者Email', '標題', '內容',
                     '置頂', '狀態', '最後修改時間', '最後修改者'];
const NOTICE_LAST = 'J';
const NOTICE_ON = '顯示';
const NOTICE_OFF = '已收起';

const SH_COL = {};                       // kind → {欄位: 索引}
Object.keys(SH_HEAD).forEach(k => { SH_COL[k] = {}; SH_HEAD[k].forEach((h, i) => SH_COL[k][h] = i); });
const lastCol = k => colLetter(SH_HEAD[k].length - 1);

/* ----------------------------- 狀態 ------------------------------------ */
const SALE = {
  mode: 'board',            // board | sales
  view: 'home',
  titles: {},               // kind → 分頁名稱
  rows: { shop: [], online: [], mini: [], dist: [] },
  closes: [],               // 日結紀錄（每間門市每天一筆）
  shopFrom: '',             // 來店單目前只載到這一天以後（空＝全部都載了）
  shopFull: false,          // 來店單已經整張載完了嗎
  notices: [],              // 公告（主管發的，全部同仁都看得到）
  pickStage: null,          // 網路應收待結的階段篩選（null＝全部）
  lists: { staff: [], mini: [], dist: [] },
  form: null,
  loaded: false
};

/* ----------------------------- 啟動 ------------------------------------ */
window.initSales = async function (sheets) {
  const titles = (sheets || []).map(s => s.properties.title);

  // 1) 銷售分頁：沒有就建，並寫好標題列
  const need = [];
  for (const k of Object.keys(SALES.SHEET)) {
    const t = SALES.SHEET[k];
    SALE.titles[k] = t;
    if (!titles.includes(t)) need.push(t);
  }
  if (!titles.includes(SALES.CLOSE_SHEET)) need.push(SALES.CLOSE_SHEET);
  if (!titles.includes(SALES.NOTICE_SHEET)) need.push(SALES.NOTICE_SHEET);
  if (need.length) {
    await api(`${CONFIG.SPREADSHEET_ID}:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify({ requests: need.map(t => ({ addSheet: { properties: { title: t } } })) })
    });
    toast('已建立銷售分頁：' + need.join('、'), 'ok');
  }
  // 標題列比對（缺欄位自動補）
  for (const k of Object.keys(SH_HEAD)) {
    const t = SALE.titles[k];
    const hdr = (await readRange(t, `A1:${lastCol(k)}1`))[0] || [];
    if (SH_HEAD[k].some((h, i) => String(hdr[i] || '') !== h)) {
      await writeRanges([{ range: `'${t}'!A1:${lastCol(k)}1`, values: [SH_HEAD[k]] }]);
    }
  }
  {
    const t = SALES.CLOSE_SHEET;
    const hdr = (await readRange(t, `A1:${CLOSE_LAST}1`))[0] || [];
    if (CLOSE_HEAD.some((h, i) => String(hdr[i] || '') !== h)) {
      await writeRanges([{ range: `'${t}'!A1:${CLOSE_LAST}1`, values: [CLOSE_HEAD] }]);
    }
  }
  {
    const t = SALES.NOTICE_SHEET;
    const hdr = (await readRange(t, `A1:${NOTICE_LAST}1`))[0] || [];
    if (NOTICE_HEAD.some((h, i) => String(hdr[i] || '') !== h)) {
      await writeRanges([{ range: `'${t}'!A1:${NOTICE_LAST}1`, values: [NOTICE_HEAD] }]);
    }
  }

  // 2) 名單分頁：掃每個分頁的標題列，用欄位特徵認人
  const ranges = titles.map(t => rangeOf(t, 'A1:E1')).map(r => 'ranges=' + r).join('&');
  let heads = {};
  try {
    const j = await api(`${CONFIG.SPREADSHEET_ID}/values:batchGet?${ranges}`);
    (j.valueRanges || []).forEach((vr, i) => { heads[titles[i]] = (vr.values || [])[0] || []; });
  } catch (e) { console.warn('讀取分頁標題失敗', e); }

  for (const key of Object.keys(SALES.LIST_SIG)) {
    const sig = SALES.LIST_SIG[key];
    const want = (SALES.LIST_SHEET || {})[key];
    // 先用分頁名稱找，找不到再用標題列特徵認
    const wants = Array.isArray(want) ? want : (want ? [want] : []);
    const hit = titles.find(t => wants.includes(t))
      || titles.find(t => (heads[t] || []).some(c => String(c).trim() === sig));
    if (!hit) continue;
    SALE.titles['list_' + key] = hit;
    // 業務名單的 C 欄是「幹部」旗標（業績報表看得到誰）。沒有標題就幫忙補一個，
    // 不然同事打開試算表會不知道那一欄要填什麼。原本有東西就不動。
    if (key === 'staff') {
      const c1 = String((heads[hit] || [])[2] || '').trim();
      // 空白就補上標題；舊的「幹部」自動改名成「職位」（填在裡面的值不動）
      if (!c1 || c1 === SALES.ADMIN_COL_OLD) {
        try { await writeRanges([{ range: `'${hit}'!C1`, values: [[SALES.ADMIN_COL]] }]); }
        catch (e) { console.warn('補「職位」欄標題失敗', e); }
      }
    }
    const rows = await readRange(hit, 'A2:F');
    SALE.lists[key] = rows.filter(r => String(r[0] || '').trim()).map(r => ({
      name: String(r[0]).trim(), contact: String(r[1] || '').trim(),
      // 經銷名單：C 收貨門市／D 宅配地址／E 收貨人／F 電話
      c: String(r[2] || '').trim(), addr: String(r[3] || '').trim(),
      d: String(r[4] || '').trim(), e: String(r[5] || '').trim()
    }));
  }

  await loadSales();
  wireSalesUI();
  SALE.loaded = true;
};

/**
 * 只重抓「日結」那一張分頁。它很小，所以可以常常抓。
 * 單獨抽出來是因為：判斷「這張單算哪一天」只需要日結，
 * 不需要把三千多列的銷售資料整個拉一次。
 */
async function loadCloses() {
  const cr = await readRange(SALES.CLOSE_SHEET, `A2:${CLOSE_LAST}`);
  SALE.closes = cr.map((r, n) => {
    const o = { _row: n + 2 };
    CLOSE_HEAD.forEach((h, ci) => o[h] = r[ci] ?? '');
    return o;
  }).filter(o => o.id && o['門市'] && o['營業日']);
}

/* ---- 只載最近幾個月的來店單 ------------------------------------------
   來店分頁是四張裡面最大的一張（已經三千多列，一天還在長二三十列），
   每次開頁面整張拉下來大約 1.4 MB，愈用愈慢。
   日常用得到的只有最近的資料，所以預設只載 SHOP_MONTHS 個月；
   業績分析和查詢要看更早的，再用 ensureFullShop() 補載一次就好。

   其他三張分頁（網路／小賣／經銷）**一律整張載**——
   應收待結在那三張，有可能掛著半年前還沒結的帳，
   切掉的話錢就從畫面上消失了，那比慢更危險。                        */
const SHOP_MONTHS = 3;

/** 幾個月前的今天，yyyy-mm-dd */
function monthsAgo(n) {
  const d = new Date();
  d.setMonth(d.getMonth() - n);
  const p = x => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * 找出「第一列日期大於等於 cutoff」的試算表列號。
 * 只讀日期那一欄（很窄），再從那一列開始讀整列，省掉前面幾千列的寬資料。
 * 回傳的是**最小**的那個列號，所以萬一有人把舊單的日期改成新的（順序亂掉），
 * 只會多載一些，不會漏載。
 */
async function firstRowFrom(title, dateCol, cutoff) {
  const col = await readRange(title, `${dateCol}2:${dateCol}`);
  for (let i = 0; i < col.length; i++) {
    const d = String((col[i] || [])[0] || '').trim();
    if (d && d >= cutoff) return i + 2;
  }
  return col.length + 2;            // 全部都比 cutoff 舊，等於沒東西要載
}

/** 把讀回來的列轉成物件；start 是這批資料在試算表的起始列號 */
function mapRows(k, rows, start) {
  return rows.map((r, i) => {
    const o = { _row: i + start, _kind: k };
    SH_HEAD[k].forEach((h, ci) => o[h] = r[ci] ?? '');
    return o;
  }).filter(o => o.id);
}

/** 來店單：把更早的資料也補載進來（業績分析、查詢舊資料時用） */
async function ensureFullShop() {
  if (SALE.shopFull) return;
  const t = SALE.titles.shop;
  const rows = await readRange(t, `A2:${lastCol('shop')}`);
  SALE.rows.shop = mapRows('shop', rows, 2);
  SALE.shopFull = true;
  SALE.shopFrom = '';
}

/**
 * 讀四張銷售分頁。
 *
 * ⚠ 範圍一律開放結尾（`A2:Y`、`A{n}:Y`），**絕對不要寫死讀到第幾列**。
 *   v5.9 就是吃過這個虧：寫死 `A2:Y3000`，分頁長到 3017 列之後，
 *   16:08 以後的單在前台<b>整批看不見</b>，而且沒有任何錯誤訊息。
 *
 * 來店那張例外的是**起點**不是終點——只從三個月前那一列開始讀，
 * 終點照樣是開放的。更早的由 ensureFullShop() 補。
 */
async function loadSales() {
  for (const k of Object.keys(SH_HEAD)) {
    const t = SALE.titles[k];
    // 不寫死讀到第幾列——寫死的話資料長過那個數字，後面的單就會整批看不見，
    // 而且試算表裡明明有，最難查。開放結尾的範圍會一路讀到最後一筆有資料的列。
    if (k === 'shop' && !SALE.shopFull) {
      const cut = monthsAgo(SHOP_MONTHS);
      const start = await firstRowFrom(t, 'B', cut);       // B 欄＝訂單日期
      const rows = await readRange(t, `A${start}:${lastCol(k)}`);
      SALE.rows.shop = mapRows(k, rows, start);
      SALE.shopFrom = cut;
      continue;
    }
    const rows = await readRange(t, `A2:${lastCol(k)}`);
    SALE.rows[k] = mapRows(k, rows, 2);
  }
  await loadCloses();

  const nr = await readRange(SALES.NOTICE_SHEET, `A2:${NOTICE_LAST}`);
  SALE.notices = nr.map((r, n) => {
    const o = { _row: n + 2 };
    NOTICE_HEAD.forEach((h, ci) => o[h] = r[ci] ?? '');
    return o;
  }).filter(o => o.id);
}

/* ----------------------------- 共用小工具 ------------------------------ */
const sEsc = s => esc(s);
const numIn = (cls, val, ph, extra) =>
  `<input type="number" inputmode="decimal" class="${cls}" min="0" step="1" value="${val ?? ''}" placeholder="${ph || ''}" ${extra || ''}>`;
const telIn = (cls, val) => `<input type="tel" inputmode="tel" class="${cls}" value="${sEsc(val || '')}">`;
const opts = (list, cur) => list.map(o => `<option value="${sEsc(o)}"${o === cur ? ' selected' : ''}>${sEsc(o)}</option>`).join('');
/** 同 opts，但試算表裡如果是手打的、選單沒有的值，就把它一起列進去並選起來
    （不然畫面會顯示成第一個選項，看起來像資料被改掉了） */
const optsKeep = (list, cur) => {
  const c = String(cur ?? '');
  return opts(c && !list.includes(c) ? [c].concat(list) : list, c);
};

/** 依登入 email 猜負責業務 */
function defaultStaff() {
  const email = String((S.user && S.user.email) || '').toLowerCase();
  const hit = SALE.lists.staff.find(x => x.contact && x.contact.toLowerCase() === email);
  return hit ? hit.name : '';
}
function staffNames() { return SALE.lists.staff.map(x => x.name); }

/** 一張單的成本合計 */
/* ---- 品項性質：保固換貨／點數換贈／公關贈品 ----------------------------
   這三種貨是真的出去了，所以**庫存照扣**，
   但不是賣掉的——**不算營收、也不算成本**，才不會把毛利算歪。      */
const isGift = i => SALES.GIFT.includes(String((i && i.gift) || ''));
const giftOf = i => (isGift(i) ? String(i.gift) : '');

function costOf(items) {
  return items.reduce((sum, it) => {
    if (isGift(it)) return sum;               // 贈品不計成本
    const p = findProduct(it) || S.products.byRow.get(it.row);
    const c = p ? (p.nums['成本'] || 0) : 0;
    return sum + c * it.qty;
  }, 0);
}
const itemsText = items => items.map(i =>
  `${i.name} ${i.spec} ×${i.qty}${isGift(i) ? `（${i.gift}）` : ''}`).join('\n');
const itemsTotal = items => items.reduce((s, i) => s + (isGift(i) ? 0 : i.qty * (i.price || 0)), 0);

/**
 * 把一張單的品項畫成一行一個，後面帶<b>單價</b>，數量超過 1 才再列小計。
 * 對帳的時候不用再開試算表去查單價。
 *
 * 價格是從「品項JSON」讀的，不是從存起來的文字——所以<b>舊單也看得到單價</b>。
 * 真的沒有品項JSON 的（很早期的單、或手動在試算表打的），就退回顯示當初存的
 * 「品項明細／訂單內容」文字，不會變成空白。
 * @param neg 退貨折讓單：金額前面加負號
 */
function itemLines(r, neg) {
  const items = parseJSON(r['品項JSON'], []);
  if (!items.length) {
    const raw = String(r['品項明細'] || r['訂單內容'] || '');
    return raw ? sEsc(raw).replace(/\n/g, '<br>') : '（無明細）';
  }
  const sign = neg ? '− ' : '';
  // 容器是 white-space:pre-wrap，所以這裡不能有多餘的換行和縮排，不然會多出空白行
  return items.map(i => {
    const q = Number(i.qty) || 0, p = Number(i.price) || 0;
    const right = isGift(i)
      ? `<span class="pr gift">${sEsc(i.gift)}</span>`
      : `<span class="pr">${sign}${money(p)}</span>`
        + (q > 1 ? `<span class="sub">${sign}${money(p * q)}</span>` : '');
    return `<div class="it-line"><span class="nm">${sEsc(i.name)}${i.spec ? ' ' + sEsc(i.spec) : ''}</span>`
      + `<span class="qt">×${q}</span>${right}</div>`;
  }).join('');
}

/* ---- 折扣：只有來店、網路單有。一律是「直接減多少錢」，不是打幾折 ----
   試算表的「金額 / 價格」存的是<b>折扣後</b>的銷貨金額，
   另外用「未折金額」留下折扣前的合計，出納和報表都不必再自己算。      */
const HAS_DISCOUNT = k => k === 'shop' || k === 'online';
/** 表單上的折扣：不能是負的，也不能大於商品合計（銷貨金額不會變負數） */
function discountOf(gross) {
  const f = SALE.form;
  if (!f || !HAS_DISCOUNT(f.kind)) return 0;
  return Math.min(Math.max(0, Math.round(Number(f.discount) || 0)), Math.max(0, gross));
}
/** 已存檔那一列的折扣 */
const rowDisc = r => Math.max(0, Number(r['折扣']) || 0);

/* ---- 補差價：換貨、點數換購時客人要「補」的那筆錢，加上去不是減下去 ----
   為什麼需要這一欄：保固換貨／點數換贈／公關贈品這三種品項性質會把單價<b>鎖成 0</b>
   （貨出去了但不算營收），所以客人補的那筆錢原本<b>沒有地方可以記</b>。
   硬塞進單價會讓「不計價」的規則破功，塞進折扣又會變成負的折扣。
      銷貨金額 = 未折金額 − 折扣 + 補差價                                  */
/** 表單上的補差價：不能是負的。退貨折讓單沒有這回事 */
function topUpOf() {
  const f = SALE.form;
  if (!f || !HAS_DISCOUNT(f.kind) || f.ret) return 0;
  return Math.max(0, Math.round(Number(f.topup) || 0));
}
/** 已存檔那一列的補差價 */
const rowTop = r => Math.max(0, Number(r['補差價']) || 0);

/** 卡片上那一行「商品合計 → 折扣 → 補差價 → 銷貨金額」，兩個都沒有就不顯示 */
function discLine(r, amtKey) {
  const d = rowDisc(r), t = rowTop(r);
  if (!d && !t) return '';
  const net = Number(r[amtKey]) || 0;
  const gross = Number(r['未折金額']) || (net + d - t);
  return `<div class="disc-line">商品合計 ${money(gross)}`
    + (d ? `　折扣 <b>− ${money(d)}</b>` : '')
    + (t ? `　補差價 <b class="up">＋ ${money(t)}</b>` : '')
    + `　→　銷貨金額 <b>${money(net)}</b></div>`;
}

/** 把品項補上 name/spec（從庫存表查） */
function fillItems(list, src) {
  return list.map(i => {
    // 品項的身分是「名稱＋規格」；列號會因為庫存表插入／刪除列而跑掉，不能拿來認產品
    const p = findProduct(i) || (i.name ? null : S.products.byRow.get(i.row));
    const g = giftOf(i);
    return p
      ? { row: p.sheetRow, name: p.name, spec: p.spec, qty: i.qty, price: g ? 0 : (i.price || 0), src, gift: g }
      : { row: i.row, name: i.name || '', spec: i.spec || '', qty: i.qty, price: g ? 0 : (i.price || 0), src, gift: g, missing: true };
  });
}

/* ----------------------------- 模式切換 -------------------------------- */
function wireSalesUI() {
  document.querySelectorAll('.mode-tab').forEach(t => t.onclick = () => setMode(t.dataset.mode));
  syncPerfTab();
}
/** 按「↻ 更新」之後：停在業績分析就把銷售資料重抓一次再重算，不然數字不會變 */
window.onAfterRefresh = async () => {
  // 日結很小，每次按「更新」都重抓一次——不然別人結了帳，這台永遠不知道，
  // 開出來的單就會記到錯的營業日
  try {
    await loadCloses();
    if (SALE.mode === 'sales' && SALE.view === 'home') renderSales();
  } catch (e) { console.warn('重抓日結失敗', e); }
  if (SALE.mode === 'stock') { renderStock(); return; }
  if (SALE.mode !== 'perf') return;
  try { await loadSales(); renderPerf(); } catch (e) { console.warn('業績分析重算失敗', e); }
};

/** 「業績分析」分頁只有董事和店長看得到。名單是登入後才讀到的，所以要在這裡再同步一次 */
function syncPerfTab() {
  const t = $('perfTab');
  if (t) {
    const ok = canSeePerf();
    t.classList.toggle('hidden', !ok);
    if (!ok && SALE.mode === 'perf') setMode('sales');
  }
  // 庫存頁可以直接改數字，所以只開給董事，店長也看不到
  const k = $('stockTab');
  if (k) {
    const ok2 = canSeeAll();
    k.classList.toggle('hidden', !ok2);
    if (!ok2 && SALE.mode === 'stock') setMode('sales');
  }
}
function setMode(m) {
  // 職位欄沒填的人就算想辦法切到業績分析，也一律退回銷售紀錄
  if (m === 'perf' && !canSeePerf()) m = 'sales';
  if (m === 'stock' && !canSeeAll()) m = 'sales';
  SALE.mode = m;
  document.querySelectorAll('.mode-tab').forEach(x => x.classList.toggle('on', x.dataset.mode === m));
  $('boardView').classList.toggle('hidden', m !== 'board');
  $('salesView').classList.toggle('hidden', m !== 'sales');
  if ($('perfView')) $('perfView').classList.toggle('hidden', m !== 'perf');
  if ($('stockView')) $('stockView').classList.toggle('hidden', m !== 'stock');
  if (m === 'sales') renderSalesView();
  if (m === 'perf') withFullShop(renderPerf);
  if (m === 'stock') renderStock();
}

/**
 * 業績分析和查詢要看三個月以前的來店單，所以進去之前先把舊資料補載回來。
 * 只會真的抓一次，抓完 shopFull 就是 true 了。
 */
async function withFullShop(run) {
  if (SALE.shopFull) return run();
  const host = $('salesView') || $('perfView');
  if (host) host.innerHTML = `<div class="empty">正在載入更早的資料…</div>`;
  try { await ensureFullShop(); }
  catch (e) { alert('載入更早的資料失敗：\n' + e.message); }
  run();
}

/* ----------------------------- 畫面分派 -------------------------------- */
function renderSalesView() {
  const v = SALE.view;
  if (v === 'new') return renderNewPicker();
  if (v === 'query') return withFullShop(renderQuery);
  if (v === 'shoplog') return renderShopLog();
  if (v === 'health') return renderHealth();
  if (v.startsWith('recv-')) return reRenderRecv(v.slice(5));
  SALE.view = 'home';
  return renderSales();
}

/* ----------------------------- 銷售首頁 -------------------------------- */
function unsettled(kind) {
  return SALE.rows[kind].filter(r => String(r['封存']) !== '是');
}
/** 作廢／已退貨的單不算應收 */
const liveOrder = r => String(r['狀態']) !== SALES.VOID && String(r['狀態']) !== SALES.RETURNED;
/** 錢收到了嗎 */
const paidOf = r => String(r['結帳狀態']) === '已結帳';
/* ---- 貨出去了嗎 -------------------------------------------------------
   只看**寄件狀態**，不看取貨狀態——小賣寄送單的取貨狀態從來沒人在改，
   拿它當條件的話單子永遠收不起來。
   自取／店取的單沒有寄件這回事（存成 N/A），視同已出貨。          */
const shipOf = r => {
  const v = String(r['寄件狀態'] || '').trim();
  if (!v || v === SALES.NA) return true;        // 自取／店取：沒有寄件流程
  return v === SALES.SHIP[1];                   // 已寄出
};

/* ---- 首頁那顆數字：只算「真的還要人處理」的單 -------------------------
   以前是「所有還沒按收起的單」，所以結清了、作廢了但還沒收起的也會被算進去，
   同事點進去看到空的或一堆灰卡，只會覺得「明明結清了還在叫」。          */
function needsWork(kind, r) {
  if (!liveOrder(r)) return false;                  // 已作廢／已退貨入庫 → 只是等收起
  if (kind === 'online') return true;               // 網路單要走到會計確認才算結案
  // 經銷／小賣：**錢收到了而且貨也寄出去了**才算處理完。
  // 只看結帳的話，「已結帳但還沒寄」的單會被當成做完了，沒人去寄貨。
  return !(paidOf(r) && shipOf(r));
}
/** 還要處理的張數（首頁紅色數字） */
const openCount = k => unsettled(k).filter(r => needsWork(k, r)).length;
/** 已經處理完、只差按收起的張數（首頁灰色小字） */
const waitCount = k => unsettled(k).filter(r => !needsWork(k, r)).length;

function renderSales() {
  if (SALE.view !== 'home') return;
  const n = k => openCount(k);
  // 沒有待處理、但還有結清／作廢的單沒收起 → 用灰字提醒，不要用警示數字
  const recvBtn = (k, ico, label) => `<button class="pos-btn" data-sv="recv-${k}"><span class="ico">${ico}</span>${label}
        ${n(k) ? `<span class="badge">${n(k)}</span>`
          : waitCount(k) ? `<span class="sub">${waitCount(k)} 張等收起</span>`
            : '<span class="sub">目前沒有</span>'}</button>`;
  $('salesView').innerHTML = `
    <div class="pos-row">
      <button class="pos-btn primary" data-sv="new"><span class="ico">＋</span>新增銷售
        <span class="sub">來店 · 網路 · 小賣 · 經銷</span></button>
      <button class="pos-btn" data-sv="query"><span class="ico">🔍</span>查詢
        <span class="sub">日期 · 單別 · 客戶 · 業務</span></button>
    </div>
    <div class="pos-row">
      <button class="pos-btn" data-sv="shoplog"><span class="ico">🏬</span>來店銷售紀錄
        <span class="sub">看明細 · 修改 · 作廢</span></button>
      <button class="pos-btn" data-sv="health"><span class="ico">🩺</span>資料庫品項健檢
        <span class="sub">核對庫存表的產品名稱</span></button>
    </div>

    <div class="pos-row">
      ${recvBtn('dist', '🏪', '經銷應收待結')}
      ${recvBtn('online', '📦', '網路應收待結')}
      ${recvBtn('mini', '🛍️', '小賣應收待結')}
    </div>
    ${noticeBoard()}
    <div class="sec-title">今日營業</div>
    ${todayPanel()}
    <div class="sec-title">今日銷售</div>
    ${todayBrief()}`;
  wireDayPanel();
  wireNotices();
}

/* ----------------------------- 公告版 ---------------------------------- */
/* 誰都看得到，只有董事發得了。公告存在 Notices公告 分頁，
   收起來的只是狀態改成「已收起」，文字永遠留在試算表裡。 */

/** 現在要顯示的公告：置頂的排前面，再來照建立時間新到舊 */
function liveNotices() {
  return (SALE.notices || [])
    .filter(x => String(x['狀態'] || NOTICE_ON) !== NOTICE_OFF)
    .sort((a, b) => (isTop(b) - isTop(a))
      || String(b['建立時間'] || '').localeCompare(String(a['建立時間'] || '')));
}
const isTop = x => ADMIN_YES.includes(String(x['置頂'] || '').trim().toUpperCase());

function noticeBoard() {
  const list = liveNotices(), post = canPost();
  if (!list.length && !post) return '';          // 沒公告又不能發 → 整塊不佔版面
  return `<div class="sec-title">公告
      ${post ? `<button class="btn btn-sm btn-primary bulk" data-ntnew="1">＋ 發公告</button>` : ''}</div>
    ${list.length
      ? `<div class="nt-list">${list.map(x => noticeCard(x, post)).join('')}</div>`
      : `<div class="empty">目前沒有公告</div>`}`;
}

function noticeCard(x, post) {
  const top = isTop(x);
  return `<div class="nt-card${top ? ' top' : ''}" data-ntid="${sEsc(x.id)}">
    <div class="nt-head">
      ${top ? '<span class="nt-pin">📌 置頂</span>' : ''}
      <span class="nt-title">${sEsc(x['標題'] || '（無標題）')}</span>
    </div>
    <div class="nt-body">${sEsc(x['內容'] || '')}</div>
    <div class="nt-foot">
      <span class="nt-by">${sEsc(x['建立者'] || '')}　${sEsc(x['建立時間'] || '')}
        ${x['最後修改時間'] ? `　·　✎ ${sEsc(x['最後修改者'] || '')} ${sEsc(x['最後修改時間'])}` : ''}</span>
      ${post ? `<span class="nt-act">
        <button class="btn btn-sm" data-ntedit="1">✎ 修改</button>
        <button class="btn btn-sm" data-nthide="1">✓ 收起</button></span>` : ''}
    </div></div>`;
}

function wireNotices() {
  const nb = document.querySelector('#salesView [data-ntnew]');
  if (nb) nb.onclick = () => openNoticeForm(null);
  document.querySelectorAll('#salesView .nt-card[data-ntid]').forEach(card => {
    const x = (SALE.notices || []).find(n => n.id === card.dataset.ntid);
    if (!x) return;
    const ed = card.querySelector('[data-ntedit]');
    if (ed) ed.onclick = () => openNoticeForm(x);
    const hd = card.querySelector('[data-nthide]');
    if (hd) hd.onclick = () => hideNotice(x);
  });
}

/** 發新公告 / 改舊公告。只有董事叫得動——按鈕本來就只畫給董事看，這裡再擋一次 */
function openNoticeForm(x) {
  if (!canPost()) return alert('只有職位填「' + SALES.ROLE_FULL + '」的人可以發公告。');
  const host = $('modalHost');
  host.innerHTML = `<div class="modal"><div class="sheet" style="max-width:520px">
      <div class="sheet-head"><h2>${x ? '修改公告' : '發新公告'}</h2>
        <button class="btn btn-ghost" id="ntClose">✕</button></div>
      <div class="sheet-body">
        <div class="field"><label>標題 <span class="req">*</span></label>
          <input type="text" id="ntTitle" value="${sEsc((x && x['標題']) || '')}"
            placeholder="例如：12 月起 IQOS 菸彈調價"></div>
        <div class="field"><label>內容 <span class="req">*</span></label>
          <textarea id="ntBody" rows="6" placeholder="商品政策、注意事項、交代給同仁的事">${sEsc((x && x['內容']) || '')}</textarea></div>
        <div class="field">
          <label class="check-inline${x && isTop(x) ? ' on' : ''}">
            <input type="checkbox" id="ntTop" ${x && isTop(x) ? 'checked' : ''}>📌 置頂（排在最前面）</label>
        </div>
        <div class="hint-row">公告全部同仁都看得到，收起之後文字還是留在試算表的「${sEsc(SALES.NOTICE_SHEET)}」分頁。</div>
      </div>
      <div class="sheet-foot">
        <button class="btn" id="ntCancel">取消</button>
        <button class="btn btn-primary" id="ntSave">${x ? '儲存修改' : '發布公告'}</button>
      </div></div></div>`;
  const close = () => { host.innerHTML = ''; };
  $('ntClose').onclick = $('ntCancel').onclick = close;
  $('ntTop').onchange = e => e.target.closest('.check-inline').classList.toggle('on', e.target.checked);
  $('ntSave').onclick = async () => {
    const title = $('ntTitle').value.trim(), body = $('ntBody').value.trim();
    if (!title) return alert('請填標題');
    if (!body) return alert('請填內容');
    const top = $('ntTop').checked ? '是' : '';
    const btn = $('ntSave');
    btn.disabled = true; btn.textContent = '儲存中…';
    try {
      if (x) {
        await patchNotice(x, { 標題: title, 內容: body, 置頂: top,
          最後修改時間: nowStr(), 最後修改者: userName() });
      } else {
        const v = new Array(NOTICE_HEAD.length).fill('');
        const set = (k, val) => { const i = NOTICE_HEAD.indexOf(k); if (i >= 0) v[i] = val; };
        set('id', 'N' + Date.now().toString(36).toUpperCase());
        set('建立時間', nowStr()); set('建立者', userName()); set('建立者Email', userEmail());
        set('標題', title); set('內容', body); set('置頂', top); set('狀態', NOTICE_ON);
        await appendRow(SALES.NOTICE_SHEET, v);
      }
      close();
      await loadSales(); renderSales();
      toast(x ? '公告已更新' : '公告已發布', 'ok');
    } catch (err) {
      alert('儲存失敗：\n\n' + err.message);
      btn.disabled = false; btn.textContent = x ? '儲存修改' : '發布公告';
    }
  };
}

/** 改公告那一列的某幾個欄位 */
async function patchNotice(x, patch) {
  const data = Object.keys(patch).map(k => {
    const i = NOTICE_HEAD.indexOf(k);
    if (i < 0) return null;
    return { range: `'${SALES.NOTICE_SHEET}'!${colLetter(i)}${x._row}`, values: [[patch[k]]] };
  }).filter(Boolean);
  if (data.length) await writeRanges(data);
}

async function hideNotice(x) {
  if (!canPost()) return;
  const ok = await confirmModal({
    title: '收起這則公告？',
    lines: `<p><b>${sEsc(x['標題'] || '（無標題）')}</b></p>
      <pre class="pre">${esc(String(x['內容'] || '').slice(0, 300))}</pre>
      <div class="alert-box">收起後<b>同仁就看不到了</b>，但文字還留在試算表的
        「${sEsc(SALES.NOTICE_SHEET)}」分頁，要的話可以把「狀態」改回「${NOTICE_ON}」叫回來。</div>`,
    okText: '確定，收起'
  });
  if (!ok) return;
  try {
    await patchNotice(x, { 狀態: NOTICE_OFF, 最後修改時間: nowStr(), 最後修改者: userName() });
    await loadSales(); renderSales();
    toast('公告已收起', 'ok');
  } catch (err) { alert('失敗：\n' + err.message); }
}

/** 今天（只有今天）開的每一張單，逐筆列出 */
/**
 * 這張單算不算「現在這一攤」。
 * 來店單看它那間門市的營業日——按過「本日營業結束」之後就是隔天，
 * 這樣開到深夜、結完帳繼續賣的單才不會從首頁消失。
 * 網路／小賣／經銷不受日結影響，還是看日曆上的今天。
 */
function inCurrentDay(r) {
  const d = String(r['訂單日期'] || '');
  return r._kind === 'shop' ? d === openDay(r['門市']) : d === todayStr();
}

function todayBrief() {
  const all = [];
  // 收起（封存）過的單就不要再出現在今日銷售，跟各自的清單一致
  for (const k of Object.keys(SH_HEAD)) {
    unsettled(k).filter(inCurrentDay).forEach(r => all.push(r));
  }
  if (!all.length) return `<div class="empty">今天還沒有銷售紀錄</div>`;

  const dead = r => String(r['狀態']) === SALES.VOID || String(r['狀態']) === SALES.RETURNED;
  const live = all.filter(r => !dead(r));
  const sum = live.reduce((s, r) => s + (Number(r['金額'] || r['價格']) || 0), 0);
  const by = {};
  live.forEach(r => { by[r._kind] = (by[r._kind] || 0) + 1; });

  // 晚開的排前面
  all.sort((a, b) => String(b['建立時間'] || '').localeCompare(String(a['建立時間'] || '')));

  const who = r => r._kind === 'shop' ? r['門市']
    : r._kind === 'dist' ? r['經銷名稱']
      : r._kind === 'mini' ? `${r['銷售小賣']}${r['客戶名稱'] ? '　' + r['客戶名稱'] : '（自取）'}`
        : r['客戶名稱'];

  const days = [...new Set(all.map(r => String(r['訂單日期'])))].sort();
  const dayNote = (days.length && !(days.length === 1 && days[0] === todayStr()))
    ? `<span class="dn">${days.map(sEsc).join(' · ')}</span>` : '';

  return `<div class="day-sum">
      <span class="n">${live.length} 筆</span>${dayNote}
      <span class="amt">${money(sum)}</span>
      <span class="by">${Object.keys(by).map(k => `${SALES.LABEL[k]} ${by[k]}`).join('　·　') || '—'}</span>
    </div>
    <div class="day-list">
      ${all.map(r => {
        const paid = r._kind === 'shop' ? '' : String(r['結帳狀態'] || '');
        const time = String(r['建立時間'] || '').split(' ')[1] || '';
        return `<div class="day-row${dead(r) ? ' is-void' : ''}">
          <span class="tm">${sEsc(time)}</span>
          <span class="kd k-${r._kind}">${SALES.LABEL[r._kind]}</span>
          <span class="nm">${sEsc(who(r) || '（未填）')}
            ${dead(r) ? `<i class="void-tag">${sEsc(r['狀態'])}</i>` : ''}</span>
          <span class="it">${sEsc(String(r['品項明細'] || r['訂單內容'] || '').replace(/\n/g, '、'))}</span>
          <span class="st">${paid ? `<i class="pill-pay ${paid === '已結帳' ? 'yes' : 'no'}">${sEsc(paid)}</i>` : ''}
            ${sEsc(r['負責業務'] || '')}</span>
          <span class="mn">${money(r['金額'] || r['價格'])}</span>
        </div>`;
      }).join('')}
    </div>`;
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-sv]');
  if (!b) return;
  const v = b.dataset.sv;
  if (v === 'new') return renderNewPicker();
  if (v === 'home') { SALE.view = 'home'; return renderSales(); }
  if (v === 'query') { SALE.view = 'query'; return withFullShop(renderQuery); }
  if (v === 'shoplog') return renderShopLog();
  if (v === 'health') return renderHealth();
  if (v.startsWith('recv-')) return renderRecv(v.slice(5));
});

function backBar(title) {
  return `<div class="sales-head">
    <button class="btn btn-sm" data-sv="home">← 返回</button>
    <h2>${sEsc(title)}</h2>
  </div>`;
}

/* ----------------------------- 新增銷售：選單別 ------------------------ */
function renderNewPicker() {
  SALE.view = 'new';
  $('salesView').innerHTML = backBar('新增銷售單') + `
    <div class="pos-row">
      ${Object.keys(SALES.SHEET).map(k => `
        <button class="pos-btn" data-newsale="${k}">
          <span class="ico">${{ shop: '🏬', online: '🌐', mini: '🛍️', dist: '🏪' }[k]}</span>${SALES.LABEL[k]}
          <span class="sub">${{ shop: '客人在店裡買', online: '網路訂單，總倉出', mini: '小賣訂貨', dist: '經銷商訂貨' }[k]}</span>
        </button>`).join('')}
      <button class="pos-btn ret" data-newsale="ret">
        <span class="ico">↩</span>${SALES.RET_TYPE}
        <span class="sub">退錢給客人，貨收回來</span>
      </button>
    </div>`;
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-newsale]');
  if (b) openSaleForm(b.dataset.newsale);
});

/* ----------------------------- 銷售單表單 ------------------------------ */
function newSpecGroup() { return { cat: S.lastCat || null, name: '', qty: {}, price: {}, gift: {} }; }

function openSaleForm(kind) {
  const store0 = CONFIG.STORES[0].label;
  /* 退貨折讓借用來店單的表單和分頁，只是金額記負的、庫存往回加。
     ret=true 是整張表單的開關，kind 還是 shop。 */
  const ret = kind === 'ret';
  if (ret) kind = 'shop';
  SALE.form = {
    // 來店單：這間店按過「本日營業結束」的話，日期直接跳到下一個營業日
    kind, ret, date: kind === 'shop' ? openDay(store0) : todayStr(), staff: defaultStaff(),
    store: store0,
    retStock: true,                    // 貨有退回來（取消勾選＝純折讓，只退錢）
    rsrc: {},                          // 每個品項退回哪裡：{ 庫存表列號: 欄位名稱 }
    groups: [newSpecGroup()],
    cName: '', tel: '', note: '', noteTags: [], fee: '', bonus: '', discount: '', topup: '',
    dayPicked: false,          // 同事自己選過「算哪一個營業日」了嗎
    payStatus: SALES.PAY[0], payDate: '',
    miniCollect: SALES.MINI_COLLECT[0],
    collect: SALES.COLLECT_COD,        // 網路單預設貨到付款
    payWay: SALES.PAYWAY[0],           // 來店單：現金／匯款
    noStock: '',                       // 網路單庫存處理：'' = 照 onSrc 扣；agent／order = 不扣
    onSrc: CONFIG.H.warehouse,         // 網路單從哪裡出貨（總倉／三重店／西門店）
    miniName: (SALE.lists.mini[0] || {}).name || '', selfPick: false, pickup: SALES.PICKUP[0], restock: false,
    sendWay: SALES.SEND_WAY[0], storeName: '', shipCode: '',
    meetAddr: '', meetAt: '', meetName: '', meetTel: '',   // 店外面交
    distName: (SALE.lists.dist[0] || {}).name || '', distTel: '',
    dSendWay: SALES.DIST_SEND_WAY[0], useDefault: true, rShop: '', rAddr: '', rName: '', rTel: '',
    editRow: null
  };
  applyDistDefaults();
  const host = $('modalHost');
  host.innerHTML = `<div class="modal"><div class="sheet sale-form">
      <div class="sheet-head"><h2>${ret ? '新增' + SALES.RET_TYPE + '單' : '新增' + SALES.LABEL[kind] + '銷售單'}</h2>
        <button class="btn btn-ghost" id="closeSale">✕</button></div>
      <div class="sheet-body" id="saleBody"></div>
      <div class="sheet-foot">
        <button class="btn" id="cancelSale">取消</button>
        <button class="btn btn-primary" id="submitSale">${ret ? '送出退貨折讓單' : '送出銷售單'}</button>
      </div></div></div>`;
  $('closeSale').onclick = $('cancelSale').onclick = () => { host.innerHTML = ''; SALE.form = null; };
  $('submitSale').onclick = submitSale;
  renderSaleBody();
}

function applyDistDefaults() {
  const f = SALE.form;
  if (f.kind !== 'dist' || !f.useDefault) return;
  const d = SALE.lists.dist.find(x => x.name === f.distName);
  if (d) { f.rShop = d.c; f.rAddr = d.addr || ''; f.rName = d.d; f.rTel = d.e; }
}

/** 這張單的庫存來源欄位 */
function saleSrc() {
  const f = SALE.form;
  if (f.kind === 'shop') return storeCol(f.store);
  /* 小賣：店取預設從那間門市扣。但勾了「請協助從總倉備貨」就改成**直接扣總倉**——
     那種情況貨是從總倉調出來給小賣的，門市架上的貨根本沒被動到，
     先扣門市再用備貨單補回去只會讓門市的數字在中間那段時間憑空少一批。 */
  if (f.kind === 'mini') {
    if (f.pickup === '寄送' || (canRestock() && f.restock)) return CONFIG.H.warehouse;
    return storeCol(SALES.PICK_STORE[f.pickup]);
  }
  // 網路單：同事在「庫存處理」直接選要從哪裡出（總倉／三重／西門）
  if (f.kind === 'online') return f.onSrc || CONFIG.H.warehouse;
  return CONFIG.H.warehouse;
}
/** 網路單勾了「廠商代出」或「待調貨」就不扣庫存 */
function noStockTags() {
  const f = SALE.form;
  if (!f) return [];
  // 勾了「銷售紀錄補登」：貨老早就出去了，這張單只是補打紀錄，一毛庫存都不能動。
  // 這個蓋過網路單的「庫存處理」選擇（來源也好、廠商代出也好，通通不生效）
  if (isBackfill()) return [BACKFILL_TAG];
  if (f.kind === 'shop') return [];
  if (f.kind !== 'online' || !f.noStock) return [];
  const hit = SALES.NOSTOCK.find(o => o.key === f.noStock);
  return hit ? [hit.tag] : [];
}
const skipStock = () => noStockTags().length > 0;
/** 這張單是不是「補登」（備註標籤勾了銷售紀錄補登）。來店、網路單都可以 */
const CAN_BACKFILL = k => k === 'shop' || k === 'online';
function isBackfill() {
  const f = SALE.form;
  return !!(f && CAN_BACKFILL(f.kind) && hasBackfill(f.noteTags));
}

/** 小賣可選的取貨方式：勾了「小賣自取」就沒有寄送 */
/* ---- 收件者提供寄件代號 -------------------------------------------------
   小賣／經銷有時候是客人自己開寄件單，把代號給我們。
   這種情況沒有「我們要寄到哪家店」，只要把代號記下來就好。            */
/* 三種單別的寄送方式：各自的清單 ＋ 共用的「店外面交」「收件者提供寄件代號」 */
const EXTRA_WAYS = () => [SALES.MEETUP, SALES.CODE_WAY];
const onlineWays = () => SALES.ON_SEND_WAY.concat(EXTRA_WAYS());
const miniWays = () => SALES.SEND_WAY.concat(EXTRA_WAYS());
const distWays = () => SALES.DIST_SEND_WAY.concat(EXTRA_WAYS());
const byCode = w => String(w) === SALES.CODE_WAY;
/** 這張單是不是店外面交 */
const byMeet = w => String(w) === SALES.MEETUP;
/** 寄件代號欄位（選了「收件者提供寄件代號」才會出現） */
function codeField() {
  const f = SALE.form;
  return `<div class="field"><label>寄件代號 <span class="req">*</span></label>
    <input type="text" id="fShipCode" value="${sEsc(f.shipCode || '')}" placeholder="客人給的寄件代號／寄件編號">
    <div class="hint-row">客人自己開的寄件單，代號填這裡就好，不用填店名、收貨門市或地址</div></div>`;
}

/* ---------------------------- 店外面交 --------------------------------- */
/**
 * Google 日曆連結。
 * 用的是 Google 的「新增活動」網址，點下去會開一個**already填好**的建立活動畫面，
 * 按不按儲存由人決定。好處是**不需要任何額外授權**——不用加日曆權限、
 * 不用重新登入，手機電腦都開得起來。
 * 時間格式是 UTC 的 YYYYMMDDTHHMMSSZ，預設抓一小時。
 */
function gcalLink({ title, start, mins, where, detail }) {
  if (!start) return '';
  const d = new Date(start);
  if (isNaN(d)) return '';
  const end = new Date(d.getTime() + (mins || 60) * 60000);
  const z = x => x.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: title || '店外面交',
    dates: `${z(d)}/${z(end)}`,
    location: where || '',
    details: detail || ''
  });
  return 'https://calendar.google.com/calendar/render?' + q.toString();
}

/** 把表單上的面交資料組成日曆連結要的東西 */
function meetCal(f, who) {
  return gcalLink({
    title: `店外面交　${who || ''}`.trim(),
    start: f.meetAt,
    where: f.meetAddr,
    detail: [f.meetName ? '聯繫人：' + f.meetName : '',
             f.meetTel ? '電話：' + f.meetTel : '',
             f.meetAddr ? '地址：' + f.meetAddr : ''].filter(Boolean).join('\n')
  });
}

/** 選了「店外面交」才出現的那一組欄位 */
function meetupFields(who) {
  const f = SALE.form;
  const link = meetCal(f, who);
  return `<div class="field meet-box">
    <label>店外面交資訊 <span class="req">*</span></label>
    <div class="meet-grid">
      <div class="wide"><label>地址 <span class="req">*</span></label>
        <input type="text" id="fMeetAddr" value="${sEsc(f.meetAddr || '')}"
          placeholder="約在哪裡交貨，例如：台北市中山區○○路 1 號 7-11 門口"></div>
      <div><label>時間</label>
        <input type="datetime-local" id="fMeetAt" value="${sEsc(f.meetAt || '')}"></div>
      <div><label>聯繫人</label>
        <input type="text" id="fMeetName" value="${sEsc(f.meetName || '')}" placeholder="到場的人"></div>
      <div><label>電話</label>${telIn('fMeetTel', f.meetTel || '')}</div>
    </div>
    ${link
      ? `<a class="btn btn-sm cal-btn" id="fMeetCal" href="${sEsc(link)}" target="_blank" rel="noopener">
           📅 加到 Google 日曆</a>
         <div class="hint-row">會開一個<b>已經填好</b>的 Google 日曆建立活動畫面，按不按儲存由你決定。
           不需要額外授權，手機電腦都可以。預設抓一小時。</div>`
      : `<div class="hint-row">填了<b>時間</b>之後，這裡會出現「加到 Google 日曆」的按鈕。</div>`}
  </div>`;
}

/**
 * 面交欄位改了之後，只更新日曆連結，不重畫整個表單——
 * 重畫會讓正在打字的輸入框失焦，打兩個字就被踢出去。
 */
function refreshMeetCal() {
  const f = SALE.form;
  if (!f) return;
  const who = f.kind === 'dist' ? f.distName : (f.cName || f.miniName);
  const link = meetCal(f, who);
  const a = $('fMeetCal');
  if (a) {
    if (link) a.href = link;
    else renderSaleBody();          // 時間被清空了 → 按鈕要收起來
    return;
  }
  if (link) renderSaleBody();       // 剛填上時間 → 把按鈕畫出來
}

/** 已存檔那一列的面交資訊（卡片上顯示用）。沒選面交就回空字串 */
function meetLine(r) {
  if (!byMeet(r['寄送方式'])) return '';
  const un = v => (String(v || '') === SALES.NA ? '' : String(v || '').trim());
  const addr = un(r['面交地址']), at = un(r['面交時間']),
        who = un(r['面交聯繫人']), tel = un(r['面交電話']);
  if (!addr && !at && !who && !tel) return '';
  const link = gcalLink({
    title: '店外面交　' + (r['客戶名稱'] || r['經銷名稱'] || r['銷售小賣'] || ''),
    start: at.replace(' ', 'T'), where: addr,
    detail: [who ? '聯繫人：' + who : '', tel ? '電話：' + tel : '',
             addr ? '地址：' + addr : ''].filter(Boolean).join('\n')
  });
  return `<div class="meet-line">
    <span class="mt-tag">🤝 ${sEsc(SALES.MEETUP)}</span>
    ${at ? `<span class="mt-at">${sEsc(at)}</span>` : ''}
    ${addr ? `<span class="mt-row">地址：${sEsc(addr)}</span>` : ''}
    ${who || tel ? `<span class="mt-row">聯繫人：${sEsc(who || '—')}${tel ? '　' + sEsc(tel) : ''}</span>` : ''}
    ${link ? `<a class="btn btn-sm cal-btn" href="${sEsc(link)}" target="_blank" rel="noopener">📅 加到 Google 日曆</a>` : ''}
  </div>`;
}

/** 改單時面交四欄的 patch（沒選面交就寫 N/A） */
function meetPatch(on) {
  const f = SALE.form, na = SALES.NA;
  return {
    面交地址: on ? String(f.meetAddr || '').trim() : na,
    面交時間: on ? String(f.meetAt || '').replace('T', ' ') : na,
    面交聯繫人: on ? String(f.meetName || '').trim() : na,
    面交電話: on ? String(f.meetTel || '').trim() : na
  };
}

/** 面交四欄的修改比對（三種單別共用） */
function cmpMeet(cmp, r) {
  const f = SALE.form;
  cmp('面交地址', r['面交地址'], String(f.meetAddr || '').trim());
  cmp('面交時間', r['面交時間'], String(f.meetAt || '').replace('T', ' '));
  cmp('面交聯繫人', r['面交聯繫人'], String(f.meetName || '').trim());
  cmp('面交電話', r['面交電話'], String(f.meetTel || '').trim());
}

/** 面交那四欄一次寫好；沒選店外面交就全部存 N/A，看起來才不像漏填 */
function setMeet(set, on, na) {
  const f = SALE.form;
  set('面交地址', on ? String(f.meetAddr || '').trim() : na);
  set('面交時間', on ? String(f.meetAt || '').replace('T', ' ') : na);
  set('面交聯繫人', on ? String(f.meetName || '').trim() : na);
  set('面交電話', on ? String(f.meetTel || '').trim() : na);
}

/** 小賣店取（三重店取／西門店取）→ 那間門市的名稱；寄送回空字串 */
const pickStore = p => SALES.PICK_STORE[p] || '';
/** 這張小賣單現在適不適用「請協助從總倉備貨」 */
function canRestock() {
  const f = SALE.form;
  return !!(f && f.kind === 'mini' && pickStore(f.pickup));
}

function pickupOptions() {
  const f = SALE.form;
  return f && f.selfPick ? SALES.PICKUP.filter(p => p !== '寄送') : SALES.PICKUP;
}
/** 這張單是不是退貨折讓（表單用） */
const isRet = () => !!(SALE.form && SALE.form.ret);
/** 這筆退貨的貨要加回哪一欄；沒選過就預設開單的那間門市 */
const retSrcOf = row => (SALE.form.rsrc || {})[row] || storeCol(SALE.form.store);

/** 退貨折讓：每個品項各自選要加回哪裡（門市或總倉） */
function retSrcBlock() {
  const f = SALE.form;
  if (!f.ret) return '';
  if (!f.retStock) {
    return `<div class="field"><div class="opt-warn">🚫 <b>純折讓，不加庫存</b>——
      只把錢退給客人，貨沒有收回來，庫存和成本都不會動。</div></div>`;
  }
  const items = saleItemList();
  if (!items.length) return '';
  return `<div class="field"><label>退回來的貨放哪裡 <span class="req">*</span></label>
    <div class="ret-src" id="retSrcList">
      ${items.map(i => `<div class="ret-src-row">
        <span class="nm">${sEsc(i.name)}${i.spec ? '　' + sEsc(i.spec) : ''}<i>×${i.qty}</i></span>
        <select data-rsrc="${i.row}">${srcOptions().map(o =>
          `<option value="${sEsc(o.col)}"${o.col === retSrcOf(i.row) ? ' selected' : ''}>${sEsc(o.label)}</option>`).join('')}</select>
      </div>`).join('')}
    </div>
    <div class="hint-row">預設加回<b>${sEsc(f.store)}</b>。貨要送回總倉檢查的話就改成總倉。</div></div>`;
}

function srcNote() {
  if (isRet()) {
    return SALE.form.retStock
      ? `<div class="hint-row">退回來的貨會<b>加回庫存</b>（總數增加），每個品項可以各自選放哪裡</div>`
      : `<div class="hint-row backfill">🚫 <b>純折讓</b>　只退錢，庫存和成本都不動</div>`;
  }
  if (isBackfill()) {
    return `<div class="hint-row backfill">📝 <b>紀錄補登，不扣庫存</b>　
      這張單只補業績和金額，庫存完全不動（貨已經出去了）</div>`;
  }
  return `<div class="hint-row">這張單的庫存會扣在 <b>${sEsc(srcLabel(saleSrc()))}</b></div>`;
}

/** 網路單：庫存怎麼處理（三選一） */
function noStockBlock() {
  const f = SALE.form;
  // 備註勾了「銷售紀錄補登」的時候，這整塊就不生效了——選項留著讓同事看得到原本選什麼，
  // 但一律反灰按不動，免得誤以為庫存有扣。取消勾選就自動解鎖。
  const back = isBackfill();
  // 一個單選群組同時管兩件事：從哪裡扣（src:欄位），或是根本不扣（agent／order）
  const cur = f.noStock ? f.noStock : 'src:' + (f.onSrc || CONFIG.H.warehouse);
  const opt = (key, html) => `<label class="opt${cur === key ? ' on' : ''}">
      <input type="radio" name="nsMode" value="${sEsc(key)}"${cur === key ? ' checked' : ''}${back ? ' disabled' : ''}>
      <span>${html}</span></label>`;
  return `<div class="field">
    <label>庫存處理 ${back ? '' : '<span class="req">*</span>'}</label>
    <div class="opt-list${back ? ' locked' : ''}" id="nsList">
      ${srcOptions().map(o => opt('src:' + o.col,
        `庫存扣在 <b>${sEsc(o.label)}</b>${o.col === CONFIG.H.warehouse ? '（一般情況）' : ''}`)).join('')}
      ${SALES.NOSTOCK.map(o => opt(o.key, sEsc(o.label))).join('')}
    </div>
    ${back
      ? `<div class="hint-row backfill">📝 <b>紀錄補登，不扣庫存</b>　備註勾了「銷售紀錄補登」，
           上面選的來源<b>不會生效</b>，這張單只補業績和金額。取消勾選就恢復正常。</div>`
      : skipStock()
        ? `<div class="opt-warn">🚫 這張單<b>不扣庫存</b>（${sEsc(noStockTags().join('、'))}），只記錄銷售、營收與成本</div>`
        : `<div class="hint-row">貨從 <b>${sEsc(srcLabel(saleSrc()))}</b> 出，送出後就從那裡扣掉；上面品項的庫存數字也是看這裡</div>`}
  </div>`;
}

function renderSaleBody() {
  const f = SALE.form, b = $('saleBody');
  const staffField = `<div class="field"><label>負責業務 <span class="req">*</span></label>
      <select id="fStaff">${opts([''].concat(staffNames()), f.staff)}</select>
      ${f.staff ? '<div class="hint-row">已依你的登入帳號自動帶入，可以改</div>' : ''}</div>`;
  const dateField = `<div class="field"><label>訂單日期 <span class="req">*</span></label>
      <input type="date" id="fDate2" value="${f.date}"></div>`;
  const noteField = `<div class="field"><label>備註</label>
      ${f.ret ? '' : noteTagsField('noteTags', f.noteTags, CAN_BACKFILL(f.kind) ? NOTE_TAGS : BASIC_TAGS)}
      <textarea id="fNote2" placeholder="${f.ret ? '退貨原因、原本那張單的單號' : '特殊狀況、客人交代的事'}">${sEsc(f.note)}</textarea></div>`;
  const payFields = `
    <div class="field"><label>結帳狀態 <span class="req">*</span></label>
      <div class="chips big-chips" id="payChips">
        ${SALES.PAY.map(p => `<button class="chip${p === f.payStatus ? ' on' : ''}" data-pay="${p}">${p}</button>`).join('')}
      </div></div>
    <div class="field"><label>結帳日（未結帳可空白）</label>
      <input type="date" id="fPayDate" value="${f.payDate}"></div>`;
  /* 小賣：開單時只選「這筆錢怎麼收」，不在這裡決定結沒結帳。
     已收貨款＝當場收到（自取／店取常見），系統直接記已結帳；
     月結貨款、貨到付款都是錢還沒到手，記未結帳，之後到「小賣應收待結」按。 */
  const miniPaid = f.miniCollect === SALES.MINI_PAID;
  const miniCollectField = `
    <div class="field"><label>收款方式 <span class="req">*</span></label>
      <div class="chips big-chips" id="mcChips">
        ${SALES.MINI_COLLECT.map(c => `<button class="chip${c === f.miniCollect ? ' on' : ''}" data-mc="${sEsc(c)}">${sEsc(c)}</button>`).join('')}
      </div>
      <div class="hint-row${miniPaid ? ' paid' : ''}">${miniPaid
        ? '錢已經收到了 → 試算表直接記「<b>已結帳</b>」，不用再去應收待結按'
        : `先記「<b>未結帳</b>」，錢收到之後到「<b>小賣應收待結</b>」按已結帳`}</div>
    </div>`;
  const feeField = `<div class="field"><label>運費</label>${numIn('fFee', f.fee, '0')}</div>`;

  let html = dateField;

  if (f.kind === 'shop' && f.ret) {
    html = `<div class="alert-box">↩ <b>${SALES.RET_TYPE}</b>
        金額會記成<b>負的</b>，從當月業績、毛利、當日營業額扣掉。
        <span style="display:block;font-weight:400;font-size:13px;margin-top:4px">
        客戶名稱可以不填，有需要再寫。</span></div>` + dateField
      + `<div class="field"><label>門市 <span class="req">*</span></label>
        <div class="chips big-chips" id="storeChips2">
          ${CONFIG.STORES.map(s => `<button class="chip${s.label === f.store ? ' on' : ''}" data-store="${s.label}">${s.label}</button>`).join('')}
        </div><div class="hint-row">客人在哪一間退的，這筆就算在那間店的帳上</div></div>`
      + staffField
      + `<div class="field"><label>客戶名稱（可不填）</label>
          <input type="text" id="fCName" value="${sEsc(f.cName)}" placeholder="要記的話寫這裡，不填也可以送出"></div>`
      + itemsBlock()
      + `<div class="field"><label>貨有沒有退回來 <span class="req">*</span></label>
          <label class="check-inline${f.retStock ? ' on' : ''}">
            <input type="checkbox" id="fRetStock" ${f.retStock ? 'checked' : ''}>貨有退回來，要加回庫存</label>
          ${srcNote()}</div>`
      + retSrcBlock()
      + payWayField() + noteField;
  } else if (f.kind === 'shop') {
    html += `<div class="field"><label>門市 <span class="req">*</span></label>
        <div class="chips big-chips" id="storeChips2">
          ${CONFIG.STORES.map(s => `<button class="chip${s.label === f.store ? ' on' : ''}" data-store="${s.label}">${s.label}</button>`).join('')}
        </div>${srcNote()}</div>` + dayChoiceBlock()
      + staffField + itemsBlock() + payWayField() + noteField;
  }

  if (f.kind === 'online') {
    html += `<div class="field"><label>客戶名稱 <span class="req">*</span></label>
        <input type="text" id="fCName" value="${sEsc(f.cName)}"></div>
      <div class="field"><label>電話 <span class="req">*</span></label>${telIn('fTel', f.tel)}</div>`
      + itemsBlock() + noStockBlock()
      + `<div class="field"><label>寄送方式 <span class="req">*</span></label>
          <div class="chips big-chips" id="wayChips">
            ${onlineWays().map(w => `<button class="chip${w === f.sendWay ? ' on' : ''}" data-way="${w}">${w}</button>`).join('')}
          </div></div>
        ${byMeet(f.sendWay) ? meetupFields(f.cName)
          : byCode(f.sendWay) ? codeField()
          : f.sendWay === SALES.HOME_DELIVERY
          ? `<div class="field"><label>宅配地址 <span class="req">*</span></label>
              <input type="text" id="fRAddr" value="${sEsc(f.rAddr)}" placeholder="例如：桃園市中壢區○○路 123 號 5 樓"></div>`
          : `<div class="field"><label>店名</label>
              <input type="text" id="fStoreName" value="${sEsc(f.storeName)}" placeholder="例如：7-11 興一門市"></div>`}`
      + feeField
      + `<div class="field"><label>結帳狀態 <span class="req">*</span></label>
          <div class="chips big-chips" id="collectChips">
            ${SALES.COLLECT.map(p => `<button class="chip${p === f.collect ? ' on' : ''}" data-collect="${p}">${p}</button>`).join('')}
          </div>
          <div class="hint-row">${f.collect === SALES.COLLECT_PAID
            ? '款已收到 → 試算表的結帳狀態直接記「<b>已結帳</b>」'
            : '貨到付款 → 先記「<b>未結帳</b>」，收到錢後在「網路應收待結」按已結帳'}</div></div>
        ${f.collect === SALES.COLLECT_PAID
          ? `<div class="field"><label>結帳日</label><input type="date" id="fPayDate" value="${f.payDate}"></div>` : ''}`
      + staffField + noteField
      + `<div class="hint-row" style="margin-top:-6px">寄件狀態、取貨狀態、寄件代碼開單時不用填，之後在「網路應收待結」補。成本會自動從庫存表的「成本」帶進試算表。</div>`;
  }

  if (f.kind === 'mini') {
    html += `<div class="field"><label>銷售小賣 <span class="req">*</span></label>
        <select id="fMini">${opts(SALE.lists.mini.map(x => x.name), f.miniName)}</select></div>
      <div class="field"><label>客戶名稱 ${f.selfPick ? '' : '<span class="req">*</span>'}</label>
        <input type="text" id="fCName" value="${sEsc(f.cName)}" ${f.selfPick ? 'placeholder="小賣自取，可不填"' : ''}>
        <div style="margin-top:8px">
          <label class="check-inline${f.selfPick ? ' on' : ''}"><input type="checkbox" id="fSelf" ${f.selfPick ? 'checked' : ''}>小賣自取</label>
        </div></div>
      ${f.selfPick ? '' : `<div class="field"><label>電話</label>${telIn('fTel', f.tel)}</div>`}
      <div class="field"><label>取貨方式 <span class="req">*</span></label>
        <div class="chips big-chips" id="pickChips">
          ${pickupOptions().map(p => `<button class="chip${p === f.pickup ? ' on' : ''}" data-pick="${p}">${p}</button>`).join('')}
        </div>${f.selfPick ? '<div class="hint-row">小賣自取 → 只能選店取，「寄送」已隱藏</div>' : ''}${srcNote()}
        ${canRestock() ? `<div style="margin-top:10px">
          <label class="check-inline${f.restock ? ' on' : ''}">
            <input type="checkbox" id="fRestock" ${f.restock ? 'checked' : ''}>🚚 請協助從總倉備貨</label>
          <div class="hint-row">${f.restock
            ? `這張單的庫存<b>直接扣總倉</b>，<b>${sEsc(pickStore(f.pickup))}</b> 的數字完全不動。
               送出後會開一張備貨單提醒把貨從總倉送到 <b>${sEsc(pickStore(f.pickup))}</b>，那張單<b>不會再動庫存</b>。`
            : `這張單的貨是直接從 <b>${sEsc(pickStore(f.pickup))}</b> 扣的（門市架上的貨拿給小賣）。
               貨要從總倉調的話就勾這個。`}</div>
        </div>` : ''}</div>`
      + itemsBlock()
      + (f.pickup === '寄送' ? `
        <div class="field"><label>寄送方式</label>
          <div class="chips big-chips" id="wayChips">
            ${miniWays().map(w => `<button class="chip${w === f.sendWay ? ' on' : ''}" data-way="${w}">${w}</button>`).join('')}
          </div></div>
        ${byMeet(f.sendWay) ? meetupFields(f.cName || f.miniName)
          : byCode(f.sendWay) ? codeField()
          : `<div class="field"><label>店名</label><input type="text" id="fStoreName" value="${sEsc(f.storeName)}"></div>`}
        ${feeField}` : '')
      + bonusBlock() + miniCollectField + staffField + noteField;
  }

  if (f.kind === 'dist') {
    html += `<div class="field"><label>經銷名稱 <span class="req">*</span></label>
        <select id="fDist">${opts(SALE.lists.dist.map(x => x.name), f.distName)}</select></div>
      <div class="field"><label>經銷聯絡電話</label>${telIn('fDistTel', f.distTel)}</div>`
      + itemsBlock()
      + `<div class="field"><label>寄送方式</label>
          <div class="chips big-chips" id="dwayChips">
            ${distWays().map(w => `<button class="chip${w === f.dSendWay ? ' on' : ''}" data-dway="${w}">${w}</button>`).join('')}
          </div></div>
        ${byCode(f.dSendWay) || byMeet(f.dSendWay) ? '' : `<div class="field">
          <label class="check-inline${f.useDefault ? ' on' : ''}"><input type="checkbox" id="fUseDef" ${f.useDefault ? 'checked' : ''}>使用預設收件資料</label>
        </div>`}
        ${byMeet(f.dSendWay) ? meetupFields(f.distName)
          : byCode(f.dSendWay)
          ? codeField()
          : f.dSendWay === SALES.HOME_DELIVERY
            ? `<div class="field"><label>宅配地址 <span class="req">*</span></label>
                <input type="text" id="fRAddr" value="${sEsc(f.rAddr)}" placeholder="例如：桃園市中壢區○○路 123 號 5 樓"></div>`
            : `<div class="field"><label>收貨門市</label><input type="text" id="fRShop" value="${sEsc(f.rShop)}"></div>`}
        ${byMeet(f.dSendWay) ? ''      /* 面交已經有聯繫人和電話了，不要再問一次 */
          : `<div class="field"><label>收貨人</label><input type="text" id="fRName" value="${sEsc(f.rName)}"></div>
             <div class="field"><label>收貨人電話</label>${telIn('fRTel', f.rTel)}</div>`}`
      + feeField + payFields + staffField + noteField;
  }

  b.innerHTML = html;
  wireSaleBody();
}

/** 來店單的收款方式：出納要用這個對帳，所以放在金額合計正下方 */
function payWayField() {
  const f = SALE.form;
  return `<div class="field"><label>${f.ret ? '退款方式' : '收款方式'} <span class="req">*</span></label>
    <div class="chips big-chips" id="payWayChips">
      ${SALES.PAYWAY.map(p => `<button class="chip${p === f.payWay ? ' on' : ''}" data-payway="${p}">${p}</button>`).join('')}
    </div></div>`;
}

/** 小賣單專用：銷貨金額 − 銷售獎金 = 應收貨款（實際要跟小賣收的錢） */
function bonusBlock() {
  const f = SALE.form;
  if (f.kind !== 'mini') return '';
  return `<div class="field"><label>銷售獎金</label>
    ${numIn('fBonus', f.bonus, '0')}
    <div class="bonus-box" id="bonusBox">
      <span class="bl">銷貨金額 <b id="bnGross">NT$0</b>　−　獎金 <b id="bnFee">NT$0</b></span>
      <span class="br">應收貨款 <b id="bnNet">NT$0</b></span>
    </div>
    <div class="hint-row">開單時可以先留空，之後在「小賣應收待結」再補；那邊填獎金或應收貨款其中一個，另一個會自動算。</div></div>`;
}
/** 小賣：表單上的銷貨金額（品項合計＋運費）、獎金、應收貨款 */
function bonusNums() {
  const f = SALE.form;
  const gross = itemsTotal(saleItemList()) + (Number(f.fee) || 0);
  const bonus = Math.min(Math.max(0, Math.round(Number(f.bonus) || 0)), Math.max(0, gross));
  return { gross, bonus, net: gross - bonus };
}
function updateBonus() {
  if (!SALE.form || SALE.form.kind !== 'mini') return;
  const n = bonusNums();
  const g = $('bnGross'), b = $('bnFee'), t = $('bnNet'), box = $('bonusBox');
  if (g) g.textContent = money(n.gross);
  if (b) b.textContent = money(n.bonus);
  if (t) t.textContent = money(n.net);
  if (box) box.classList.toggle('has', n.bonus > 0);
}

function itemsBlock() {
  const f = SALE.form;
  // 退貨折讓沒有「折扣」這回事——要退多少就把單價填多少，
  // 留著這個欄位只會讓人以為有作用（送出時根本不會讀它）
  const disc = (HAS_DISCOUNT(f.kind) && !f.ret) ? `
    <div class="disc-row">
      <span class="dl">折扣<i>直接減多少錢，沒折扣就留空</i></span>
      ${numIn('fDisc', f.discount, '0')}
    </div>
    <div class="disc-row up">
      <span class="dl">補差價<i>換貨、點數換購時客人要補的錢，會<b>加</b>上去</i></span>
      ${numIn('fTop', f.topup, '0')}
    </div>
    <div class="total-bar net" id="netBar"><span>銷貨金額</span><span id="saleNet">NT$0</span></div>` : '';
  return `<div class="field"><label>${f.ret ? '要退的品項' : '訂單內容'} <span class="req">*</span></label>
    <div id="specGroups"></div>
    <button class="btn add-item" id="addSpecGroup">＋ 增加另一個產品</button>
    ${f.ret ? `<div class="hint-row">單價填<b>要退給客人的金額</b>，不是原價。只退一部分錢就填那個數字。</div>` : ''}
    <div class="total-bar${f.ret ? ' ret' : ''}"><span>${f.ret ? '退款合計' : '金額合計'}</span><span id="saleTotal">NT$0</span></div>
    ${disc}</div>`;
}

function wireSaleBody() {
  const f = SALE.form;
  const on = (id, ev, fn) => { const el = $(id); if (el) el[ev] = fn; };
  on('fDate2', 'oninput', e => { f.date = e.target.value; f.dateTouched = true; });
  on('fStaff', 'onchange', e => f.staff = e.target.value);
  on('fNote2', 'oninput', e => f.note = e.target.value);
  wireNoteTags('noteTags', () => f.noteTags, t => {
    const was = isBackfill();
    f.noteTags = t;
    if (was !== isBackfill()) renderSaleBody();   // 提示文字、庫存處理的鎖都要跟著換
  });
  on('fCName', 'oninput', e => f.cName = e.target.value);
  on('fPayDate', 'oninput', e => f.payDate = e.target.value);
  on('fStoreName', 'oninput', e => f.storeName = e.target.value);
  on('fShipCode', 'oninput', e => f.shipCode = e.target.value);
  // 面交：地址和時間會影響日曆按鈕，所以改完要重畫；姓名電話只要記起來
  on('fMeetAddr', 'oninput', e => { f.meetAddr = e.target.value; refreshMeetCal(); });
  on('fMeetAt', 'oninput', e => { f.meetAt = e.target.value; refreshMeetCal(); });
  on('fMeetName', 'oninput', e => { f.meetName = e.target.value; refreshMeetCal(); });
  on('fMeetTel', 'oninput', e => { f.meetTel = e.target.value; refreshMeetCal(); });
  on('fRShop', 'oninput', e => f.rShop = e.target.value);
  on('fRAddr', 'oninput', e => f.rAddr = e.target.value);
  on('fRName', 'oninput', e => f.rName = e.target.value);
  document.querySelectorAll('.fTel').forEach(el => el.oninput = e => f.tel = e.target.value);
  document.querySelectorAll('.fDistTel').forEach(el => el.oninput = e => f.distTel = e.target.value);
  document.querySelectorAll('.fRTel').forEach(el => el.oninput = e => f.rTel = e.target.value);
  document.querySelectorAll('.fFee').forEach(el => el.oninput = e => { f.fee = e.target.value; updateBonus(); });
  document.querySelectorAll('.fBonus').forEach(el => el.oninput = e => { f.bonus = e.target.value; updateBonus(); });
  document.querySelectorAll('.fDisc').forEach(el => el.oninput = e => { f.discount = e.target.value; saleTotal(); });
  document.querySelectorAll('.fTop').forEach(el => el.oninput = e => { f.topup = e.target.value; saleTotal(); });

  document.querySelectorAll('#storeChips2 .chip').forEach(c => c.onclick = () => {
    f.store = c.dataset.store;
    // 兩間店的日結進度可能不一樣，所以換店要重算預設日期；同事自己改過日期就不動。
    // 換店也要把「選過營業日」清掉——另一間店不見得結過帳。
    if (f.kind === 'shop' && !f.editRow && !f.dateTouched) { f.date = openDay(f.store); f.dayPicked = false; }
    renderSaleBody();
  });
  document.querySelectorAll('#dayChips .chip').forEach(c => c.onclick = () => {
    f.date = c.dataset.dayc; f.dayPicked = true;
    renderSaleBody();
  });
  document.querySelectorAll('#payChips .chip').forEach(c => c.onclick = () => { f.payStatus = c.dataset.pay; renderSaleBody(); });
  document.querySelectorAll('#mcChips .chip').forEach(c => c.onclick = () => { f.miniCollect = c.dataset.mc; renderSaleBody(); });
  document.querySelectorAll('#payWayChips .chip').forEach(c => c.onclick = () => { f.payWay = c.dataset.payway; renderSaleBody(); });
  document.querySelectorAll('#pickChips .chip').forEach(c => c.onclick = () => { f.pickup = c.dataset.pick; renderSaleBody(); });
  document.querySelectorAll('#wayChips .chip').forEach(c => c.onclick = () => { f.sendWay = c.dataset.way; renderSaleBody(); });
  document.querySelectorAll('input[name="nsMode"]').forEach(el => el.onchange = e => {
    if (!e.target.checked) return;
    const v = String(el.value);
    if (v.startsWith('src:')) { f.noStock = ''; f.onSrc = v.slice(4); }
    else f.noStock = v;
    renderSaleBody();
  });
  document.querySelectorAll('#collectChips .chip').forEach(c => c.onclick = () => {
    f.collect = c.dataset.collect;
    if (f.collect === SALES.COLLECT_PAID && !f.payDate) f.payDate = f.date || todayStr();
    renderSaleBody();
  });
  document.querySelectorAll('#dwayChips .chip').forEach(c => c.onclick = () => { f.dSendWay = c.dataset.dway; renderSaleBody(); });

  on('fRestock', 'onchange', e => { f.restock = e.target.checked; renderSaleBody(); });
  on('fRetStock', 'onchange', e => { f.retStock = e.target.checked; renderSaleBody(); });
  document.querySelectorAll('#retSrcList [data-rsrc]').forEach(s => s.onchange = () => {
    f.rsrc[s.dataset.rsrc] = s.value;
    renderSaleBody();                 // 提示文字跟著更新，選到的值由 rsrc 記住
  });
  on('fSelf', 'onchange', e => {
    f.selfPick = e.target.checked;
    // 勾了小賣自取就沒有「寄送」這個選項了，原本選寄送的自動切回店取
    if (f.selfPick && !pickupOptions().includes(f.pickup)) f.pickup = pickupOptions()[0];
    renderSaleBody();
  });
  on('fMini', 'onchange', e => { f.miniName = e.target.value; });
  on('fDist', 'onchange', e => { f.distName = e.target.value; applyDistDefaults(); renderSaleBody(); });
  on('fUseDef', 'onchange', e => { f.useDefault = e.target.checked; applyDistDefaults(); renderSaleBody(); });

  on('addSpecGroup', 'onclick', () => { f.groups.push(newSpecGroup()); renderSpecGroups(); });
  if ($('specGroups')) renderSpecGroups();
}

/* ---- 經銷：同系列一次列出，每個規格都有「數量 + 單價」 ---- */
function renderSpecGroups() {
  const host = $('specGroups'), P = S.products, f = SALE.form;
  const src = saleSrc(), srcName = srcLabel(src);
  // v4.3：來店單也用同一套品項性質（保固換貨／點數換贈／公關贈品）
  const gifts = f.kind === 'online' || f.kind === 'shop';
  host.innerHTML = f.groups.map((g, i) => {
    const cat = g.cat || S.lastCat || (P.cats[0] || ALL_CAT);
    const names = (!P.hasCats || cat === ALL_CAT) ? P.names : (P.byCat.get(cat) || []);
    const variants = g.name ? (P.byName.get(g.name) || []) : [];
    const tabs = P.hasCats ? `<div class="cat-tabs">
        ${P.cats.map(c => `<button class="cat-tab${c === cat ? ' on' : ''}" data-cat="${sEsc(c)}">${sEsc(c)}</button>`).join('')}
        <button class="cat-tab${cat === ALL_CAT ? ' on' : ''}" data-cat="${ALL_CAT}">全部</button></div>` : '';
    const specs = variants.length ? `<div class="spec-list">
        <div class="spec-head"><span>規格</span><span class="sq">${sEsc(srcName)}</span><span class="qt">數量</span><span class="qt pr">單價</span></div>
        ${variants.map(v => {
          const q = g.qty[v.sheetRow] || '', gv = g.gift[v.sheetRow] || '';
          const pr = gv ? 0 : (g.price[v.sheetRow] ?? '');
          const have = v.nums[src] || 0;
          return `<div class="spec-row${q ? ' has' : ''}${q && q > have ? ' short' : ''}" data-row="${v.sheetRow}">
            <span class="nm">${sEsc(v.spec || '（無規格）')}</span>
            <span class="sq${have <= 0 ? ' zero' : ''}">${have}</span>
            ${qtyIn('gq', q, '0', 0, `data-row="${v.sheetRow}"`)}
            ${numIn('gp', pr, String(v.price || 0), `data-row="${v.sheetRow}"${gv ? ' disabled' : ''}`)}
          </div>
          ${gifts && q ? `<div class="gift-row${gv ? ' on' : ''}" data-row="${v.sheetRow}">
            <span class="gl">性質</span>
            <select class="gGift" data-row="${v.sheetRow}">
              <option value="">正常銷售</option>
              ${SALES.GIFT.map(x => `<option value="${sEsc(x)}"${x === gv ? ' selected' : ''}>${sEsc(x)}</option>`).join('')}
            </select>
            ${gv ? `<i class="gt">不算營收、不算成本，庫存照扣</i>` : ''}
          </div>` : ''}`;
        }).join('')}</div>`
      : (g.name ? '' : `<div class="spec-empty">選好產品名稱後，這裡會列出所有規格，填數量和單價</div>`);
    return `<div class="group-box" data-i="${i}">
      <div class="group-top"><span class="group-n">產品 ${i + 1}</span>
        ${f.groups.length > 1 ? `<button class="del">✕</button>` : ''}</div>
      ${tabs}
      <div class="f"><label>產品名稱</label>
        <select class="gName"><option value="">— 請選擇（${names.length} 項）—</option>
          ${names.map(n => `<option value="${sEsc(n)}"${n === g.name ? ' selected' : ''}>${sEsc(n)}</option>`).join('')}
        </select></div>
      ${specs}</div>`;
  }).join('');

  host.querySelectorAll('.group-box').forEach(box => {
    const i = +box.dataset.i, g = f.groups[i];
    box.querySelectorAll('.cat-tab').forEach(t => t.onclick = () => {
      g.cat = t.dataset.cat; S.lastCat = g.cat;
      const ns = g.cat === ALL_CAT ? S.products.names : (S.products.byCat.get(g.cat) || []);
      if (g.name && !ns.includes(g.name)) { g.name = ''; g.qty = {}; g.price = {}; g.gift = {}; }
      renderSpecGroups();
    });
    box.querySelector('.gName').onchange = e => {
      g.name = e.target.value; g.qty = {}; g.price = {}; g.gift = {};
      const p = (S.products.byName.get(g.name) || [])[0];
      if (p) g.cat = p.cat;
      renderSpecGroups(); saleTotal();
    };
    box.querySelectorAll('.gq').forEach(inp => inp.oninput = ev => {
      const n = Math.max(0, +ev.target.value || 0), r = ev.target.dataset.row;
      const was = !!g.qty[r];
      if (n) { g.qty[r] = n; if (g.price[r] === undefined) { const p = S.products.byRow.get(+r); g.price[r] = p ? p.price : 0; } }
      else { delete g.qty[r]; delete g.gift[r]; }
      // 網路單：這一列從 0 變成有數量（或反過來）時，底下的「性質」選單要跟著出現／收起
      if (gifts && was !== !!n) { renderSpecGroups(); saleTotal(); return; }
      const rowEl = ev.target.closest('.spec-row');
      rowEl.classList.toggle('has', !!n);
      const have = Number(rowEl.querySelector('.sq').textContent) || 0;
      rowEl.classList.toggle('short', !!n && n > have);
      const pe = rowEl.querySelector('.gp');
      if (pe && n && !pe.value) pe.value = g.price[r];
      saleTotal();
    });
    box.querySelectorAll('.gp').forEach(inp => inp.oninput = ev => {
      g.price[ev.target.dataset.row] = Math.max(0, +ev.target.value || 0); saleTotal();
    });
    box.querySelectorAll('.gGift').forEach(sel => sel.onchange = ev => {
      const r = ev.target.dataset.row, v = ev.target.value;
      // 標成贈品就把單價歸零；取消贈品再把售價帶回來，同事不用自己重打
      if (v) { g.gift[r] = v; g.price[r] = 0; }
      else { delete g.gift[r]; const p = S.products.byRow.get(+r); g.price[r] = p ? p.price : 0; }
      renderSpecGroups(); saleTotal();
    });
    const d = box.querySelector('.del');
    if (d) d.onclick = () => { f.groups.splice(i, 1); renderSpecGroups(); saleTotal(); };
  });
  saleTotal();
}

/** 把規格表上填了數量的格子，攤平成一張單的品項清單（四種銷售單共用） */
function saleItemList() {
  const src = saleSrc(), out = [];
  SALE.form.groups.forEach(g => Object.keys(g.qty).forEach(r => {
    const n = Number(g.qty[r]) || 0;
    if (n <= 0) return;
    const p = S.products.byRow.get(+r);
    const gv = (g.gift || {})[r] || '';
    out.push({
      row: +r, name: p ? p.name : (g.name || ''), spec: p ? p.spec : '',
      qty: n, price: gv ? 0 : (Number(g.price[r]) || 0), gift: gv
    });
  }));
  const list = fillItems(out, src);
  // 退貨折讓：每個品項各自退回哪裡，不是整張單一個來源
  if (SALE.form.ret) list.forEach(i => { i.src = retSrcOf(i.row); });
  return list;
}
function saleTotal() {
  const gross = itemsTotal(saleItemList()), d = discountOf(gross), t = topUpOf();
  const el = $('saleTotal');
  if (el) el.textContent = money(gross);
  const ne = $('saleNet'), bar = $('netBar');
  if (ne) ne.textContent = money(gross - d + t);
  if (bar) bar.classList.toggle('has', d > 0 || t > 0);
  updateBonus();
}

/* ----------------------------- 送出退貨折讓 ---------------------------- */
/**
 * 退貨折讓：寫進來店銷售分頁，但金額、成本都記**負的**，
 * 這樣業績分析、今日銷售、日結全部會自動跟著減，不用每個報表各改一次。
 *   貨有退回來 → 庫存往回加（unsell），成本也退（負的），毛利才對
 *   純折讓     → 只退錢，庫存和成本都不動（成本記 0）
 */
async function submitReturn(items) {
  const f = SALE.form, btn = $('submitSale');
  const gone = items.filter(i => i.missing);
  if (gone.length) return alert('下面這些品項在庫存表裡找不到，為了避免加錯庫存，這張單先不送出：\n\n'
    + gone.map(i => `・${i.name} ${i.spec}`).join('\n'));
  const free = items.filter(i => !isGift(i) && !(Number(i.price) > 0));
  if (free.length && !confirm('下面這些品項的退款金額是 0：\n\n'
    + free.map(i => `・${i.name} ${i.spec}`).join('\n')
    + '\n\n確定要這樣送出嗎？（只退貨不退錢的話就按確定）')) return;

  const withStock = !!f.retStock;
  const gross = itemsTotal(items);                 // 正數，下面才轉負
  const cost = withStock ? costOf(items) : 0;      // 純折讓沒有貨回來，不退成本
  const plan = withStock
    ? items.map(i => ({ row: i.row, name: i.name, spec: i.spec, qty: i.qty, src: i.src }))
    : [];

  const ok = await confirmModal({
    title: `確認這張${SALES.RET_TYPE}單？`,
    lines: `<p><b>${sEsc(f.store)}</b>　${sEsc(f.date)}　業務 <b>${sEsc(f.staff)}</b>
        ${f.cName.trim() ? `　客戶 <b>${sEsc(f.cName.trim())}</b>` : ''}</p>
      <pre class="pre">${esc(items.map(i =>
        `・${i.name} ${i.spec} ×${i.qty}　${isGift(i) ? i.gift + '（不計價）' : '− ' + money(i.price * i.qty)}`
        + (withStock ? `　→ ${srcLabel(i.src)}` : '')).join('\n'))}</pre>
      <p style="font-size:17px"><b>退款金額 − ${money(gross)}</b>　·　${sEsc(f.payWay)}</p>
      ${withStock
        ? `<p style="font-size:14px;color:var(--ink-2)">貨會<b>加回庫存</b>（總數增加）：</p>
           <pre class="pre">${esc(planText(plan, 'unsell'))}</pre>
           <p style="font-size:13.5px;color:var(--ink-3)">成本 ${money(cost)} 也會一起退掉，毛利才算得對。</p>`
        : `<div class="alert-box">🚫 <b>純折讓</b>——只退錢，<b>庫存和成本都不會動</b>。
             <span style="display:block;font-weight:400;font-size:13px">貨沒有收回來，所以沒有成本可以退。</span></div>`}
      <div class="alert-box">這筆會寫進<b>來店銷售</b>分頁，金額記 <b>− ${money(gross)}</b>，
        單據性質標「${sEsc(SALES.RET_TYPE)}」。<br>
        <span style="font-weight:400;font-size:13px"><b>${sEsc(f.staff)}</b> 的當月業績和毛利會被扣掉，
        當天的營業額也會跟著減。</span></div>`,
    okText: '確定，送出退貨',
    danger: true
  });
  if (!ok) return;

  S.busy = true; btn.disabled = true; btn.textContent = '送出中…';
  try {
    const id = 'R' + Date.now().toString(36).toUpperCase();
    const v = new Array(SH_HEAD.shop.length).fill('');
    const set = (key, val) => { if (SH_COL.shop[key] !== undefined) v[SH_COL.shop[key]] = val; };
    set('id', id); set('訂單日期', f.date); set('建立時間', nowStr()); set('建立者', userName());
    set('門市', f.store); set('負責業務', f.staff);
    set('單據性質', SALES.RET_TYPE); set('客戶名稱', f.cName.trim());
    set('品項明細', itemsText(items));
    set('金額', -gross); set('成本', -cost);
    set('收款方式', f.payWay); set('狀態', '有效');
    set('備註', joinNote(f.noteTags, f.note));
    set('品項JSON', JSON.stringify(items.map(i =>
      ({ row: i.row, name: i.name, spec: i.spec, qty: i.qty, price: i.price, gift: i.gift || '' }))));
    // 庫存異動JSON 記的是「加回去了多少」，作廢這張單的時候要照這個再扣回來
    set('庫存異動JSON', JSON.stringify(plan));
    set('庫存狀態', withStock
      ? `已加回庫存（${[...new Set(plan.map(p => srcLabel(p.src)))].join('、')}）`
      : '不扣（純折讓）');

    await appendRow(SALE.titles.shop, v);
    if (plan.length) await applyPlan(plan, 'unsell');
    $('modalHost').innerHTML = ''; SALE.form = null;
    await loadSales(); await loadProducts();
    SALE.view = 'home'; renderSales();
    toast(withStock ? '已送出退貨，庫存已加回' : '已送出折讓（庫存未動）', 'ok');
  } catch (err) {
    alert('送出失敗：\n\n' + err.message);
  } finally {
    S.busy = false;
    if ($('submitSale')) { btn.disabled = false; btn.textContent = '送出退貨折讓單'; }
  }
}

/* ----------------------------- 送出銷售單 ------------------------------ */
async function submitSale() {
  const f = SALE.form, k = f.kind, btn = $('submitSale');
  if (f.editRow) return submitShopEdit();
  const items = saleItemList();
  if (!f.date) return alert('請選擇訂單日期');
  if (!items.length) return alert(f.ret ? '請選擇要退的品項' : '請選擇訂單內容');
  if (!f.staff) return alert('請選擇負責業務');
  if (f.ret) return submitReturn(items);

  /* 送出前重抓一次日結。表單開著的這段時間別人可能按了「本日營業結束」，
     不重抓就會用打開表單當下的舊資料，把單悄悄寫進已經結帳的那一天。
     日結那張分頁很小，多抓一次很便宜。 */
  if (k === 'shop' && !f.editRow) {
    const wasClosed = closedToday(f.store);
    try { await loadCloses(); } catch (e) { console.warn('重抓日結失敗', e); }
    const nowClosed = closedToday(f.store);
    // 填單的時候還沒結、送出的時候結了 → 停下來問，不要自己決定
    if (!wasClosed && nowClosed && !f.dayPicked) {
      const next = openDay(f.store);
      const res = await confirmModal({
        title: '這間店剛剛結帳了',
        lines: `<div class="alert-box">你在填這張單的時候，有人把 <b>${sEsc(f.store)}</b> 的
            <b>${sEsc(f.date)}</b> 按了「<b>本日營業結束</b>」。</div>
          <p style="font-size:15px">這張單要算哪一個營業日？</p>
          <p style="font-size:13.5px;color:var(--ink-3)">算進已經結帳的那天，那天的日結數字就會對不上
            （日結是按下去當下的快照）。要的話可以之後用「取消日結」重結一次。</p>`,
        choices: { name: 'day', require: true, options: [
          { v: next, label: next + '（新的營業日，建議）' },
          { v: f.date, label: f.date + '（併進已結帳的那天）' }] },
        okText: '確定，就這樣送出'
      });
      if (!res) return;
      f.date = res.day;
    }
  }
  if (k === 'online' && !f.cName.trim()) return alert('請填寫客戶名稱');
  if (k === 'online' && !f.tel.trim()) return alert('請填寫電話');
  if (k === 'mini' && !f.selfPick && !f.cName.trim()) return alert('請填寫客戶名稱，或勾選「小賣自取」');
  if (k === 'dist' && f.dSendWay === SALES.HOME_DELIVERY && !f.rAddr.trim()) return alert('選擇宅配時請填寫宅配地址');
  if (k === 'online' && f.sendWay === SALES.HOME_DELIVERY && !f.rAddr.trim()) return alert('選擇宅配時請填寫宅配地址');
  // 哪一種單別現在是「收件者提供寄件代號」／「店外面交」——三種單都要檢查
  const wayNow = k === 'dist' ? f.dSendWay : f.sendWay;
  const wayOn = k === 'dist' || k === 'online' || (k === 'mini' && f.pickup === '寄送');
  if (wayOn && byCode(wayNow) && !String(f.shipCode || '').trim())
    return alert('選了「收件者提供寄件代號」，請填寫客人給的寄件代號');
  if (wayOn && byMeet(wayNow) && !String(f.meetAddr || '').trim())
    return alert('選了「店外面交」，請填寫面交地址');
  const gone = items.filter(i => i.missing);
  if (gone.length) return alert('下面這些品項在庫存表裡找不到，為了避免扣錯庫存，這張單先不送出：\n\n'
    + gone.map(i => `・${i.name} ${i.spec}`).join('\n')
    + '\n\n可能是產品在庫存表被改名或刪掉了。請先確認庫存表，或把這個品項刪掉重新選一次。');

  const src = saleSrc();
  const noStock = skipStock(), tags = noStockTags();
  const short = noStock ? [] : items.filter(i => {
    const p = S.products.byRow.get(i.row);
    return p && i.qty > (p.nums[src] || 0);
  });
  const gross = itemsTotal(items), disc = discountOf(gross), top = topUpOf();
  const total = gross - disc + top;
  const cost = costOf(items);

  const ok = await confirmModal({
    title: `確認這張${SALES.LABEL[k]}銷售單`,
    lines: `${isBackfill()
        ? `<div class="alert-box">📝 <b>銷售紀錄補登</b>——這張單<b>完全不扣庫存</b><br>
             <span style="font-weight:400;font-size:13px">貨早就出去了，這只是把漏打的單補起來。
             業績、金額、成本照記，庫存數字一個都不會動。</span></div>
           <p style="font-size:15px">補登日期：<b>${sEsc(f.date)}</b>${k === 'shop' ? `　門市：<b>${sEsc(f.store)}</b>` : ''}</p>
           <p style="font-size:14px;color:var(--ink-2)">這張單的內容：</p>`
        : noStock
          ? `<div class="alert-box">🚫 這張單<b>不扣庫存</b>（${sEsc(tags.join('、'))}）<br>
               <span style="font-weight:400;font-size:13px">貨不是從我們倉庫出的，所以只記錄銷售、營收和成本，庫存數字完全不動。</span></div>
             <p style="font-size:14px;color:var(--ink-2)">這張單的內容：</p>`
          : `<p style="font-size:14px;color:var(--ink-2)">送出後會直接從 <b>${sEsc(srcLabel(src))}</b> 扣掉庫存（總數減少）：</p>`}
      <pre class="pre">${esc(items.map(i => `・${i.name} ${i.spec} ×${i.qty}　${isGift(i) ? i.gift + '（不計價）' : money(i.price * i.qty)}`).join('\n'))}</pre>
      ${disc || top
        ? `<p style="font-size:15px">合計 ${money(gross)}
             ${disc ? `　折扣 <b style="color:var(--danger,#dc2626)">− ${money(disc)}</b>` : ''}
             ${top ? `　補差價 <b style="color:#0f766e">＋ ${money(top)}</b>` : ''}<br>
             <b style="font-size:17px">銷貨金額 ${money(total)}</b>${f.fee ? `　運費 ${money(f.fee)}` : ''}</p>`
        : `<p style="font-size:15px"><b>合計 ${money(total)}</b>${f.fee ? `　運費 ${money(f.fee)}` : ''}</p>`}
      ${k === 'shop' ? `<p style="font-size:14px;color:var(--ink-2)">收款方式：<b>${sEsc(f.payWay)}</b></p>` : ''}
      ${k === 'dist' ? `<p style="font-size:14px;color:var(--ink-2)">寄送方式：<b>${sEsc(f.dSendWay)}</b><br>
        ${byCode(f.dSendWay)
          ? `寄件代號：<b>${sEsc(String(f.shipCode || '').trim()) || '（未填）'}</b>`
          : f.dSendWay === SALES.HOME_DELIVERY
            ? `宅配地址：<b>${sEsc(f.rAddr.trim()) || '（未填）'}</b>`
            : `收貨門市：<b>${sEsc(f.rShop.trim()) || '（未填）'}</b>`}
        　收貨人：<b>${sEsc(f.rName.trim()) || '（未填）'}</b></p>` : ''}
      ${k === 'online' ? `<p style="font-size:14px;color:var(--ink-2)">寄送方式：<b>${sEsc(f.sendWay)}</b>${
        f.sendWay === SALES.HOME_DELIVERY
          ? `<br>宅配地址：<b>${sEsc(f.rAddr.trim()) || '（未填）'}</b>`
          : (f.storeName.trim() ? `　店名：<b>${sEsc(f.storeName.trim())}</b>` : '　（店名未填）')}<br>
        結帳狀態：<b>${sEsc(f.collect)}</b> → 試算表記「<b>${f.collect === SALES.COLLECT_PAID ? '已結帳' : '未結帳'}</b>」</p>` : ''}
      ${canRestock() && f.restock ? `<div class="alert-box">🚚 送出後會<b>自動開一張備貨單</b>，
        提醒把貨從<b>總倉</b>送到 <b>${sEsc(pickStore(f.pickup))}</b> 給小賣。<br>
        <span style="font-weight:400;font-size:13px">庫存<b>這張單就直接扣總倉了</b>，
        <b>${sEsc(pickStore(f.pickup))}</b> 的數字完全不動。那張備貨單只是送貨提醒，<b>不會再動庫存</b>。</span></div>` : ''}
      ${short.length ? `<div class="warn-box">⚠ 以下品項在${sEsc(srcLabel(src))}庫存不足，送出後會變負數：<br>
        ${short.map(i => `・${sEsc(i.name)} ${sEsc(i.spec)}`).join('<br>')}</div>` : ''}`,
    okText: '確定送出'
  });
  if (!ok) return;

  S.busy = true; btn.disabled = true; btn.textContent = '送出中…';
  try {
    const id = 'X' + Date.now().toString(36).toUpperCase();
    const v = new Array(SH_HEAD[k].length).fill('');
    const set = (key, val) => { if (SH_COL[k][key] !== undefined) v[SH_COL[k][key]] = val; };
    const na = SALES.NA;
    const isSelf = k === 'mini' && f.selfPick;

    set('id', id); set('訂單日期', f.date); set('建立時間', nowStr()); set('建立者', userName());
    set('負責業務', f.staff); set('備註', joinNote(f.noteTags, f.note)); set('成本', cost); set('狀態', '有效');
    set('品項JSON', JSON.stringify(items.map(i => ({ row: i.row, name: i.name, spec: i.spec, qty: i.qty, price: i.price, gift: i.gift || '' }))));
    // 不扣庫存的單：庫存異動JSON 留空陣列，之後作廢／退貨才不會把貨「還」回去
    set('庫存異動JSON', noStock ? '[]'
      : JSON.stringify(items.map(i => ({ row: i.row, name: i.name, spec: i.spec, qty: i.qty, src }))));
    // 四種單別都要留下「這張單怎麼扣的」。來店單只有一個門市，不用再標來源；
    // 其他三種的來源會變（總倉／門市），標出來出納和盤點才查得到
    set('庫存狀態', noStock ? `不扣（${tags.join('、')}）`
      : k === 'shop' ? '已扣庫存' : `已扣庫存（${srcLabel(src)}）`);

    if (HAS_DISCOUNT(k)) { set('折扣', disc || ''); set('未折金額', gross); set('補差價', top || ''); }

    if (k === 'shop') {
      set('門市', f.store); set('品項明細', itemsText(items)); set('金額', total);
      set('收款方式', f.payWay);
    } else {
      set('訂單內容', itemsText(items)); set('價格', total); set('運費', Number(f.fee) || 0);
      set('結帳狀態', f.payStatus); set('結帳日', f.payDate);
      set('寄件狀態', isSelf ? na : SALES.SHIP[0]);
      set('取貨狀態', isSelf ? na : SALES.PICK[0]);
      set('寄件代碼', isSelf ? na : '');
      set('封存', '');
    }
    if (k === 'online') {
      set('客戶名稱', f.cName.trim()); set('電話', f.tel.trim());
      // 宅配沒有店名，超商沒有宅配地址——用不到的那一欄存 N/A，免得看起來像漏填
      const onHome = f.sendWay === SALES.HOME_DELIVERY;
      set('寄送方式', f.sendWay);
      const onMeet = byMeet(f.sendWay), onCode = byCode(f.sendWay);
      set('店名', onHome || onMeet || onCode ? na : f.storeName.trim());
      set('宅配地址', onHome ? f.rAddr.trim() : na);
      if (onCode) set('寄件代碼', f.shipCode.trim());
      setMeet(set, onMeet, na);
      // 前台只選收款方式，結帳狀態由系統推：已收貨款 → 已結帳
      const paidNow = f.collect === SALES.COLLECT_PAID;
      set('收款方式', f.collect);
      set('結帳狀態', paidNow ? '已結帳' : '未結帳');
      set('結帳日', paidNow ? (f.payDate || f.date) : '');
      set('結帳確認者', paidNow ? userName() + ' ' + nowStr() : '');
    }
    if (k === 'mini') {
      set('銷售小賣', f.miniName); set('客戶名稱', f.cName.trim());
      set('小賣自取', f.selfPick ? '是' : '否'); set('電話', isSelf ? na : f.tel.trim());
      set('取貨方式', f.pickup);
      const posting = f.pickup === '寄送';
      const code = posting && byCode(f.sendWay);      // 客人自己給寄件代號
      set('寄送方式', isSelf ? na : (posting ? f.sendWay : na));
      const meet = posting && byMeet(f.sendWay);
      set('店名', isSelf || meet ? na : (posting && !code ? f.storeName.trim() : na));
      if (code) set('寄件代碼', f.shipCode.trim());
      setMeet(set, meet, na);
      // 收款方式決定結帳狀態：已收貨款＝錢到手了，其他兩種都還沒
      const mPaid = f.miniCollect === SALES.MINI_PAID;
      set('收款方式', f.miniCollect);
      set('結帳狀態', mPaid ? '已結帳' : '未結帳');
      set('結帳日', mPaid ? (f.payDate || f.date) : '');
      set('結帳確認者', mPaid ? userName() + ' ' + nowStr() : '');
      const bn = bonusNums();
      set('獎金', bn.bonus || ''); set('應收貨款', bn.net);
    }
    if (k === 'dist') {
      set('經銷名稱', f.distName); set('經銷聯絡電話', f.distTel.trim());
      const home = f.dSendWay === SALES.HOME_DELIVERY, code = byCode(f.dSendWay);
      const meet = byMeet(f.dSendWay);
      set('寄送方式', f.dSendWay);
      set('收貨門市', home || code || meet ? SALES.NA : f.rShop.trim());
      set('宅配地址', home && !code ? f.rAddr.trim() : SALES.NA);
      if (code) set('寄件代碼', f.shipCode.trim());
      // 面交的聯繫人和電話記在面交那四欄，收貨人那兩欄就不重複存
      set('收貨人', meet ? SALES.NA : f.rName.trim());
      set('收貨人電話', meet ? SALES.NA : f.rTel.trim());
      setMeet(set, meet, SALES.NA);
    }

    await appendRow(SALE.titles[k], v);
    if (!noStock) await applyPlan(items, 'sell');

    // 小賣店取勾了「請協助從總倉備貨」：再開一張真的會動庫存的備貨單
    let restock = null;
    const wantRestock = canRestock() && f.restock;
    const toStore = pickStore(f.pickup);
    if (wantRestock && window.createRestockOrder) {
      try {
        restock = await window.createRestockOrder({
          items, store: toStore, date: f.date, saleId: id, noteOnly: true,
          note: `配合小賣單「${f.miniName}${f.cName.trim() ? ' ' + f.cName.trim() : ''}」（${id}）`
            + `從總倉送貨到 ${toStore} 給小賣取件。`
            + `庫存那張銷售單已經直接從總倉扣掉了，${toStore} 的數字沒有動，`
            + `這張單只是送貨提醒，按「已送達」不會再動庫存。`
        });
      } catch (err) {
        alert('小賣單已經送出了，但自動開立備貨單失敗：\n\n' + err.message
          + '\n\n請到工作留言板手動開一張備貨單，把貨從總倉調到 ' + toStore + '。');
      }
    }

    $('modalHost').innerHTML = ''; SALE.form = null;
    await loadSales(); await loadProducts();
    SALE.view = 'home'; renderSales();
    toast(noStock ? `${SALES.LABEL[k]}銷售單已送出（${tags.join('、')}，未扣庫存）`
      : restock ? `${SALES.LABEL[k]}銷售單已送出（庫存扣總倉），並開了一張送貨到 ${toStore} 的提醒單`
        : `${SALES.LABEL[k]}銷售單已送出，庫存已扣`, 'ok');
  } catch (err) {
    alert('送出失敗：\n\n' + err.message);
  } finally {
    S.busy = false;
    if ($('submitSale')) { btn.disabled = false; btn.textContent = '送出銷售單'; }
  }
}

/* --------------- 預訂單取貨完成 → 自動開來店銷售單（不扣庫存） --------- */
/**
 * 預訂單的業務＝**當初開單的人**，不是按「確認取貨完成」的人。
 * 按確認的只是幫忙出貨，業績不該記到他頭上。
 *
 * 比對順序：**email 優先**。
 * 以前只拿「建立者」（Google 帳號的顯示名稱）去比業務名單，
 * 可是同仁的 Google 名稱是「Mini Hsu」、名單上寫的是「小美」，
 * 永遠對不上，就把 Mini Hsu 直接寫進負責業務欄了。
 * 現在留言板會順手記下開單者的 email，照 email 查名單就一定對得到。
 *
 * 回傳 '' 代表**查不到**——上層要跳下拉讓人自己選，不可以隨便塞一個名字。
 */
function staffOfOrder(r) {
  const mail = String(r['建立者Email'] || '').trim().toLowerCase();
  if (mail) {
    const byMail = SALE.lists.staff.find(x => String(x.contact || '').trim().toLowerCase() === mail);
    if (byMail) return byMail.name;
  }
  // 舊單沒有 email 欄：退一步用名字比對，但只接受**名單上有的**名字
  const who = String(r['建立者'] || '').trim();
  const byName = SALE.lists.staff.find(x => String(x.name || '').trim() === who);
  return byName ? byName.name : '';
}

window.createShopSaleFromOrder = async function (r, pickStaff) {
  if (!SALE.titles.shop) return;
  const items = parseJSON(r['品項JSON'], []);
  if (!items.length) return;
  const k = 'shop';
  const v = new Array(SH_HEAD[k].length).fill('');
  const set = (key, val) => { v[SH_COL[k][key]] = val; };
  const srcs = [...new Set(items.map(i => srcLabel(i.src || CONFIG.H.warehouse)))].join('、');
  // 折扣／未折金額／收款方式整組照搬；舊的預訂單沒有這幾欄 → 折扣 0、收款現金
  const net = Number(r['金額']) || 0;
  const disc = Math.max(0, Number(r['折扣']) || 0);
  const gross = Number(r['未折金額']) || (net + disc);
  const pw = SALES.PAYWAY.includes(r['收款方式']) ? r['收款方式'] : SALES.PAYWAY[0];
  // 業務由上層決定：對得到名單就用名單上的名字，對不到就是同事在確認視窗選的
  const staff = String(pickStaff || staffOfOrder(r) || '').trim();
  set('id', 'X' + Date.now().toString(36).toUpperCase());
  set('訂單日期', todayStr()); set('建立時間', nowStr()); set('建立者', userName());
  set('門市', r['門市']); set('負責業務', staff);
  set('品項明細', items.map(i => `${i.name} ${i.spec} ×${i.qty}`).join('\n'));
  set('金額', net); set('折扣', disc || ''); set('未折金額', gross); set('收款方式', pw);
  set('成本', costOf(items.map(i => ({ row: i.row, qty: i.qty }))));
  set('備註', `由預訂單「${r['客戶名稱'] || ''}」（${r.id}）自動產生。`
    + `業務 ${staff || '（未填）'}（${staffOfOrder(r) ? '開單者' : '出貨時指定'}），`
    + `出貨 ${userName()}。實際出貨來源：${srcs}。`);
  set('品項JSON', r['品項JSON']);
  set('庫存異動JSON', '[]');                    // 空的 → 不會再動庫存
  set('庫存狀態', '不扣（來自預訂單）');
  set('關聯單號', r.id); set('狀態', '有效');
  await appendRow(SALE.titles.shop, v);
  await loadSales();
};

/** 留言板要用：這張預訂單對得到業務名單嗎（對不到就要跳下拉讓人選） */
window.orderStaff = r => staffOfOrder(r);
/** 留言板要用：業務名單上的名字 */
window.staffList = () => staffNames().filter(n => String(n || '').trim());

/* ----------------------------- 來店銷售紀錄 ---------------------------- */
const shopVoided = r => String(r['狀態']) === SALES.VOID;
const shopArchived = r => String(r['封存']) === '是';
const shopLinked = r => !!String(r['關聯單號'] || '').trim();
/** 這一列是退貨折讓單嗎？（來店分頁的「單據性質」欄） */
const isRetRow = r => String(r['單據性質'] || '').trim() === SALES.RET_TYPE;
/** 已存檔的來店單是不是補登單（送出時記在庫存狀態裡） */
const rowBackfill = r => String(r['庫存狀態'] || '').includes(BACKFILL_TAG);

function renderShopLog() {
  SALE.view = 'shoplog';
  const rows = SALE.rows.shop.filter(r => !shopArchived(r))
    .sort((a, b) => String(b['訂單日期']).localeCompare(String(a['訂單日期']))
      || String(b['建立時間']).localeCompare(String(a['建立時間'])))
    .slice(0, 80);
  const hidden = SALE.rows.shop.filter(shopArchived).length;

  // 一天一段：日期一換就插一條分隔線，上面寫那天這間店做了多少
  let last = null, body = '';
  rows.forEach(r => {
    const day = String(r['訂單日期'] || '');
    if (day !== last) { body += dayDivider(day); last = day; }
    body += shopCard(r);
  });

  $('salesView').innerHTML = backBar('來店銷售紀錄') + todayPanel() + shopPerf() +
    (rows.length ? body : `<div class="empty">沒有待顯示的來店銷售紀錄</div>`) +
    (hidden ? `<div class="hint-row" style="margin-top:12px">另有 ${hidden} 筆已收起（試算表裡還在，「查詢」查得到）</div>` : '') +
    // 為了開得快，平常只抓近三個月的來店單。更早的要到「查詢」或「業績分析」才會補載
    (SALE.shopFull ? '' : `<div class="hint-row" style="margin-top:8px">
      這一頁只放近 <b>${SHOP_MONTHS}</b> 個月（${sEsc(SALE.shopFrom || '')} 以後）的來店單，開起來比較快。<br>
      更早的單在「<b>查詢</b>」和「<b>業績分析</b>」裡都查得到，進去的時候會自動把舊資料補載回來。</div>`);
  wireShopLog();
}

/** 近七天的來店業績（不含作廢） */
function shopPerf() {
  const DAYS = 7;
  const from = new Date(); from.setDate(from.getDate() - (DAYS - 1));
  const p = x => String(x).padStart(2, '0');
  const fromStr = `${from.getFullYear()}-${p(from.getMonth() + 1)}-${p(from.getDate())}`;
  const today = todayStr();
  const inRange = SALE.rows.shop.filter(r => {
    const d = String(r['訂單日期'] || '');
    return d >= fromStr && d <= today && !shopVoided(r);
  });
  const sum = inRange.reduce((s, r) => s + (Number(r['金額']) || 0), 0);
  const group = key => {
    const m = new Map();
    inRange.forEach(r => {
      const k = String(r[key] || '—').trim() || '—';
      m.set(k, (m.get(k) || 0) + (Number(r['金額']) || 0));
    });
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const line = (label, arr) => arr.length
    ? `<div class="perf-row"><span class="pk">${label}</span><span class="pv">${
        arr.map(([k, v]) => `<i><b>${sEsc(k)}</b> ${money(v)}</i>`).join('')}</span></div>` : '';

  return `<div class="perf">
    <div class="perf-top">
      <span class="lb">近 7 天業績<i>${sEsc(fromStr.slice(5))} – ${sEsc(today.slice(5))}</i></span>
      <span class="n">${inRange.length} 筆</span>
      <span class="amt">${money(sum)}</span>
    </div>
    ${line('門市', group('門市'))}
    ${(() => {
      const cash = inRange.reduce((t, r) => t + (payWayOf(r) === '現金' ? (Number(r['金額']) || 0) : 0), 0);
      return sum ? `<div class="perf-row"><span class="pk">收款</span><span class="pv">
        <i><b>現金</b> ${money(cash)}</i><i><b>匯款</b> ${money(sum - cash)}</i></span></div>` : '';
    })()}
    ${(() => {
      const dis = inRange.reduce((t, r) => t + rowDisc(r), 0);
      return dis ? `<div class="perf-row"><span class="pk">折扣</span><span class="pv">
        <i><b>共減</b> ${money(dis)}</i><i><b>未折</b> ${money(sum + dis)}</i></span></div>` : '';
    })()}
  </div>`;
}

/** 舊單沒填的一律當現金（以前只收現金） */
const payWayOf = r => SALES.PAYWAY.includes(r['收款方式']) ? r['收款方式'] : SALES.PAYWAY[0];

function shopCard(r) {
  const voided = shopVoided(r), linked = shopLinked(r), ret = isRetRow(r);
  const items = parseJSON(r['品項JSON'], []);
  return `<div class="rec-card${voided ? ' is-void' : ''}${ret ? ' is-ret' : ''}" data-id="${sEsc(r.id)}" data-row="${r._row}">
    <div class="rec-top">
      <span class="who2">${sEsc(r['門市'] || '—')}</span>
      ${ret ? `<span class="pill-ret">↩ ${sEsc(SALES.RET_TYPE)}</span>` : ''}
      <span class="pill-pay ${voided ? 'no' : 'yes'}">${voided ? '已作廢' : '有效'}</span>
      <span class="amt${ret ? ' neg' : ''}">${pfMoney(r['金額'])}<i class="pw ${payWayOf(r) === '匯款' ? 'bank' : 'cash'}">${sEsc(payWayOf(r))}</i></span>
    </div>
    <div class="rec-meta">${sEsc(r['訂單日期'])}　·　業務 <b>${sEsc(r['負責業務'] || '—')}</b>　·　${sEsc(r.id)}
      ${ret && String(r['客戶名稱'] || '').trim() ? `　·　客戶 ${sEsc(r['客戶名稱'])}` : ''}
      ${r['建立者'] ? `　·　開單 ${sEsc(r['建立者'])}` : ''}</div>
    <div class="rec-items">${itemLines(r, ret)}</div>
    ${ret ? `<div class="note">↩ <b>${sEsc(SALES.RET_TYPE)}</b>——金額記負的，已從業績、毛利、當日營業額扣掉。
      ${parseJSON(r['庫存異動JSON'], []).length
        ? '貨<b>已經加回庫存</b>。' : '<b>純折讓</b>，庫存和成本都沒動。'}
      要改的話請作廢重開，這種單不開放改品項。</div>` : ''}
    ${discLine(r, '金額')}
    ${r['備註'] ? `<div class="rec-meta">備註：${sEsc(r['備註'])}</div>` : ''}
    ${linked ? `<div class="note">🔗 由預訂單 ${sEsc(r['關聯單號'])} 自動產生，<b>不扣庫存</b>。品項要改請回留言板改那張預訂單。</div>` : ''}
    ${rowBackfill(r) ? `<div class="note">📝 <b>銷售紀錄補登</b>——這張單<b>沒有扣庫存</b>，只補業績和金額。</div>` : ''}
    ${voided ? `<div class="note">已作廢，庫存${parseJSON(r['庫存異動JSON'], []).length ? '已退回' : '本來就沒扣'}。</div>` : ''}
    ${r['最後修改時間'] ? `<div class="rec-meta">✎ 最後修改：${sEsc(r['最後修改者'])} ${sEsc(r['最後修改時間'])}</div>` : ''}
    ${String(r['修改紀錄'] || '').trim() ? `<details class="chg"><summary>修改紀錄</summary>
      ${String(r['修改紀錄']).split('\n').filter(Boolean).map(x => `<div>${sEsc(x)}</div>`).join('')}</details>` : ''}
    <div class="rec-foot"><span class="meta"></span>
      ${voided
        ? `<button class="btn btn-sm btn-ok" data-shoparchive="1">✓ 收起</button>`
        : ret
          ? `<button class="btn btn-sm btn-danger" data-shopvoid="1">🗑 作廢這張退貨單</button>`
          : `<button class="btn btn-sm" data-shopedit="1">✎ 修改</button>
             <button class="btn btn-sm btn-danger" data-shopvoid="1">🗑 作廢（退回庫存）</button>`}
    </div></div>`;
}

/** 每天之間的分隔線：左邊是日期，右邊是那天各門市的小計 */
function dayDivider(day) {
  const parts = CONFIG.STORES.map(st => {
    const d = dayStats(st.label, day);
    if (!d.n) return '';
    const done = closeOf(st.label, day);
    return `<span class="ds">${sEsc(st.label)} <b>${money(d.amount)}</b>
      <i>${d.n} 筆</i>${done ? '<em>已結</em>' : ''}</span>`;
  }).filter(Boolean).join('');
  return `<div class="day-div"><span class="dd-date">${sEsc(day) || '（沒有日期）'}</span>
    <span class="dd-sum">${parts}</span></div>`;
}

/** 門市卡的日結按鈕：首頁和來店銷售紀錄共用 */
function wireDayPanel() {
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => closeDay(b.dataset.close));
  document.querySelectorAll('[data-reopen]').forEach(b => b.onclick = () => reopenDay(b.dataset.reopen));
}

function wireShopLog() {
  wireDayPanel();
  document.querySelectorAll('.rec-card[data-id]').forEach(card => {
    const r = SALE.rows.shop.find(x => x.id === card.dataset.id);
    if (!r) return;
    const ed = card.querySelector('[data-shopedit]');
    // 退貨折讓單不開放改品項：改單那套差額邏輯是「賣出去」的方向，
    // 套在「加回來」的單上會把庫存算反。要改就作廢重開。
    if (ed) ed.onclick = () => isRetRow(r)
      ? alert(`${SALES.RET_TYPE}單不能改品項。\n\n要修正的話請按「作廢這張退貨單」，再重新開一張。`)
      : openShopEdit(r);
    const vd = card.querySelector('[data-shopvoid]');
    if (vd) vd.onclick = () => voidShopSale(r);
    const ar = card.querySelector('[data-shoparchive]');
    if (ar) ar.onclick = () => archiveShopSale(r);
  });
}

/* ---- 修改來店單 ---- */
const openShopEdit = r => openSaleEdit('shop', r);

/** 把品項還原成經銷單的「產品 → 規格表格」結構 */
function groupsFromSaleItems(items) {
  const out = [];
  items.forEach(i => {
    let g = out.find(x => x.name === i.name);
    if (!g) {
      g = { cat: (S.products.byRow.get(i.row) || {}).cat || null, name: i.name, qty: {}, price: {}, gift: {} };
      out.push(g);
    }
    g.qty[i.row] = (Number(g.qty[i.row]) || 0) + (Number(i.qty) || 0);
    g.price[i.row] = Number(i.price) || 0;
    if (giftOf(i)) g.gift[i.row] = giftOf(i);      // 網路單的品項性質要帶回來
  });
  return out.length ? out : [newSpecGroup()];
}

/** 開啟「修改銷售單」：四種單別共用 */
function openSaleEdit(kind, r) {
  const items = parseJSON(r['品項JSON'], []);
  openSaleForm(kind);
  const f = SALE.form;
  f.editRow = r;
  f.date = r['訂單日期'] || todayStr();
  f.dateTouched = true;               // 改單時日期照單子上的走，不要被日結蓋掉
  f.staff = r['負責業務'] || '';
  f.note = splitNote(r['備註']).text;
  f.noteTags = splitNote(r['備註']).tags;
  f.fee = r['運費'] === '' || r['運費'] === undefined ? '' : String(r['運費']);
  f.discount = rowDisc(r) ? String(rowDisc(r)) : '';
  f.topup = rowTop(r) ? String(rowTop(r)) : '';
  f.bonus = bonusOf(r) ? String(bonusOf(r)) : '';
  // 同樣要用「名稱＋規格」找回產品，不能信單子上記的列號
  const lost = [];
  const list = items.map(i => {
    const hit = findProduct(i);
    if (!hit) lost.push(i);
    const g = giftOf(i);
    return {
      cat: hit ? hit.cat : null, name: hit ? hit.name : i.name,
      spec: hit ? hit.spec : i.spec, row: hit ? hit.sheetRow : i.row,
      qty: Number(i.qty) || 1, price: g ? 0 : (Number(i.price) || 0), gift: g
    };
  });
  if (lost.length) {
    $('modalHost').innerHTML = ''; SALE.form = null;
    return alert('這張單有品項在庫存表找不到，為了避免庫存算錯，先不開放修改：\n\n'
      + lost.map(x => `・${x.name} ${x.spec}`).join('\n')
      + '\n\n可能是產品被改名或刪除了。請先確認庫存表。');
  }
  f.groups = groupsFromSaleItems(list);

  if (kind === 'shop') {
    f.store = r['門市'] || CONFIG.STORES[0].label;
    f.payWay = SALES.PAYWAY.includes(r['收款方式']) ? r['收款方式'] : SALES.PAYWAY[0];
  }
  // 面交四欄：N/A 要洗成空字串，不然輸入框裡會出現「N/A」
  const un = v => (String(v || '') === SALES.NA ? '' : String(v || ''));
  f.meetAddr = un(r['面交地址']);
  f.meetAt = un(r['面交時間']).replace(' ', 'T');
  f.meetName = un(r['面交聯繫人']);
  f.meetTel = un(r['面交電話']);
  if (kind === 'online') {
    f.cName = r['客戶名稱'] || ''; f.tel = r['電話'] || '';
    f.sendWay = onlineWays().includes(r['寄送方式']) ? r['寄送方式'] : SALES.ON_SEND_WAY[0];
    f.storeName = r['店名'] === SALES.NA ? '' : (r['店名'] || '');
    f.rAddr = r['宅配地址'] === SALES.NA ? '' : (r['宅配地址'] || '');
    f.collect = SALES.COLLECT.includes(r['收款方式']) ? r['收款方式']
      : (String(r['結帳狀態']) === '已結帳' ? SALES.COLLECT_PAID : SALES.COLLECT_COD);
    f.payDate = r['結帳日'] || '';
    const tag = String(r['庫存狀態'] || '');
    const hit = SALES.NOSTOCK.find(o => tag.includes(o.tag));
    f.noStock = hit ? hit.key : '';
    // 當初從哪裡扣的，改單時要帶回來，不然會扣到別的地方去
    const p0 = parseJSON(r['庫存異動JSON'], [])[0] || parseJSON(r['品項JSON'], [])[0] || {};
    f.onSrc = srcOptions().some(o => o.col === p0.src) ? p0.src : CONFIG.H.warehouse;
  }
  if (kind === 'mini') {
    f.miniName = r['銷售小賣'] || (SALE.lists.mini[0] || {}).name || '';
    f.cName = r['客戶名稱'] || ''; f.tel = r['電話'] || '';
    f.selfPick = String(r['小賣自取']) === '是';
    f.pickup = pickupOptions().includes(r['取貨方式']) ? r['取貨方式'] : pickupOptions()[0];
    /* 這張單當初是不是勾了「請協助從總倉備貨」——看它的庫存實際扣在哪裡就知道。
       不還原的話，改單時會以為沒勾，把扣總倉的量退回去、改成扣門市（門市憑空少一批）。 */
    f.restock = normPlan(parseJSON(r['庫存異動JSON'], []))
      .some(p => (p.src || '') === CONFIG.H.warehouse);
    f.sendWay = miniWays().includes(r['寄送方式']) ? r['寄送方式'] : SALES.SEND_WAY[0];
    f.storeName = r['店名'] === SALES.NA ? '' : (r['店名'] || '');
    f.shipCode = r['寄件代碼'] === SALES.NA ? '' : (r['寄件代碼'] || '');
    f.miniCollect = SALES.MINI_COLLECT.includes(r['收款方式']) ? r['收款方式']
      // 舊單沒有收款方式欄：已經結過帳的視為已收貨款，其他當月結
      : (String(r['結帳狀態']) === '已結帳' ? SALES.MINI_PAID : SALES.MINI_COLLECT[0]);
    f.payDate = r['結帳日'] || '';
  }
  if (kind === 'dist') {
    f.distName = r['經銷名稱'] || (SALE.lists.dist[0] || {}).name || '';
    f.distTel = r['經銷聯絡電話'] || '';
    f.dSendWay = distWays().includes(r['寄送方式']) ? r['寄送方式'] : SALES.DIST_SEND_WAY[0];
    f.shipCode = r['寄件代碼'] === SALES.NA ? '' : (r['寄件代碼'] || '');
    f.useDefault = false;                       // 修改時不要蓋掉已填的收件資料
    f.rShop = r['收貨門市'] === SALES.NA ? '' : (r['收貨門市'] || '');
    f.rAddr = r['宅配地址'] === SALES.NA ? '' : (r['宅配地址'] || '');
    f.rName = r['收貨人'] || ''; f.rTel = r['收貨人電話'] || '';
    f.payStatus = SALES.PAY.includes(r['結帳狀態']) ? r['結帳狀態'] : SALES.PAY[0];
    f.payDate = r['結帳日'] || '';
  }

  const head = document.querySelector('.sale-form .sheet-head h2');
  if (head) head.textContent = `修改${SALES.LABEL[kind]}銷售單`;
  const btn = $('submitSale');
  if (btn) btn.textContent = '儲存修改';
  renderSaleBody();
}

/** 銷售單改品項：只動有變的量（跟留言板同一套邏輯，不會重複扣） */
async function applySaleDelta(oldPlan, newPlan) {
  const d = planDelta(oldPlan, newPlan);
  if (d.less.length) await applyPlan(d.less, 'unsell');   // 退回來
  if (d.more.length) await applyPlan(d.more, 'sell');     // 再扣掉
  return d;
}
function saleDeltaText(d) {
  const out = [];
  d.less.forEach(p => out.push(`・${`${p.name} ${p.spec || ''}`.trim()} ×${p.qty}　${srcLabel(p.src)} +${p.qty}（退回）`));
  d.more.forEach(p => out.push(`・${`${p.name} ${p.spec || ''}`.trim()} ×${p.qty}　${srcLabel(p.src)} −${p.qty}（再扣）`));
  return out.length ? out.join('\n') : '（品項和數量沒變，庫存不會動）';
}

function shopDiff(r, f, items) {
  const out = [];
  const cmp = (label, oldV, newV) => {
    if (String(oldV ?? '') !== String(newV ?? '')) out.push(`${label}：${oldV || '（空）'} → ${newV || '（空）'}`);
  };
  const k = f.kind;
  cmp('訂單日期', r['訂單日期'], f.date);
  if (k === 'shop') {
    cmp('門市', r['門市'], f.store); cmp('收款方式', r['收款方式'] || SALES.PAYWAY[0], f.payWay);
    cmp('庫存處理', r['庫存狀態'], skipStock() ? `不扣（${noStockTags().join('、')}）` : '已扣庫存');
  }
  if (k === 'online' || k === 'mini') { cmp('客戶名稱', r['客戶名稱'], f.cName.trim()); cmp('電話', r['電話'], f.tel.trim()); }
  if (k === 'online') {
    cmp('寄送方式', r['寄送方式'], f.sendWay);
    if (byMeet(f.sendWay)) cmpMeet(cmp, r);
    else if (byCode(f.sendWay)) cmp('寄件代碼', r['寄件代碼'], f.shipCode.trim());
    else if (f.sendWay === SALES.HOME_DELIVERY) cmp('宅配地址', r['宅配地址'], f.rAddr.trim());
    else cmp('店名', r['店名'], f.storeName.trim());
    cmp('收款方式', r['收款方式'], f.collect);
    cmp('庫存處理', r['庫存狀態'],
      skipStock() ? `不扣（${noStockTags().join('、')}）` : `已扣庫存（${srcLabel(saleSrc())}）`);
  }
  if (k === 'mini') {
    cmp('銷售小賣', r['銷售小賣'], f.miniName); cmp('取貨方式', r['取貨方式'], f.pickup);
    if (f.pickup === '寄送' && byMeet(f.sendWay)) cmpMeet(cmp, r);
    cmp('銷售獎金', bonusOf(r), bonusNums().bonus);
    cmp('小賣自取', r['小賣自取'], f.selfPick ? '是' : '否');
  }
  if (k === 'dist') {
    cmp('經銷名稱', r['經銷名稱'], f.distName); cmp('寄送方式', r['寄送方式'], f.dSendWay);
    if (byMeet(f.dSendWay)) cmpMeet(cmp, r);
    cmp('收貨人', r['收貨人'], f.rName.trim());
  }
  if (k !== 'shop') { cmp('運費', r['運費'], f.fee === '' ? '' : String(Number(f.fee) || 0)); }
  cmp('負責業務', r['負責業務'], f.staff);
  cmp('備註', r['備註'], joinNote(f.noteTags, f.note));
  const oldT = itemsText(parseJSON(r['品項JSON'], []));
  const newT = itemsText(items);
  if (oldT !== newT) out.push(`品項：\n${oldT || '（空）'}\n→\n${newT}`);
  const gross = itemsTotal(items);
  if (HAS_DISCOUNT(k)) {
    const nd = discountOf(gross);
    if (rowDisc(r) !== nd) out.push(`折扣：${money(rowDisc(r))} → ${money(nd)}`);
    const nt = topUpOf();
    if (rowTop(r) !== nt) out.push(`補差價：${money(rowTop(r))} → ${money(nt)}`);
  }
  const amtKey = f.kind === 'shop' ? '金額' : '價格';
  const oldA = Number(r[amtKey]) || 0;
  const newA = gross - (HAS_DISCOUNT(k) ? discountOf(gross) - topUpOf() : 0);
  if (oldA !== newA) out.push(`${amtKey}：${money(oldA)} → ${money(newA)}`);
  return out;
}

async function submitShopEdit() {
  const f = SALE.form, r = f.editRow, k = f.kind, btn = $('submitSale');
  const items = saleItemList();
  if (!f.date) return alert('請選擇訂單日期');
  if (!items.length) return alert('請選擇訂單內容');
  if (!f.staff) return alert('請選擇負責業務');
  if (k === 'online' && !f.cName.trim()) return alert('請填寫客戶名稱');
  if (k === 'mini' && !f.selfPick && !f.cName.trim()) return alert('請填寫客戶名稱，或勾選「小賣自取」');
  if (k === 'dist' && f.dSendWay === SALES.HOME_DELIVERY && !f.rAddr.trim()) return alert('選擇宅配時請填寫宅配地址');
  if (k === 'online' && f.sendWay === SALES.HOME_DELIVERY && !f.rAddr.trim()) return alert('選擇宅配時請填寫宅配地址');

  // 這張單現在還扣不扣庫存
  const linked = k === 'shop' && shopLinked(r);
  const noStock = skipStock();          // 網路的廠商代出／待調貨，或來店的銷售紀錄補登
  const frozen = linked || noStock;
  const oldPlan = normPlan(parseJSON(r['庫存異動JSON'], []));
  const newPlan = frozen ? [] : items.map(i => ({ row: i.row, name: i.name, spec: i.spec, qty: i.qty, src: i.src }));
  const diff = shopDiff(r, f, items);
  if (!diff.length) return alert('沒有任何變更。');

  const delta = planDelta(oldPlan, newPlan);
  const hasDelta = !!(delta.more.length || delta.less.length);
  const stockLines = linked
    ? '<p style="font-size:14px;color:var(--ink-2)">這張單來自預訂單，<b>不會動到庫存</b>。</p>'
    : `<p style="font-size:14px;color:var(--ink-2)">庫存<b>只會動有變的部分</b>，沒改到的品項完全不會被碰到：</p>
       <pre class="pre">${esc(saleDeltaText(delta))}</pre>
       ${isBackfill()
         ? `<div class="alert-box">📝 這張單現在是<b>銷售紀錄補登</b>，<b>完全不扣庫存</b>${oldPlan.length ? '，原本扣掉的會退回來' : ''}。業績、金額、成本照記。</div>`
         : noStock ? `<div class="alert-box">🚫 這張單現在是<b>不扣庫存</b>（${sEsc(noStockTags().join('、'))}）${oldPlan.length ? '，原本扣掉的會退回來' : ''}。</div>` : ''}`;

  const ok = await confirmModal({
    title: '確認儲存這些修改？',
    lines: `<pre class="pre">${esc(diff.join('\n'))}</pre>${stockLines}`,
    okText: '確定，儲存修改'
  });
  if (!ok) return;

  S.busy = true; btn.disabled = true; btn.textContent = '儲存中…';
  try {
    if (hasDelta) await applySaleDelta(oldPlan, newPlan);

    const gross = itemsTotal(items);
    const disc = HAS_DISCOUNT(k) ? discountOf(gross) : 0;
    const top = HAS_DISCOUNT(k) ? topUpOf() : 0;
    const total = gross - disc + top;
    const patch = {
      訂單日期: f.date, 負責業務: f.staff, 備註: joinNote(f.noteTags, f.note), 成本: costOf(items),
      品項JSON: JSON.stringify(items.map(i => ({ row: i.row, name: i.name, spec: i.spec, qty: i.qty, price: i.price, gift: i.gift || '' }))),
      庫存異動JSON: frozen ? '[]' : JSON.stringify(newPlan)
    };
    if (HAS_DISCOUNT(k)) { patch['折扣'] = disc || ''; patch['未折金額'] = gross; patch['補差價'] = top || ''; }
    if (k === 'shop') {
      Object.assign(patch, {
        門市: f.store, 品項明細: itemsText(items), 金額: total, 收款方式: f.payWay,
        庫存狀態: linked ? (r['庫存狀態'] || '不扣（來自預訂單）')
          : noStock ? `不扣（${noStockTags().join('、')}）` : '已扣庫存',
        最後修改時間: nowStr(), 最後修改者: userName(),
        修改紀錄: (String(r['修改紀錄'] || '') + `\n${nowStr()} ${userName()}：${diff.join('；').replace(/\n/g, ' ')}`).trim()
      });
    } else {
      Object.assign(patch, { 訂單內容: itemsText(items), 價格: total, 運費: Number(f.fee) || 0 });
      // 標籤要留在最前面，修改紀錄接在文字後面
      patch['備註'] = joinNote(f.noteTags,
        (f.note.trim() ? f.note.trim() + ' / ' : '')
        + `${nowStr()} ${userName()} 修改：${diff.join('；').replace(/\n/g, ' ')}`);
    }
    if (k === 'online') {
      // 「已收貨款」一定是已結帳；但「貨到付款」不可以把<b>已經收到的錢</b>改回未結帳——
      // 貨到付款的單本來就是出貨後才收錢，改個地址不該把收款紀錄洗掉。
      const paidNow = f.collect === SALES.COLLECT_PAID;
      const nowPaid = paidNow || String(r['結帳狀態']) === '已結帳';
      Object.assign(patch, {
        客戶名稱: f.cName.trim(), 電話: f.tel.trim(),
        寄送方式: f.sendWay,
        店名: (f.sendWay === SALES.HOME_DELIVERY || byMeet(f.sendWay) || byCode(f.sendWay))
          ? SALES.NA : f.storeName.trim(),
        宅配地址: f.sendWay === SALES.HOME_DELIVERY ? f.rAddr.trim() : SALES.NA,
        寄件代碼: byCode(f.sendWay) ? f.shipCode.trim() : (r['寄件代碼'] || ''),
        ...meetPatch(byMeet(f.sendWay)),
        收款方式: f.collect, 結帳狀態: nowPaid ? '已結帳' : '未結帳',
        結帳確認者: nowPaid ? (r['結帳確認者'] || userName() + ' ' + nowStr()) : '',
        結帳日: nowPaid ? (r['結帳日'] || f.payDate || f.date) : '',
        庫存狀態: noStock ? `不扣（${noStockTags().join('、')}）` : `已扣庫存（${srcLabel(saleSrc())}）`
      });
    }
    if (k === 'mini') {
      const isSelf = f.selfPick, posting = f.pickup === '寄送';
      Object.assign(patch, {
        銷售小賣: f.miniName, 客戶名稱: f.cName.trim(), 小賣自取: isSelf ? '是' : '否',
        電話: isSelf ? SALES.NA : f.tel.trim(), 取貨方式: f.pickup,
        寄送方式: isSelf ? SALES.NA : (posting ? f.sendWay : SALES.NA),
        店名: (isSelf || byMeet(f.sendWay)) ? SALES.NA
          : (posting && !byCode(f.sendWay) ? f.storeName.trim() : SALES.NA),
        收款方式: f.miniCollect,
        ...meetPatch(posting && byMeet(f.sendWay))
      });
      // 改成「已收貨款」才把結帳狀態拉成已結帳；已經在應收待結結過帳的單不要被改回未結帳
      const mPaid = f.miniCollect === SALES.MINI_PAID || String(r['結帳狀態']) === '已結帳';
      patch['結帳狀態'] = mPaid ? '已結帳' : '未結帳';
      patch['結帳日'] = mPaid ? (r['結帳日'] || f.payDate || f.date) : '';
      patch['結帳確認者'] = mPaid ? (r['結帳確認者'] || userName() + ' ' + nowStr()) : '';
      const bn = bonusNums();
      patch['獎金'] = bn.bonus || ''; patch['應收貨款'] = bn.net;
      if (posting && byCode(f.sendWay)) patch['寄件代碼'] = f.shipCode.trim();
    }
    if (k === 'dist') {
      const home = f.dSendWay === SALES.HOME_DELIVERY, dcode = byCode(f.dSendWay);
      if (dcode) patch['寄件代碼'] = f.shipCode.trim();
      Object.assign(patch, {
        經銷名稱: f.distName, 經銷聯絡電話: f.distTel.trim(), 寄送方式: f.dSendWay,
        收貨門市: home || dcode || byMeet(f.dSendWay) ? SALES.NA : f.rShop.trim(),
        宅配地址: home && !dcode ? f.rAddr.trim() : SALES.NA,
        收貨人: byMeet(f.dSendWay) ? SALES.NA : f.rName.trim(),
        收貨人電話: byMeet(f.dSendWay) ? SALES.NA : f.rTel.trim(),
        結帳狀態: f.payStatus, 結帳日: f.payDate,
        ...meetPatch(byMeet(f.dSendWay))
      });
    }

    await patchSale(k, r, patch);
    $('modalHost').innerHTML = ''; SALE.form = null;
    await loadSales(); await loadProducts();
    if (k === 'shop') renderShopLog(); else reRenderRecv(k);
    toast('已儲存修改', 'ok');
  } catch (err) {
    alert('儲存失敗：\n\n' + err.message);
  } finally {
    S.busy = false;
    if ($('submitSale')) { btn.disabled = false; btn.textContent = '儲存修改'; }
  }
}

/** 把作廢的來店單收起來，不再顯示在列表（試算表資料保留） */
async function archiveShopSale(r) {
  const ok = await confirmModal({
    title: '把這筆收起來？',
    lines: `<p><b>${sEsc(r['門市'])}</b>　${money(r['金額'])}　${sEsc(r['訂單日期'])}　${sEsc(r.id)}</p>
      <div class="alert-box">收起後<b>不再顯示在來店銷售紀錄</b>，但試算表的資料完整保留，「查詢」還是查得到。
        庫存在作廢時就已經退回了，收起不會再動庫存。</div>`,
    okText: '確定，收起'
  });
  if (!ok) return;
  try {
    await patchSale('shop', r, { 封存: '是' });
    await loadSales(); renderShopLog();
    toast('已收起', 'ok');
  } catch (err) { alert('失敗：\n' + err.message); }
}

/* ---- 作廢來店單 ---- */
async function voidShopSale(r) {
  const plan = normPlan(parseJSON(r['庫存異動JSON'], []));
  /* 退貨折讓單的庫存是「加」進去的，作廢要反過來「扣」掉，
     不能跟一般銷售單一樣再加一次——那會憑空多出一批貨。 */
  const ret = isRetRow(r);
  const mode = ret ? 'sell' : 'unsell';
  const ok = await confirmModal({
    title: ret ? `確認作廢這張${SALES.RET_TYPE}單？` : '確認作廢這張來店銷售單？',
    lines: `<p><b>${sEsc(r['門市'])}</b>　${pfMoney(r['金額'])}　${sEsc(r['訂單日期'])}</p>
      <pre class="pre">${esc(r['品項明細'] || '')}</pre>
      ${plan.length
        ? ret
          ? `<p style="font-size:14px;color:var(--ink-2)">當初<b>加回去</b>的貨會再<b>扣掉</b>（退貨取消，貨當作沒退回來）：</p>
             <pre class="pre">${esc(planText(plan, 'sell'))}</pre>`
          : `<p style="font-size:14px;color:var(--ink-2)">當初扣掉的貨會<b>原路加回去</b>：</p>
             <pre class="pre">${esc(planText(plan, 'unsell'))}</pre>`
        : ret
          ? `<div class="alert-box">這張是<b>純折讓</b>，當初沒有動庫存，作廢也不會動。</div>`
          : `<div class="alert-box">這張單<b>本來就沒扣庫存</b>（來自預訂單），作廢只是把這筆營收作廢，庫存不會變。</div>`}
      <div class="alert-box">作廢後這筆會標成「已作廢」留在試算表裡，不會消失，也不會再算進業績。
        ${ret ? `<span style="display:block;font-weight:400;font-size:13px">
          原本被扣掉的 <b>${pfMoney(r['金額'])}</b> 業績會還給 <b>${sEsc(r['負責業務'] || '—')}</b>。</span>` : ''}</div>`,
    okText: '確定，作廢',
    danger: true
  });
  if (!ok) return;
  try {
    if (plan.length) await applyPlan(plan, mode);
    await patchSale('shop', r, {
      狀態: SALES.VOID,
      庫存狀態: plan.length
        ? (ret ? '已扣回庫存（退貨作廢）' : '已退回庫存')
        : (ret ? '不扣（純折讓）' : '不扣（來自預訂單）'),
      最後修改時間: nowStr(), 最後修改者: userName(),
      修改紀錄: (String(r['修改紀錄'] || '')
        + `\n${nowStr()} ${userName()}：作廢${plan.length ? (ret ? '，庫存已扣回' : '，庫存已退回') : ''}`).trim()
    });
    await loadSales(); await loadProducts();
    renderShopLog();
    toast(plan.length ? (ret ? '已作廢，庫存已扣回' : '已作廢，庫存已退回') : '已作廢', 'ok');
  } catch (err) { alert('作廢失敗：\n' + err.message); }
}

/* ----------------------------- 應收待結 -------------------------------- */
/** 這一筆的「對象」——彙整就是照這個分組 */
function recvWho(r, kind) {
  return String((kind === 'dist' ? r['經銷名稱']
    : kind === 'mini' ? r['銷售小賣']
      : r['客戶名稱']) || '（未填）').trim() || '（未填）';
}
/* ---- 小賣的獎金與應收貨款 ---------------------------------------------
   銷貨金額（價格＋運費）− 銷售獎金 = 應收貨款，
   也就是實際上還要跟這個小賣收多少錢。                                */
const grossOf = r => (Number(r['價格']) || 0) + (Number(r['運費']) || 0);
const bonusOf = r => Math.max(0, Number(r['獎金']) || 0);
/** 這張單實際要收的錢：小賣看應收貨款，其他單別就是銷貨金額 */
function owedOf(r) {
  const gross = grossOf(r);
  if (r._kind !== 'mini') return gross;
  const v = String(r['應收貨款'] ?? '').trim();
  if (v !== '') return Number(v) || 0;        // 已經填過就照填的算
  return gross - bonusOf(r);
}

/** 第一層：依對象彙整，顯示未結金額。點進去才進第二層 */
function renderRecv(kind) {
  SALE.view = 'recv-' + kind;
  SALE.recvWho = null;
  const name = { dist: '經銷', online: '網路', mini: '小賣' }[kind];

  // 網路單同事要照這一頁撿貨包貨，所以直接把每一張單攤開，不分兩層
  if (kind === 'online') return renderPickList(kind, name);

  const rows = unsettled(kind).filter(r => liveOrder(r) && needsWork(kind, r));
  const done = unsettled(kind).filter(r => liveOrder(r) && !needsWork(kind, r));
  // 已作廢／已退貨入庫，但還沒有人按「收起」的單。
  // 以前這兩段都加了 liveOrder 過濾，這種單就兩邊都排不進來——
  // 首頁的數字算得到、點進來卻看不到，同事只會覺得「明明結清了還掛著」。
  const dead = unsettled(kind).filter(r => !liveOrder(r));

  const bag = new Map();
  rows.forEach(r => {
    const w = recvWho(r, kind);
    const e = bag.get(w) || { who: w, n: 0, owe: 0, oldest: '', ship: 0 };
    e.n++;
    if (!paidOf(r)) e.owe += owedOf(r);        // 已結帳但沒寄的單不欠錢，只是還沒出貨
    if (!e.oldest || String(r['訂單日期']) < e.oldest) e.oldest = String(r['訂單日期']);
    if (!shipOf(r)) e.ship++;
    bag.set(w, e);
  });
  const groups = [...bag.values()].sort((a, b) => b.owe - a.owe);
  const total = groups.reduce((s, g) => s + g.owe, 0);

  $('salesView').innerHTML = backBar(name + '應收待結') +
    (groups.length ? `
      <div class="recv-total"><span>${groups.length} 個${name === '網路' ? '客戶' : name}待處理　·　${rows.length} 張單</span>
        <b>${money(total)}</b></div>
      ${groups.map(g => `<button class="sum-card" data-who="${sEsc(g.who)}">
          <span class="who3">${sEsc(g.who)}</span>
          <span class="owe">${money(g.owe)}</span>
          <span class="sub2">${g.n} 張待處理　·　最早 ${sEsc(g.oldest || '—')}${
            g.ship ? `　·　<b class="warn-ship">${g.ship} 張未寄出</b>` : ''}<i class="go">點開處理 ›</i></span>
        </button>`).join('')}`
      : `<div class="empty">目前沒有未結的${name}訂單 🎉</div>`) +
    (done.length ? `<div class="sec-title">已結帳、已寄出，等收起（${done.length}）
        <button class="btn btn-sm btn-ok bulk" data-bulk="done">✓ 全部收起</button></div>
      ${done.map(r => `<button class="sum-card" data-who="${sEsc(recvWho(r, kind))}">
          <span class="who3">${sEsc(recvWho(r, kind))}</span>
          <span class="owe" style="color:var(--ok)">${money(owedOf(r))}</span>
          <span class="sub2">${sEsc(r['訂單日期'])}　·　${sEsc(r['取貨狀態'] || '')}<i class="go">點開處理 ›</i></span>
        </button>`).join('')}` : '') +
    (dead.length ? `<div class="sec-title">已作廢／已退貨入庫，等收起（${dead.length}）
        <button class="btn btn-sm btn-ok bulk" data-bulk="dead">✓ 全部收起</button></div>
      <div class="hint-row" style="margin:-4px 0 10px 2px">這幾張已經處理完了，庫存當初就退回去了。
        按上面的「全部收起」一次清掉，或點進去一張一張收。</div>
      ${dead.map(r => `<button class="sum-card is-dead" data-who="${sEsc(recvWho(r, kind))}">
          <span class="who3">${sEsc(recvWho(r, kind))}</span>
          <span class="owe" style="color:var(--ink-3)">${money(owedOf(r))}</span>
          <span class="sub2">${sEsc(r['訂單日期'])}　·　<b>${sEsc(r['狀態'])}</b><i class="go">點開收起 ›</i></span>
        </button>`).join('')}` : '');

  document.querySelectorAll('#salesView .sum-card').forEach(b =>
    b.onclick = () => renderRecvOne(kind, b.dataset.who));
  document.querySelectorAll('#salesView [data-bulk]').forEach(b =>
    b.onclick = () => archiveMany(kind, b.dataset.bulk === 'dead' ? dead : done,
      { gone: b.dataset.bulk === 'dead' }));
}

/* ---- 一次收起好幾張 ---------------------------------------------------
   結清了、或作廢退貨完的單，以前要一張一張點進去按「收起」，
   十幾張就很煩，而且沒收乾淨首頁的提醒就一直掛著。             */
async function archiveMany(kind, rows, opt) {
  if (!rows || !rows.length) return;
  const gone = !!(opt && opt.gone);
  const ok = await confirmModal({
    title: `把這 ${rows.length} 張單一次收起？`,
    lines: `<p style="font-size:15px">${gone
        ? '這幾張都是<b>已作廢／已退貨入庫</b>的單，庫存當初就處理完了，收起<b>不會再動庫存</b>。'
        : '這幾張都已經<b>結帳完成</b>了，收起只是把它們從待辦清單移走。'}</p>
      <pre class="pre">${esc(rows.map(r =>
        `・${recvWho(r, kind)}　${r['訂單日期']}　${money(owedOf(r))}${gone ? '　' + (r['狀態'] || '') : ''}`).join('\n'))}</pre>
      <div class="alert-box">收起後這些單<b>不會再出現在應收待結和今日銷售</b>，首頁的提醒數字也會跟著歸零。
        試算表的資料完整保留，「查詢」永遠查得到。</div>`,
    okText: `確定，收起這 ${rows.length} 張`
  });
  if (!ok) return;
  const t = SALE.titles[kind], data = [], who = userName() + ' ' + nowStr();
  const patches = rows.map(r => gone
    ? { 封存: '是' }
    : { 封存: '是', 結帳確認者: r['結帳確認者'] || who });
  rows.forEach((r, i) => Object.keys(patches[i]).forEach(key => {
    const ci = SH_COL[kind][key];
    if (ci === undefined) return;
    data.push({ range: `'${t}'!${colLetter(ci)}${r._row}`, values: [[patches[i][key]]] });
  }));
  try {
    await writeRanges(data);
    rows.forEach((r, i) => Object.assign(r, patches[i]));   // 寫成功了才同步本機
    await loadSales(); reRenderRecv(kind);
    toast(`已收起 ${rows.length} 張`, 'ok');
  } catch (err) { alert('失敗：\n' + err.message); }
}

/* ---- 網路單的階段狀態 ----------------------------------------------
   同一張單可能同時卡在兩個階段（例如又沒寄出、又沒結帳），
   所以這是「要注意什麼」的篩選，不是把單子切成互斥的三堆。        */
const accDone  = r => String(r['會計確認']) === '是';
/** 小賣單的收款方式。舊單沒有這一欄：已經結過帳的視為已收貨款，其他當月結貨款 */
const miniCollectOf = r => SALES.MINI_COLLECT.includes(r['收款方式']) ? String(r['收款方式'])
  : (String(r['結帳狀態']) === '已結帳' ? SALES.MINI_PAID : SALES.MINI_COLLECT[0]);

/** 這張網路單開單時記的收款方式（已收貨款／貨到付款）；舊單沒填就回空字串，不亂猜 */
const collectOf = r => SALES.COLLECT.includes(r['收款方式']) ? String(r['收款方式']) : '';
/** 貨態全部跑完了（已結帳 ＋ 已取件／已送達），只差會計確認 */
const accReady = r => paidOf(r) && shipOf(r)
  && SALES.DONE_PICK.includes(String(r['取貨狀態']));

const PICK_STAGES = [
  { key: 'ship', label: '① 未處理', sub: '未寄出',
    hit: r => liveOrder(r) && String(r['寄件狀態']) === SALES.SHIP[0] },
  { key: 'wait', label: '② 未取件', sub: '已寄出 · 包裹異常 · 退貨路上',
    hit: r => liveOrder(r) && String(r['寄件狀態']) === SALES.SHIP[1]
      && !SALES.DONE_PICK.includes(String(r['取貨狀態'])) },
  // 還沒寄出的單本來就還沒到收錢的時候，放進「未結帳」只會讓催款名單失準，
  // 所以這一段只看**已經寄出去**的單
  { key: 'pay', label: '③ 未結帳', sub: '已寄出但錢還沒收到',
    hit: r => liveOrder(r) && String(r['結帳狀態']) !== '已結帳'
      && String(r['寄件狀態']) === SALES.SHIP[1] },
  { key: 'acc', label: '④ 待會計確認', sub: '貨態都完成了',
    hit: r => liveOrder(r) && accReady(r) && !accDone(r) }
];
const stageOf = key => PICK_STAGES.find(s => s.key === key) || null;

/** 網路應收待結：一張單一張卡，直接在這裡撿貨、改狀態 */
function renderPickList(kind, name) {
  // 排序：已結帳＋已寄出＋已取件、只差會計按一下的排最前面（會計一進來就看到），
  // 接著是還沒寄的、寄出待取的，作廢／退貨沉到最底
  const rank = r => !liveOrder(r) ? 4
    : (accReady(r) && !accDone(r)) ? 0
      : String(r['寄件狀態']) === SALES.SHIP[0] ? 1
        : SALES.DONE_PICK.includes(String(r['取貨狀態'])) ? 3 : 2;
  const all = unsettled(kind).slice().sort((a, b) =>
    rank(a) - rank(b) || String(a['訂單日期']).localeCompare(String(b['訂單日期'])));

  const st = stageOf(SALE.pickStage);
  const rows = st ? all.filter(st.hit) : all;

  const open = all.filter(r => String(r['結帳狀態']) !== '已結帳' && liveOrder(r));
  const owe = open.reduce((s, r) => s + owedOf(r), 0);
  const sumOf = list => list.reduce((s, r) => s + owedOf(r), 0);
  // 會計要的小計：已經跑完全部貨態、等確認結案的那幾張，金額加總
  const accRows = all.filter(stageOf('acc').hit);
  const accSum = sumOf(accRows);
  // 作廢／退貨入庫、只差按收起的單——留著只會讓首頁一直掛著數字
  const deadRows = all.filter(r => !liveOrder(r));

  const chips = `<div class="stage-bar">
      <button class="stg${st ? '' : ' on'}" data-stage="">全部<i>${all.length}</i></button>
      ${PICK_STAGES.map(s => {
        const hits = all.filter(s.hit);
        return `<button class="stg${st && st.key === s.key ? ' on' : ''}${hits.length ? '' : ' zero'}"
          data-stage="${s.key}">${s.label}<i>${hits.length}</i><em>${sEsc(s.sub)}</em>
          ${hits.length ? `<b class="sm">${money(sumOf(hits))}</b>` : ''}</button>`;
      }).join('')}
    </div>`;

  $('salesView').innerHTML = backBar(name + '應收待結') +
    (all.length ? `
      <div class="pick-sum">
        <span>${all.length} 張單</span>
        <span>未結 <b>${money(owe)}</b></span>
      </div>
      ${accRows.length ? `<div class="acct-sum">
        <span class="lb">待會計確認<i>已結帳、貨態都完成</i></span>
        <span class="n">${accRows.length} 張</span>
        <span class="amt">${money(accSum)}</span>
      </div>` : ''}
      ${deadRows.length ? `<div class="dead-sum">
        <span class="lb">已作廢／已退貨入庫<i>庫存當初就處理完了，只差收起</i></span>
        <span class="n">${deadRows.length} 張</span>
        <button class="btn btn-sm btn-ok" data-bulkdead="1">✓ 全部收起</button>
      </div>` : ''}
      ${chips}
      ${rows.length
        ? `${st ? `<div class="stage-note">目前只看「${sEsc(st.label)}${sEsc(st.sub ? '：' + st.sub : '')}」，
             共 ${rows.length} 張　·　合計 <b>${money(sumOf(rows))}</b></div>` : ''}
           ${rows.map(r => pickCard(r, kind)).join('')}`
        : `<div class="empty">這個階段目前沒有單子 🎉</div>`}`
      : `<div class="empty">目前沒有待處理的${name}訂單 🎉</div>`);

  document.querySelectorAll('.stage-bar .stg').forEach(b => b.onclick = () => {
    SALE.pickStage = b.dataset.stage || null;
    renderPickList(kind, name);
  });
  const bd = document.querySelector('#salesView [data-bulkdead]');
  if (bd) bd.onclick = () => archiveMany(kind, deadRows, { gone: true });
  wireRecv(kind);
}

/** 撿貨卡：品項放大，狀態用按鈕點 */
function pickCard(r, kind) {
  const paid = String(r['結帳狀態']) === '已結帳';
  const returned = String(r['狀態']) === SALES.RETURNED;
  const voided = String(r['狀態']) === SALES.VOID;
  const dead = returned || voided;
  // 已經寄出去的只能「退貨入庫」，還沒寄的才是「訂單作廢」——同一批貨不會有兩顆按鈕
  const shipped = String(r['寄件狀態']) === SALES.SHIP[1]
    || SALES.RETURN_PICK.includes(String(r['取貨狀態']))
    || SALES.DONE_PICK.includes(String(r['取貨狀態']));
  const canReturn = shipped && !dead;
  const canVoid = !shipped && !dead;
  const ready = accReady(r);                    // 已結帳＋已取件 → 可以會計確認
  const noStock = String(r['庫存狀態'] || '').startsWith('不扣');
  // 進度條：寄出 → 取件 → 結帳 → 會計確認，一眼看出還缺哪一關
  const steps = [
    ['寄出', String(r['寄件狀態']) === SALES.SHIP[1]],
    ['取件', SALES.DONE_PICK.includes(String(r['取貨狀態']))],
    ['結帳', paid],
    ['會計', accDone(r)]
  ];
  const flow = dead ? '' : `<div class="flow">${steps.map(([t, ok], n) =>
    `<span class="fs${ok ? ' ok' : ''}">${ok ? '✓' : n + 1}　${t}</span>`).join('<i>›</i>')}</div>`;
  const chips = (field, list, cur) => `<div class="pick-row">
      <span class="pl">${field}</span>
      <span class="pc">${list.map(o => `<button type="button" class="pchip${String(cur) === o ? ' on' : ''}"
        data-chip="${field}" data-val="${sEsc(o)}">${sEsc(o)}</button>`).join('')}</span>
    </div>`;

  return `<div class="rec-card pick${dead ? ' is-void' : ''}" data-id="${sEsc(r.id)}" data-row="${r._row}">
    <div class="pick-head">
      <span class="nm">${sEsc(r['客戶名稱'] || '（未填）')}</span>
      ${dead ? `<span class="tag tag-cancel">${sEsc(r['狀態'])}</span>` : ''}
      ${collectOf(r) ? `<span class="pill-col ${collectOf(r) === SALES.COLLECT_PAID ? 'prepaid' : 'cod'}">${sEsc(collectOf(r))}</span>` : ''}
      <span class="pill-pay ${paid ? 'yes' : 'no'}">${sEsc(r['結帳狀態'] || '未結帳')}</span>
      <span class="amt">${money(r['價格'])}${Number(r['運費']) ? `<i>+運${money(r['運費'])}</i>` : ''}</span>
    </div>
    <div class="pick-sub">${sEsc(r['訂單日期'])} · ${sEsc(r.id)} · ${sEsc(r['負責業務'] || '—')}${r['電話'] ? ' · ' + sEsc(r['電話']) : ''}</div>

    <div class="pick-items">${itemLines(r)}</div>
    ${meetLine(r)}
    ${discLine(r, '價格')}
    ${rowBackfill(r)
      ? `<div class="pick-flag back">📝 <b>銷售紀錄補登</b>　這張單<b>沒有扣庫存</b>，貨早就出去了，不用撿貨</div>`
      : noStock ? `<div class="pick-flag">🚫 ${sEsc(r['庫存狀態'])}　貨還沒進來，不要撿貨</div>` : ''}
    ${r['備註'] ? `<div class="pick-note">備註：${sEsc(r['備註'])}</div>` : ''}

    ${String(r['寄送方式']) === SALES.HOME_DELIVERY
      ? `<div class="pick-row">
          <span class="pl">宅配地址</span>
          <span class="pc"><input class="rInp pick-in" data-f="宅配地址"
            value="${sEsc(r['宅配地址'] === SALES.NA ? '' : (r['宅配地址'] || ''))}"
            placeholder="宅配要送到哪裡"></span>
        </div>`
      : `<div class="pick-row">
          <span class="pl">店名</span>
          <span class="pc"><input class="rInp pick-in" data-f="店名"
            value="${sEsc(r['店名'] === SALES.NA ? '' : (r['店名'] || ''))}"
            placeholder="${sEsc(r['寄送方式'] || '超商')}門市"></span>
        </div>`}
    ${chips('寄件狀態', SALES.SHIP, r['寄件狀態'])}
    <div class="pick-row">
      <span class="pl">寄件代碼</span>
      <span class="pc"><input class="rInp pick-in" data-f="寄件代碼" value="${sEsc(r['寄件代碼'] || '')}" placeholder="寄出後回填"></span>
    </div>
    ${chips('取貨狀態', SALES.PICK, r['取貨狀態'])}
    ${chips('收款方式', SALES.COLLECT, r['收款方式'])}
    ${chips('結帳狀態', SALES.PAY, r['結帳狀態'])}
    ${flow}
    ${!dead && ready ? `<div class="acct-ready">✅ 寄件、取件、結帳都完成了，等<b>會計確認</b>結案</div>` : ''}

    <div class="rec-foot">
      <span class="meta">${r['結帳確認者'] ? '結帳：' + sEsc(r['結帳確認者']) : ''}</span>
      <button class="btn btn-sm" data-recsave="1">儲存變更</button>
      ${dead ? '' : `<button class="btn btn-sm" data-recedit="1">✎ 改單</button>`}
      ${canReturn ? `<button class="btn btn-sm btn-danger" data-recreturn="1">↩ 退貨入庫</button>` : ''}
      ${canVoid ? `<button class="btn btn-sm btn-danger" data-recvoid="1">🗑 訂單作廢</button>` : ''}
      ${dead
        ? `<button class="btn btn-sm btn-ok" data-recclose="1">✓ 收起</button>`
        : ready ? `<button class="btn btn-sm btn-ok" data-recacct="1">✅ 會計確認（結案）</button>` : ''}
    </div></div>`;
}

/** 第二層：這個對象的每一張單，到這裡才能改狀態 */
function renderRecvOne(kind, who) {
  SALE.view = 'recv-' + kind;
  SALE.recvWho = who;
  const name = { dist: '經銷', online: '網路', mini: '小賣' }[kind];
  const rows = unsettled(kind).filter(r => recvWho(r, kind) === who)
    .sort((a, b) => String(a['訂單日期']).localeCompare(String(b['訂單日期'])));
  const owe = rows.filter(r => String(r['結帳狀態']) !== '已結帳' && liveOrder(r)).reduce((s, r) => s + owedOf(r), 0);

  $('salesView').innerHTML = `<div class="sales-head">
      <button class="btn btn-sm" data-recback="1">← ${sEsc(name)}應收待結</button>
      <h2>${sEsc(who)}</h2>
    </div>
    <div class="recv-total"><span>${rows.length} 張單　·　未結</span><b>${money(owe)}</b></div>` +
    (rows.length ? rows.map(r => recvCard(r, kind)).join('')
      : `<div class="empty">這個${name}沒有待處理的單了</div>`);

  const back = document.querySelector('[data-recback]');
  if (back) back.onclick = () => renderRecv(kind);
  wireRecv(kind);
}

/** 存回之後重畫：還在某個對象裡就留在第二層 */
function reRenderRecv(kind) {
  if (SALE.recvWho) return renderRecvOne(kind, SALE.recvWho);
  return renderRecv(kind);
}

function recvCard(r, kind) {
  const who = kind === 'dist' ? r['經銷名稱'] : kind === 'mini' ? `${r['銷售小賣']}　${r['客戶名稱'] || '（小賣自取）'}` : r['客戶名稱'];
  const paid = r['結帳狀態'] === '已結帳';
  const returned = String(r['狀態']) === SALES.RETURNED;
  const voided2 = String(r['狀態']) === SALES.VOID;
  const shipped = String(r['寄件狀態']) === SALES.SHIP[1]
    || SALES.RETURN_PICK.includes(String(r['取貨狀態']))
    || SALES.DONE_PICK.includes(String(r['取貨狀態']));
  const na = v => String(v) === SALES.NA;
  const dead = returned || voided2;
  const canReturn = shipped && !dead;
  const canVoid = !shipped && !dead;
  // v4.4：收起要「已結帳 ＋ 已寄出」。取貨狀態不列入條件——沒人在改它。
  const canClose = dead || (paid && shipOf(r));
  return `<div class="rec-card${dead ? ' is-void' : ''}" data-id="${sEsc(r.id)}" data-row="${r._row}">
    <div class="rec-top">
      <span class="who2">${sEsc(who || '（未填）')}</span>
      ${dead ? `<span class="tag tag-cancel">${sEsc(r['狀態'])}</span>` : ''}
      ${kind === 'mini' && miniCollectOf(r)
        ? `<span class="pill-col ${miniCollectOf(r) === SALES.MINI_PAID ? 'prepaid' : 'cod'}">${sEsc(miniCollectOf(r))}</span>` : ''}
      <span class="pill-pay ${paid ? 'yes' : 'no'}">${sEsc(r['結帳狀態'] || '未結帳')}</span>
      <span class="amt">${money(r['價格'])}${Number(r['運費']) ? ` <span style="font-size:12px;font-weight:400;color:var(--ink-3)">+運 ${money(r['運費'])}</span>` : ''}</span>
    </div>
    <div class="rec-meta">${sEsc(r['訂單日期'])}　·　${sEsc(r['負責業務'] || '—')}　·　${sEsc(r.id)}
      ${r['電話'] && !na(r['電話']) ? '　·　' + sEsc(r['電話']) : ''}
      ${kind === 'dist' ? `　·　${sEsc((String(r['寄送方式']) === SALES.HOME_DELIVERY ? r['宅配地址'] : r['收貨門市']) || '')} ${sEsc(r['收貨人'] || '')} ${sEsc(r['收貨人電話'] || '')}` : ''}</div>
    <div class="rec-items">${itemLines(r)}</div>
    ${meetLine(r)}
    ${discLine(r, '價格')}
    ${kind === 'mini' ? `<div class="bonus-line">銷貨金額 ${money(grossOf(r))}　−　銷售獎金 <b>${money(bonusOf(r))}</b>　→　應收貨款 <b>${money(owedOf(r))}</b></div>` : ''}
    ${r['備註'] ? `<div class="rec-meta">備註：${sEsc(r['備註'])}</div>` : ''}
    <div class="st-grid">
      <div><label>寄件狀態</label><select class="rSel" data-f="寄件狀態">${optsKeep([SALES.NA].concat(SALES.SHIP), r['寄件狀態'])}</select></div>
      <div><label>取貨狀態</label><select class="rSel" data-f="取貨狀態">${optsKeep([SALES.NA].concat(SALES.PICK), r['取貨狀態'])}</select></div>
      <div><label>寄件代碼</label><input class="rInp" data-f="寄件代碼" value="${sEsc(r['寄件代碼'] || '')}"></div>
      <div><label>寄送方式</label><select class="rSel" data-f="寄送方式">${opts([SALES.NA].concat(kind === 'dist' ? distWays() : miniWays()), r['寄送方式'])}</select></div>
      ${(() => {
        // 收件者提供寄件代號的單沒有「寄到哪」，代號本身在上面的寄件代碼欄
        if (byCode(r['寄送方式'])) return '';
        const fld = kind !== 'dist' ? '店名'
          : (String(r['寄送方式']) === SALES.HOME_DELIVERY ? '宅配地址' : '收貨門市');
        return `<div${fld === '宅配地址' ? ' style="grid-column:1/-1"' : ''}><label>${fld}</label>
          <input class="rInp" data-f="${fld}" value="${sEsc(r[fld] || '')}"></div>`;
      })()}
      <div><label>運費</label><input class="rInp" data-f="運費" type="number" inputmode="decimal" value="${sEsc(r['運費'] || '')}"></div>
      ${kind === 'mini' ? `
        <div><label>銷售獎金</label><input class="rInp bn-in" data-f="獎金" type="number" inputmode="decimal" value="${sEsc(r['獎金'] ?? '')}" placeholder="0"></div>
        <div><label>應收貨款</label><input class="rInp bn-in" data-f="應收貨款" type="number" inputmode="decimal" value="${sEsc(r['應收貨款'] ?? '')}" placeholder="${grossOf(r)}"></div>` : ''}
      ${kind === 'mini' ? `<div><label>收款方式</label>
        <select class="rSel" data-f="收款方式">${optsKeep(SALES.MINI_COLLECT, miniCollectOf(r))}</select></div>` : ''}
      <div><label>結帳狀態</label><select class="rSel" data-f="結帳狀態">${opts(SALES.PAY, r['結帳狀態'])}</select></div>
      <div><label>結帳日</label><input class="rInp" data-f="結帳日" type="date" value="${sEsc(r['結帳日'] || '')}"></div>
    </div>
    ${String(r['庫存狀態'] || '').startsWith('不扣')
      ? `<div class="note">🚫 這筆<b>${sEsc(r['庫存狀態'])}</b>，沒有動到庫存。貨到再出貨，作廢或退貨時庫存也不會變。</div>` : ''}
    ${returned ? `<div class="note">↩ 這筆已經<b>退貨入庫</b>，庫存已經加回去了。</div>` : ''}
    <div class="rec-foot">
      <span class="meta">${r['結帳確認者'] ? '結帳確認：' + sEsc(r['結帳確認者']) : ''}</span>
      <button class="btn btn-sm" data-recsave="1">儲存變更</button>
      ${returned || voided2 ? '' : `<button class="btn btn-sm" data-recedit="1">✎ 改單</button>`}
      ${canReturn ? `<button class="btn btn-sm btn-danger" data-recreturn="1">↩ 退貨入庫</button>` : ''}
      ${canVoid ? `<button class="btn btn-sm btn-danger" data-recvoid="1">🗑 訂單作廢</button>` : ''}
      ${canClose ? `<button class="btn btn-sm btn-ok" data-recclose="1">✓ 完成並收起</button>` : ''}
    </div></div>`;
}

function wireRecv(kind) {
  document.querySelectorAll('.rec-card').forEach(card => {
    const id = card.dataset.id;
    const r = SALE.rows[kind].find(x => x.id === id);
    const patch = {};
    card.querySelectorAll('.rSel, .rInp').forEach(el => {
      const ev = el.tagName === 'SELECT' ? 'onchange' : 'oninput';
      el[ev] = e => { patch[el.dataset.f] = e.target.value; };
    });
    // 小賣：銷貨金額 − 獎金 = 應收貨款。填任一格，另一格自動補上，
    // 兩個都會一起存回試算表，之後看哪一欄都對得起來。
    if (kind === 'mini' && r) {
      const gross = grossOf(r);
      const bn = card.querySelector('.rInp[data-f="獎金"]');
      const nt = card.querySelector('.rInp[data-f="應收貨款"]');
      const clamp = v => Math.min(Math.max(0, Math.round(Number(v) || 0)), Math.max(0, gross));
      if (bn && nt) {
        bn.oninput = e => {
          const v = clamp(e.target.value);
          patch['獎金'] = v || ''; patch['應收貨款'] = gross - v;
          nt.value = gross - v;
        };
        nt.oninput = e => {
          const v = clamp(e.target.value);
          patch['應收貨款'] = v; patch['獎金'] = (gross - v) || '';
          bn.value = (gross - v) || '';
        };
      }
    }

    // 狀態按鈕：點了直接存（連同旁邊還沒存的文字欄位一起），存完重畫，
    // 這樣按了「已寄出」之後「退貨入庫」才會馬上出現，不用先按一次儲存
    card.querySelectorAll('.pchip').forEach(b => b.onclick = async () => {
      if (b.classList.contains('on')) return;
      const fld = b.dataset.chip, val = b.dataset.val;
      // 「已收貨款」和「未結帳」是互相矛盾的，不讓它們同時存在
      if (fld === '結帳狀態' && val === '未結帳' && collectOf(r) === SALES.COLLECT_PAID) {
        return alert('這張單的收款方式是「已收貨款」，錢開單時就收到了，不能改成未結帳。\n\n'
          + '如果其實還沒收到錢，請先把收款方式改成「貨到付款」，再改結帳狀態。');
      }
      patch[fld] = val;
      card.querySelectorAll(`.pchip[data-chip="${fld}"]`).forEach(x => x.classList.toggle('on', x === b));
      // 收款方式改成「已收貨款」＝錢已經收到了，結帳狀態一起跟上
      if (fld === '收款方式' && val === SALES.COLLECT_PAID && String(r['結帳狀態']) !== '已結帳') {
        patch['結帳狀態'] = '已結帳';
        if (!r['結帳日']) patch['結帳日'] = todayStr();
        card.querySelectorAll('.pchip[data-chip="結帳狀態"]').forEach(x =>
          x.classList.toggle('on', x.dataset.val === '已結帳'));
      }
      if (patch['結帳狀態'] === '已結帳' && r['結帳狀態'] !== '已結帳') patch['結帳確認者'] = userName() + ' ' + nowStr();
      card.querySelectorAll('.pchip').forEach(x => x.disabled = true);
      try {
        await patchSale(kind, r, patch);
        await loadSales(); reRenderRecv(kind);
        toast(`${fld}改成「${b.dataset.val}」`, 'ok');
      } catch (err) {
        alert('儲存失敗：\n' + err.message);
        card.querySelectorAll('.pchip').forEach(x => x.disabled = false);
      }
    });

    const save = card.querySelector('[data-recsave]');
    if (save) save.onclick = async () => {
      if (!Object.keys(patch).length) return toast('沒有變更');
      // 小賣：收款方式改成「已收貨款」＝錢收到了，結帳狀態自動跟上
      if (kind === 'mini' && patch['收款方式'] === SALES.MINI_PAID && !paidOf(r)) {
        patch['結帳狀態'] = '已結帳';
        if (!r['結帳日']) patch['結帳日'] = todayStr();
      }
      if (patch['結帳狀態'] === '已結帳' && r['結帳狀態'] !== '已結帳') patch['結帳確認者'] = userName() + ' ' + nowStr();
      save.disabled = true; save.textContent = '儲存中…';
      try { await patchSale(kind, r, patch); await loadSales(); reRenderRecv(kind); toast('已儲存', 'ok'); }
      catch (err) { alert('儲存失敗：\n' + err.message); save.disabled = false; save.textContent = '儲存變更'; }
    };
    const ret = card.querySelector('[data-recreturn]');
    if (ret) ret.onclick = async () => {
      const plan = normPlan(parseJSON(r['庫存異動JSON'], []));
      if (!plan.length) return alert('這筆沒有庫存紀錄，無法自動入庫。');
      const ok = await confirmModal({
        title: '確認貨已經退回來了？',
        lines: `<p><b>${sEsc(r['客戶名稱'] || r['經銷名稱'] || r['銷售小賣'] || '')}</b>　${money(r['價格'])}</p>
          <p style="font-size:14px;color:var(--ink-2)">目前取貨狀態：<b>${sEsc(r['取貨狀態'])}</b>。
          按下確定後，這些貨會<b>加回原本扣的地方</b>：</p>
          <pre class="pre">${esc(planText(plan, 'unsell'))}</pre>
          <div class="alert-box">請先確認<b>貨真的回到手上、也清點過了</b>再按。按錯的話庫存會多算。</div>`,
        okText: '確定，貨已退回入庫',
        danger: true
      });
      if (!ok) return;
      ret.disabled = true; ret.textContent = '處理中…';
      try {
        await applyPlan(plan, 'unsell');
        await patchSale(kind, r, {
          狀態: SALES.RETURNED,
          庫存狀態: '已退回庫存',
          備註: (r['備註'] ? r['備註'] + ' / ' : '') + `${nowStr()} ${userName()} 退貨入庫`
        });
        await loadSales(); await loadProducts(); reRenderRecv(kind);
        toast('已退貨入庫，庫存已加回', 'ok');
      } catch (err) { alert('失敗：\n' + err.message); ret.disabled = false; ret.textContent = '↩ 退貨入庫'; }
    };

    const ed = card.querySelector('[data-recedit]');
    if (ed) ed.onclick = () => openSaleEdit(kind, r);

    const vd = card.querySelector('[data-recvoid]');
    if (vd) vd.onclick = () => voidSale(kind, r);

    const close = card.querySelector('[data-recclose]');
    if (close) close.onclick = async () => {
      const gone = String(r['狀態']) === SALES.VOID || String(r['狀態']) === SALES.RETURNED;
      const ok = await confirmModal({
        title: gone ? '把這筆收起來？' : '確認這筆已經完成？',
        lines: `<p><b>${sEsc(kind === 'dist' ? r['經銷名稱'] : r['客戶名稱'] || r['銷售小賣'])}</b>　${money(r['價格'])}　${sEsc(r['訂單日期'])}</p>
          <p style="font-size:14px;color:var(--ink-2)">${gone
            ? `目前狀態：<b>${sEsc(r['狀態'])}</b>`
            : `結帳狀態：<b>${sEsc(r['結帳狀態'])}</b>　取貨狀態：<b>${sEsc(r['取貨狀態'])}</b>`}</p>
          <div class="alert-box">收起後這筆<b>不會再顯示在應收待結和今日銷售</b>，但試算表的資料完整保留，「查詢」也查得到。${
            gone ? '庫存在作廢／退貨入庫的時候就已經處理完了，收起不會再動庫存。' : ''}</div>`,
        okText: '確定，收起'
      });
      if (!ok) return;
      try {
        await patchSale(kind, r, gone ? { 封存: '是' }
          : { 封存: '是', 結帳確認者: r['結帳確認者'] || (userName() + ' ' + nowStr()) });
        await loadSales(); reRenderRecv(kind); toast('已收起', 'ok');
      } catch (err) { alert('失敗：\n' + err.message); }
    };

    // 網路單的最後一關：會計核對完帳，按了才結案（從清單消失）
    const acct = card.querySelector('[data-recacct]');
    if (acct) acct.onclick = async () => {
      const ok = await confirmModal({
        title: '會計確認，這張單結案？',
        lines: `<p><b>${sEsc(r['客戶名稱'] || '（未填）')}</b>　${money(r['價格'])}${
            Number(r['運費']) ? `　＋運 ${money(r['運費'])}` : ''}　${sEsc(r['訂單日期'])}　${sEsc(r.id)}</p>
          <pre class="pre">寄件狀態　${sEsc(r['寄件狀態'] || '')}
取貨狀態　${sEsc(r['取貨狀態'] || '')}
結帳狀態　${sEsc(r['結帳狀態'] || '')}${rowDisc(r) ? `
折扣　　　− ${money(rowDisc(r))}（未折 ${money(Number(r['未折金額']) || (Number(r['價格']) || 0) + rowDisc(r))}）` : ''}
應收合計　${money(owedOf(r))}</pre>
          <div class="alert-box">按下去代表<b>會計已經核對過這張單的帳</b>。確認後這張單
            <b>會從「網路應收待結」消失</b>，試算表會記下確認的人和時間，「查詢」永遠查得到。<br>
            如果金額或狀態有問題，<b>先不要按</b>，請直接改單或找開單的同仁。</div>`,
        okText: '確定，會計確認結案'
      });
      if (!ok) return;
      acct.disabled = true; acct.textContent = '處理中…';
      try {
        await patchSale(kind, r, {
          會計確認: '是', 會計確認者: userName() + ' ' + nowStr(), 封存: '是',
          結帳確認者: r['結帳確認者'] || (userName() + ' ' + nowStr())
        });
        await loadSales(); reRenderRecv(kind); toast('已會計確認，這張單結案', 'ok');
      } catch (err) {
        alert('失敗：\n' + err.message);
        acct.disabled = false; acct.textContent = '✅ 會計確認（結案）';
      }
    };
  });
}

/** 訂單作廢：庫存原路退回，那筆標成「已作廢」留在試算表 */
async function voidSale(kind, r) {
  const plan = normPlan(parseJSON(r['庫存異動JSON'], []));
  const who = kind === 'dist' ? r['經銷名稱'] : kind === 'mini' ? r['銷售小賣'] : r['客戶名稱'];
  const ok = await confirmModal({
    title: '確認作廢這張訂單？',
    lines: `<p><b>${sEsc(who || '')}</b>　${money(r['價格'])}　${sEsc(r['訂單日期'])}　${sEsc(r.id)}</p>
      <pre class="pre">${esc(r['訂單內容'] || '')}</pre>
      ${plan.length
        ? `<p style="font-size:14px;color:var(--ink-2)">當初扣掉的貨會<b>原路加回去</b>：</p>
           <pre class="pre">${esc(planText(plan, 'unsell'))}</pre>`
        : `<div class="alert-box">這張單<b>本來就沒扣庫存</b>${r['庫存狀態'] ? `（${sEsc(r['庫存狀態'])}）` : ''}，作廢只是把這筆營收作廢，庫存不會變。</div>`}
      <div class="alert-box">作廢後這筆會標成「已作廢」<b>留在試算表裡</b>，不會消失，也不會再算進業績。
        已經寄出去的單請改用「↩ 退貨入庫」。</div>`,
    okText: '確定，作廢這張單',
    danger: true
  });
  if (!ok) return;
  try {
    if (plan.length) await applyPlan(plan, 'unsell');
    await patchSale(kind, r, {
      狀態: SALES.VOID,
      // 作廢的單一定還沒寄出（已寄出的只能走「退貨入庫」），
      // 把寄件狀態也標起來，撿貨那一頁才不會有人照著「未寄出」去寄
      寄件狀態: SALES.SHIP_VOID,
      庫存狀態: plan.length ? '已退回庫存' : (r['庫存狀態'] || ''),
      備註: (r['備註'] ? r['備註'] + ' / ' : '') + `${nowStr()} ${userName()} 訂單作廢${plan.length ? '，庫存已退回' : ''}`
    });
    await loadSales(); await loadProducts(); reRenderRecv(kind);
    toast(plan.length ? '已作廢，庫存已退回' : '已作廢', 'ok');
  } catch (err) { alert('作廢失敗：\n' + err.message); }
}

async function patchSale(kind, r, patch) {
  const t = SALE.titles[kind], data = [];
  for (const key of Object.keys(patch)) {
    const ci = SH_COL[kind][key];
    if (ci === undefined) continue;
    data.push({ range: `'${t}'!${colLetter(ci)}${r._row}`, values: [[patch[key]]] });
  }
  await writeRanges(data);
  Object.assign(r, patch);      // 本機同步，重新讀取失敗也不會顯示舊狀態
}

/* ============================ 業績報表 =================================
   來店單（ShopSales店頭銷售）按月算每個業務的業績、毛利、客單數。

   算法故意寫得很直白，出納要自己核對也查得出來：
     業績   = 這個月這個業務所有「有效」來店單的 金額 加總（金額本來就是折扣後的）
     毛利   = 業績 − 成本加總
     客單數 = 張數（一張單算一個客人）
     客單價 = 業績 ÷ 客單數

   會排除的：**只有已作廢的單**。
   收起（封存）過的單照算——收起只是不想在紀錄頁看到它，錢還是收了。
   補登單、預訂單帶過來的單也都照算，那些都是真的營收。            ========= */

/* ---- 誰看得到業績報表 -------------------------------------------------
   名單放在「Sales業務同仁list」的 **C 欄（幹部）**，填「是」的人才看得到。

   為什麼放試算表、不寫死在程式裡：這個 repo 是**公開**的（免費 GitHub Pages
   只支援公開 repo），不想把同仁的 email 放進公開的程式碼；而且要加人減人
   直接改試算表就好，不用等我改程式。

   ⚠ **這是「擋住隨手點開」，不是真正的權限控管。**
   打得開試算表的人，直接看 ShopSales店頭銷售 就有每一筆的金額和成本，
   自己也算得出來。真正的門鎖是**試算表的共用名單**。            ---- */
const ADMIN_YES = ['是', 'Y', 'YES', 'TRUE', '✓', 'V', '1', 'O'];
const isAdminFlag = v => ADMIN_YES.includes(String(v || '').trim().toUpperCase());

/**
 * 名單上這一列的職位是什麼：'full'（董事）／'self'（店長）／''（都不是）。
 * 舊資料「幹部」欄填是／Y／TRUE 的一律當董事——改標題的時候不能讓人突然沒權限。
 */
function roleOf(x) {
  const v = String((x && x.c) || '').trim();
  if (!v) return '';
  if (v === SALES.ROLE_FULL) return 'full';
  if (v === SALES.ROLE_SELF) return 'self';
  return isAdminFlag(v) ? 'full' : '';
}
/** 現在登入的人在名單上的那一列（查不到回 null） */
function myStaffRow() {
  const mail = String((S.user && S.user.email) || '').trim().toLowerCase();
  if (!mail) return null;
  return (SALE.lists.staff || []).find(x =>
    String(x.contact || '').trim().toLowerCase() === mail) || null;
}
/** 現在登入的人的職位 */
const myRole = () => roleOf(myStaffRow());
/** 名單上登記的名字（業績要比對這個，不是 Google 顯示名稱） */
const myStaffName = () => String((myStaffRow() || {}).name || '').trim();
/** 看得到業績分析嗎（董事和店長都看得到，只是看到的範圍不一樣） */
const canSeePerf = () => !!myRole();
/** 看得到全部人的業績嗎（只有董事）；店長只看自己 */
const canSeeAll = () => myRole() === 'full';
/** 可以發公告、改公告、收公告嗎——只有董事 */
const canPost = () => myRole() === 'full';

/** 這幾個不是人，是記帳用的分類。排在業務排行榜下面，不混在一起比 */
const NON_STAFF = ['公關品', '員購', '新客來店'];
const isNonStaff = n => NON_STAFF.includes(String(n || '').trim());

/** 這張單算不算業績：作廢、退貨入庫都不算 */
const perfLive = r => String(r['狀態']) !== SALES.VOID && String(r['狀態']) !== SALES.RETURNED;
/** 訂單日期的前七碼就是月份（資料都是 2026-09-18 這種格式） */
const monthOf = r => String(r['訂單日期'] || '').slice(0, 7);

/** 業績分析的通道：全部＋四個分頁 */
const PERF_KINDS = ['shop', 'online', 'mini', 'dist'];
/**
 * 這張單的業績金額。
 * 來店單的「金額」已經是扣完折扣的銷貨金額；
 * 其他三個分頁取「價格」，**運費不算業績**——成本欄裡沒有運費成本，
 * 把運費算進去會讓毛利虛增（收 100 元運費看起來像多賺 100 元）。
 */
const perfRev = (kind, r) => Number(kind === 'shop' ? r['金額'] : r['價格']) || 0;

const zero = () => ({ rev: 0, cost: 0, n: 0 });
/** 把四個分頁整理成 { 月份 → { 業務 → {rev, cost, n, by:{shop,online,mini,dist}} } } */
function perfData() {
  const out = new Map();
  PERF_KINDS.forEach(kind => {
    (SALE.rows[kind] || []).filter(perfLive).forEach(r => {
      const m = monthOf(r);
      if (!/^\d{4}-\d{2}$/.test(m)) return;          // 日期沒填或格式怪的先跳過
      const who = String(r['負責業務'] || '').trim() || '（未填）';
      if (!out.has(m)) out.set(m, new Map());
      const bag = out.get(m);
      const e = bag.get(who)
        || { who, ...zero(), by: Object.fromEntries(PERF_KINDS.map(k => [k, zero()])) };
      const rev = perfRev(kind, r), cost = Number(r['成本']) || 0;
      e.rev += rev; e.cost += cost; e.n += 1;
      e.by[kind].rev += rev; e.by[kind].cost += cost; e.by[kind].n += 1;
      bag.set(who, e);
    });
  });
  return out;
}

/** 依選到的通道，把一筆資料換成要顯示的數字（'all' 就用合計） */
const perfPick = (e, kind) => kind === 'all'
  ? { who: e.who, rev: e.rev, cost: e.cost, n: e.n }
  : { who: e.who, ...e.by[kind] };
const perfMonths = data => [...data.keys()].sort().reverse();
/** 名單上沒有的名字要標出來——通常是 Google 顯示名稱跑進來了（v4.4 以前的舊單） */
const knownStaff = n => (SALE.lists.staff || []).some(x => String(x.name || '').trim() === n);
const pct = (a, b) => (b ? Math.round(a / b * 1000) / 10 : 0);
/** 負數要寫成「−NT$300」，不是「NT$-300」——公關品的毛利本來就是負的，常常看到 */
const pfMoney = n => (Number(n) < 0 ? '−' + money(Math.abs(n)) : money(n));
const sumRows = list => list.reduce((a, e) =>
  ({ rev: a.rev + e.rev, cost: a.cost + e.cost, n: a.n + e.n }), { rev: 0, cost: 0, n: 0 });
/** 跟上個月比：回傳 +12.3 / −5.0 這種字串，沒有上個月就回空 */
function perfDelta(cur, prev) {
  if (!prev || !prev.rev) return '';
  const d = pct(cur.rev - prev.rev, prev.rev);
  return `<span class="pf-delta ${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '▲' : '▼'} ${Math.abs(d)}%</span>`;
}

function perfRow(e, best) {
  const gp = e.rev - e.cost;
  const bar = best ? Math.max(2, Math.round(e.rev / best * 100)) : 0;
  return `<tr>
    <td class="pf-who">
      <span class="nm">${sEsc(e.who)}${knownStaff(e.who) || isNonStaff(e.who) ? ''
        : '<i class="pf-warn" title="這個名字不在 Sales業務同仁list 上">⚠</i>'}</span>
      <span class="pf-bar"><i style="width:${bar}%"></i></span>
    </td>
    <td class="pf-n">${money(e.rev)}</td>
    <td class="pf-n${gp < 0 ? ' neg' : ''}">${pfMoney(gp)}<i class="pf-sub">${pct(gp, e.rev)}%</i></td>
    <td class="pf-n">${e.n}<i class="pf-sub">${money(Math.round(e.rev / (e.n || 1)))}</i></td>
  </tr>`;
}

function perfTable(list, best) {
  if (!list.length) return '';
  // 包一層可橫向捲動的殼：四個通道加起來金額位數變多，手機上塞不下時
  // 寧可讓表格自己捲，也不要把整頁撐寬
  return `<div class="pf-scroll"><table class="pf-table">
    <thead><tr><th>業務</th><th class="pf-n">業績</th><th class="pf-n">毛利 / 率</th><th class="pf-n">客單數 / 價</th></tr></thead>
    <tbody>${list.map(e => perfRow(e, best)).join('')}</tbody>
  </table></div>`;
}

function renderPerf() {
  // 分頁本來就只給幹部看，這裡再擋一次——免得有人從別的路徑跑進來
  if (!canSeePerf()) return setMode('sales');
  const host = $('perfView');
  if (!host) return;
  const data = perfData(), months = perfMonths(data);
  if (!months.length) {
    host.innerHTML = `<div class="empty">還沒有銷售資料</div>`;
    return;
  }
  if (!SALE.perfMonth || !data.has(SALE.perfMonth)) SALE.perfMonth = months[0];
  if (!SALE.perfKind) SALE.perfKind = 'all';
  const m = SALE.perfMonth, kind = SALE.perfKind;
  const kLabel = kind === 'all' ? '全部通道' : SALES.LABEL[kind];

  /* 店長只看得到自己：先把名單濾成自己那一個人，後面所有數字
     （合計、排行、通道鈕、上個月）就都只剩自己的，不用一處一處擋。 */
  const seeAll = canSeeAll();
  const meName = myStaffName();
  const mine = list => seeAll ? list : list.filter(e => String(e.who).trim() === meName);

  // 選了某個通道就只看那個通道的數字，那個通道沒單的人不列出來
  const pickAll = list => mine(list).map(e => perfPick(e, kind)).filter(e => e.n > 0);
  const all = pickAll([...data.get(m).values()]);
  const staff = all.filter(e => !isNonStaff(e.who)).sort((a, b) => b.rev - a.rev);
  const other = all.filter(e => isNonStaff(e.who)).sort((a, b) => b.rev - a.rev);
  const tot = sumRows(staff);
  const best = staff.length ? staff[0].rev : 0;

  // 上個月（照月份排序找前一個，不是硬算日曆，資料斷月也不會錯）
  const i = months.indexOf(m), prevM = months[i + 1] || null;
  const prev = prevM
    ? sumRows(pickAll([...data.get(prevM).values()]).filter(e => !isNonStaff(e.who))) : null;
  const gp = tot.rev - tot.cost;

  /* 通道鈕上直接帶當月金額，不用一個一個點進去看。
     這裡一律算「業務」的（不含公關品／員購／新客來店），
     不然按鈕上的數字跟排行榜的合計會對不起來。 */
  const monthRows = mine([...data.get(m).values()]).filter(e => !isNonStaff(e.who));
  const allTot = sumRows(monthRows);
  const byKind = Object.fromEntries(PERF_KINDS.map(k =>
    [k, sumRows(monthRows.map(e => e.by[k]))]));
  const kindBar = `<div class="pf-kinds">
    <button class="pf-k${kind === 'all' ? ' on' : ''}" data-pk="all">全部<i>${money(allTot.rev)}</i></button>
    ${PERF_KINDS.map(k => `<button class="pf-k${kind === k ? ' on' : ''}${byKind[k].n ? '' : ' zero'}"
        data-pk="${k}">${sEsc(SALES.LABEL[k])}<i>${byKind[k].n ? money(byKind[k].rev) : '—'}</i></button>`).join('')}
  </div>`;

  host.innerHTML = `
    <div class="pf-head"><h2>業績分析</h2>
      <span class="pf-tag">🔒 ${seeAll ? '董事：看全部' : '店長：只看自己'}</span></div>
    ${seeAll ? '' : `<div class="hint-row" style="margin:-4px 0 10px">
      這一頁只顯示<b>${sEsc(meName || '你')}</b>的業績，其他同仁的數字看不到。</div>`}
    <div class="pf-months">${months.slice(0, 18).map(x =>
      `<button class="pf-m${x === m ? ' on' : ''}" data-pm="${sEsc(x)}">${sEsc(x.replace('-', ' / '))}</button>`).join('')}</div>
    ${kindBar}

    <div class="pf-sum">
      <div class="pf-big"><span class="lb">業績<i>${sEsc(kLabel)}</i></span><b>${money(tot.rev)}</b>${perfDelta(tot, prev)}</div>
      <div class="pf-grid">
        <div><span class="lb">毛利</span><b${gp < 0 ? ' class="neg"' : ''}>${pfMoney(gp)}</b><i>${pct(gp, tot.rev)}%</i></div>
        <div><span class="lb">客單數</span><b>${tot.n}</b><i>${staff.length} 位業務</i></div>
        <div><span class="lb">客單價</span><b>${money(Math.round(tot.rev / (tot.n || 1)))}</b></div>
      </div>
      ${prevM ? `<div class="pf-prev">上個月（${sEsc(prevM)}）業績 ${money(prev.rev)}　·　毛利 ${pfMoney(prev.rev - prev.cost)}　·　${prev.n} 單</div>` : ''}
    </div>

    ${kind === 'all' ? `<div class="pf-mix">${PERF_KINDS.filter(k => byKind[k].n).map(k => {
      const x = byKind[k], g = x.rev - x.cost;
      return `<div><span class="lb">${sEsc(SALES.LABEL[k])}</span><b>${money(x.rev)}</b>
        <i>${pct(x.rev, allTot.rev)}%　毛利 ${pfMoney(g)}　${x.n} 單</i></div>`;
    }).join('')}</div>` : ''}

    <div class="sec-title">${seeAll ? '業務排行（依業績' + (kind === 'all' ? '' : '：' + sEsc(kLabel)) + '）'
      : '我的業績明細' + (kind === 'all' ? '' : '：' + sEsc(kLabel))}</div>
    ${staff.length ? perfTable(staff, best) : `<div class="empty">這個月沒有${sEsc(kLabel)}的單</div>`}

    ${seeAll && other.length ? `<div class="sec-title">非業務（記帳分類，不列入排行）</div>
      ${perfTable(other, best)}
      <div class="hint-row" style="margin-top:-2px">公關品、員購這類單有成本沒有相對的營收，<b>毛利會是負的</b>，那是正常的。</div>` : ''}

    ${seeAll && staff.some(e => !knownStaff(e.who)) ? `<div class="warn-box" style="margin-top:14px">
      ⚠ 有 <b>${staff.filter(e => !knownStaff(e.who)).map(e => sEsc(e.who)).join('、')}</b>
      不在「Sales業務同仁list」上。<br>
      <span style="font-weight:400;font-size:13px">多半是 v4.4 以前把 Google 帳號的顯示名稱寫進去了（例如 Mini Hsu 其實是小美），
      這些業績沒有算到本人頭上。請到試算表把負責業務改成名單上的名字，或是把這個人加進名單。</span></div>` : ''}

    <div class="pf-note">
      <b>怎麼算的</b>
      <p><b>來店、網路、小賣、經銷四個分頁都算</b>，依<b>訂單日期</b>歸月份。
      上面那排鈕可以只看其中一個通道，「全部」就是四個加起來。<br>
      業績：來店取<b>金額</b>（已經扣掉折扣）；網路／小賣／經銷取<b>價格</b>，
      <b>運費不算業績</b>——成本欄裡沒有運費成本，把運費算進去毛利會虛增。<br>
      毛利＝業績 − 成本；客單數＝單數；客單價＝業績 ÷ 單數。<br>
      <b>已作廢、已退貨入庫的單都不算</b>。收起（封存）過的單<b>照算</b>——收起只是不想在紀錄頁看到，
      錢還是收了。補登單、預訂單帶過來的單也都照算。</p>
    </div>`;

  host.querySelectorAll('.pf-m').forEach(b => b.onclick = () => {
    SALE.perfMonth = b.dataset.pm;
    renderPerf();
  });
  host.querySelectorAll('.pf-k').forEach(b => b.onclick = () => {
    SALE.perfKind = b.dataset.pk;
    renderPerf();
  });
  // 表格真的塞不下才提示可以左右滑——塞得下就不要多一行廢話
  host.querySelectorAll('.pf-scroll').forEach(d => {
    if (d.scrollWidth <= d.clientWidth + 1) return;
    const h = document.createElement('div');
    h.className = 'pf-swipe';
    h.textContent = '← 表格可以左右滑，右邊還有「客單數 / 價」';
    d.insertAdjacentElement('afterend', h);
  });
}

/* ----------------------------- 查詢 ------------------------------------ */
function renderQuery() {
  SALE.view = 'query';
  const q = SALE.query || (SALE.query = { from: '', to: '', kind: '全部', kw: '', staff: '' });
  $('salesView').innerHTML = backBar('查詢') + `
    <div class="rec-card">
      <div class="st-grid">
        <div><label>從</label><input type="date" id="qFrom" value="${q.from}"></div>
        <div><label>到</label><input type="date" id="qTo" value="${q.to}"></div>
        <div><label>單別</label><select id="qKind">${opts(['全部'].concat(Object.values(SALES.LABEL)), q.kind)}</select></div>
        <div><label>負責業務</label><select id="qStaff">${opts([''].concat(staffNames()), q.staff)}</select></div>
        <div style="grid-column:1/-1"><label>關鍵字（客戶／經銷／小賣／單號／品項）</label>
          <input id="qKw" value="${sEsc(q.kw)}" placeholder="留空就不篩"></div>
      </div>
      <div class="rec-foot"><span class="meta"></span>
        <button class="btn btn-primary btn-sm" id="qRun">查詢</button></div>
    </div>
    <div id="qResult"></div>`;
  const upd = () => {
    q.from = $('qFrom').value; q.to = $('qTo').value; q.kind = $('qKind').value;
    q.staff = $('qStaff').value; q.kw = $('qKw').value;
  };
  ['qFrom', 'qTo', 'qKind', 'qStaff', 'qKw'].forEach(id => { $(id).onchange = upd; $(id).oninput = upd; });
  $('qRun').onclick = () => { upd(); runQuery(); };
  runQuery();
}

function runQuery() {
  const q = SALE.query, kw = q.kw.trim().toLowerCase();
  let out = [];
  for (const k of Object.keys(SH_HEAD)) {
    if (q.kind !== '全部' && SALES.LABEL[k] !== q.kind) continue;
    SALE.rows[k].forEach(r => {
      const d = String(r['訂單日期'] || '');
      if (q.from && d < q.from) return;
      if (q.to && d > q.to) return;
      if (q.staff && r['負責業務'] !== q.staff) return;
      if (kw) {
        const hay = [r.id, r['客戶名稱'], r['經銷名稱'], r['銷售小賣'], r['品項明細'], r['訂單內容'], r['備註']]
          .join(' ').toLowerCase();
        if (!hay.includes(kw)) return;
      }
      out.push(r);
    });
  }
  out.sort((a, b) => String(b['訂單日期']).localeCompare(String(a['訂單日期'])));
  const dead = r => String(r['狀態']) === SALES.VOID || String(r['狀態']) === SALES.RETURNED;
  const sum = out.filter(r => !dead(r)).reduce((s, r) => s + (Number(r['金額'] || r['價格']) || 0), 0);
  const nDead = out.filter(dead).length;
  $('qResult').innerHTML = `<div class="sec-title">共 ${out.length} 筆　·　合計 ${money(sum)}${nDead ? `（不含 ${nDead} 筆作廢／退貨）` : ''}</div>` +
    (out.length ? out.slice(0, 200).map(r => `<div class="rec-card${dead(r) ? ' is-void' : ''}">
        <div class="rec-top">
          <span class="tag tag-order">${SALES.LABEL[r._kind]}</span>
          ${dead(r) ? `<span class="tag tag-cancel">${sEsc(r['狀態'])}</span>` : ''}
          <span class="who2">${sEsc(r['客戶名稱'] || r['經銷名稱'] || r['銷售小賣'] || r['門市'] || '')}</span>
          <span class="amt">${money(r['金額'] || r['價格'])}</span></div>
        <div class="rec-meta">${sEsc(r['訂單日期'])}　·　${sEsc(r['負責業務'] || '—')}　·　${sEsc(r.id)}
          ${r['結帳狀態'] ? '　·　' + sEsc(r['結帳狀態']) : ''}${String(r['封存']) === '是' ? '　·　已收起' : ''}</div>
        <div class="rec-items">${itemLines(r, isRetRow(r))}</div>
      </div>`).join('')
      : `<div class="empty">沒有符合的訂單</div>`);
}

/* ========================= 品項健檢 =====================================
   把「還沒結案」的單子一張一張拿去跟現在的庫存表對，看名稱還認不認得出來。
   產品在庫存表被改名或刪掉之後，舊單子上記的名稱就會對不上；
   v2.9 之後對不上的單會被擋住不給改，所以要有地方一次看完是哪幾張。     */

/** 這個品項現在對得上嗎？exact＝一字不差｜fuzzy＝只差空白或大小寫｜none＝找不到 */
function matchKind(i) {
  if (!i) return 'none';
  if (!i.name) return (i.row && S.products.byRow.get(i.row)) ? 'row' : 'none';
  const list = S.products.byName.get(i.name);
  if (list && list.some(x => String(x.spec || '') === String(i.spec || ''))) return 'exact';
  return findProduct(i) ? 'fuzzy' : 'none';
}

/** 要健檢的單：留言板還在待處理的，加上銷售四種還沒收起、還有效的 */
function healthTargets() {
  const out = [];
  (S.board || []).forEach(r => {
    if (String(r['狀態']) !== STATUS.OPEN) return;
    const items = parseJSON(r['品項JSON'], []);
    if (items.length) out.push({ kind: r['類型'], id: r.id, who: r['客戶名稱'] || r['門市'] || '',
                                 date: r['取貨日期'] || '', items });
  });
  for (const k of Object.keys(SH_HEAD)) {
    unsettled(k).forEach(r => {
      if (!liveOrder(r)) return;
      const items = parseJSON(r['品項JSON'], []);
      if (items.length) out.push({ kind: SALES.LABEL[k] + '銷售', id: r.id,
        who: r['客戶名稱'] || r['經銷名稱'] || r['銷售小賣'] || r['門市'] || '',
        date: r['訂單日期'] || '', items });
    });
  }
  return out;
}

function renderHealth() {
  SALE.view = 'health';
  const orders = healthTargets();
  const bad = [], warn = [];
  const badItems = new Map(), warnItems = new Map();   // 「名稱 規格」→ 有幾張單用到

  orders.forEach(o => {
    const g = o.items.filter(i => matchKind(i) === 'none');
    const f = o.items.filter(i => matchKind(i) === 'fuzzy');
    if (g.length) { bad.push({ ...o, hit: g }); g.forEach(i => {
      const k = `${i.name || '（沒有名稱）'} ${i.spec || ''}`.trim();
      badItems.set(k, (badItems.get(k) || 0) + 1); }); }
    else if (f.length) { warn.push({ ...o, hit: f }); f.forEach(i => {
      const k = `${i.name} ${i.spec || ''}`.trim();
      warnItems.set(k, (warnItems.get(k) || 0) + 1); }); }
  });

  const card = (o, cls) => `<div class="rec-card${cls}">
    <div class="rec-top">
      <span class="tag tag-order">${sEsc(o.kind)}</span>
      <span class="who2">${sEsc(o.who || '—')}</span>
      <span class="amt" style="font-size:13px;font-weight:400;color:var(--ink-3)">${sEsc(o.date)}</span>
    </div>
    <div class="rec-meta">${sEsc(o.id)}</div>
    <div class="rec-items">${o.hit.map(i =>
      `${sEsc(i.name || '（沒有名稱）')} ${sEsc(i.spec || '')} ×${i.qty}`).join('<br>')}</div>
  </div>`;

  const tally = (m, label) => m.size
    ? `<div class="sec-title">${label}</div>
       <div class="day-list">${[...m.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) =>
         `<div class="day-row"><span class="nm">${sEsc(k)}</span>
            <span class="mn">${n} 張單</span></div>`).join('')}</div>` : '';

  $('salesView').innerHTML = backBar('資料庫品項健檢') + `
    <div class="perf">
      <div class="perf-top">
        <span class="lb">檢查了 ${orders.length} 張還沒結案的單<i>留言板待處理 ＋ 銷售未收起</i></span>
        <span class="amt" style="color:${bad.length ? 'var(--bad)' : 'var(--ok)'}">${
          bad.length ? bad.length + ' 張有問題' : '全部正常'}</span>
      </div>
      ${warn.length ? `<div class="perf-row"><span class="pk">提醒</span>
        <span class="pv"><i class="wrap">${warn.length} 張的名稱只差空白或大小寫，系統會自動對回來，但建議把庫存表的寫法統一</i></span></div>` : ''}
    </div>` +
    (bad.length ? `<div class="sec-title">❌ 找不到品項（這幾張現在不能改單）</div>
        <div class="hint-row" style="margin-bottom:10px">產品在庫存表被改名或刪掉了。
          把庫存表的「產品名稱／產品規格」改回下面這些字，這幾張單就會恢復正常；
          或是在單子上把該品項刪掉、重新選一次。</div>
        ${bad.map(o => card(o, ' chk-bad')).join('')}
        ${tally(badItems, '要在庫存表補回來的名稱')}` : '')
    +
    (warn.length ? `<div class="sec-title">⚠️ 名稱只差空白／大小寫（還是能用）</div>
        ${warn.map(o => card(o, ' chk-warn')).join('')}
        ${tally(warnItems, '建議統一寫法的名稱')}` : '')
    +
    (!bad.length && !warn.length
      ? `<div class="empty">所有還沒結案的單，品項都跟庫存表對得起來 🎉</div>` : '');
}

/* ========================= 本日營業結束（日結） =========================
   每間門市各自結自己的一天。按下去之後：
   ① 這間店的來店單預設日期跳到隔天（還是可以手動改回來）
   ② 來店銷售紀錄在那一天下面畫一條分隔線，把每天的單分開
   ③ 最上面顯示當天的簡易報表（筆數／金額／現金／匯款／毛利）
   紀錄寫在 DayClose日結 分頁，換裝置、換人登入都看得到。             */

const dayAdd = (ymd, n) => {
  const [y, m, d] = String(ymd).split('-').map(Number);
  const t = new Date(y, m - 1, d + n), p = x => String(x).padStart(2, '0');
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}`;
};

/** 這間門市最後結束的營業日（沒結過就是空字串） */
function lastClosedDay(store) {
  return (SALE.closes || [])
    .filter(c => c['門市'] === store)
    .reduce((a, c) => (String(c['營業日']) > a ? String(c['營業日']) : a), '');
}
/** 這間門市「現在正在做的那一天」：結到今天或以後，就從隔天算起 */
function openDay(store) {
  const last = lastClosedDay(store);
  return (last && last >= todayStr()) ? dayAdd(last, 1) : todayStr();
}
const closeOf = (store, day) =>
  (SALE.closes || []).find(c => c['門市'] === store && String(c['營業日']) === String(day)) || null;

/** 這間門市今天已經按過「本日營業結束」了嗎（還沒跨日又來客人的情況） */
function closedToday(store) {
  const last = lastClosedDay(store);
  return !!(last && last >= todayStr());
}

/**
 * 已經結帳、但還沒跨日又來客人：讓同事自己選這張單算哪一天。
 * 以前是直接幫他決定（算隔天），而且是「打開表單的當下」就決定好，
 * 中間別人按了結帳也不會重算——結果會悄悄塞進已經結帳的那一天。
 */
function dayChoiceBlock() {
  const f = SALE.form;
  if (f.kind !== 'shop' || f.ret || f.editRow) return '';
  if (!closedToday(f.store)) return '';
  const today = todayStr(), next = openDay(f.store);
  const rec = closeOf(f.store, lastClosedDay(f.store));
  const when = rec ? (String(rec['結束時間'] || '').split(' ')[1] || '') : '';
  const who = rec ? String(rec['結束者'] || '') : '';
  const chip = (d, sub) => `<button class="chip${f.date === d ? ' on' : ''}" data-dayc="${sEsc(d)}">
      ${sEsc(d)}<i>${sub}</i></button>`;
  return `<div class="field">
    <label>這張單算哪一個營業日？ <span class="req">*</span></label>
    <div class="alert-box">⚠ <b>${sEsc(f.store)}</b> 今天（${sEsc(today)}）已經結帳了
      ${when ? `—— <b>${sEsc(when)}</b>${who ? '　' + sEsc(who) : ''} 按的「本日營業結束」` : ''}。</div>
    <div class="chips big-chips day-chips" id="dayChips">
      ${chip(next, '新的營業日')}
      ${chip(today, '併進已結帳那天')}
    </div>
    <div class="hint-row${f.date === today ? ' warn' : ''}">${f.date === today
      ? '算進今天的話，<b>今天的日結數字會對不上</b>——日結是按下去當下的快照，不會自己補。'
        + '要讓它對得上，到「今日營業」按<b>取消日結</b>再結一次就好。'
      : '算進新的營業日，今天已經結好的數字不會被動到。'}</div>
  </div>`;
}

/** 某間門市某一天的來店單統計（作廢的不算） */
function dayStats(store, day) {
  const rows = SALE.rows.shop.filter(r =>
    r['門市'] === store && String(r['訂單日期']) === String(day) && !shopVoided(r));
  const sum = (f, pick) => rows.reduce((a, r) =>
    a + ((!pick || payWayOf(r) === pick) ? (Number(r[f]) || 0) : 0), 0);
  return {
    n: rows.length, amount: sum('金額'), cost: sum('成本'),
    disc: rows.reduce((a, r) => a + rowDisc(r), 0),
    cash: sum('金額', '現金'), bank: sum('金額', '匯款'),
    voided: SALE.rows.shop.filter(r =>
      r['門市'] === store && String(r['訂單日期']) === String(day) && shopVoided(r)).length
  };
}

/** 來店銷售紀錄最上面：每間門市今天做到哪裡 ＋ 結束營業按鈕 */
function todayPanel() {
  return `<div class="day-panel">${CONFIG.STORES.map(st => {
    const store = st.label;
    const next = openDay(store);                 // 下一張單會用的日期
    const closed = next > todayStr();            // 今天已經結掉了
    const day = closed ? dayAdd(next, -1) : next;   // 卡片上顯示的那一天
    const d = dayStats(store, day), done = closeOf(store, day);
    return `<div class="dp-card${done ? ' closed' : ''}">
      <div class="dp-top">
        <span class="nm">${sEsc(store)}</span>
        <span class="dy">${sEsc(day)}${done ? `<i>　下一個營業日 ${sEsc(next)}</i>` : ''}</span>
      </div>
      <div class="dp-num"><b>${money(d.amount)}</b><span>${d.n} 筆</span></div>
      <div class="dp-split">
        <span>現金 <b>${money(d.cash)}</b></span>
        <span>匯款 <b>${money(d.bank)}</b></span>
        ${d.disc ? `<span class="v">折扣 −${money(d.disc)}</span>` : ''}
        ${d.voided ? `<span class="v">作廢 ${d.voided} 筆</span>` : ''}
      </div>
      <div class="dp-foot">
        ${done
          ? `<span class="ok">✓ 已結束　${sEsc(String(done['結束時間']).slice(5))}　${sEsc(done['結束者'])}</span>
             <button class="btn btn-sm" data-reopen="${sEsc(store)}">↩ 取消日結</button>`
          : `<button class="btn btn-sm btn-ok" data-close="${sEsc(store)}"${d.n ? '' : ' disabled title="今天還沒有來店單"'}>🔒 本日營業結束</button>`}
      </div>
    </div>`;
  }).join('')}</div>`;
}

/** 日結按鈕可能在首頁、也可能在來店銷售紀錄，按完要重畫當下這一頁 */
function redrawAfterClose() {
  if (SALE.view === 'shoplog') return renderShopLog();
  SALE.view = 'home';
  return renderSales();
}

async function closeDay(store) {
  const day = openDay(store), d = dayStats(store, day);
  const ok = await confirmModal({
    title: `${store}　${day}　本日營業結束？`,
    lines: `<pre class="pre">筆數　${d.n} 筆${d.voided ? `（另有 ${d.voided} 筆已作廢，不計入）` : ''}
營業額　${money(d.amount)}${d.disc ? `（已扣折扣 ${money(d.disc)}）` : ''}
　現金　${money(d.cash)}
　匯款　${money(d.bank)}</pre>
      <div class="alert-box">結束之後，<b>${sEsc(store)}</b> 的新增來店銷售單預設日期會變成
        <b>${sEsc(dayAdd(day, 1))}</b>（還是可以手動改回來），紀錄上也會畫一條分隔線。
        按錯了可以再按「↩ 取消日結」。</div>`,
    okText: '確定，結束本日'
  });
  if (!ok) return;
  try {
    const v = new Array(CLOSE_HEAD.length).fill('');
    const set = (k, x) => { v[CLOSE_HEAD.indexOf(k)] = x; };
    set('id', 'C' + Date.now().toString(36).toUpperCase());
    set('門市', store); set('營業日', day); set('結束時間', nowStr()); set('結束者', userName());
    set('筆數', d.n); set('金額', d.amount); set('成本', d.cost);
    set('現金', d.cash); set('匯款', d.bank);
    await appendRow(SALES.CLOSE_SHEET, v);
    await loadSales(); redrawAfterClose();
    toast(`${store} ${day} 已結束營業`, 'ok');
  } catch (err) { alert('失敗：\n' + err.message); }
}

async function reopenDay(store) {
  const last = lastClosedDay(store);
  const rec = last ? closeOf(store, last) : null;
  if (!rec) return;
  const ok = await confirmModal({
    title: '取消日結？',
    lines: `<p><b>${sEsc(store)}</b>　${sEsc(rec['營業日'])}　${money(rec['金額'])}　${rec['筆數']} 筆</p>
      <div class="alert-box">取消後這一天會變回「還在營業」，新增來店單的預設日期也會跳回
        <b>${sEsc(rec['營業日'])}</b>。銷售資料完全不受影響，只是把日結那一筆標成取消。</div>`,
    okText: '確定，取消日結'
  });
  if (!ok) return;
  try {
    const col = colLetter(CLOSE_HEAD.indexOf('備註'));
    await writeRanges([{ range: `'${SALES.CLOSE_SHEET}'!${col}${rec._row}`,
      values: [[`${nowStr()} ${userName()} 取消日結`]] }]);
    const idCol = colLetter(CLOSE_HEAD.indexOf('id'));
    await writeRanges([{ range: `'${SALES.CLOSE_SHEET}'!${idCol}${rec._row}`, values: [['']] }]);
    await loadSales(); redrawAfterClose();
    toast('已取消日結', 'ok');
  } catch (err) { alert('失敗：\n' + err.message); }
}

/* ========================= 庫存（只有董事看得到） =======================
   平常是唯讀的，要改數字得先開「修改庫存模式」——不是一進來就能改，
   免得在手機上滑一滑不小心改到。改完會先給你看「改前 → 改後」，
   按了確定才寫回試算表，而且每一格都會記一筆到「StockLog庫存修改」。

   ⚠ 公式格一律跳過不寫（例如總數如果是 =D+E+F+G）。
      蓋掉公式等於把那一列的自動計算砍掉，之後每一筆進出都要手改。   */

const STOCK_LOG_SHEET = 'StockLog庫存修改';
const STOCK_LOG_HEAD = ['id', '時間', '修改者', '分類', '產品名稱', '產品規格',
                        '欄位', '改前', '改後', '差額', '說明'];
const STOCK_LOG_LAST = 'K';

/** 庫存頁要顯示／可以編輯的那幾欄，照試算表的順序 */
const stkCols = () => [
  // 標題用短名（三重／西門），不然手機橫的擠不下六欄
  ...CONFIG.STORES.map(s => ({ col: s.col, label: srcLabel(s.col), full: s.label })),
  { col: CONFIG.H.reserve, label: '預定', full: '預定專區' },
  { col: CONFIG.H.warehouse, label: '總倉', full: '總倉數量' }
];

function stkState() {
  if (!SALE.stk) SALE.stk = { q: '', cat: '全部', edit: false, dirty: {} };
  return SALE.stk;
}
const stkKey = (row, col) => row + '\u0000' + col;
const stkDirtyCount = () => Object.keys(stkState().dirty).length;

/** 目前畫面上要列出來的品項 */
function stkRows() {
  const st = stkState(), q = normHead(st.q).toLowerCase();
  return (S.products.rows || []).filter(p => {
    if (st.cat !== '全部' && p.cat !== st.cat) return false;
    if (!q) return true;
    return normHead(p.name).toLowerCase().includes(q)
      || normHead(p.spec).toLowerCase().includes(q)
      || normHead(p.cat).toLowerCase().includes(q);
  });
}

function renderStock() {
  if (!canSeeAll()) return setMode('sales');
  const host = $('stockView');
  if (!host) return;
  const st = stkState();
  const cols = stkCols();
  const all = stkRows();
  const rows = all.slice(0, 300);          // 一次畫太多手機會卡，超過的請用搜尋縮小
  const cats = ['全部'].concat(S.products.cats || []);
  const n = stkDirtyCount();

  host.innerHTML = `
    <div class="pf-head"><h2>庫存</h2>
      <span class="pf-tag">🔒 只有${sEsc(SALES.ROLE_FULL)}看得到</span></div>

    <input id="stkQ" type="search" value="${sEsc(st.q)}" placeholder="搜尋產品名稱或規格…" autocomplete="off">
    <div class="stk-bar">
      <button class="btn btn-sm${st.edit ? ' btn-danger' : ''}" id="stkEdit">
        ${st.edit ? '🔓 修改模式（開啟中）' : '🔒 修改庫存模式'}</button>
      <button class="btn btn-sm btn-primary" id="stkNew">＋ 新增品項</button>
    </div>
    ${st.edit
      ? `<div class="alert-box">🔓 <b>修改模式開啟中</b>　直接點數字就能改。改完按下面的「儲存」才會寫回試算表。<br>
          <span style="font-weight:400;font-size:13px">這裡是<b>直接設定成新的數字</b>，不是加減。
          盤點對不上、或是要修正錯誤才用；正常進出貨請走銷售單和備貨單，才有紀錄可查。</span></div>`
      : `<div class="hint-row">目前是<b>唯讀</b>。要改數字請先按「🔒 修改庫存模式」。</div>`}

    <div class="cats-row">${cats.map(c =>
      `<button class="cat${c === st.cat ? ' on' : ''}" data-stkcat="${sEsc(c)}">${sEsc(c)}</button>`).join('')}</div>

    <div class="stk-meta">共 <b>${all.length}</b> 個品項${
      all.length > rows.length ? `　·　只畫前 ${rows.length} 個，請用搜尋縮小範圍` : ''}
      <span class="stk-swipe">　·　表格可以左右滑</span></div>

    <div class="stk-scroll"><table class="stk-table${st.edit ? ' editing' : ''}">
      <thead><tr><th>品項</th>${cols.map(c =>
        `<th class="n" title="${sEsc(c.full || c.label)}">${sEsc(c.label)}</th>`).join('')}
        <th class="n">總數</th></tr></thead>
      <tbody>${rows.map(p => stkRow(p, cols, st)).join('')}</tbody>
    </table></div>
    ${rows.length ? '' : '<div class="empty">找不到符合的品項</div>'}

    ${st.edit ? `<div class="stk-save${n ? ' has' : ''}">
      <span>${n ? `<b>${n}</b> 格有變更` : '還沒有任何變更'}</span>
      <span class="sp">
        <button class="btn btn-sm" id="stkCancel"${n ? '' : ' disabled'}>放棄變更</button>
        <button class="btn btn-sm btn-primary" id="stkSave"${n ? '' : ' disabled'}>儲存並寫回試算表</button>
      </span></div>` : ''}

    <div class="pf-note"><b>這一頁在做什麼</b>
      <p>直接看和改 <b>${sEsc(S.productTitle)}</b> 的庫存數字。平常唯讀，開了修改模式才能動。<br>
      <b>有公式的格子會跳過不寫</b>（例如總數是 <code>=D+E+F+G</code> 的話）——蓋掉公式等於把那一列的自動計算砍掉。<br>
      每改一格都會記一筆到 <b>${sEsc(STOCK_LOG_SHEET)}</b>：誰、什麼時候、哪一格、從多少改成多少。</p></div>`;
  wireStock();
}

function stkRow(p, cols, st) {
  const tot = cols.reduce((a, c) => a + (Number(p.nums[c.col]) || 0), 0);
  return `<tr>
    <td class="stk-nm"><b>${sEsc(p.name)}</b>${p.spec ? `<i>${sEsc(p.spec)}</i>` : ''}</td>
    ${cols.map(c => {
      const key = stkKey(p.sheetRow, c.col);
      const cur = st.dirty[key];
      const was = Number(p.nums[c.col]) || 0;
      const isF = !!p.formula[c.col];
      if (!st.edit) return `<td class="n${was <= 0 ? ' zero' : ''}">${was}</td>`;
      if (isF) return `<td class="n fx" title="這一格是公式，不能在這裡改">${was}<i>公式</i></td>`;
      return `<td class="n"><input class="stk-in${cur !== undefined ? ' dirty' : ''}" type="number"
        inputmode="numeric" step="1" value="${cur !== undefined ? cur : was}"
        data-row="${p.sheetRow}" data-col="${sEsc(c.col)}" data-was="${was}"></td>`;
    }).join('')}
    <td class="n tot">${tot}</td>
  </tr>`;
}

function wireStock() {
  const st = stkState();
  const q = $('stkQ');
  if (q) {
    let t = null;
    q.oninput = e => { st.q = e.target.value; clearTimeout(t); t = setTimeout(renderStock, 150); };
  }
  document.querySelectorAll('#stockView [data-stkcat]').forEach(b => b.onclick = () => {
    st.cat = b.dataset.stkcat; renderStock();
  });
  const ed = $('stkEdit');
  if (ed) ed.onclick = async () => {
    if (st.edit && stkDirtyCount()) {
      if (!await confirmModal({ title: '還有沒存的變更', danger: true,
        lines: `<p>有 <b>${stkDirtyCount()}</b> 格改了還沒儲存，關掉修改模式會<b>全部放棄</b>。</p>`,
        okText: '確定，放棄變更' })) return;
    }
    st.edit = !st.edit; st.dirty = {}; renderStock();
  };
  const nw = $('stkNew');
  if (nw) nw.onclick = openNewProduct;
  document.querySelectorAll('#stockView .stk-in').forEach(el => el.oninput = () => {
    const key = stkKey(+el.dataset.row, el.dataset.col);
    const was = Number(el.dataset.was) || 0;
    const now = Math.round(Number(el.value));
    if (el.value === '' || isNaN(now) || now === was) delete st.dirty[key];
    else st.dirty[key] = now;
    el.classList.toggle('dirty', st.dirty[key] !== undefined);
    const bar = document.querySelector('#stockView .stk-save');
    if (bar) {
      const n = stkDirtyCount();
      bar.classList.toggle('has', !!n);
      bar.querySelector('span').innerHTML = n ? `<b>${n}</b> 格有變更` : '還沒有任何變更';
      bar.querySelectorAll('button').forEach(b => b.disabled = !n);
    }
  });
  const cancel = $('stkCancel');
  if (cancel) cancel.onclick = () => { st.dirty = {}; renderStock(); };
  const save = $('stkSave');
  if (save) save.onclick = saveStock;
}

/** 把這次的變更整理成一筆一筆，好讓人核對、也好寫 log */
function stkChanges() {
  const st = stkState(), out = [];
  Object.keys(st.dirty).forEach(key => {
    const [rowS, col] = key.split('\u0000');
    const p = S.products.byRow.get(+rowS);
    if (!p) return;
    const was = Number(p.nums[col]) || 0, now = st.dirty[key];
    if (was === now) return;
    out.push({ p, col, was, now, diff: now - was });
  });
  return out.sort((a, b) => a.p.sheetRow - b.p.sheetRow);
}

async function saveStock() {
  const list = stkChanges();
  if (!list.length) return;
  const cols = S.products.cols, title = S.productTitle;

  const ok = await confirmModal({
    title: `確認把這 ${list.length} 格寫回庫存表？`,
    lines: `<p style="font-size:14px;color:var(--ink-2)">改前 → 改後：</p>
      <pre class="pre">${esc(list.map(c =>
        `・${c.p.label}　${srcLabel(c.col)}　${c.was} → ${c.now}　(${c.diff > 0 ? '+' : ''}${c.diff})`
      ).join('\n'))}</pre>
      <div class="alert-box">這是<b>直接設定成新的數字</b>，不是加減，也<b>不會</b>產生任何銷售單或備貨單。<br>
        <span style="font-weight:400;font-size:13px">每一格都會記一筆到「${sEsc(STOCK_LOG_SHEET)}」，
        記下是 <b>${sEsc(userName())}</b> 改的。</span></div>`,
    okText: '確定，寫回去'
  });
  if (!ok) return;

  const btn = $('stkSave');
  if (btn) { btn.disabled = true; btn.textContent = '寫入中…'; }
  try {
    // 1) 寫庫存表。公式格在畫面上就擋掉了，這裡再擋一次
    const data = [];
    const touched = new Set();
    for (const c of list) {
      if (c.p.formula[c.col]) continue;
      if (cols[c.col] === undefined) continue;
      data.push({ range: `'${title}'!${colLetter(cols[c.col])}${c.p.sheetRow}`, values: [[c.now]] });
      touched.add(c.p.sheetRow);
    }
    // 2) 總數如果是手打的數字就幫它重算；是公式就別碰
    const parts = [...CONFIG.STORES.map(s => s.col), CONFIG.H.reserve, CONFIG.H.warehouse];
    if (cols[CONFIG.H.total] !== undefined) {
      for (const row of touched) {
        const p = S.products.byRow.get(row);
        if (!p || p.formula[CONFIG.H.total]) continue;
        let t = 0;
        parts.forEach(h => {
          const key = stkKey(row, h);
          const v = stkState().dirty[key];
          t += (v !== undefined ? v : (Number(p.nums[h]) || 0));
        });
        data.push({ range: `'${title}'!${colLetter(cols[CONFIG.H.total])}${row}`, values: [[t]] });
      }
    }
    if (data.length) await writeRanges(data);

    // 3) 寫紀錄。寫失敗不擋——庫存已經改好了，紀錄沒寫到只提醒一聲
    try { await logStock(list); }
    catch (e) { alert('庫存已經改好了，但「' + STOCK_LOG_SHEET + '」沒寫成功：\n' + e.message); }

    stkState().dirty = {};
    await loadProducts();
    renderStock();
    toast(`已更新 ${list.length} 格庫存`, 'ok');
  } catch (err) {
    alert('寫入失敗：\n\n' + err.message + '\n\n庫存表可能只寫進去一部分，請重新整理後核對。');
    if (btn) { btn.disabled = false; btn.textContent = '儲存並寫回試算表'; }
  }
}

/** 確定「StockLog庫存修改」存在而且標題列是對的 */
async function ensureStockLog() {
  if (SALE._logReady) return;
  const fields = '?fields=sheets.properties(sheetId,title)';
  const sheets = (await api(CONFIG.SPREADSHEET_ID + fields)).sheets || [];
  if (!sheets.some(s => s.properties.title === STOCK_LOG_SHEET)) {
    await api(`${CONFIG.SPREADSHEET_ID}:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify({ requests: [{ addSheet: { properties: { title: STOCK_LOG_SHEET } } }] })
    });
  }
  const hdr = (await readRange(STOCK_LOG_SHEET, `A1:${STOCK_LOG_LAST}1`))[0] || [];
  if (STOCK_LOG_HEAD.some((h, i) => String(hdr[i] || '') !== h)) {
    await writeRanges([{ range: `'${STOCK_LOG_SHEET}'!A1:${STOCK_LOG_LAST}1`, values: [STOCK_LOG_HEAD] }]);
  }
  SALE._logReady = true;
}

async function logStock(list, note) {
  await ensureStockLog();
  const when = nowStr(), who = userName();
  const values = list.map(c => {
    const v = new Array(STOCK_LOG_HEAD.length).fill('');
    const set = (k, x) => { v[STOCK_LOG_HEAD.indexOf(k)] = x; };
    set('id', 'G' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase());
    set('時間', when); set('修改者', who);
    set('分類', c.p.cat); set('產品名稱', c.p.name); set('產品規格', c.p.spec);
    set('欄位', srcLabel(c.col)); set('改前', c.was); set('改後', c.now);
    set('差額', c.diff); set('說明', note || '庫存頁手動修改');
    return v;
  });
  await api(`${CONFIG.SPREADSHEET_ID}/values/${rangeOf(STOCK_LOG_SHEET, 'A1')}:append`
    + '?valueInputOption=RAW&insertDataOption=INSERT_ROWS',
    { method: 'POST', body: JSON.stringify({ values }) });
}

/** 庫存表下一個空白列。看「產品名稱」那一欄填到哪裡為止 */
async function nextProductRow() {
  const c = colLetter(S.products.cols[CONFIG.H.name]);
  const col = await readRange(S.productTitle, `${c}2:${c}`);
  let last = 1;
  for (let i = 0; i < col.length; i++) if (String((col[i] || [])[0] || '').trim()) last = i + 2;
  return last + 1;
}
/** 寫一整列。要寫公式的時候得用 USER_ENTERED，不然公式會被當成純文字存進去 */
async function writeRow(title, row, values, userEntered) {
  const last = colLetter(values.length - 1);
  return api(`${CONFIG.SPREADSHEET_ID}/values/${rangeOf(title, `A${row}:${last}${row}`)}`
    + `?valueInputOption=${userEntered ? 'USER_ENTERED' : 'RAW'}`,
    { method: 'PUT', body: JSON.stringify({ values: [values] }) });
}

/* ---- 新增品項 --------------------------------------------------------
   直接在庫存表最下面加一列。只填得到基本欄位和起始數量，
   其他欄位（公式、備註之類）留空，要的話再去試算表補。            */
function openNewProduct() {
  if (!canSeeAll()) return alert(`只有職位填「${SALES.ROLE_FULL}」的人可以新增品項。`);
  const cols = stkCols();
  const cats = S.products.cats || [];
  const host = $('modalHost');
  host.innerHTML = `<div class="modal"><div class="sheet" style="max-width:520px">
      <div class="sheet-head"><h2>新增品項</h2>
        <button class="btn btn-ghost" id="npClose">✕</button></div>
      <div class="sheet-body">
        <div class="field"><label>分類</label>
          <input type="text" id="npCat" list="npCats" placeholder="例如：加熱菸">
          <datalist id="npCats">${cats.map(c => `<option value="${sEsc(c)}">`).join('')}</datalist>
          <div class="hint-row">打現有的分類會歸到那一類，打新的就會多一個分類</div></div>
        <div class="field"><label>產品名稱 <span class="req">*</span></label>
          <input type="text" id="npName" placeholder="例如：TEREA"></div>
        <div class="field"><label>產品規格</label>
          <input type="text" id="npSpec" placeholder="例如：柔和"></div>
        <div class="field"><label>起始庫存</label>
          <div class="meet-grid">
            ${cols.map(c => `<div><label>${sEsc(c.label)}</label>
              <input type="number" inputmode="numeric" step="1" class="npQ" data-col="${sEsc(c.col)}" value="0"></div>`).join('')}
          </div></div>
        <div class="field"><label>售價 / 成本</label>
          <div class="meet-grid">
            <div><label>售價</label><input type="number" inputmode="numeric" step="1" id="npPrice" placeholder="0"></div>
            <div><label>成本</label><input type="number" inputmode="numeric" step="1" id="npCost" placeholder="0"></div>
          </div></div>
        <div class="hint-row">新增之後會加在「${sEsc(S.productTitle)}」最下面一列，
          並記一筆到「${sEsc(STOCK_LOG_SHEET)}」。名稱＋規格是系統認產品的依據，取好就盡量不要再改。</div>
      </div>
      <div class="sheet-foot">
        <button class="btn" id="npCancel">取消</button>
        <button class="btn btn-primary" id="npSave">新增</button>
      </div></div></div>`;
  const close = () => { host.innerHTML = ''; };
  $('npClose').onclick = $('npCancel').onclick = close;
  $('npSave').onclick = async () => {
    const name = $('npName').value.trim(), spec = $('npSpec').value.trim();
    const cat = $('npCat').value.trim();
    if (!name) return alert('請填產品名稱');
    // 名稱＋規格是系統認產品的身分，重複的話扣庫存會扣錯那一列
    const dup = (S.products.rows || []).find(p =>
      normHead(p.name).toLowerCase() === normHead(name).toLowerCase()
      && normHead(p.spec).toLowerCase() === normHead(spec).toLowerCase());
    if (dup) return alert(`庫存表已經有「${dup.label}」了（第 ${dup.sheetRow} 列）。\n\n`
      + '名稱＋規格是系統認產品的依據，重複的話扣庫存會扣到錯的那一列。\n'
      + '要改數量請直接在庫存頁改，不要再新增一列。');

    const qty = {};
    document.querySelectorAll('.npQ').forEach(el => {
      qty[el.dataset.col] = Math.round(Number(el.value) || 0);
    });
    const price = Math.round(Number($('npPrice').value) || 0);
    const cost = Math.round(Number($('npCost').value) || 0);
    const tot = Object.values(qty).reduce((a, b) => a + b, 0);

    const ok = await confirmModal({
      title: '確認新增這個品項？',
      lines: `<pre class="pre">${esc(
        `分類　　${cat || '（未填）'}\n名稱　　${name}\n規格　　${spec || '（無）'}\n`
        + stkCols().map(c => `${c.label}　${qty[c.col] || 0}`).join('\n')
        + `\n總數　　${tot}\n售價　　${price || 0}\n成本　　${cost || 0}`)}</pre>
        <div class="alert-box">會加在「${sEsc(S.productTitle)}」最下面一列。
          <span style="display:block;font-weight:400;font-size:13px">
          如果那張表右邊有合計公式，新的這一列可能要自己把公式往下拉一格。</span></div>`,
      okText: '確定，新增'
    });
    if (!ok) return;

    const btn = $('npSave');
    btn.disabled = true; btn.textContent = '新增中…';
    try {
      const cmap = S.products.cols;
      const width = Math.max(...Object.values(cmap)) + 1;
      const v = new Array(width).fill('');
      const put = (h, x) => { if (cmap[h] !== undefined) v[cmap[h]] = x; };
      put(CONFIG.H.category, cat); put(CONFIG.H.name, name); put(CONFIG.H.spec, spec);
      stkCols().forEach(c => put(c.col, qty[c.col] || 0));
      if (price) put(CONFIG.H.price, price);
      if (cost) put('成本', cost);

      // 自己算出要寫哪一列，不用 append。
      // 庫存表右邊還有成本小計那幾格（N~R），append 會去猜「表格」的範圍，
      // 猜錯就可能插到奇怪的地方；直接指定列號最穩。
      const row = await nextProductRow();

      // 現有品項的總數如果是公式，新的這一列也給公式，不然整欄會一半公式一半數字，
      // 以後有人改了庫存，這一列的總數就不會跟著動。
      const useFormula = (S.products.rows || []).some(p => p.formula[CONFIG.H.total]);
      if (cmap[CONFIG.H.total] !== undefined) {
        put(CONFIG.H.total, useFormula
          ? '=' + stkCols().map(c => colLetter(cmap[c.col]) + row).join('+')
          : tot);
      }
      await writeRow(S.productTitle, row, v, useFormula);
      try {
        await logStock([{ p: { cat: cat || UNCAT, name, spec, label: name }, col: CONFIG.H.total,
                          was: 0, now: tot, diff: tot }], '新增品項');
      } catch (e) { console.warn('寫庫存紀錄失敗', e); }
      close();
      await loadProducts();
      renderStock();
      toast(`已新增「${spec ? name + ' ' + spec : name}」`, 'ok');
    } catch (err) {
      alert('新增失敗：\n\n' + err.message);
      btn.disabled = false; btn.textContent = '新增';
    }
  };
}
