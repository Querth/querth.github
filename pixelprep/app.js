/*
 * PixelPrep — bulk image resizer for online sellers.
 *
 * Everything here runs in the visitor's browser. No uploads, no server,
 * no database. That is a deliberate product decision, not a shortcut:
 *   - hosting costs nothing and cannot go down under load
 *   - "your photos never leave your computer" is a genuine selling point
 *   - there is no user data for you to lose, leak, or be liable for
 */
(function () {
  'use strict';

  // ---------------------------------------------------------------------
  // Configuration
  // ---------------------------------------------------------------------

  /*
   * Marketplace image sizes.
   *
   * IMPORTANT: verify these against each platform's current seller docs
   * before you promote the tool — marketplaces change their requirements
   * and a wrong number here is the fastest way to lose a customer's trust.
   * They are easy to edit: just change the numbers.
   */
  var PRESETS = [
    { id: 'etsy',      label: 'Etsy',                 w: 2000, h: 2000 },
    { id: 'shopify',   label: 'Shopify',              w: 2048, h: 2048 },
    { id: 'amazon',    label: 'Amazon',               w: 2000, h: 2000 },
    { id: 'ebay',      label: 'eBay',                 w: 1600, h: 1600 },
    { id: 'ig-post',   label: 'Instagram post',       w: 1080, h: 1080 },
    { id: 'ig-story',  label: 'Instagram story',      w: 1080, h: 1920 },
    { id: 'fb-market', label: 'Facebook Marketplace', w: 1200, h: 1200 }
  ];

  // What the free version allows. Tighten or loosen these once you see
  // how people actually use it.
  var FREE_MAX_FILES = 5;
  var FREE_MAX_PRESETS = 1;

  var OUTPUT_TYPES = {
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/png': 'png'
  };

  // ---------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------

  var files = [];      // File objects the user picked
  var results = [];    // { name, blob, url, preset } produced by the last run
  var isPro = false;
  var busy = false;

  // ---------------------------------------------------------------------
  // Element lookups
  // ---------------------------------------------------------------------

  var el = {};
  ['drop', 'picker', 'fileList', 'fileCount', 'presets', 'fit', 'bg',
   'bgRow', 'format', 'quality', 'qualityValue', 'qualityRow', 'run',
   'status', 'results', 'resultGrid', 'zipAll', 'planBadge', 'licenseKey',
   'activate', 'licenseNote', 'limitNote'
  ].forEach(function (id) {
    el[id] = document.getElementById(id);
  });

  // ---------------------------------------------------------------------
  // Licensing
  // ---------------------------------------------------------------------

  /*
   * HONEST WARNING, read this before you charge anyone:
   *
   * This check runs in the browser, so a determined person can bypass it
   * by opening dev tools. That is unavoidable for any tool with no server.
   *
   * For a cheap utility this is usually fine — you are selling convenience
   * to honest people, and the ones who would crack it were never going to
   * pay. Plenty of real businesses ship exactly this.
   *
   * When you outgrow it, the fix is one small serverless function that asks
   * your payment provider "is this key real?" and returns yes/no. Replace
   * the body of verifyLicense() with a fetch() to that function. Nothing
   * else in this file has to change.
   */
  function verifyLicense(key) {
    var cleaned = String(key).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleaned.length !== 15) return false;
    if (cleaned.slice(0, 3) !== 'PXP') return false;

    // Last character is a checksum over the rest, so random typing fails.
    var body = cleaned.slice(3, 14);
    var sum = 0;
    for (var i = 0; i < body.length; i++) {
      sum += body.charCodeAt(i) * (i + 1);
    }
    var expected = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'[sum % 36];
    return cleaned[14] === expected;
  }

  function setPro(value, options) {
    isPro = value;
    el.planBadge.textContent = isPro ? 'Pro' : 'Free';
    el.planBadge.classList.toggle('is-pro', isPro);
    el.limitNote.hidden = isPro;
    if (options && options.remember && isPro) {
      try {
        localStorage.setItem('pixelprep.license', el.licenseKey.value.trim());
      } catch (err) {
        // Private browsing blocks localStorage. Not worth failing over —
        // the user just has to re-enter the key next visit.
      }
    }
    renderFileList();
    updateRunButton();
  }

  function restoreLicense() {
    var saved = null;
    try {
      saved = localStorage.getItem('pixelprep.license');
    } catch (err) {
      return;
    }
    if (saved && verifyLicense(saved)) {
      el.licenseKey.value = saved;
      setPro(true);
      el.licenseNote.textContent = 'Pro unlocked.';
      el.licenseNote.className = 'note note--ok';
    }
  }

  // ---------------------------------------------------------------------
  // Building the UI
  // ---------------------------------------------------------------------

  function buildPresets() {
    PRESETS.forEach(function (preset, index) {
      var label = document.createElement('label');
      label.className = 'preset';

      var input = document.createElement('input');
      input.type = 'checkbox';
      input.value = preset.id;
      input.checked = index === 0;   // Etsy on by default
      input.addEventListener('change', onPresetChange);

      var text = document.createElement('span');
      text.innerHTML = '<strong>' + preset.label + '</strong><small>' +
        preset.w + ' × ' + preset.h + '</small>';

      label.append(input, text);
      el.presets.append(label);
    });
  }

  function selectedPresets() {
    var checked = el.presets.querySelectorAll('input:checked');
    return Array.prototype.map.call(checked, function (input) {
      return PRESETS.find(function (p) { return p.id === input.value; });
    });
  }

  // On the free plan, only one preset can be active at a time. Rather than
  // showing an error after the fact, we uncheck the others as they click.
  function onPresetChange(event) {
    if (isPro) return updateRunButton();

    var chosen = selectedPresets();
    if (chosen.length > FREE_MAX_PRESETS && event.target.checked) {
      el.presets.querySelectorAll('input:checked').forEach(function (input) {
        if (input !== event.target) input.checked = false;
      });
      flashLimit('The free version exports one size at a time.');
    }
    updateRunButton();
  }

  function renderFileList() {
    el.fileList.innerHTML = '';
    var overLimit = !isPro && files.length > FREE_MAX_FILES;

    files.forEach(function (file, index) {
      var row = document.createElement('li');
      var blocked = overLimit && index >= FREE_MAX_FILES;
      row.className = 'file-row' + (blocked ? ' file-row--blocked' : '');

      var name = document.createElement('span');
      name.className = 'file-name';
      name.textContent = file.name;

      var meta = document.createElement('span');
      meta.className = 'file-meta';
      meta.textContent = blocked ? 'needs Pro' : formatBytes(file.size);

      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'file-remove';
      remove.setAttribute('aria-label', 'Remove ' + file.name);
      remove.textContent = '×';
      remove.addEventListener('click', function () {
        files.splice(index, 1);
        renderFileList();
        updateRunButton();
      });

      row.append(name, meta, remove);
      el.fileList.append(row);
    });

    el.fileCount.textContent = files.length
      ? files.length + (files.length === 1 ? ' image' : ' images')
      : 'No images yet';
  }

  function updateRunButton() {
    var presetCount = selectedPresets().length;
    el.run.disabled = busy || files.length === 0 || presetCount === 0;

    if (busy) {
      el.run.textContent = 'Working…';
      return;
    }
    var usable = isPro ? files.length : Math.min(files.length, FREE_MAX_FILES);
    var total = usable * presetCount;
    el.run.textContent = total
      ? 'Resize — ' + total + (total === 1 ? ' image' : ' images')
      : 'Resize';
  }

  function flashLimit(message) {
    el.limitNote.textContent = message;
    el.limitNote.classList.add('is-flashing');
    setTimeout(function () {
      el.limitNote.classList.remove('is-flashing');
    }, 1200);
  }

  // ---------------------------------------------------------------------
  // Choosing files
  // ---------------------------------------------------------------------

  function addFiles(incoming) {
    var images = Array.prototype.filter.call(incoming, function (file) {
      return file.type.indexOf('image/') === 0;
    });

    var rejected = incoming.length - images.length;
    files = files.concat(images);
    renderFileList();
    updateRunButton();

    if (rejected > 0) {
      setStatus(rejected + ' non-image file' + (rejected === 1 ? '' : 's') +
        ' skipped.', 'warn');
    } else if (!isPro && files.length > FREE_MAX_FILES) {
      flashLimit('Free version resizes ' + FREE_MAX_FILES +
        ' images per batch. The rest are greyed out.');
    }
  }

  el.picker.addEventListener('change', function () {
    addFiles(el.picker.files);
    el.picker.value = '';   // let the same file be picked again later
  });

  el.drop.addEventListener('click', function () { el.picker.click(); });

  el.drop.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      el.picker.click();
    }
  });

  ['dragenter', 'dragover'].forEach(function (name) {
    el.drop.addEventListener(name, function (event) {
      event.preventDefault();
      el.drop.classList.add('is-over');
    });
  });

  ['dragleave', 'drop'].forEach(function (name) {
    el.drop.addEventListener(name, function (event) {
      event.preventDefault();
      el.drop.classList.remove('is-over');
    });
  });

  el.drop.addEventListener('drop', function (event) {
    if (event.dataTransfer && event.dataTransfer.files.length) {
      addFiles(event.dataTransfer.files);
    }
  });

  // ---------------------------------------------------------------------
  // The actual image work
  // ---------------------------------------------------------------------

  /*
   * Shrinking a 4000px photo straight down to 1080px in one draw call makes
   * the browser skip pixels, which looks harsh and grainy. Halving the size
   * repeatedly until we are close to the target averages those pixels
   * together instead, which is what makes the output look professional.
   */
  function stepDown(source, targetW, targetH) {
    var canvas = document.createElement('canvas');
    var width = source.width;
    var height = source.height;
    canvas.width = width;
    canvas.height = height;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0);

    while (width > targetW * 2 && height > targetH * 2) {
      width = Math.max(1, Math.floor(width / 2));
      height = Math.max(1, Math.floor(height / 2));

      var next = document.createElement('canvas');
      next.width = width;
      next.height = height;
      var nextCtx = next.getContext('2d');
      nextCtx.imageSmoothingEnabled = true;
      nextCtx.imageSmoothingQuality = 'high';
      nextCtx.drawImage(canvas, 0, 0, width, height);

      canvas = next;
    }
    return canvas;
  }

  function renderVariant(bitmap, preset, options) {
    var canvas = document.createElement('canvas');
    canvas.width = preset.w;
    canvas.height = preset.h;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // "contain" fits the whole photo inside the frame and fills the leftover
    // space with a colour. "cover" fills the frame completely and crops the
    // overflow. Sellers usually want contain on white.
    var scale = options.fit === 'cover'
      ? Math.max(preset.w / bitmap.width, preset.h / bitmap.height)
      : Math.min(preset.w / bitmap.width, preset.h / bitmap.height);

    var drawW = Math.round(bitmap.width * scale);
    var drawH = Math.round(bitmap.height * scale);

    if (options.fit === 'contain') {
      ctx.fillStyle = options.background;
      ctx.fillRect(0, 0, preset.w, preset.h);
    }

    var prepared = stepDown(bitmap, drawW, drawH);
    ctx.drawImage(
      prepared,
      Math.round((preset.w - drawW) / 2),
      Math.round((preset.h - drawH) / 2),
      drawW,
      drawH
    );

    // PNG has no quality setting; passing one is harmless but pointless.
    return new Promise(function (resolve) {
      canvas.toBlob(resolve, options.type, options.quality);
    });
  }

  function outputName(original, preset, extension) {
    var base = original.replace(/\.[^.]+$/, '').replace(/[^\w-]+/g, '-');
    return base + '_' + preset.id + '_' + preset.w + 'x' + preset.h + '.' +
      extension;
  }

  async function run() {
    var presets = selectedPresets();
    if (!files.length || !presets.length) return;

    var batch = isPro ? files : files.slice(0, FREE_MAX_FILES);
    var options = {
      fit: el.fit.value,
      background: el.bg.value,
      type: el.format.value,
      quality: Number(el.quality.value) / 100
    };
    var extension = OUTPUT_TYPES[options.type];

    busy = true;
    updateRunButton();
    clearResults();

    var total = batch.length * presets.length;
    var done = 0;
    var failed = [];

    for (var i = 0; i < batch.length; i++) {
      var file = batch[i];
      var bitmap;
      try {
        bitmap = await createImageBitmap(file);
      } catch (err) {
        // Corrupt file, or a format this browser cannot decode. Skip it
        // rather than killing the whole batch.
        failed.push(file.name);
        done += presets.length;
        setStatus('Resizing… ' + done + ' of ' + total, 'busy');
        continue;
      }

      for (var j = 0; j < presets.length; j++) {
        var preset = presets[j];
        var blob = await renderVariant(bitmap, preset, options);
        if (blob) {
          results.push({
            name: outputName(file.name, preset, extension),
            blob: blob,
            url: URL.createObjectURL(blob)
          });
        } else {
          failed.push(file.name);
        }
        done++;
        setStatus('Resizing… ' + done + ' of ' + total, 'busy');
        // Yield to the browser so the progress text actually repaints.
        await new Promise(function (resolve) { setTimeout(resolve, 0); });
      }
      bitmap.close();
    }

    busy = false;
    updateRunButton();
    renderResults();

    if (failed.length) {
      setStatus('Done, but ' + failed.length + ' could not be read: ' +
        failed.join(', '), 'warn');
    } else {
      setStatus(results.length + ' image' +
        (results.length === 1 ? '' : 's') + ' ready.', 'ok');
    }
  }

  // ---------------------------------------------------------------------
  // Results
  // ---------------------------------------------------------------------

  function clearResults() {
    // Object URLs hold the image in memory until released. Skipping this
    // is how a tool like this slowly eats a gigabyte of RAM.
    results.forEach(function (item) { URL.revokeObjectURL(item.url); });
    results = [];
    el.resultGrid.innerHTML = '';
    el.results.hidden = true;
  }

  function renderResults() {
    el.resultGrid.innerHTML = '';
    if (!results.length) {
      el.results.hidden = true;
      return;
    }

    results.forEach(function (item) {
      var card = document.createElement('figure');
      card.className = 'result';

      var img = document.createElement('img');
      img.src = item.url;
      img.alt = item.name;
      img.loading = 'lazy';

      var caption = document.createElement('figcaption');
      caption.textContent = item.name;

      var link = document.createElement('a');
      link.href = item.url;
      link.download = item.name;
      link.className = 'button button--small';
      link.textContent = 'Download';

      var size = document.createElement('span');
      size.className = 'result-size';
      size.textContent = formatBytes(item.blob.size);

      card.append(img, caption, size, link);
      el.resultGrid.append(card);
    });

    el.results.hidden = false;
    el.zipAll.hidden = false;
    el.zipAll.disabled = false;
    el.zipAll.textContent = isPro
      ? 'Download all as ZIP'
      : 'Download all as ZIP (Pro)';
  }

  async function downloadZip() {
    if (!isPro) {
      flashLimit('ZIP download is a Pro feature. Free downloads are one at a time.');
      el.licenseKey.focus();
      return;
    }
    if (!results.length) return;

    el.zipAll.disabled = true;
    el.zipAll.textContent = 'Building ZIP…';

    var blob = await window.MiniZip.create(results.map(function (item) {
      return { name: item.name, blob: item.blob };
    }));

    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = 'pixelprep-' + Date.now() + '.zip';
    link.click();
    URL.revokeObjectURL(url);

    el.zipAll.disabled = false;
    el.zipAll.textContent = 'Download all as ZIP';
  }

  // ---------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------

  function formatBytes(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function setStatus(message, kind) {
    el.status.textContent = message;
    el.status.className = 'status status--' + (kind || 'idle');
  }

  // ---------------------------------------------------------------------
  // Wiring
  // ---------------------------------------------------------------------

  el.run.addEventListener('click', run);
  el.zipAll.addEventListener('click', downloadZip);

  el.fit.addEventListener('change', function () {
    el.bgRow.hidden = el.fit.value !== 'contain';
  });

  el.format.addEventListener('change', function () {
    el.qualityRow.hidden = el.format.value === 'image/png';
  });

  el.quality.addEventListener('input', function () {
    el.qualityValue.textContent = el.quality.value;
  });

  el.activate.addEventListener('click', function () {
    var key = el.licenseKey.value.trim();
    if (!key) {
      el.licenseNote.textContent = 'Enter the key from your purchase email.';
      el.licenseNote.className = 'note note--warn';
      return;
    }
    if (verifyLicense(key)) {
      setPro(true, { remember: true });
      el.licenseNote.textContent = 'Pro unlocked. Thanks!';
      el.licenseNote.className = 'note note--ok';
    } else {
      setPro(false);
      el.licenseNote.textContent = "That key doesn't look right. Check for typos.";
      el.licenseNote.className = 'note note--warn';
    }
  });

  buildPresets();
  restoreLicense();
  renderFileList();
  updateRunButton();
  el.bgRow.hidden = el.fit.value !== 'contain';
  el.qualityRow.hidden = el.format.value === 'image/png';
})();
