/**
 * SugarMommy Bakes - order system backend (Google Apps Script)
 * ------------------------------------------------------------
 * Lives inside the baker's Google Sheet (Extensions > Apps Script).
 * - Serves the menu and availability to the website (doGet)
 * - Receives orders and photo uploads from the website (doPost)
 * - Keeps the Customers tab up to date
 * - Emails the baker and the customer
 * - Sends the baker a daily "customers to contact" digest
 *
 * Do not rename tabs or column headings in the Sheet: this script finds
 * columns by their heading and tabs by their name.
 */

var TAB = {
  SETTINGS: 'Settings', MENU: 'Menu', ORDERS: 'Orders', CUSTOMERS: 'Customers',
  OCCASIONS: 'Occasions', REMINDERS: 'Reminders', BLOCKED: 'BlockedDates',
  GALLERY: 'Gallery', BLOG: 'Blog', INSTAGRAM: 'Instagram'
};

var HEADERS = {
  Orders: ['OrderID', 'Placed', 'Source', 'Status', 'Customer', 'Phone', 'Email', 'Items', 'ItemsJSON',
    'Total', 'Advance', 'Balance', 'PaidInFull', 'Fulfilment', 'Address', 'DeliveryDate', 'TimeSlot',
    'Occasion', 'OccasionDate', 'MessageOnCake', 'ReferenceLink', 'Notes', 'ReminderOK',
    'CostOfGoods', 'DeliveredOn', 'ConfirmedEmailSent'],
  Customers: ['Phone', 'Name', 'Email', 'Address', 'Preferences', 'ReminderOK', 'LastContacted', 'Notes',
    'FirstOrder', 'Orders', 'TotalSpent', 'LastOrder', 'LastOrderItems'],
  Menu: ['Item', 'Category', 'Description', 'Size', 'Price', 'Flavours', 'EggOption', 'MinNoticeDays', 'Image', 'Available', 'OtherCost'],
  Occasions: ['Phone', 'Name', 'Occasion', 'Date', 'Notes'],
  Reminders: ['Created', 'DueDate', 'Customer', 'Phone', 'Reason', 'LastOrderItems', 'Message', 'WhatsAppLink', 'Status', 'Key'],
  BlockedDates: ['Date', 'Reason'],
  Gallery: ['Title', 'Category', 'Image', 'Caption', 'Show'],
  Blog: ['Title', 'Date', 'Summary', 'Body', 'Image', 'Show'],
  Instagram: ['PostURL', 'Show']
};

var STATUS = { NEW: 'New', CONFIRMED: 'Confirmed', BAKING: 'Baking', READY: 'Ready', DELIVERED: 'Delivered', CANCELLED: 'Cancelled' };
var DAY_MS = 86400000;
var BOOKING_WINDOW_DAYS = 180;

var DEFAULTS = {
  ShopName: 'SugarMommy Bakes',
  Tagline: 'Homemade with love',
  WhatsApp: '',
  BakerEmail: '',
  Announcement: '',
  MinNoticeDays: '2',
  MaxOrdersPerDay: '5',
  TimeSlots: '10am - 1pm; 1pm - 4pm; 4pm - 7pm',
  UpiId: '',
  PickupNote: 'The pickup address is shared once your order is confirmed.',
  DeliveryNote: 'Delivery areas and charges are confirmed by the baker.',
  OrderPrefix: 'SM',
  DefaultCountryCode: '91',
  UploadPasscode: '',
  ReminderLeadDays: '5',
  ReminderOnOccasions: 'Yes',
  ReminderOnAnniversary: 'Yes',
  ReorderGapDays: '0',
  AboutTitle: 'About us',
  AboutText: '',
  AboutPhoto: '',
  InstagramHandle: '',
  ConsentText: 'OK to send me occasional reminders and offers on WhatsApp',
  ReminderTemplate: 'Hi {name}! This is {shop}. {reason} Last time you enjoyed {items}. Would you like me to bake something for you again? Reply here and I will block your date.'
};

/* ============================ Small helpers ============================ */

function pad2_(n) { n = String(n); return n.length < 2 ? '0' + n : n; }
function trim_(v) { return v === null || v === undefined ? '' : String(v).trim(); }
function num_(v, def) { var n = parseFloat(String(v).replace(/[^0-9.\-]/g, '')); return isNaN(n) ? def : n; }
function yes_(v) { return /^(y|yes|true|1)$/i.test(trim_(v)); }
function esc_(s) {
  return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function tz_() { return Session.getScriptTimeZone() || 'Asia/Kolkata'; }
function money_(n) {
  var r = Math.round(n * 100) / 100;
  var parts = r.toFixed(r % 1 === 0 ? 0 : 2).split('.');
  var x = parts[0], last3 = x.slice(-3), rest = x.slice(0, -3);
  if (rest) { last3 = ',' + last3; rest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ','); }
  return '\u20B9' + rest + last3 + (parts[1] ? '.' + parts[1] : '');
}

function dayNum_(s) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));
  if (!m) return NaN;
  return Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY_MS;
}
function strFromDayNum_(n) {
  var d = new Date(n * DAY_MS);
  return d.getUTCFullYear() + '-' + pad2_(d.getUTCMonth() + 1) + '-' + pad2_(d.getUTCDate());
}
function addDays_(s, n) { return strFromDayNum_(dayNum_(s) + n); }
function isValidDateStr_(s) { var n = dayNum_(s); return !isNaN(n) && strFromDayNum_(n) === s; }
function todayStr_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd'); }

/** Turns a Sheet cell (Date or text such as 2027-01-20 or 20/01/2027) into yyyy-MM-dd, or ''. */
function toDateStr_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') {
    if (isNaN(v.getTime())) return '';
    return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
  }
  var s = trim_(v);
  if (!s) return '';
  if (isValidDateStr_(s)) return s;
  var m = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/.exec(s);
  if (m) {
    var out = m[3] + '-' + pad2_(m[2]) + '-' + pad2_(m[1]);
    return isValidDateStr_(out) ? out : '';
  }
  return '';
}
function dateToCell_(s) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? new Date(+m[1], +m[2] - 1, +m[3], 12, 0, 0) : '';
}
function prettyDate_(s) {
  var d = dateToCell_(s);
  return d ? Utilities.formatDate(d, tz_(), 'EEE, dd MMM yyyy') : s;
}

/** Next calendar occurrence (today or later) of the month and day in dateStr. */
function nextOccurrence_(today, dateStr) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) return '';
  var mo = +m[2], da = +m[3];
  var year = +today.slice(0, 4);
  for (var i = 0; i < 3; i++) {
    var y = year + i, d = da;
    if (mo === 2 && da === 29 && !(y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0))) d = 28;
    var cand = y + '-' + pad2_(mo) + '-' + pad2_(d);
    if (dayNum_(cand) >= dayNum_(today)) return cand;
  }
  return '';
}

function normPhone_(raw, cc) {
  var d = String(raw === null || raw === undefined ? '' : raw).replace(/\D/g, '');
  cc = cc || '91';
  d = d.replace(/^0+/, '');
  if (d.length === 10) return cc + d;
  return d;
}
function validPhone_(p, cc) {
  cc = cc || '91';
  if (cc === '91' && p.length === 12 && p.indexOf('91') === 0) return /^[6-9]/.test(p.slice(2));
  return p.length >= 11 && p.length <= 15;
}
function validEmail_(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 120; }

function splitList_(s) {
  return trim_(s).split(/[;|\n]/).map(trim_).filter(function (x) { return x; });
}
function fillTemplate_(tpl, vars) {
  return String(tpl).replace(/\{(\w+)\}/g, function (all, k) { return vars.hasOwnProperty(k) ? vars[k] : all; });
}
function waLink_(phone, text) {
  return 'https://wa.me/' + phone + (text ? '?text=' + encodeURIComponent(text) : '');
}
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ============================ Sheet access ============================ */

function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }

function lastDataRow_(sh, keyCol) {
  var n = sh.getLastRow();
  if (n < 1) return 0;
  var vals = sh.getRange(1, keyCol, n, 1).getValues();
  for (var i = n - 1; i >= 0; i--) {
    if (trim_(vals[i][0]) !== '') return i + 1;
  }
  return 0;
}

function readSheet_(name) {
  var sh = ss_().getSheetByName(name);
  if (!sh) throw new Error('The tab "' + name + '" is missing from the Sheet.');
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var headers = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(trim_);
  var last = lastDataRow_(sh, 1);
  var rows = [];
  if (last >= 2) {
    var vals = sh.getRange(2, 1, last - 1, lastCol).getValues();
    for (var i = 0; i < vals.length; i++) {
      var o = { _row: i + 2 };
      for (var j = 0; j < headers.length; j++) { if (headers[j]) o[headers[j]] = vals[i][j]; }
      rows.push(o);
    }
  }
  return { sheet: sh, headers: headers, rows: rows, last: last };
}

/** Like readSheet_, but a missing tab simply gives no rows (the website sections are optional). */
function readSheetOpt_(name) {
  if (!ss_().getSheetByName(name)) return { sheet: null, headers: [], rows: [], last: 0 };
  return readSheet_(name);
}

function colIndex_(headers, name) {
  var i = headers.indexOf(name);
  if (i < 0) throw new Error('Column "' + name + '" is missing. Please do not rename or delete column headings.');
  return i + 1;
}

function setCells_(sheetData, rowNum, obj) {
  var sh = sheetData.sheet;
  Object.keys(obj).forEach(function (k) {
    var c = colIndex_(sheetData.headers, k);
    var cell = sh.getRange(rowNum, c, 1, 1);
    var v = obj[k];
    if (typeof v === 'string' && /^[0-9+][0-9 ]{6,}$/.test(v)) cell.setNumberFormat('@');
    cell.setValue(v);
  });
}

function appendRowObj_(sheetData, obj) {
  var sh = sheetData.sheet;
  var row = lastDataRow_(sh, 1) + 1;
  var arr = sheetData.headers.map(function (h) { return obj.hasOwnProperty(h) ? obj[h] : ''; });
  var range = sh.getRange(row, 1, 1, arr.length);
  sheetData.headers.forEach(function (h, i) {
    if (h === 'Phone' || h === 'ReferenceLink') sh.getRange(row, i + 1, 1, 1).setNumberFormat('@');
  });
  range.setValues([arr]);
  return row;
}

function getSettings_() {
  var sh = ss_().getSheetByName(TAB.SETTINGS);
  var out = {};
  Object.keys(DEFAULTS).forEach(function (k) { out[k] = DEFAULTS[k]; });
  if (!sh) return out;
  var n = sh.getLastRow();
  if (n < 2) return out;
  var vals = sh.getRange(2, 1, n - 1, 2).getValues();
  vals.forEach(function (r) {
    var k = trim_(r[0]);
    if (k && trim_(r[1]) !== '') out[k] = trim_(r[1]);
  });
  return out;
}

/* ============================ Menu ============================ */

function normEgg_(v) {
  var s = trim_(v).toLowerCase();
  if (s.indexOf('eggless') >= 0 && s.indexOf('only') >= 0) return 'eggless';
  if (/^egg( only)?$/.test(s) || s === 'with egg only') return 'egg';
  return 'both';
}

/** Groups the flat Menu rows (one row per size) into items. */
function groupMenu_(rows, settings) {
  var order = [], map = {};
  rows.forEach(function (r) {
    var name = trim_(r.Item);
    if (!name) return;
    var key = name.toLowerCase();
    if (!map[key]) {
      map[key] = {
        name: name, category: '', description: '', image: '', flavours: [], eggOption: 'both',
        minNotice: null, sizes: []
      };
      order.push(key);
    }
    var it = map[key];
    if (!it.category && trim_(r.Category)) it.category = trim_(r.Category);
    if (!it.description && trim_(r.Description)) it.description = trim_(r.Description);
    var img = trim_(r.Image);
    if (!it.image && /^https:\/\//i.test(img)) it.image = img;
    if (!it.flavours.length && trim_(r.Flavours)) it.flavours = splitList_(r.Flavours);
    if (trim_(r.EggOption) && it.eggOption === 'both') it.eggOption = normEgg_(r.EggOption);
    if (it.minNotice === null && trim_(r.MinNoticeDays) !== '') it.minNotice = Math.max(0, Math.floor(num_(r.MinNoticeDays, 0)));
    var avail = trim_(r.Available) === '' || yes_(r.Available);
    var size = trim_(r.Size);
    if (avail && size) {
      var price = trim_(r.Price) === '' ? null : num_(r.Price, null);
      it.sizes.push({ label: size, price: price && price > 0 ? price : null });
    }
  });
  var defMin = Math.max(0, Math.floor(num_(settings.MinNoticeDays, 2)));
  return order.map(function (k) {
    var it = map[k];
    if (it.minNotice === null) it.minNotice = defMin;
    if (!it.category) it.category = 'Menu';
    return it;
  }).filter(function (it) { return it.sizes.length > 0; });
}

/* ============================ Website sections: About, Gallery, Blog, Instagram ============================ */

function showRow_(v) { return trim_(v) === '' || yes_(v); }
function httpsUrl_(v) { var u = trim_(v); return /^https:\/\//i.test(u) && u.length <= 500 ? u : ''; }
function paragraphs_(text, max) {
  return String(text === null || text === undefined ? '' : text).replace(/\r/g, '').split(/\n+/).map(trim_).filter(function (x) { return x; }).join('\n').slice(0, max || 6000);
}

/** Accepts a handle (@name or name) or a full Instagram profile address. Returns {handle, url} or null. */
function instagramProfile_(v) {
  var t = trim_(v);
  if (!t) return null;
  var m = /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([A-Za-z0-9._]{1,30})\/?(?:\?.*)?$/i.exec(t);
  var h = m ? m[1] : t.replace(/^@/, '');
  if (!/^[A-Za-z0-9._]{1,30}$/.test(h)) return null;
  return { handle: h, url: 'https://www.instagram.com/' + h + '/' };
}

/** A post or reel address becomes its short id, or '' when it is not an Instagram post. */
function instagramPostId_(v) {
  var m = /^https?:\/\/(?:www\.)?instagram\.com\/(?:[A-Za-z0-9._]+\/)?(?:p|reel|reels|tv)\/([A-Za-z0-9_\-]{5,40})\/?(?:\?.*)?$/i.exec(trim_(v));
  return m ? m[1] : '';
}

function getAbout_(s) {
  var text = paragraphs_(s.AboutText, 3000);
  return { title: trim_(s.AboutTitle) || 'About us', text: text, photo: httpsUrl_(s.AboutPhoto) };
}

function getGallery_() {
  var out = [];
  readSheetOpt_(TAB.GALLERY).rows.forEach(function (r) {
    var img = httpsUrl_(r.Image);
    if (!img || !showRow_(r.Show)) return;
    out.push({ title: trim_(r.Title).slice(0, 80), category: trim_(r.Category).slice(0, 40), image: img, caption: trim_(r.Caption).slice(0, 300) });
  });
  return out.reverse().slice(0, 80);
}

function getBlog_() {
  var out = [];
  readSheetOpt_(TAB.BLOG).rows.forEach(function (r, i) {
    var title = trim_(r.Title);
    if (!title || !showRow_(r.Show)) return;
    out.push({
      title: title.slice(0, 120), date: toDateStr_(r.Date), summary: trim_(r.Summary).slice(0, 300),
      body: paragraphs_(r.Body, 6000), image: httpsUrl_(r.Image), _i: i
    });
  });
  out.sort(function (a, b) { return a.date === b.date ? b._i - a._i : (a.date < b.date ? 1 : -1); });
  out.forEach(function (p) { delete p._i; });
  return out.slice(0, 30);
}

function getInstagram_(s) {
  var prof = instagramProfile_(s.InstagramHandle);
  var ids = [];
  readSheetOpt_(TAB.INSTAGRAM).rows.forEach(function (r) {
    var id = instagramPostId_(r.PostURL);
    if (id && showRow_(r.Show) && ids.indexOf(id) < 0) ids.push(id);
  });
  ids.reverse();
  return { handle: prof ? prof.handle : '', url: prof ? prof.url : '', posts: ids.slice(0, 9) };
}

/* ============================ Availability ============================ */

function getBlockedDates_() {
  var sh = ss_().getSheetByName(TAB.BLOCKED);
  var out = [];
  if (!sh) return out;
  var n = lastDataRow_(sh, 1);
  if (n < 2) return out;
  sh.getRange(2, 1, n - 1, 1).getValues().forEach(function (r) {
    var d = toDateStr_(r[0]);
    if (d) out.push(d);
  });
  return out;
}

function dateCounts_(orders) {
  var counts = {};
  orders.forEach(function (o) {
    if (trim_(o.Status) === STATUS.CANCELLED) return;
    var d = toDateStr_(o.DeliveryDate);
    if (d) counts[d] = (counts[d] || 0) + 1;
  });
  return counts;
}

function fullDates_(counts, maxPerDay) {
  if (!(maxPerDay > 0)) return [];
  return Object.keys(counts).filter(function (d) { return counts[d] >= maxPerDay; }).sort();
}

/* ============================ Web app: GET ============================ */

function doGet(e) {
  try {
    var p = (e && e.parameter) || {};
    var action = p.action || 'config';
    if (action === 'config') return json_(getConfig_());
    if (action === 'status') return json_(getOrderStatus_(trim_(p.order), trim_(p.phone)));
    return json_({ ok: false, error: 'Unknown request.' });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'Something went wrong. Please try again in a moment.' });
  }
}

function getConfig_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('config');
  if (hit) return JSON.parse(hit);
  var s = getSettings_();
  var menu = groupMenu_(readSheet_(TAB.MENU).rows, s);
  var orders = readSheet_(TAB.ORDERS).rows;
  var maxPerDay = Math.floor(num_(s.MaxOrdersPerDay, 0));
  var cfg = {
    ok: true,
    today: todayStr_(),
    shop: {
      name: s.ShopName, tagline: s.Tagline, whatsapp: normPhone_(s.WhatsApp, s.DefaultCountryCode),
      announcement: s.Announcement, upiId: s.UpiId, pickupNote: s.PickupNote, deliveryNote: s.DeliveryNote,
      slots: splitList_(s.TimeSlots), consentText: s.ConsentText, defaultMinNotice: Math.floor(num_(s.MinNoticeDays, 2)),
      maxPerDay: maxPerDay, bookingWindowDays: BOOKING_WINDOW_DAYS
    },
    menu: menu,
    about: getAbout_(s),
    gallery: getGallery_(),
    blog: getBlog_(),
    instagram: getInstagram_(s),
    blockedDates: getBlockedDates_(),
    fullDates: fullDates_(dateCounts_(orders), maxPerDay)
  };
  cache.put('config', JSON.stringify(cfg), 60);
  return cfg;
}

function rateLimited_(key, max, seconds) {
  var cache = CacheService.getScriptCache();
  var n = parseInt(cache.get(key) || '0', 10);
  if (n >= max) return true;
  cache.put(key, String(n + 1), seconds);
  return false;
}

function getOrderStatus_(orderId, phone) {
  if (!orderId || !phone) return { ok: false, error: 'Please enter your order number and phone number.' };
  if (rateLimited_('st_' + orderId.toUpperCase(), 10, 3600)) {
    return { ok: false, error: 'Too many attempts. Please try again later or message us on WhatsApp.' };
  }
  var s = getSettings_();
  var want = normPhone_(phone, s.DefaultCountryCode);
  var rows = readSheet_(TAB.ORDERS).rows;
  for (var i = 0; i < rows.length; i++) {
    var o = rows[i];
    if (trim_(o.OrderID).toUpperCase() === orderId.toUpperCase() && normPhone_(o.Phone, s.DefaultCountryCode) === want) {
      return {
        ok: true, orderId: trim_(o.OrderID), status: trim_(o.Status), items: trim_(o.Items),
        deliveryDate: toDateStr_(o.DeliveryDate), timeSlot: trim_(o.TimeSlot), fulfilment: trim_(o.Fulfilment),
        total: num_(o.Total, 0), balance: num_(o.Balance, 0)
      };
    }
  }
  return { ok: false, error: 'We could not find that order. Please check the order number and phone number.' };
}

/* ============================ Web app: POST ============================ */

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (body.action === 'order') return json_(handleOrder_(body));
    if (body.action === 'upload') return json_(handleUpload_(body));
    return json_({ ok: false, error: 'Unknown request.' });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'Something went wrong. Please try again, or message us on WhatsApp.' });
  }
}

/**
 * Checks an order from the website against the live menu and rules.
 * Prices always come from the Sheet, never from the browser.
 */
function validateOrder_(p, ctx) {
  var s = ctx.settings;
  var fail = function (m) { return { ok: false, error: m }; };

  var name = trim_(p.name).slice(0, 80);
  if (name.length < 2) return fail('Please enter your name.');
  var phone = normPhone_(p.phone, s.DefaultCountryCode);
  if (!validPhone_(phone, s.DefaultCountryCode)) return fail('Please enter a valid mobile number.');
  var email = trim_(p.email).slice(0, 120);
  if (email && !validEmail_(email)) return fail('That email address does not look right.');

  var cart = Array.isArray(p.items) ? p.items : [];
  if (!cart.length) return fail('Please add at least one item.');
  if (cart.length > 20) return fail('Please keep an order to 20 lines or fewer.');

  var lines = [], total = 0, quote = false, minNotice = Math.floor(num_(s.MinNoticeDays, 2));
  for (var i = 0; i < cart.length; i++) {
    var c = cart[i] || {};
    var it = null;
    for (var k = 0; k < ctx.menu.length; k++) {
      if (ctx.menu[k].name.toLowerCase() === trim_(c.item).toLowerCase()) { it = ctx.menu[k]; break; }
    }
    if (!it) return fail('One of the items is no longer on the menu. Please refresh the page.');
    var sz = null;
    for (var z = 0; z < it.sizes.length; z++) {
      if (it.sizes[z].label.toLowerCase() === trim_(c.size).toLowerCase()) { sz = it.sizes[z]; break; }
    }
    if (!sz) return fail('The size chosen for ' + it.name + ' is not available. Please refresh the page.');
    var qty = Math.floor(num_(c.qty, 0));
    if (qty < 1 || qty > 50) return fail('Please choose a quantity between 1 and 50.');
    var flavour = trim_(c.flavour);
    if (it.flavours.length) {
      var okF = it.flavours.some(function (f) { return f.toLowerCase() === flavour.toLowerCase(); });
      if (!okF) return fail('Please choose a flavour for ' + it.name + '.');
      flavour = it.flavours.filter(function (f) { return f.toLowerCase() === flavour.toLowerCase(); })[0];
    } else { flavour = ''; }
    var egg = trim_(c.egg).toLowerCase();
    if (it.eggOption === 'eggless') egg = 'eggless';
    else if (it.eggOption === 'egg') egg = 'egg';
    else if (egg !== 'eggless') egg = 'egg';
    var lineTotal = sz.price ? sz.price * qty : 0;
    if (!sz.price) quote = true;
    total += lineTotal;
    minNotice = Math.max(minNotice, it.minNotice);
    lines.push({ item: it.name, size: sz.label, qty: qty, flavour: flavour, egg: egg, price: sz.price || 0, line: lineTotal });
  }

  var fulfilment = trim_(p.fulfilment) === 'Delivery' ? 'Delivery' : 'Pickup';
  var address = trim_(p.address).slice(0, 300);
  if (fulfilment === 'Delivery' && address.length < 8) return fail('Please enter the delivery address.');

  var date = trim_(p.date);
  if (!isValidDateStr_(date)) return fail('Please choose a date.');
  var earliest = addDays_(ctx.today, minNotice);
  if (dayNum_(date) < dayNum_(earliest)) {
    return fail('For these items we need at least ' + minNotice + ' day' + (minNotice === 1 ? '' : 's') + ' notice. The earliest date is ' + prettyDate_(earliest) + '.');
  }
  if (dayNum_(date) > dayNum_(ctx.today) + BOOKING_WINDOW_DAYS) return fail('Please choose a date within the next ' + BOOKING_WINDOW_DAYS + ' days.');
  if (ctx.blocked.indexOf(date) >= 0) return fail('Sorry, we are closed on that date. Please choose another.');
  var maxPerDay = Math.floor(num_(s.MaxOrdersPerDay, 0));
  if (maxPerDay > 0 && (ctx.counts[date] || 0) >= maxPerDay) return fail('Sorry, that date is fully booked. Please choose another.');

  var slots = splitList_(s.TimeSlots), slot = trim_(p.slot);
  if (slots.length) {
    var okS = slots.filter(function (x) { return x.toLowerCase() === slot.toLowerCase(); });
    if (!okS.length) return fail('Please choose a time slot.');
    slot = okS[0];
  } else { slot = ''; }

  var occasion = trim_(p.occasion).slice(0, 60);
  var occasionDate = toDateStr_(p.occasionDate);
  if (trim_(p.occasionDate) && !occasionDate) return fail('The occasion date does not look right.');

  return {
    ok: true,
    order: {
      name: name, phone: phone, email: email, lines: lines, total: total, quote: quote,
      fulfilment: fulfilment, address: address, date: date, slot: slot,
      occasion: occasion, occasionDate: occasionDate,
      message: trim_(p.message).slice(0, 120),
      reference: /^https?:\/\//i.test(trim_(p.reference)) ? trim_(p.reference).slice(0, 300) : '',
      notes: trim_(p.notes).slice(0, 500),
      consent: p.consent === true
    }
  };
}

function itemsSummary_(lines) {
  return lines.map(function (l) {
    var bits = [l.size];
    if (l.egg) bits.push(l.egg === 'eggless' ? 'Eggless' : 'With egg');
    if (l.flavour) bits.push(l.flavour);
    return l.qty + ' x ' + l.item + ' (' + bits.join(', ') + ')' + (l.price ? ' = ' + money_(l.line) : ' = price on request');
  }).join('\n');
}
function itemsShort_(lines) {
  return lines.map(function (l) { return l.qty + ' x ' + l.item + ' ' + l.size; }).join(', ');
}

function nextOrderId_(ordersData, prefix) {
  var max = 0;
  ordersData.rows.forEach(function (r) {
    var m = /(\d+)$/.exec(trim_(r.OrderID));
    if (m) max = Math.max(max, parseInt(m[1], 10));
  });
  return prefix + '-' + ('0000' + (max + 1)).slice(-4);
}

function handleOrder_(p) {
  if (trim_(p.website) !== '') return { ok: true, orderId: 'SM-0000', total: 0 }; // honeypot: bots only
  var s = getSettings_();
  var phoneKey = normPhone_(p.phone, s.DefaultCountryCode);
  if (rateLimited_('ord_' + phoneKey, 5, 3600) || rateLimited_('ord_all', 300, 3600)) {
    return { ok: false, error: 'Too many orders in a short time. Please message us on WhatsApp.' };
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  var result;
  try {
    var ordersData = readSheet_(TAB.ORDERS);
    var ctx = {
      settings: s, today: todayStr_(), menu: groupMenu_(readSheet_(TAB.MENU).rows, s),
      blocked: getBlockedDates_(), counts: dateCounts_(ordersData.rows)
    };
    var v = validateOrder_(p, ctx);
    if (!v.ok) return v;
    var o = v.order;
    var orderId = nextOrderId_(ordersData, s.OrderPrefix || 'SM');
    var row = {
      OrderID: orderId, Placed: new Date(), Source: 'Website', Status: STATUS.NEW,
      Customer: o.name, Phone: o.phone, Email: o.email, Items: itemsSummary_(o.lines),
      ItemsJSON: JSON.stringify(o.lines), Total: o.total, Advance: 0, Balance: o.total, PaidInFull: 'No',
      Fulfilment: o.fulfilment, Address: o.address, DeliveryDate: dateToCell_(o.date), TimeSlot: o.slot,
      Occasion: o.occasion, OccasionDate: o.occasionDate ? dateToCell_(o.occasionDate) : '',
      MessageOnCake: o.message, ReferenceLink: o.reference,
      Notes: (o.quote ? 'QUOTE NEEDED - some items are price on request. ' : '') + o.notes,
      ReminderOK: o.consent ? 'Yes' : 'No'
    };
    var rowNum = appendRowObj_(ordersData, row);
    formatOrderRow_(ordersData.sheet, ordersData.headers, rowNum);
    upsertCustomer_({
      phone: o.phone, name: o.name, email: o.email, address: o.fulfilment === 'Delivery' ? o.address : '',
      consent: o.consent, occasion: o.occasion, occasionDate: o.occasionDate
    }, s);
    result = { ok: true, orderId: orderId, total: o.total, quote: o.quote, summary: row.Items, date: o.date, slot: o.slot, order: o, row: row };
  } finally {
    lock.releaseLock();
  }
  CacheService.getScriptCache().remove('config');
  try { notifyNewOrder_(result.order, result.orderId, result.row, s); } catch (err) { console.error('Email failed: ' + err); }
  return { ok: true, orderId: result.orderId, total: result.total, quote: result.quote, summary: result.summary, date: result.date, slot: result.slot };
}

function formatOrderRow_(sh, headers, rowNum) {
  [['Placed', 'dd-mmm-yyyy hh:mm'], ['DeliveryDate', 'ddd dd-mmm-yyyy'], ['OccasionDate', 'dd-mmm-yyyy'], ['DeliveredOn', 'dd-mmm-yyyy']].forEach(function (f) {
    var i = headers.indexOf(f[0]);
    if (i >= 0) sh.getRange(rowNum, i + 1, 1, 1).setNumberFormat(f[1]);
  });
}

/* ============================ Customers ============================ */

/**
 * Creates or updates a customer (matched by phone number).
 * Existing details are kept; blanks are filled in.
 */
function upsertCustomer_(c, s) {
  var data = readSheet_(TAB.CUSTOMERS);
  var phone = normPhone_(c.phone, s.DefaultCountryCode);
  if (!phone) return;
  var found = null;
  data.rows.forEach(function (r) { if (normPhone_(r.Phone, s.DefaultCountryCode) === phone) found = r; });
  if (!found) {
    var rowNum = appendRowObj_(data, {
      Phone: phone, Name: c.name || '', Email: c.email || '', Address: c.address || '',
      ReminderOK: c.consent ? 'Yes' : 'No', FirstOrder: dateToCell_(todayStr_())
    });
    data.sheet.getRange(rowNum, colIndex_(data.headers, 'FirstOrder'), 1, 1).setNumberFormat('dd-mmm-yyyy');
  } else {
    var upd = {};
    if (!trim_(found.Name) && c.name) upd.Name = c.name;
    if (c.email && trim_(found.Email) !== c.email) upd.Email = c.email;
    if (c.address) upd.Address = c.address;
    if (c.consent && trim_(found.ReminderOK) !== 'Yes') upd.ReminderOK = 'Yes';
    if (!trim_(found.ReminderOK)) upd.ReminderOK = c.consent ? 'Yes' : 'No';
    if (Object.keys(upd).length) setCells_(data, found._row, upd);
  }
  if (c.occasion && c.occasionDate && c.consent) addOccasion_(phone, c.name, c.occasion, c.occasionDate);
  refreshCustomerStats_(phone, s);
}

function addOccasion_(phone, name, occasion, dateStr) {
  var data = readSheet_(TAB.OCCASIONS);
  var key = occasion.toLowerCase() + '|' + dateStr.slice(5);
  var dup = data.rows.some(function (r) {
    return normPhone_(r.Phone, '91') === phone && (trim_(r.Occasion).toLowerCase() + '|' + toDateStr_(r.Date).slice(5)) === key;
  });
  if (dup) return;
  var rowNum = appendRowObj_(data, { Phone: phone, Name: name, Occasion: occasion, Date: dateToCell_(dateStr) });
  data.sheet.getRange(rowNum, colIndex_(data.headers, 'Date'), 1, 1).setNumberFormat('dd-mmm-yyyy');
}

/** Recomputes Orders / TotalSpent / LastOrder / LastOrderItems for one customer. */
function refreshCustomerStats_(phone, s) {
  var cust = readSheet_(TAB.CUSTOMERS);
  var target = null;
  cust.rows.forEach(function (r) { if (normPhone_(r.Phone, s.DefaultCountryCode) === phone) target = r; });
  if (!target) return;
  var orders = readSheet_(TAB.ORDERS).rows.filter(function (o) {
    return normPhone_(o.Phone, s.DefaultCountryCode) === phone && trim_(o.Status) !== STATUS.CANCELLED;
  });
  var count = orders.length, spent = 0, last = '', lastItems = '';
  orders.forEach(function (o) {
    spent += num_(o.Total, 0);
    var d = toDateStr_(o.DeliveryDate) || toDateStr_(o.Placed);
    if (d && (!last || d >= last)) {
      last = d;
      lastItems = trim_(o.ItemsJSON) ? itemsShortFromJson_(o.ItemsJSON) : trim_(o.Items).split('\n')[0];
    }
  });
  setCells_(cust, target._row, {
    Orders: count, TotalSpent: spent, LastOrder: last ? dateToCell_(last) : '', LastOrderItems: lastItems
  });
  if (last) cust.sheet.getRange(target._row, colIndex_(cust.headers, 'LastOrder'), 1, 1).setNumberFormat('dd-mmm-yyyy');
}

function itemsShortFromJson_(j) {
  try { return itemsShort_(JSON.parse(j)); } catch (e) { return ''; }
}

/* ============================ Emails ============================ */

function sendMail_(to, subject, html, text, shop) {
  if (!to) return;
  MailApp.sendEmail({ to: to, subject: subject, htmlBody: html, body: text, name: shop });
}

function notifyNewOrder_(o, orderId, row, s) {
  var shop = s.ShopName;
  var sheetUrl = ss_().getUrl();
  if (trim_(s.BakerEmail)) {
    var wa = waLink_(o.phone, 'Hi ' + o.name.split(' ')[0] + ', thank you for your order ' + orderId + ' with ' + shop + '!');
    var html = '<h2>New order ' + esc_(orderId) + '</h2>' +
      '<p><b>' + esc_(o.name) + '</b> &middot; ' + esc_(o.phone) + (o.email ? ' &middot; ' + esc_(o.email) : '') + '</p>' +
      '<p><b>' + esc_(o.fulfilment) + '</b> on <b>' + esc_(prettyDate_(o.date)) + '</b>' + (o.slot ? ', ' + esc_(o.slot) : '') + '</p>' +
      (o.address ? '<p>Address: ' + esc_(o.address) + '</p>' : '') +
      '<pre style="font-family:inherit">' + esc_(row.Items) + '</pre>' +
      '<p><b>Total: ' + (o.total ? esc_(money_(o.total)) : 'to be quoted') + '</b>' + (o.quote ? ' (some items are price on request)' : '') + '</p>' +
      (o.message ? '<p>Message on cake: ' + esc_(o.message) + '</p>' : '') +
      (o.occasion ? '<p>Occasion: ' + esc_(o.occasion) + (o.occasionDate ? ' (' + esc_(o.occasionDate) + ')' : '') + '</p>' : '') +
      (o.reference ? '<p>Reference: ' + esc_(o.reference) + '</p>' : '') +
      (o.notes ? '<p>Notes: ' + esc_(o.notes) + '</p>' : '') +
      '<p><a href="' + esc_(wa) + '">Message the customer on WhatsApp</a> &middot; <a href="' + esc_(sheetUrl) + '">Open the order sheet</a></p>' +
      '<p style="color:#777">Change the Status to Confirmed in the sheet to send the customer a confirmation email.</p>';
    sendMail_(s.BakerEmail, 'New order ' + orderId + ' - ' + o.name + ' - ' + prettyDate_(o.date), html,
      'New order ' + orderId + ' from ' + o.name + ' (' + o.phone + '). ' + row.Items.replace(/\n/g, '; ') + '. Open the sheet: ' + sheetUrl, shop);
  }
  if (o.email) {
    var chtml = '<p>Hi ' + esc_(o.name.split(' ')[0]) + ',</p>' +
      '<p>Thank you for your order with ' + esc_(shop) + '! We have received it and will confirm shortly.</p>' +
      '<p><b>Order number: ' + esc_(orderId) + '</b></p>' +
      '<pre style="font-family:inherit">' + esc_(row.Items) + '</pre>' +
      '<p>' + esc_(o.fulfilment) + ' on ' + esc_(prettyDate_(o.date)) + (o.slot ? ', ' + esc_(o.slot) : '') + '</p>' +
      '<p><b>Total: ' + (o.total ? esc_(money_(o.total)) : 'we will send you a quote') + '</b></p>' +
      '<p>Your order is not final until we confirm it.</p>';
    sendMail_(o.email, shop + ' - we received your order ' + orderId, chtml,
      'Thank you for your order ' + orderId + ' with ' + shop + '. We will confirm shortly.', shop);
  }
}

function sendConfirmedEmail_(order, s) {
  var to = trim_(order.Email);
  if (!to || !validEmail_(to)) return false;
  var d = toDateStr_(order.DeliveryDate);
  var html = '<p>Hi ' + esc_(trim_(order.Customer).split(' ')[0]) + ',</p>' +
    '<p>Good news: your order <b>' + esc_(order.OrderID) + '</b> with ' + esc_(s.ShopName) + ' is <b>confirmed</b>.</p>' +
    '<pre style="font-family:inherit">' + esc_(trim_(order.Items)) + '</pre>' +
    '<p>' + esc_(trim_(order.Fulfilment)) + ' on ' + esc_(d ? prettyDate_(d) : '') + (trim_(order.TimeSlot) ? ', ' + esc_(trim_(order.TimeSlot)) : '') + '</p>' +
    '<p><b>Total: ' + esc_(money_(num_(order.Total, 0))) + '</b>' +
    (num_(order.Advance, 0) > 0 ? ' &middot; Advance received: ' + esc_(money_(num_(order.Advance, 0))) + ' &middot; Balance: ' + esc_(money_(num_(order.Balance, 0))) : '') + '</p>' +
    (trim_(s.UpiId) ? '<p>You can pay by UPI to: <b>' + esc_(s.UpiId) + '</b></p>' : '') +
    (trim_(order.Fulfilment) === 'Pickup' ? '<p>' + esc_(s.PickupNote) + '</p>' : '') +
    '<p>Thank you!</p>';
  sendMail_(to, s.ShopName + ' - order ' + order.OrderID + ' confirmed', html,
    'Your order ' + order.OrderID + ' with ' + s.ShopName + ' is confirmed.', s.ShopName);
  return true;
}

/* ============================ Edits in the Sheet ============================ */

/**
 * Installable edit trigger (created by "Finish setup").
 * - Fills in ID, date and status for rows the baker types in by hand
 * - Keeps Balance up to date
 * - Sends the "confirmed" email, stamps delivery date and cost on delivery
 */
function onSheetEdit(e) {
  if (!e || !e.range) return;
  var sh = e.range.getSheet();
  var name = sh.getName();
  var s = getSettings_();
  if (name === TAB.ORDERS) {
    var first = e.range.getRow(), lastR = Math.min(e.range.getLastRow(), first + 30);
    for (var r = Math.max(first, 2); r <= lastR; r++) processOrderRow_(r, s);
  } else if (name === TAB.CUSTOMERS) {
    CacheService.getScriptCache().remove('config');
  } else if (name === TAB.MENU || name === TAB.SETTINGS || name === TAB.BLOCKED) {
    CacheService.getScriptCache().remove('config');
  }
}

function processOrderRow_(rowNum, s) {
  var data = readSheet_(TAB.ORDERS);
  var sh = data.sheet;
  var rec = null;
  data.rows.forEach(function (r) { if (r._row === rowNum) rec = r; });
  if (!rec) {
    var vals = sh.getRange(rowNum, 1, 1, data.headers.length).getValues()[0];
    rec = { _row: rowNum };
    data.headers.forEach(function (h, i) { if (h) rec[h] = vals[i]; });
  }
  // Rows typed by hand have no OrderID yet: give them one once a name and phone exist.
  if (trim_(rec.OrderID) === '') {
    if (trim_(rec.Customer) === '' || trim_(rec.Phone) === '') return;
    var init = { OrderID: nextOrderId_(data, s.OrderPrefix || 'SM') };
    if (!trim_(rec.Placed)) init.Placed = new Date();
    if (!trim_(rec.Source)) init.Source = 'Phone';
    if (!trim_(rec.Status)) init.Status = STATUS.NEW;
    if (!trim_(rec.PaidInFull)) init.PaidInFull = 'No';
    if (!trim_(rec.ReminderOK)) init.ReminderOK = 'No';
    setCells_(data, rowNum, init);
    formatOrderRow_(sh, data.headers, rowNum);
    data = readSheet_(TAB.ORDERS);
    rec = null;
    data.rows.forEach(function (r) { if (r._row === rowNum) rec = r; });
    if (!rec) return;
  }
  var upd = {};
  // Balance = Total - Advance, or 0 once paid in full
  var total = num_(rec.Total, 0), adv = num_(rec.Advance, 0);
  var balance = yes_(rec.PaidInFull) ? 0 : Math.max(0, total - adv);
  if (rec.Balance === '' || num_(rec.Balance, -1) !== balance) upd.Balance = balance;

  var status = trim_(rec.Status);
  if (status === STATUS.DELIVERED) {
    if (!toDateStr_(rec.DeliveredOn)) {
      upd.DeliveredOn = new Date();
    }
    if (trim_(rec.CostOfGoods) === '') upd.CostOfGoods = computeCostOfGoods_(rec);
  }
  if (status === STATUS.CONFIRMED && trim_(rec.ConfirmedEmailSent) === '' && trim_(rec.Email)) {
    try { if (sendConfirmedEmail_(rec, s)) upd.ConfirmedEmailSent = new Date(); } catch (err) { console.error(err); }
  }
  if (Object.keys(upd).length) {
    setCells_(data, rowNum, upd);
    if (upd.DeliveredOn) formatOrderRow_(sh, data.headers, rowNum);
  }
  var phone = normPhone_(rec.Phone, s.DefaultCountryCode);
  if (phone) {
    upsertCustomer_({
      phone: phone, name: trim_(rec.Customer), email: trim_(rec.Email),
      address: trim_(rec.Fulfilment) === 'Delivery' ? trim_(rec.Address) : '',
      consent: yes_(rec.ReminderOK), occasion: trim_(rec.Occasion), occasionDate: toDateStr_(rec.OccasionDate)
    }, s);
  }
  CacheService.getScriptCache().remove('config');
}

/** Cost of the order's items, frozen at delivery so later price changes do not alter old months. */
function computeCostOfGoods_(order) {
  var costs = {};
  var sh = ss_().getSheetByName('ProductCosts');
  if (sh && sh.getLastRow() >= 2) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 6).getValues().forEach(function (r) {
      var item = trim_(r[0]), size = trim_(r[1]);
      if (item && size && trim_(r[5]) !== '') costs[item.toLowerCase() + '|' + size.toLowerCase()] = num_(r[5], 0);
    });
  }
  var lines = [];
  try { lines = JSON.parse(trim_(order.ItemsJSON) || '[]'); } catch (e) { lines = []; }
  var sum = 0;
  lines.forEach(function (l) {
    var c = costs[trim_(l.item).toLowerCase() + '|' + trim_(l.size).toLowerCase()];
    if (c !== undefined) sum += c * num_(l.qty, 0);
  });
  return Math.round(sum * 100) / 100;
}

/* ============================ Photo upload ============================ */

function handleUpload_(p) {
  var s = getSettings_();
  var pass = trim_(s.UploadPasscode);
  if (!pass || pass === 'change-me') return { ok: false, error: 'Photo upload is switched off. Set a passcode in the Settings tab first.' };
  if (rateLimited_('up_fail_gate', 400, 900)) return { ok: false, error: 'Too many attempts. Please wait a few minutes.' };
  var failKey = 'up_fail';
  var fails = parseInt(CacheService.getScriptCache().get(failKey) || '0', 10);
  if (fails >= 5) return { ok: false, error: 'Too many wrong passcodes. Please wait 15 minutes.' };
  if (trim_(p.passcode) !== pass) {
    CacheService.getScriptCache().put(failKey, String(fails + 1), 900);
    return { ok: false, error: 'Wrong passcode.' };
  }
  var mime = trim_(p.mime);
  if (['image/jpeg', 'image/png', 'image/webp'].indexOf(mime) < 0) return { ok: false, error: 'Please choose a JPG, PNG or WebP photo.' };
  var b64 = trim_(p.data);
  if (!b64 || b64.length > 3500000) return { ok: false, error: 'That photo is too large. Please choose a smaller one.' };
  var target = trim_(p.target).toLowerCase() || 'menu';
  if (['menu', 'gallery', 'about', 'blog'].indexOf(target) < 0) return { ok: false, error: 'Unknown photo type.' };
  var item = trim_(p.item).slice(0, 80);
  if (!item && target !== 'about') return { ok: false, error: target === 'menu' ? 'Please enter the menu item name.' : 'Please enter a title for the photo.' };
  if (target === 'about') item = 'About photo';

  var bytes = Utilities.base64Decode(b64);
  var ext = mime === 'image/png' ? 'png' : (mime === 'image/webp' ? 'webp' : 'jpg');
  var blob = Utilities.newBlob(bytes, mime, (target + ' ' + item).replace(/[^\w\- ]/g, '') + '.' + ext);
  var folder = photoFolder_();
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  var url = photoUrl_(file.getId(), target === 'menu' ? 900 : 1000);
  var cache = CacheService.getScriptCache();

  if (target === 'gallery') {
    var g = readSheetOpt_(TAB.GALLERY);
    if (!g.sheet) return { ok: false, error: 'The Gallery tab is missing. In the Sheet, click Bakery, then "Add website sections".' };
    appendRowObj_(g, { Title: item, Category: trim_(p.category).slice(0, 40), Image: url, Caption: trim_(p.caption).slice(0, 300), Show: 'Yes' });
    cache.remove('config');
    return { ok: true, url: url, message: 'Photo saved and added to your Gallery as "' + item + '".' };
  }
  if (target === 'about') {
    setSetting_('AboutPhoto', url, 'Photo shown in the About section. Added by the photo upload page.');
    cache.remove('config');
    return { ok: true, url: url, message: 'Photo saved as your About photo.' };
  }
  if (target === 'blog') {
    var b = readSheetOpt_(TAB.BLOG), bhit = 0;
    if (b.sheet) {
      var bcol = colIndex_(b.headers, 'Image');
      b.rows.forEach(function (r) {
        if (trim_(r.Title).toLowerCase() === item.toLowerCase()) { b.sheet.getRange(r._row, bcol, 1, 1).setValue(url); bhit++; }
      });
    }
    cache.remove('config');
    return { ok: true, url: url, matched: bhit, message: bhit ? 'Photo saved and added to the blog post "' + item + '".' : 'Photo saved, but no blog post has the title "' + item + '". Paste this link into the Image column of that post: ' + url };
  }

  var menu = readSheet_(TAB.MENU);
  var hit = 0, imgCol = colIndex_(menu.headers, 'Image');
  menu.rows.forEach(function (r) {
    if (trim_(r.Item).toLowerCase() === item.toLowerCase()) {
      menu.sheet.getRange(r._row, imgCol, 1, 1).setValue(url);
      hit++;
    }
  });
  cache.remove('config');
  return { ok: true, url: url, matched: hit, message: hit ? 'Photo saved and added to ' + item + '.' : 'Photo saved, but no menu item is named "' + item + '". Paste this link into the Image column: ' + url };
}

/** Sets one row of the Settings tab, adding the row if it is missing. */
function setSetting_(key, value, note) {
  var sh = ss_().getSheetByName(TAB.SETTINGS);
  if (!sh) return;
  var n = sh.getLastRow();
  var keys = n >= 2 ? sh.getRange(2, 1, n - 1, 1).getValues() : [];
  for (var i = 0; i < keys.length; i++) {
    if (trim_(keys[i][0]) === key) { sh.getRange(i + 2, 2, 1, 1).setValue(value); return; }
  }
  sh.getRange(n + 1, 1, 1, 3).setValues([[key, value, note || '']]);
}

function photoUrl_(id, width) { return 'https://drive.google.com/thumbnail?id=' + id + '&sz=w' + (width || 900); }

function photoFolder_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('photoFolderId');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* recreate below */ } }
  var f = DriveApp.createFolder(getSettings_().ShopName + ' - menu photos');
  props.setProperty('photoFolderId', f.getId());
  return f;
}

/** Bulk option: photos dropped in the folder, named after the menu item (e.g. "Chocolate Truffle Cake.jpg"). */
function matchPhotosFromFolder() {
  var folder = photoFolder_(), files = folder.getFiles(), byName = {};
  while (files.hasNext()) {
    var f = files.next();
    var base = f.getName().replace(/\.[^.]+$/, '').toLowerCase().trim();
    f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    byName[base] = f.getId();
  }
  var menu = readSheet_(TAB.MENU), imgCol = colIndex_(menu.headers, 'Image'), n = 0;
  menu.rows.forEach(function (r) {
    var id = byName[trim_(r.Item).toLowerCase()];
    if (id && !trim_(r.Image)) { menu.sheet.getRange(r._row, imgCol, 1, 1).setValue(photoUrl_(id)); n++; }
  });
  CacheService.getScriptCache().remove('config');
  SpreadsheetApp.getUi().alert(n + ' menu rows now have a photo.\n\nPhoto folder: ' + folder.getUrl());
}

/* ============================ Daily reminders ============================ */

/**
 * Works out which customers to contact. Pure function: no Sheet access.
 * ctx = { today, settings, customers[], orders[], occasions[], existingKeys{} }
 */
function buildReminders_(ctx) {
  var s = ctx.settings, today = ctx.today, cc = s.DefaultCountryCode;
  var lead = Math.max(0, Math.floor(num_(s.ReminderLeadDays, 5)));
  var out = [], seen = {};

  var cust = {};
  ctx.customers.forEach(function (c) {
    var p = normPhone_(c.Phone, cc);
    if (p) cust[p] = c;
  });
  var optedIn = function (p) { return cust[p] && yes_(cust[p].ReminderOK); };

  var add = function (phone, type, due, reason) {
    var key = phone + '|' + type + '|' + due;
    if (ctx.existingKeys[key] || seen[key]) return;
    seen[key] = true;
    var c = cust[phone];
    var name = trim_(c.Name) || 'there';
    var items = trim_(c.LastOrderItems) || 'our bakes';
    var msg = fillTemplate_(s.ReminderTemplate, {
      name: name.split(' ')[0], shop: s.ShopName, items: items, reason: reason, date: prettyDate_(due)
    }).replace(/\s{2,}/g, ' ').trim();
    out.push({
      key: key, due: due, name: name, phone: phone, reason: reason, items: items, message: msg,
      link: waLink_(phone, msg)
    });
  };
  var withinWindow = function (due) {
    var d = dayNum_(due) - dayNum_(today);
    return d >= 0 && d <= lead;
  };

  if (yes_(s.ReminderOnOccasions)) {
    ctx.occasions.forEach(function (o) {
      var p = normPhone_(o.Phone, cc), ds = toDateStr_(o.Date);
      if (!p || !ds || !optedIn(p)) return;
      var due = nextOccurrence_(today, ds);
      if (due && withinWindow(due)) {
        add(p, 'occasion:' + trim_(o.Occasion).toLowerCase(), due,
          (trim_(o.Occasion) ? 'Your ' + trim_(o.Occasion).toLowerCase() : 'Your special day') + ' is coming up on ' + prettyDate_(due) + '.');
      }
    });
  }

  if (yes_(s.ReminderOnAnniversary)) {
    ctx.orders.forEach(function (o) {
      if (trim_(o.Status) === STATUS.CANCELLED) return;
      var p = normPhone_(o.Phone, cc), ds = toDateStr_(o.DeliveryDate);
      if (!p || !ds || !optedIn(p)) return;
      var due = nextOccurrence_(today, ds);
      if (!due || !withinWindow(due)) return;
      if (dayNum_(due) - dayNum_(ds) < 300) return; // only a previous year's order
      add(p, 'anniversary', due, 'It is almost a year since your last order for ' + prettyDate_(due) + '.');
    });
  }

  var gap = Math.floor(num_(s.ReorderGapDays, 0));
  if (gap > 0) {
    Object.keys(cust).forEach(function (p) {
      var c = cust[p];
      if (!optedIn(p)) return;
      var last = toDateStr_(c.LastOrder);
      if (!last) return;
      var since = dayNum_(today) - dayNum_(last);
      if (since >= gap) add(p, 'gap', addDays_(last, gap), 'It has been ' + since + ' days since your last order.');
    });
  }
  return out;
}

function dailyReminders() {
  var s = getSettings_();
  var remData = readSheet_(TAB.REMINDERS);
  var existing = {};
  remData.rows.forEach(function (r) { if (trim_(r.Key)) existing[trim_(r.Key)] = true; });
  var list = buildReminders_({
    today: todayStr_(), settings: s,
    customers: readSheet_(TAB.CUSTOMERS).rows,
    orders: readSheet_(TAB.ORDERS).rows,
    occasions: readSheet_(TAB.OCCASIONS).rows,
    existingKeys: existing
  });
  if (!list.length) return 0;
  list.forEach(function (r) {
    var rowNum = appendRowObj_(remData, {
      Created: dateToCell_(todayStr_()), DueDate: dateToCell_(r.due), Customer: r.name, Phone: r.phone,
      Reason: r.reason, LastOrderItems: r.items, Message: r.message, WhatsAppLink: r.link, Status: 'To contact', Key: r.key
    });
    ['Created', 'DueDate'].forEach(function (h) {
      remData.sheet.getRange(rowNum, colIndex_(remData.headers, h), 1, 1).setNumberFormat('dd-mmm-yyyy');
    });
    remData.last = rowNum;
  });
  if (trim_(s.BakerEmail)) {
    var html = '<h2>' + list.length + ' customer' + (list.length === 1 ? '' : 's') + ' to contact</h2><ol>' +
      list.map(function (r) {
        return '<li><b>' + esc_(r.name) + '</b> (' + esc_(r.phone) + ')<br>' + esc_(r.reason) + '<br>Last time: ' + esc_(r.items) +
          '<br><a href="' + esc_(r.link) + '">Open WhatsApp with the message ready</a></li>';
      }).join('') + '</ol><p>The full list is in the Reminders tab of your sheet: <a href="' + esc_(ss_().getUrl()) + '">open it</a>.</p>';
    sendMail_(s.BakerEmail, s.ShopName + ': ' + list.length + ' customer' + (list.length === 1 ? '' : 's') + ' to contact', html,
      list.length + ' customers to contact. Open the Reminders tab in your sheet.', s.ShopName);
  }
  return list.length;
}

/* ============================ Setup & menu ============================ */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Bakery')
    .addItem('1. Finish setup (run once)', 'finishSetup')
    .addItem('Send me a test email', 'sendTestEmail')
    .addItem('Match photos from the Drive folder', 'matchPhotosFromFolder')
    .addItem('Add website sections (Gallery, Blog, About, Instagram)', 'addWebsiteSections')
    .addItem('Run reminders now', 'runRemindersNow')
    .addToUi();
}

/** Adds the Gallery, Blog and Instagram tabs and the About/Instagram rows in Settings. Safe to run again. */
function addWebsiteSections() {
  var ui = SpreadsheetApp.getUi(), ss = ss_(), added = [];
  var widthsByTab = { Gallery: [200, 120, 360, 300, 70], Blog: [240, 110, 300, 480, 300, 70], Instagram: [420, 70] };
  [TAB.GALLERY, TAB.BLOG, TAB.INSTAGRAM].forEach(function (name) {
    if (ss.getSheetByName(name)) return;
    var sh = ss.insertSheet(name), h = HEADERS[name];
    sh.getRange(1, 1, 1, h.length).setValues([h]).setBackground('#F0287F').setFontColor('#FFFFFF').setFontWeight('bold').setVerticalAlignment('middle');
    sh.setFrozenRows(1);
    sh.getRange(2, 1, 300, h.length).setBackground('#FFFBE0').setVerticalAlignment('top').setWrap(true);
    var showCol = h.indexOf('Show') + 1;
    sh.getRange(2, showCol, 300, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Yes', 'No'], true).setAllowInvalid(true).build());
    if (name === TAB.BLOG) sh.getRange(2, h.indexOf('Date') + 1, 300, 1).setNumberFormat('dd-mmm-yyyy');
    widthsByTab[name].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
    added.push(name);
  });
  var have = {};
  var st = ss.getSheetByName(TAB.SETTINGS);
  if (st && st.getLastRow() >= 2) st.getRange(2, 1, st.getLastRow() - 1, 1).getValues().forEach(function (r) { have[trim_(r[0])] = true; });
  var rows = [
    ['AboutTitle', 'About us', 'Heading of the About section on the website.'],
    ['AboutText', '', 'Your story, shown in the About section. Leave empty to hide the section. Press Alt+Enter (Option+Enter on Mac) for a new paragraph.'],
    ['AboutPhoto', '', 'Your photo for the About section. Use the photo upload page and choose "About photo", or paste a picture link.'],
    ['InstagramHandle', '', 'Your Instagram name, for example sugarmommybakes. Adds a Follow button to the website. Leave empty to hide it.']
  ];
  rows.forEach(function (r) {
    if (have[r[0]] || !st) return;
    var row = st.getLastRow() + 1;
    st.getRange(row, 1, 1, 3).setValues([r]);
    st.getRange(row, 2).setBackground('#FFFBE0').setWrap(true).setVerticalAlignment('top');
    st.getRange(row, 3).setWrap(true).setVerticalAlignment('top');
    added.push('Settings: ' + r[0]);
  });
  CacheService.getScriptCache().remove('config');
  ui.alert(added.length
    ? 'Added: ' + added.join(', ') + '.\n\nFill them in and they appear on your website within a minute. A section stays hidden until it has something to show.'
    : 'Everything is already there. Nothing was changed.');
}

function finishSetup() {
  var ui = SpreadsheetApp.getUi();
  var triggers = ScriptApp.getProjectTriggers();
  var have = function (fn) { return triggers.some(function (t) { return t.getHandlerFunction() === fn; }); };
  if (!have('onSheetEdit')) ScriptApp.newTrigger('onSheetEdit').forSpreadsheet(ss_()).onEdit().create();
  if (!have('dailyReminders')) ScriptApp.newTrigger('dailyReminders').timeBased().everyDays(1).atHour(8).create();
  photoFolder_();
  var s = getSettings_();
  var todo = [];
  if (!trim_(s.BakerEmail)) todo.push('Add your email in Settings (BakerEmail) to get order emails.');
  if (!trim_(s.WhatsApp)) todo.push('Add your WhatsApp number in Settings (WhatsApp).');
  if (!trim_(s.UploadPasscode) || trim_(s.UploadPasscode) === 'change-me') todo.push('Choose a passcode in Settings (UploadPasscode) to use the photo upload page.');
  ui.alert('Setup done.\n\nThe edit watcher and the daily 8 am reminder check are switched on.' +
    (todo.length ? '\n\nStill to do:\n- ' + todo.join('\n- ') : '\n\nSettings look complete.'));
}

function sendTestEmail() {
  var s = getSettings_();
  if (!trim_(s.BakerEmail)) { SpreadsheetApp.getUi().alert('Add your email in Settings (BakerEmail) first.'); return; }
  sendMail_(s.BakerEmail, s.ShopName + ' - test email', '<p>This is a test. Order emails will arrive here.</p>', 'This is a test.', s.ShopName);
  SpreadsheetApp.getUi().alert('Test email sent to ' + s.BakerEmail);
}

function runRemindersNow() {
  var n = dailyReminders();
  SpreadsheetApp.getUi().alert(n ? n + ' customers added to the Reminders tab.' : 'No customers to contact right now.');
}
