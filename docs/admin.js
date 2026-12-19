/* Photo upload page for the baker. The photo is shrunk in the browser, sent to the Apps Script,
 * saved to Google Drive, and linked to the menu row(s) with the same item name. */
(function () {
  'use strict';
  var CFG = window.BAKERY_CONFIG || {};
  var $ = function (s) { return document.querySelector(s); };
  var MAX_SIDE = 1000;

  function msg(id, text) { var n = $(id); n.textContent = text || ''; n.hidden = !text; }

  // Fill the item name suggestions from the live menu
  if (CFG.SCRIPT_URL) {
    fetch(CFG.SCRIPT_URL + '?action=config&t=' + Date.now()).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.ok) return;
      var dl = $('#itemNames');
      j.menu.forEach(function (it) {
        var o = document.createElement('option');
        o.value = it.name;
        dl.appendChild(o);
      });
    }).catch(function () { /* suggestions are optional */ });
  }

  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
        var c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (blob) {
          if (!blob) return reject(new Error('resize failed'));
          var r = new FileReader();
          r.onload = function () { resolve({ data: String(r.result).split(',')[1], mime: 'image/jpeg', preview: URL.createObjectURL(blob) }); };
          r.onerror = reject;
          r.readAsDataURL(blob);
        }, 'image/jpeg', 0.82);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('not an image')); };
      img.src = url;
    });
  }

  $('#upForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    msg('#upError', ''); msg('#upOk', '');
    var f = ev.target;
    if (!CFG.SCRIPT_URL) return msg('#upError', 'The website is not connected to the order sheet yet (config.js is empty).');
    if (!f.elements.passcode.value || !f.querySelector('[name="item"]').value.trim() || !f.elements.photo.files.length) return msg('#upError', 'Please fill in the passcode, the item name and choose a photo.');
    var btn = $('#upBtn');
    btn.disabled = true; btn.textContent = 'Uploading...';
    shrink(f.elements.photo.files[0]).then(function (p) {
      var prev = $('#preview'); prev.src = p.preview; prev.hidden = false;
      return fetch(CFG.SCRIPT_URL, {
        method: 'POST',
        body: JSON.stringify({ action: 'upload', passcode: f.elements.passcode.value, item: f.querySelector('[name="item"]').value.trim(), mime: p.mime, data: p.data })
      }).then(function (r) { return r.json(); });
    }).then(function (res) {
      btn.disabled = false; btn.textContent = 'Upload photo';
      if (!res.ok) return msg('#upError', res.error || 'Upload failed.');
      msg('#upOk', res.message || 'Photo saved.');
      f.elements.photo.value = '';
    }).catch(function () {
      btn.disabled = false; btn.textContent = 'Upload photo';
      msg('#upError', 'That did not work. Please check the photo and your connection, then try again.');
    });
  });
})();
