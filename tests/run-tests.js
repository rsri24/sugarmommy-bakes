/* Tests for apps-script/Code.gs using an in-memory mock of Google's services.
 * Run:  python3 export_template.py ../sheet-template/SugarMommy-Bakes-Order-Sheet.xlsx > template.json
 *       node run-tests.js template.json
 */
process.env.TZ = 'Asia/Kolkata';
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const template = JSON.parse(fs.readFileSync(process.argv[2] || 'template.json', 'utf8'));
let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + (e && e.message)); }
}
function eq(a, b, msg) {
  const x = JSON.stringify(a), y = JSON.stringify(b);
  if (x !== y) throw new Error((msg || 'values differ') + '\n       got      ' + x + '\n       expected ' + y);
}
function ok(c, msg) { if (!c) throw new Error(msg || 'expected true'); }

/* ---------------------------------------------------------- mocks */
function makeSheet(name, rows) {
  const data = rows.map(r => r.slice());
  const sh = {
    _data: data,
    getName: () => name,
    getLastRow() { let n = 0; data.forEach((r, i) => { if (r.some(c => c !== '' && c !== null && c !== undefined)) n = i + 1; }); return n; },
    getLastColumn() { return Math.max(1, ...data.map(r => r.length)); },
    getMaxRows: () => 5000,
    getRange(r, c, nr, nc) {
      nr = nr || 1; nc = nc || 1;
      return {
        getValues() {
          const out = [];
          for (let i = 0; i < nr; i++) { const row = []; for (let j = 0; j < nc; j++) { const v = (data[r - 1 + i] || [])[c - 1 + j]; row.push(v === undefined ? '' : v); } out.push(row); }
          return out;
        },
        setValues(vals) { vals.forEach((row, i) => row.forEach((v, j) => { while (data.length < r + i) data.push([]); const d = data[r - 1 + i]; while (d.length < c + j) d.push(''); d[c - 1 + j] = v; })); },
        getValue() { return this.getValues()[0][0]; },
        setValue(v) { this.setValues([[v]]); },
        setNumberFormat() { return this; },
        getSheet: () => sh, getRow: () => r, getLastRow: () => r + nr - 1
      };
    }
  };
  return sh;
}
const sheets = {};
Object.keys(template).forEach(n => { sheets[n] = makeSheet(n, template[n]); });
// ProductCosts from template are formulas (not evaluated here): give real numbers like the sheet would show
sheets.ProductCosts = makeSheet('ProductCosts', [
  ['Item', 'Size', 'SellingPrice', 'IngredientCost', 'OtherCost', 'TotalCost', 'Profit', 'MarginPct'],
  ['Chocolate Truffle Cake', '500 g', 650, 165.28, 240, 405.28, 244.72, 0.37],
  ['Chocolate Truffle Cake', '1 kg', 1200, 300, 430, 730, 470, 0.39],
  ['Vanilla Cupcakes', 'Box of 6', 420, 60, 150, 210, 210, 0.5]
]);

const sent = [];
const cache = {}, props = {};
const mocks = {
  console,
  Session: { getScriptTimeZone: () => 'Asia/Kolkata' },
  Utilities: {
    formatDate(d, tz, fmt) {
      const p = n => String(n).padStart(2, '0');
      const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const mons = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      if (fmt === 'yyyy-MM-dd') return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
      if (fmt === 'EEE, dd MMM yyyy') return days[d.getDay()] + ', ' + p(d.getDate()) + ' ' + mons[d.getMonth()] + ' ' + d.getFullYear();
      throw new Error('unmocked format ' + fmt);
    },
    base64Decode: s => Buffer.from(s, 'base64'),
    newBlob: (b, m, n) => ({ b, m, n })
  },
  CacheService: { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ content: s, setMimeType() { return this; } }) },
  MailApp: { sendEmail: o => sent.push(o) },
  SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: n => sheets[n] || null, getUrl: () => 'https://docs.google.com/spreadsheets/d/TEST' }) }
};
const ctx = vm.createContext(mocks);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8'), ctx, { filename: 'Code.gs' });
const run = code => vm.runInContext(code, ctx);
run("todayStr_ = function () { return '2026-12-19'; }");
const J = o => JSON.stringify(o);
const out = r => JSON.parse(r.content);
function setSetting(k, v) {
  const rows = sheets.Settings._data;
  const row = rows.find(r => r[0] === k);
  if (row) row[1] = v; else rows.push([k, v, '']);
  delete cache.config;
}
function ordersRows() { return sheets.Orders._data.slice(1).filter(r => r[0] !== ''); }
const OH = template.Orders[0];
const cell = (row, h) => row[OH.indexOf(h)];

/* ---------------------------------------------------------- tests */
console.log('Template and script agree');
test('column headings in the template match the script', () => {
  const H = run('HEADERS');
  ['Orders', 'Customers', 'Menu', 'Occasions', 'Reminders', 'BlockedDates'].forEach(n => eq(template[n][0], H[n], n + ' headings'));
});

console.log('Date and phone helpers');
test('dates', () => {
  eq(run("addDays_('2026-12-30', 3)"), '2027-01-02');
  eq(run("toDateStr_('20/01/2027')"), '2027-01-20');
  eq(run("toDateStr_('2027-02-30')"), '');
  eq(run("nextOccurrence_('2026-12-19', '2020-12-22')"), '2026-12-22');
  eq(run("nextOccurrence_('2026-12-19', '2020-01-05')"), '2027-01-05');
  eq(run("nextOccurrence_('2026-12-19', '2024-02-29')"), '2027-02-28');
  eq(run("nextOccurrence_('2027-12-19', '2024-02-29')"), '2028-02-29');
  eq(run("nextOccurrence_('2026-12-19', '2020-12-19')"), '2026-12-19');
});
test('phones', () => {
  eq(run("normPhone_('98765 43210')"), '919876543210');
  eq(run("normPhone_('+91 98765-43210')"), '919876543210');
  eq(run("normPhone_('09876543210')"), '919876543210');
  ok(run("validPhone_('919876543210')"), 'valid mobile');
  ok(!run("validPhone_('911234567890')"), 'starts with 1 is not a mobile');
  ok(!run("validPhone_('12345')"), 'too short');
});
test('money formatting uses Indian grouping', () => {
  eq(run('money_(850)'), '\u20B9850');
  eq(run('money_(12345)'), '\u20B912,345');
  eq(run('money_(1234567.5)'), '\u20B912,34,567.50');
});

console.log('Menu');
let menu;
test('menu groups sizes into items', () => {
  menu = run('groupMenu_(readSheet_(TAB.MENU).rows, getSettings_())');
  eq(menu.map(m => m.name), ['Chocolate Truffle Cake', 'Vanilla Cupcakes', 'Custom Birthday Cake']);
  eq(menu[0].sizes, [{ label: '500 g', price: 650 }, { label: '1 kg', price: 1200 }]);
  eq(menu[0].flavours, ['Chocolate', 'Dark Chocolate']);
  eq(menu[1].eggOption, 'eggless');
  eq(menu[2].sizes[0].price, null, 'custom cake is price on request');
  eq(menu[0].minNotice, 3);
});
test('unavailable sizes are hidden', () => {
  sheets.Menu._data[2][9] = 'No'; // 1 kg row
  const m = run('groupMenu_(readSheet_(TAB.MENU).rows, getSettings_())');
  eq(m[0].sizes.length, 1);
  sheets.Menu._data[2][9] = 'Yes';
});

console.log('Order validation');
const base = () => ({
  name: 'Asha Rao', phone: '98765 43210', email: 'asha@example.com',
  items: [{ item: 'Chocolate Truffle Cake', size: '1 kg', qty: 1, flavour: 'Chocolate', egg: 'eggless', price: 1 }],
  fulfilment: 'Pickup', address: '', date: '2026-12-24', slot: '10am - 1pm', consent: true
});
const vctx = (over) => Object.assign({
  settings: run('getSettings_()'), today: '2026-12-19', menu, blocked: ['2026-12-31'], counts: { '2026-12-26': 5 }
}, over || {});
function validate(p, c) { return vm.runInContext('validateOrder_', ctx)(JSON.parse(J(p)), c || vctx()); }
test('a good order passes and the price comes from the sheet, not the browser', () => {
  const v = validate(base());
  ok(v.ok, J(v));
  eq(v.order.total, 1200);
  eq(v.order.phone, '919876543210');
});
test('too little notice is refused with the earliest date', () => {
  const p = base(); p.date = '2026-12-21';
  const v = validate(p);
  ok(!v.ok && /3 days/.test(v.error) && /22 Dec/.test(v.error), J(v));
});
test('blocked and full dates are refused', () => {
  let p = base(); p.date = '2026-12-31'; ok(/closed/.test(validate(p).error));
  p = base(); p.date = '2026-12-26'; ok(/fully booked/.test(validate(p).error));
});
test('bad phone, unknown item, bad flavour, empty cart, missing address', () => {
  let p = base(); p.phone = '12345'; ok(/mobile/.test(validate(p).error));
  p = base(); p.items[0].item = 'Moon Cake'; ok(/menu/.test(validate(p).error));
  p = base(); p.items[0].flavour = 'Durian'; ok(/flavour/.test(validate(p).error));
  p = base(); p.items = []; ok(/at least one/.test(validate(p).error));
  p = base(); p.fulfilment = 'Delivery'; ok(/address/.test(validate(p).error));
});
test('price-on-request items flag a quote', () => {
  const p = base(); p.items = [{ item: 'Custom Birthday Cake', size: 'To be quoted', qty: 1, flavour: 'Vanilla', egg: 'egg' }]; p.date = '2026-12-25';
  const v = validate(p);
  ok(v.ok && v.order.quote && v.order.total === 0, J(v));
});
test('eggless-only items are forced eggless; quantity is bounded', () => {
  let p = base(); p.items = [{ item: 'Vanilla Cupcakes', size: 'Box of 6', qty: 2, flavour: 'Vanilla', egg: 'egg' }];
  eq(validate(p).order.lines[0].egg, 'eggless');
  p.items[0].qty = 500; ok(/quantity/i.test(validate(p).error));
});

console.log('Placing orders through the web app');
setSetting('BakerEmail', 'baker@example.com');
setSetting('WhatsApp', '9876500000');
test('a website order is saved, the customer is created, both emails are sent', () => {
  const r = out(run('doPost')({ postData: { contents: J(Object.assign({ action: 'order' }, base(), { occasion: 'Birthday', occasionDate: '2018-01-05', message: 'Happy Birthday <b>Aarav</b>' })) } }));
  ok(r.ok, J(r));
  eq(r.orderId, 'SM-0001');
  const rows = ordersRows();
  eq(rows.length, 1);
  eq(cell(rows[0], 'Status'), 'New');
  eq(cell(rows[0], 'Total'), 1200);
  eq(cell(rows[0], 'Balance'), 1200);
  eq(cell(rows[0], 'ReminderOK'), 'Yes');
  const cust = sheets.Customers._data.slice(1).filter(r => r[0] !== '');
  eq(cust.length, 1);
  eq(cust[0][0], '919876543210');
  eq(cust[0][9], 1, 'orders count');
  eq(cust[0][10], 1200, 'total spent');
  eq(sheets.Occasions._data.slice(1).filter(r => r[0] !== '').length, 1);
  eq(sent.length, 2);
  eq(sent[0].to, 'baker@example.com');
  eq(sent[1].to, 'asha@example.com');
  ok(sent[0].htmlBody.includes('&lt;b&gt;Aarav&lt;/b&gt;'), 'customer text must be escaped in the baker email');
  ok(!sent[0].htmlBody.includes('<b>Aarav</b>'), 'raw html must not appear');
});
test('same customer again: no duplicate row, stats add up', () => {
  const p = base(); p.date = '2026-12-25'; p.items[0].size = '500 g';
  const r = out(run('doPost')({ postData: { contents: J(Object.assign({ action: 'order' }, p)) } }));
  ok(r.ok, J(r)); eq(r.orderId, 'SM-0002');
  const cust = sheets.Customers._data.slice(1).filter(r => r[0] !== '');
  eq(cust.length, 1); eq(cust[0][9], 2); eq(cust[0][10], 1850);
});
test('daily capacity: a full date is refused for the next customer', () => {
  setSetting('MaxOrdersPerDay', 1);
  const p = base(); p.phone = '9123456789'; p.date = '2026-12-25';
  const r = out(run('doPost')({ postData: { contents: J(Object.assign({ action: 'order' }, p)) } }));
  ok(!r.ok && /fully booked/.test(r.error), J(r));
  setSetting('MaxOrdersPerDay', 5);
});
test('config shows the full date, and no personal data', () => {
  setSetting('MaxOrdersPerDay', 1);
  const c = out(run('doGet')({ parameter: { action: 'config' } }));
  ok(c.fullDates.includes('2026-12-24') && c.fullDates.includes('2026-12-25'), J(c.fullDates));
  const text = J(c);
  ok(!/Asha|asha@example|9876543210|baker@example/.test(text), 'config must not leak customer or baker details');
  setSetting('MaxOrdersPerDay', 5);
});
test('honeypot bots get a fake success and nothing is saved', () => {
  const before = ordersRows().length;
  const r = out(run('doPost')({ postData: { contents: J(Object.assign({ action: 'order', website: 'http://spam' }, base())) } }));
  ok(r.ok); eq(ordersRows().length, before);
});
test('too many orders from one phone number are rate limited', () => {
  let last;
  for (let i = 0; i < 7; i++) {
    const p = base(); p.phone = '9000000001'; p.date = '2027-01-' + String(10 + i);
    last = out(run('doPost')({ postData: { contents: J(Object.assign({ action: 'order' }, p)) } }));
  }
  ok(!last.ok && /Too many/.test(last.error), J(last));
});
test('order status needs the right phone number', () => {
  let r = out(run('doGet')({ parameter: { action: 'status', order: 'SM-0001', phone: '98765 43210' } }));
  ok(r.ok && r.status === 'New' && r.total === 1200, J(r));
  r = out(run('doGet')({ parameter: { action: 'status', order: 'SM-0001', phone: '9999999999' } }));
  ok(!r.ok);
});

console.log('Editing the sheet by hand');
function editRow(rowNum) {
  const e = { range: { getSheet: () => sheets.Orders, getRow: () => rowNum, getLastRow: () => rowNum } };
  run('onSheetEdit')(e);
}
test('a phone order typed in by hand gets an ID, a status, a balance and a customer', () => {
  const sh = sheets.Orders;
  const next = run('lastDataRow_')(sh, 1) + 1;
  const put = (h, v) => { sh._data[next - 1] = sh._data[next - 1] || []; sh._data[next - 1][OH.indexOf(h)] = v; };
  put('Customer', 'Meera Nair'); put('Phone', '9811122233'); put('Items', '1 x Brownie box');
  put('Total', 900); put('Advance', 300); put('DeliveryDate', new Date(2027, 0, 20, 12)); put('Email', 'meera@example.com');
  for (let i = 0; i < OH.length; i++) if (sh._data[next - 1][i] === undefined) sh._data[next - 1][i] = '';
  editRow(next);
  const row = sh._data[next - 1];
  ok(/^SM-\d{4}$/.test(cell(row, 'OrderID')), 'order id ' + cell(row, 'OrderID'));
  eq(cell(row, 'Source'), 'Phone'); eq(cell(row, 'Status'), 'New'); eq(cell(row, 'Balance'), 600);
  const cust = sheets.Customers._data.find(r => r[0] === '919811122233');
  ok(cust, 'customer row created');
  global.__row = next;
});
test('Confirmed sends one email only; Delivered stamps date and cost', () => {
  const sh = sheets.Orders, n = global.__row, row = sh._data[n - 1];
  const before = sent.length;
  row[OH.indexOf('Status')] = 'Confirmed';
  editRow(n); editRow(n);
  eq(sent.length - before, 1, 'one confirmation email');
  ok(sent[sent.length - 1].to === 'meera@example.com');
  row[OH.indexOf('ItemsJSON')] = J([{ item: 'Chocolate Truffle Cake', size: '500 g', qty: 2 }, { item: 'Vanilla Cupcakes', size: 'Box of 6', qty: 1 }]);
  row[OH.indexOf('Status')] = 'Delivered';
  editRow(n);
  ok(Object.prototype.toString.call(cell(row, 'DeliveredOn')) === '[object Date]', 'delivered date set');
  eq(cell(row, 'CostOfGoods'), 405.28 * 2 + 210, 'cost frozen from ProductCosts');
  row[OH.indexOf('PaidInFull')] = 'Yes'; editRow(n);
  eq(cell(row, 'Balance'), 0);
});

console.log('Reminders');
const cust = (o) => Object.assign({ Phone: '919000000001', Name: 'Priya Shah', ReminderOK: 'Yes', LastOrderItems: '1 x Truffle cake 1 kg', LastOrder: '' }, o);
const rctx = (o) => Object.assign({
  today: '2026-12-19', settings: run('getSettings_()'), customers: [cust()], orders: [], occasions: [], existingKeys: {}
}, o);
const build = c => vm.runInContext('buildReminders_', ctx)(JSON.parse(J(c)));
test('an occasion within the lead time is reminded, with a ready WhatsApp message', () => {
  const r = build(rctx({ occasions: [{ Phone: '919000000001', Occasion: 'Birthday', Date: '2015-12-23' }] }));
  eq(r.length, 1);
  ok(r[0].message.startsWith('Hi Priya!') && r[0].message.includes('birthday') && r[0].message.includes('Truffle cake'), r[0].message);
  ok(r[0].link.startsWith('https://wa.me/919000000001?text='));
  eq(r[0].due, '2026-12-23');
});
test('occasions outside the window, or without consent, are skipped', () => {
  eq(build(rctx({ occasions: [{ Phone: '919000000001', Occasion: 'Birthday', Date: '2015-12-30' }] })).length, 0);
  eq(build(rctx({ customers: [cust({ ReminderOK: 'No' })], occasions: [{ Phone: '919000000001', Occasion: 'Birthday', Date: '2015-12-23' }] })).length, 0);
});
test('anniversary of last year\'s order is reminded, but not an order from last month', () => {
  eq(build(rctx({ orders: [{ Phone: '919000000001', Status: 'Delivered', DeliveryDate: '2025-12-22' }] })).length, 1);
  eq(build(rctx({ orders: [{ Phone: '919000000001', Status: 'Delivered', DeliveryDate: '2026-11-22' }] })).length, 0);
  eq(build(rctx({ orders: [{ Phone: '919000000001', Status: 'Cancelled', DeliveryDate: '2025-12-22' }] })).length, 0);
});
test('reorder gap works only when switched on, and the same reminder is never repeated', () => {
  const s = run('getSettings_()'); s.ReorderGapDays = '30';
  const c = rctx({ settings: s, customers: [cust({ LastOrder: '2026-11-10' })] });
  eq(build(c).length, 1);
  c.existingKeys = { [build(c)[0].key]: true };
  eq(build(c).length, 0);
  eq(build(rctx({ customers: [cust({ LastOrder: '2026-11-10' })] })).length, 0, 'off by default');
});
test('the daily job writes the Reminders tab and emails one digest, once', () => {
  const sh = sheets.Occasions;
  sh._data.push(['919811122233', 'Meera Nair', 'Anniversary', new Date(2015, 11, 22, 12), '']);
  const cu = sheets.Customers._data.find(r => r[0] === '919811122233'); cu[5] = 'Yes';
  const before = sent.length;
  const n = run('dailyReminders')();
  ok(n >= 1, 'created ' + n);
  const rem = sheets.Reminders._data.slice(1).filter(r => r[0] !== '');
  eq(rem.length, n);
  eq(rem[0][8], 'To contact');
  eq(sent.length - before, 1, 'one digest email');
  eq(run('dailyReminders')(), 0, 'second run adds nothing');
});

console.log('Photo upload');
test('upload is off until a passcode is set, and wrong passcodes are refused', () => {
  setSetting('UploadPasscode', '');
  const post = b => out(run('doPost')({ postData: { contents: J(Object.assign({ action: 'upload', mime: 'image/jpeg', data: 'AAAA', item: 'X' }, b)) } }));
  ok(/switched off/.test(post({ passcode: 'x' }).error));
  setSetting('UploadPasscode', 'pinkcake');
  ok(/Wrong passcode/.test(post({ passcode: 'nope' }).error));
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
