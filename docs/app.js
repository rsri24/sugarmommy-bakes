/* SugarMommy Bakes - customer website.
 * Plain JavaScript, no build step. All text from the order sheet is inserted with textContent. */
(function () {
  'use strict';

  var CFG = window.BAKERY_CONFIG || {};
  var DEMO = !CFG.SCRIPT_URL;
  var state = { cfg: null, cart: [], category: 'All' };

  function $(sel, root) { return (root || document).querySelector(sel); }
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k === 'class') n.className = attrs[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function show(n, yes) { n.hidden = !yes; }

  function money(n) {
    try { return '\u20B9' + new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(n); }
    catch (e) { return '\u20B9' + n; }
  }
  function pad(n) { return String(n).padStart(2, '0'); }
  function addDays(dateStr, n) {
    var d = new Date(dateStr + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function prettyDate(s, short) {
    var d = new Date(s + 'T12:00:00');
    if (isNaN(d.getTime())) return s;
    try {
      return d.toLocaleDateString('en-IN', short ? { day: 'numeric', month: 'short' } : { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    } catch (e) { return s; }
  }
  function safeImg(url) { return /^https:\/\//i.test(url || '') ? url : ''; }
  function store(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* storage may be blocked */ } }
  function load(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } }

  /* ------------------------------------------------------------ data */

  function loadConfig() {
    if (DEMO) return Promise.resolve(window.BAKERY_DEMO);
    return fetch(CFG.SCRIPT_URL + '?action=config&t=' + Date.now())
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j || !j.ok) throw new Error('bad config'); return j; });
  }

  function post(body) {
    return fetch(CFG.SCRIPT_URL, { method: 'POST', body: JSON.stringify(body) }).then(function (r) { return r.json(); });
  }

  /* ------------------------------------------------------------ page chrome */

  function applyShop() {
    var s = state.cfg.shop;
    document.title = s.name + ' - ' + (s.tagline || 'Homemade cakes and bakes');
    $('#shopName').textContent = s.name;
    $('#heroTitle').textContent = s.tagline || 'Homemade with love';
    $('#footerText').textContent = s.name + '. Made with love at home.';
    $('#consentText').textContent = s.consentText || 'OK to send me occasional reminders on WhatsApp';
    var ann = $('#announcement');
    ann.textContent = s.announcement || '';
    show(ann, !!s.announcement);
    show($('#demoBanner'), DEMO);
    var wa = $('#footerWa');
    if (s.whatsapp) { wa.href = 'https://wa.me/' + s.whatsapp; show(wa, true); }
    var slot = $('#slotSelect');
    clear(slot);
    if (s.slots && s.slots.length) {
      slot.appendChild(el('option', { value: '', text: 'Choose a time' }));
      s.slots.forEach(function (t) { slot.appendChild(el('option', { value: t, text: t })); });
      show(slot.parentNode, true);
    } else { show(slot.parentNode, false); }
    updateFulfilNote();
  }

  /* ------------------------------------------------------------ menu */

  function renderChips() {
    var wrap = $('#categoryChips');
    clear(wrap);
    var cats = ['All'];
    state.cfg.menu.forEach(function (it) { if (cats.indexOf(it.category) < 0) cats.push(it.category); });
    if (cats.length <= 2) { show(wrap, false); return; }
    show(wrap, true);
    cats.forEach(function (c) {
      var b = el('button', { type: 'button', class: 'chip', text: c, 'aria-pressed': String(c === state.category) });
      b.addEventListener('click', function () { state.category = c; renderChips(); renderMenu(); });
      wrap.appendChild(b);
    });
  }

  function renderMenu() {
    var grid = $('#menuGrid');
    clear(grid);
    var items = state.cfg.menu.filter(function (it) { return state.category === 'All' || it.category === state.category; });
    $('#menuLoading').hidden = true;
    if (!items.length) {
      var e = $('#menuError');
      e.textContent = 'The menu is being updated. Please check back soon, or message us on WhatsApp.';
      show(e, true);
      return;
    }
    show($('#menuError'), false);
    items.forEach(function (it) { grid.appendChild(card(it)); });
  }

  function card(it) {
    var img = safeImg(it.image);
    var media = el('div', { class: 'card-img' });
    if (img) media.appendChild(el('img', { src: img, alt: it.name, loading: 'lazy' }));
    else media.appendChild(el('span', { class: 'ph', 'aria-hidden': 'true', text: '\uD83E\uDDC1' }));

    var priceEl = el('div', { class: 'price' });
    var sizeSel = el('select', { 'aria-label': 'Size for ' + it.name });
    it.sizes.forEach(function (s, i) {
      sizeSel.appendChild(el('option', { value: String(i), text: s.label + (s.price ? ' - ' + money(s.price) : ' - price on request') }));
    });
    function showPrice() {
      var s = it.sizes[+sizeSel.value];
      priceEl.textContent = s.price ? money(s.price) : 'Price on request';
    }
    sizeSel.addEventListener('change', showPrice);
    showPrice();

    var controls = el('div', { class: 'card-controls' });
    controls.appendChild(sizeSel);
    var flavourSel = null, eggSel = null;
    if (it.flavours && it.flavours.length) {
      flavourSel = el('select', { 'aria-label': 'Flavour for ' + it.name });
      it.flavours.forEach(function (f) { flavourSel.appendChild(el('option', { value: f, text: f })); });
      controls.appendChild(flavourSel);
    }
    if (it.eggOption === 'both') {
      eggSel = el('select', { 'aria-label': 'Egg or eggless for ' + it.name });
      eggSel.appendChild(el('option', { value: 'eggless', text: 'Eggless' }));
      eggSel.appendChild(el('option', { value: 'egg', text: 'With egg' }));
      controls.appendChild(eggSel);
    }
    var qty = 1;
    var qtyNum = el('span', { text: '1', 'aria-live': 'polite' });
    var minus = el('button', { type: 'button', 'aria-label': 'Fewer', text: '-' });
    var plus = el('button', { type: 'button', 'aria-label': 'More', text: '+' });
    minus.addEventListener('click', function () { qty = Math.max(1, qty - 1); qtyNum.textContent = qty; });
    plus.addEventListener('click', function () { qty = Math.min(20, qty + 1); qtyNum.textContent = qty; });
    var add = el('button', { type: 'button', class: 'btn', text: 'Add to order' });
    add.addEventListener('click', function () {
      var s = it.sizes[+sizeSel.value];
      addToCart({
        item: it.name, size: s.label, price: s.price || 0, qty: qty,
        flavour: flavourSel ? flavourSel.value : '',
        egg: it.eggOption === 'eggless' ? 'eggless' : (it.eggOption === 'egg' ? 'egg' : (eggSel ? eggSel.value : 'eggless')),
        minNotice: it.minNotice
      });
      add.textContent = 'Added \u2713';
      setTimeout(function () { add.textContent = 'Add to order'; }, 1200);
    });
    controls.appendChild(el('div', { class: 'qty-row' }, [el('div', { class: 'qty' }, [minus, qtyNum, plus]), add]));

    var body = el('div', { class: 'card-body' }, [
      el('h3', { text: it.name }),
      it.description ? el('p', { class: 'desc', text: it.description }) : null,
      it.eggOption === 'eggless' ? el('p', { class: 'desc', text: 'Always eggless' }) : null,
      priceEl, controls
    ]);
    return el('article', { class: 'card' }, [media, body]);
  }

  /* ------------------------------------------------------------ cart */

  function lineKey(l) { return [l.item, l.size, l.flavour, l.egg].join('|'); }

  function addToCart(line) {
    var k = lineKey(line), found = null;
    state.cart.forEach(function (l) { if (lineKey(l) === k) found = l; });
    if (found) found.qty = Math.min(50, found.qty + line.qty);
    else state.cart.push(line);
    renderCart();
  }

  function cartTotals() {
    var total = 0, quote = false;
    state.cart.forEach(function (l) { if (l.price) total += l.price * l.qty; else quote = true; });
    return { total: total, quote: quote };
  }

  function renderCart() {
    var list = $('#cartList');
    clear(list);
    var n = state.cart.length;
    state.cart.forEach(function (l, i) {
      var sub = [l.size, l.egg === 'eggless' ? 'Eggless' : (l.egg === 'egg' ? 'With egg' : ''), l.flavour].filter(Boolean).join(' - ');
      var minus = el('button', { type: 'button', 'aria-label': 'Fewer ' + l.item, text: '-' });
      var plus = el('button', { type: 'button', 'aria-label': 'More ' + l.item, text: '+' });
      minus.addEventListener('click', function () { l.qty = Math.max(1, l.qty - 1); renderCart(); });
      plus.addEventListener('click', function () { l.qty = Math.min(50, l.qty + 1); renderCart(); });
      var rm = el('button', { type: 'button', class: 'remove', text: 'Remove' });
      rm.addEventListener('click', function () { state.cart.splice(i, 1); renderCart(); });
      list.appendChild(el('li', {}, [
        el('div', {}, [el('div', { class: 'line-title', text: l.item }), el('div', { class: 'line-sub', text: sub })]),
        el('div', { class: 'line-price', text: l.price ? money(l.price * l.qty) : 'On request' }),
        el('div', { class: 'qty' }, [minus, el('span', { text: String(l.qty) }), plus]),
        rm
      ]));
    });
    var t = cartTotals();
    show($('#cartEmpty'), n === 0);
    show($('#cartTotal'), n > 0);
    $('#cartTotalValue').textContent = t.total ? money(t.total) + (t.quote ? ' + quote' : '') : 'To be quoted';
    show($('#quoteNote'), t.quote);
    show($('#orderForm'), n > 0);
    var badge = $('#cartCount');
    var count = state.cart.reduce(function (a, l) { return a + l.qty; }, 0);
    badge.textContent = count;
    show(badge, count > 0);
    updateDateRules();
  }

  /* ------------------------------------------------------------ date rules */

  function minNoticeDays() {
    var m = state.cfg.shop.defaultMinNotice || 0;
    state.cart.forEach(function (l) { m = Math.max(m, l.minNotice || 0); });
    return m;
  }
  function unavailable() { return state.cfg.blockedDates.concat(state.cfg.fullDates); }

  function updateDateRules() {
    if (!state.cfg) return;
    var input = $('#orderForm [name=date]');
    var earliest = addDays(state.cfg.today, minNoticeDays());
    var latest = addDays(state.cfg.today, state.cfg.shop.bookingWindowDays || 180);
    input.min = earliest;
    input.max = latest;
    if (input.value && input.value < earliest) input.value = '';
    var note = 'Earliest date for your order: ' + prettyDate(earliest) + ' (' + minNoticeDays() + ' day' + (minNoticeDays() === 1 ? '' : 's') + ' notice).';
    var off = unavailable().filter(function (d) { return d >= earliest; }).sort().slice(0, 8);
    if (off.length) note += ' Not available: ' + off.map(function (d) { return prettyDate(d, true); }).join(', ') + '.';
    $('#dateNote').textContent = note;
    $('#dateNote').className = 'note';
  }

  function checkChosenDate() {
    var input = $('#orderForm [name=date]');
    if (input.value && unavailable().indexOf(input.value) >= 0) {
      var bad = prettyDate(input.value, true);
      input.value = '';
      updateDateRules();
      $('#dateNote').textContent = 'Sorry, ' + bad + ' is not available. Please choose another date. ' + $('#dateNote').textContent;
      $('#dateNote').className = 'error-box';
      return false;
    }
    updateDateRules();
    return true;
  }

  function updateFulfilNote() {
    var form = $('#orderForm');
    var delivery = form.elements.fulfilment.value === 'Delivery';
    show($('#addressWrap'), delivery);
    $('#fulfilNote').textContent = state.cfg ? (delivery ? state.cfg.shop.deliveryNote : state.cfg.shop.pickupNote) : '';
  }

  /* ------------------------------------------------------------ submit */

  function formError(msg) {
    var box = $('#formError');
    box.textContent = msg;
    show(box, !!msg);
    if (msg) box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function onSubmit(ev) {
    ev.preventDefault();
    formError('');
    var f = ev.target;
    var name = f.elements.name.value.trim(), phone = f.elements.phone.value.replace(/\D/g, '');
    if (name.length < 2) return formError('Please enter your name.');
    if (phone.length < 10) return formError('Please enter your 10-digit mobile number.');
    if (!f.elements.date.value) return formError('Please choose the date you need your order.');
    if (!checkChosenDate()) return formError('That date is not available. Please choose another.');
    if (f.elements.fulfilment.value === 'Delivery' && f.elements.address.value.trim().length < 8) return formError('Please enter your delivery address.');
    if (state.cfg.shop.slots && state.cfg.shop.slots.length && !f.elements.slot.value) return formError('Please choose a time slot.');

    var payload = {
      action: 'order', name: name, phone: phone, email: f.elements.email.value.trim(),
      items: state.cart.map(function (l) { return { item: l.item, size: l.size, qty: l.qty, flavour: l.flavour, egg: l.egg }; }),
      fulfilment: f.elements.fulfilment.value, address: f.elements.address.value.trim(), date: f.elements.date.value, slot: f.elements.slot.value,
      message: f.elements.message.value.trim(), reference: f.elements.reference.value.trim(), notes: f.elements.notes.value.trim(),
      occasion: f.elements.occasion.value, occasionDate: f.elements.occasion.value ? f.elements.occasionDate.value : '',
      consent: f.elements.consent.checked, website: f.elements.website.value
    };
    var btn = $('#submitBtn');
    btn.disabled = true;
    btn.textContent = 'Sending...';
    var snapshot = { lines: state.cart.slice(), totals: cartTotals() };
    var done = DEMO
      ? new Promise(function (res) { setTimeout(function () { res({ ok: true, orderId: 'SM-DEMO', total: snapshot.totals.total, quote: snapshot.totals.quote, date: payload.date, slot: payload.slot, summary: demoSummary(snapshot.lines) }); }, 500); })
      : post(payload);
    done.then(function (res) {
      btn.disabled = false;
      btn.textContent = 'Place order';
      if (!res || !res.ok) { formError((res && res.error) || 'Something went wrong. Please try again.'); return; }
      store('customer', { name: name, phone: phone, email: payload.email });
      showConfirmation(res, payload);
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = 'Place order';
      formError('We could not reach the order system. Please check your connection and try again, or message us on WhatsApp.');
    });
  }

  function demoSummary(lines) {
    return lines.map(function (l) { return l.qty + ' x ' + l.item + ' (' + l.size + ')'; }).join('\n');
  }

  function showConfirmation(res, payload) {
    var s = state.cfg.shop;
    $('#confirmId').textContent = res.orderId;
    $('#confirmSummary').textContent = res.summary || '';
    $('#confirmWhen').textContent = payload.fulfilment + ' on ' + prettyDate(res.date) + (res.slot ? ', ' + res.slot : '');
    $('#confirmTotal').textContent = res.total ? 'Total: ' + money(res.total) + (res.quote ? ' + quote for items on request' : '') : 'We will send you a quote.';
    var upi = $('#confirmUpi');
    if (s.upiId) { upi.textContent = 'Once confirmed, you can pay by UPI to ' + s.upiId + '.'; show(upi, true); } else show(upi, false);
    var wa = $('#confirmWa');
    if (s.whatsapp) {
      var text = 'Hi! I just placed order ' + res.orderId + ' on your website.\n' + (res.summary || '') + '\n' + payload.fulfilment + ' on ' + prettyDate(res.date) + (res.slot ? ', ' + res.slot : '');
      wa.href = 'https://wa.me/' + s.whatsapp + '?text=' + encodeURIComponent(text);
      show(wa, true);
    } else show(wa, false);
    state.cart = [];
    $('#orderForm').reset();
    updateFulfilNote();
    renderCart();
    show($('#orderPanel'), false);
    show($('#confirmPanel'), true);
    $('#confirmPanel').focus();
    $('#confirmPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ------------------------------------------------------------ status check */

  function onStatus(ev) {
    ev.preventDefault();
    var f = ev.target, err = $('#statusError'), card = $('#statusCard');
    show(err, false); show(card, false);
    var order = f.elements.order.value.trim(), phone = f.elements.phone.value.trim();
    if (!order || !phone) { err.textContent = 'Please enter your order number and phone number.'; show(err, true); return; }
    if (DEMO) { err.textContent = 'Order lookup is not available in preview mode.'; show(err, true); return; }
    fetch(CFG.SCRIPT_URL + '?action=status&order=' + encodeURIComponent(order) + '&phone=' + encodeURIComponent(phone))
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j.ok) { err.textContent = j.error || 'We could not find that order.'; show(err, true); return; }
        clear(card);
        card.appendChild(el('p', {}, [el('span', { class: 'status-pill', text: j.status })]));
        card.appendChild(el('p', {}, [el('strong', { text: 'Order ' + j.orderId })]));
        card.appendChild(el('pre', { text: j.items, style: 'white-space:pre-wrap;font:inherit;margin:0 0 8px' }));
        if (j.deliveryDate) card.appendChild(el('p', { text: j.fulfilment + ' on ' + prettyDate(j.deliveryDate) + (j.timeSlot ? ', ' + j.timeSlot : '') }));
        if (j.total) card.appendChild(el('p', { text: 'Total ' + money(j.total) + (j.balance ? ' - balance due ' + money(j.balance) : ' - fully paid') }));
        show(card, true);
      })
      .catch(function () { err.textContent = 'We could not reach the order system. Please try again.'; show(err, true); });
  }

  /* ------------------------------------------------------------ start */

  /* ---------------- About, Gallery, Blog, Instagram ---------------- */

  function renderSections() {
    var c = state.cfg || {};
    renderAbout(c.about);
    renderGallery(c.gallery || []);
    renderBlog(c.blog || []);
    renderInstagram(c.instagram);
    ['about', 'gallery', 'blog'].forEach(function (id) {
      var link = document.querySelector('nav [data-sec="' + id + '"]');
      if (link) link.hidden = $('#' + id).hidden;
    });
  }

  function paragraphsInto(box, text) {
    clear(box);
    String(text || '').split('\n').forEach(function (t) { if (t.trim()) box.appendChild(el('p', { text: t })); });
  }

  function renderAbout(a) {
    var sec = $('#about');
    var has = a && (a.text || a.photo);
    show(sec, !!has);
    if (!has) return;
    $('#aboutTitle').textContent = a.title || 'About us';
    paragraphsInto($('#aboutBody'), a.text);
    var ph = $('#aboutPhoto'), src = safeImg(a.photo);
    if (src) { ph.src = src; ph.alt = 'The baker at ' + ((state.cfg.shop || {}).name || 'our bakery'); ph.hidden = false; } else ph.hidden = true;
    sec.classList.toggle('no-photo', !src);
  }

  var galleryCat = '';

  function renderGallery(items) {
    show($('#gallery'), items.length > 0);
    if (!items.length) return;
    var cats = [];
    items.forEach(function (g) { if (g.category && cats.indexOf(g.category) < 0) cats.push(g.category); });
    var chips = $('#galleryChips');
    clear(chips);
    if (cats.length) {
      ['All'].concat(cats).forEach(function (c) {
        var on = (c === 'All' && !galleryCat) || c === galleryCat;
        var b = el('button', { type: 'button', class: 'chip' + (on ? ' active' : ''), 'aria-pressed': on ? 'true' : 'false', text: c });
        b.addEventListener('click', function () { galleryCat = c === 'All' ? '' : c; renderGallery(items); });
        chips.appendChild(b);
      });
    }
    var grid = $('#galleryGrid');
    clear(grid);
    items.forEach(function (g) {
      if (galleryCat && g.category !== galleryCat) return;
      var src = safeImg(g.image);
      if (!src) return;
      var img = el('img', { src: src, alt: g.title || g.caption || 'Cake photo', loading: 'lazy' });
      var open = el('button', { type: 'button', class: 'g-open', 'aria-label': 'View ' + (g.title || 'photo') }, [img]);
      open.addEventListener('click', function () { openLightbox(g); });
      var cap = el('div', { class: 'g-cap' }, [g.title ? el('strong', { text: g.title }) : null, g.caption ? el('span', { text: g.caption }) : null]);
      var order = el('button', { type: 'button', class: 'btn btn-small', text: 'Order something like this' });
      order.addEventListener('click', function () { orderLike(g); });
      grid.appendChild(el('figure', { class: 'g-item' }, [open, cap, order]));
    });
  }

  var lbItem = null;
  function openLightbox(g) {
    lbItem = g;
    $('#lbImg').src = safeImg(g.image);
    $('#lbImg').alt = g.title || g.caption || 'Cake photo';
    $('#lbCap').textContent = [g.title, g.caption].filter(Boolean).join(' - ');
    show($('#lightbox'), true);
    document.body.classList.add('lb-open');
    $('#lbClose').focus();
  }
  function closeLightbox() { show($('#lightbox'), false); document.body.classList.remove('lb-open'); lbItem = null; }

  function findCustomItem() {
    var found = null;
    ((state.cfg && state.cfg.menu) || []).forEach(function (it) { if (!found && /custom/i.test(it.name)) found = it; });
    return found;
  }

  /* Carries a gallery photo into the order: reference link and a note are filled in. */
  function orderLike(g) {
    closeLightbox();
    var f = $('#orderForm');
    var ref = f.elements.reference, notes = f.elements.notes;
    if (safeImg(g.image)) ref.value = safeImg(g.image);
    var line = 'I would like something like "' + (g.title || 'the cake in the gallery') + '".';
    if (notes.value.indexOf(line) < 0) notes.value = (line + ' ' + notes.value).trim().slice(0, 500);
    var custom = findCustomItem();
    var inCart = state.cart.length > 0;
    if (custom && !inCart && custom.sizes.length) {
      var sz = custom.sizes[0];
      addToCart({ item: custom.name, size: sz.label, price: sz.price, qty: 1, flavour: '', egg: custom.eggOption === 'eggless' ? 'eggless' : (custom.eggOption === 'egg' ? 'egg' : ''), minNotice: custom.minNotice });
      inCart = true;
    }
    var note = $('#refNotice');
    if (inCart) {
      note.textContent = 'Added "' + (g.title || 'this design') + '" to your order as a reference photo. Check the details below.';
      show(note, false);
      $('#order').scrollIntoView({ behavior: 'smooth' });
    } else {
      note.textContent = 'Lovely choice! We have saved this photo for your order. Now pick the closest item from the menu below, add it to your order, and we will bake it in this style.';
      show(note, true);
      $('#menu').scrollIntoView({ behavior: 'smooth' });
    }
  }

  function renderBlog(posts) {
    show($('#blog'), posts.length > 0);
    var list = $('#blogList');
    clear(list);
    posts.forEach(function (p, i) {
      var src = safeImg(p.image);
      var bodyId = 'post-body-' + i;
      var body = el('div', { class: 'post-body', id: bodyId });
      paragraphsInto(body, p.body);
      body.hidden = true;
      var btn = el('button', { type: 'button', class: 'link-btn', 'aria-expanded': 'false', 'aria-controls': bodyId, text: p.body ? 'Read more' : '' });
      if (!p.body) btn.hidden = true;
      btn.addEventListener('click', function () {
        var open = body.hidden;
        body.hidden = !open;
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        btn.textContent = open ? 'Show less' : 'Read more';
      });
      list.appendChild(el('article', { class: 'post' + (src ? ' has-img' : '') }, [
        src ? el('img', { src: src, alt: '', loading: 'lazy' }) : null,
        el('div', { class: 'post-main' }, [
          p.date ? el('time', { datetime: p.date, text: prettyDate(p.date) }) : null,
          el('h3', { text: p.title }),
          p.summary ? el('p', { class: 'post-sum', text: p.summary }) : null,
          body, btn
        ])
      ]));
    });
  }

  var embedLoaded = false;
  function renderInstagram(ig) {
    var sec = $('#instagram');
    var has = ig && (ig.url || (ig.posts && ig.posts.length));
    show(sec, !!has);
    if (!has) return;
    var follow = $('#instaFollow');
    if (ig.url && /^https:\/\/www\.instagram\.com\//.test(ig.url)) {
      follow.href = ig.url; follow.hidden = false;
      follow.textContent = 'Follow @' + ig.handle + ' on Instagram';
      $('#instaLead').textContent = 'See our latest bakes, behind the scenes and customer cakes.';
    } else follow.hidden = true;
    var box = $('#instaPosts');
    clear(box);
    (ig.posts || []).forEach(function (id) {
      if (!/^[A-Za-z0-9_-]{5,40}$/.test(id)) return;
      var bq = document.createElement('blockquote');
      bq.className = 'instagram-media';
      bq.setAttribute('data-instgrm-permalink', 'https://www.instagram.com/p/' + id + '/');
      bq.setAttribute('data-instgrm-version', '14');
      var a = el('a', { href: 'https://www.instagram.com/p/' + id + '/', target: '_blank', rel: 'noopener', text: 'View this post on Instagram' });
      bq.appendChild(a);
      box.appendChild(bq);
    });
    if (box.children.length && !embedLoaded) {
      embedLoaded = true;
      var s = document.createElement('script');
      s.async = true; s.src = 'https://www.instagram.com/embed.js';
      document.body.appendChild(s);
    } else if (box.children.length && window.instgrm && window.instgrm.Embeds) window.instgrm.Embeds.process();
  }

  function initSections() {
    $('#lbClose').addEventListener('click', closeLightbox);
    $('#lbOrder').addEventListener('click', function () { if (lbItem) orderLike(lbItem); });
    $('#lightbox').addEventListener('click', function (e) { if (e.target.id === 'lightbox') closeLightbox(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#lightbox').hidden) closeLightbox(); });
  }

  function init() {
    var form = $('#orderForm');
    form.addEventListener('submit', onSubmit);
    form.addEventListener('change', function (e) {
      if (e.target.name === 'fulfilment') updateFulfilNote();
      if (e.target.name === 'date') checkChosenDate();
      if (e.target.name === 'occasion') show($('#occasionDateWrap'), !!e.target.value);
    });
    $('#statusForm').addEventListener('submit', onStatus);
    initSections();
    $('#newOrderBtn').addEventListener('click', function () {
      show($('#confirmPanel'), false);
      show($('#orderPanel'), true);
      $('#menu').scrollIntoView({ behavior: 'smooth' });
    });
    loadConfig().then(function (cfg) {
      state.cfg = cfg;
      applyShop();
      renderChips();
      renderMenu();
      renderCart();
      renderSections();
      var saved = load('customer');
      if (saved) { form.elements.name.value = saved.name || ''; form.elements.phone.value = saved.phone || ''; form.elements.email.value = saved.email || ''; }
    }).catch(function () {
      $('#menuLoading').hidden = true;
      var e = $('#menuError');
      e.textContent = 'We could not load the menu. Please refresh the page, or message us on WhatsApp.';
      show(e, true);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
