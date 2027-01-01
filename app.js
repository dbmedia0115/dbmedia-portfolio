// Dream Big Media portfolio: Supabase-backed version
// Photos and videos both use the same generic gallery controller below,
// configured with their own tables/elements. Site settings, testimonials,
// contact form, and section navigation are handled separately.

(function () {
  var supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

  var FAQS = [
    { q: 'How far in advance should I book?', a: 'For events and weddings, 2-4 weeks ahead is ideal so we can lock in your date. For portrait or fashion shoots, a few days notice usually works, but earlier is always better, especially for weekends.' },
    { q: 'What happens after the shoot?', a: 'Portraits come back in 3 to 4 days. Events get a few sneak peeks within 48 hours and the full gallery within 2 weeks. Weddings get a sneak peek within a week and the full gallery within 3 weeks. Video takes around 7 days. You will get a private online gallery to view and download your edited files. Next-day rush delivery is available for an extra fee.' },
    { q: 'Do you travel outside Nottingham?', a: 'Yes, anywhere in the Midlands and beyond. The first 15 miles from Nottingham are included, then travel is 55p per mile, there and back. It is always shown in your quote, so there are no surprises.' },
    { q: 'Can we add extra time on the day?', a: 'Yes. Extra hours are £120 each for events, and £100 each for weddings after 8 hours.' },
    { q: 'Can my guests get the photos?', a: 'Yes. Your private online gallery can be shared with your guests so they can download their favourites.' },
    { q: 'Do you offer any discounts?', a: 'Yes. You get 10% off your next booking, plus an extra 5% off when you refer a friend.' },
    { q: 'How does payment work?', a: 'A 50% deposit secures your date and is non-refundable, though you can reschedule for free if you give 48 hours notice or more. The remaining balance is due at the end of the session.' },
    { q: 'Can I get the raw, unedited footage?', a: 'Raw footage is available on request. For video projects, raw handover is priced at 2x the hourly shoot rate, since it involves additional file preparation.' },
    { q: 'How do I book?', a: 'Send an enquiry with your date and what you have in mind. I will confirm availability and send a quote, and a 50% deposit locks in your date.' },
    { q: 'What kind of work do you take on?', a: 'Weddings, events, portraits, and fashion/editorial shoots are my main focus. If you have something a bit different in mind, reach out and we can talk through it.' }
  ];

  function el(id) { return document.getElementById(id); }

  var isAdmin = false;
  var adminUIRefreshers = [];

  function refreshAdminUI() {
    el('dbmAdminBar').classList.toggle('show', isAdmin);
    el('dbmLoginTrigger').style.display = isAdmin ? 'none' : 'flex';
    adminUIRefreshers.forEach(function (fn) { fn(); });
  }

  supabase.auth.onAuthStateChange(function (event, session) {
    isAdmin = !!session;
    refreshAdminUI();
  });

  async function checkSession() {
    var { data } = await supabase.auth.getSession();
    isAdmin = !!data.session;
    refreshAdminUI();
  }

  el('dbmLoginTrigger').addEventListener('click', function () { el('dbmLoginOverlay').classList.add('show'); });
  el('dbmLoginCancel').addEventListener('click', function () { el('dbmLoginOverlay').classList.remove('show'); });
  el('dbmLoginOverlay').addEventListener('click', function (e) { if (e.target === this) this.classList.remove('show'); });
  el('dbmLoginSubmit').addEventListener('click', async function () {
    var email = el('dbmLoginEmail').value.trim();
    var password = el('dbmLoginPassword').value;
    var status = el('dbmLoginStatus');
    if (!email || !password) { status.textContent = 'Enter email and password.'; return; }
    status.textContent = 'Logging in…';
    var { error } = await supabase.auth.signInWithPassword({ email: email, password: password });
    if (error) {
      status.textContent = 'Login failed: ' + error.message;
    } else {
      status.textContent = '';
      el('dbmLoginOverlay').classList.remove('show');
      el('dbmLoginEmail').value = '';
      el('dbmLoginPassword').value = '';
    }
  });
  el('dbmLogoutBtn').addEventListener('click', async function () { await supabase.auth.signOut(); });

  // ===================================================================
  // YouTube / Vimeo embed helpers
  // Videos can be either a real file in Supabase storage OR an external
  // YouTube/Vimeo link. External links are stored in the same storage_path
  // column, prefixed like "youtube:VIDEOID" or "vimeo:VIDEOID", so no
  // database schema change is needed.
  // ===================================================================
  var PLAY_SVG = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';

  function parseVideoLink(input) {
    if (!input) return null;
    var s = String(input).trim();
    if (!s) return null;
    var m;
    // Vimeo: vimeo.com/123, player.vimeo.com/video/123, channels/x/123, vimeo:123
    m = s.match(/vimeo\.com\/(?:[^?#]*\/)?(\d+)/i) || s.match(/^vimeo:(\d+)$/i);
    if (m) return { provider: 'vimeo', id: m[1] };
    // YouTube: watch?v=, youtu.be/, shorts/, embed/, live/, v/, youtube:ID
    m = s.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i)
        || s.match(/^youtube:([A-Za-z0-9_-]{11})$/i);
    if (m) return { provider: 'youtube', id: m[1] };
    // Bare 11-char YouTube id
    if (/^[A-Za-z0-9_-]{11}$/.test(s)) return { provider: 'youtube', id: s };
    return null;
  }
  function embedRefToStorage(ref) { return ref.provider + ':' + ref.id; }
  function parseStorageRef(path) {
    if (!path) return null;
    var m = String(path).match(/^(youtube|vimeo):(.+)$/i);
    if (m) return { provider: m[1].toLowerCase(), id: m[2] };
    if (/^https?:\/\//i.test(path)) return parseVideoLink(path);
    return null;
  }
  function isEmbedRef(path) { return !!parseStorageRef(path); }
  function embedPlayerUrl(ref) {
    if (ref.provider === 'youtube') {
      return 'https://www.youtube.com/embed/' + ref.id + '?rel=0&autoplay=1&playsinline=1';
    }
    return 'https://player.vimeo.com/video/' + ref.id + '?autoplay=1';
  }
  function embedThumbUrl(ref) {
    if (ref.provider === 'youtube') {
      return 'https://i.ytimg.com/vi/' + ref.id + '/hqdefault.jpg';
    }
    return 'https://vumbnail.com/' + ref.id + '.jpg';
  }

  // ===================================================================
  // Generic gallery controller, used once for photos and once for videos
  // ===================================================================
  function createGalleryController(cfg) {
    var state = {
      shoots: [],
      currentFilter: 'all',
      organizeMode: false,
      mergeSelection: [],
      dragSrcId: null
    };

    function storagePublicUrl(path) {
      var { data } = supabase.storage.from(cfg.bucket).getPublicUrl(path);
      return data.publicUrl;
    }

    async function loadShoots() {
      el(cfg.els.loading).style.display = '';
      var { data: shootRows, error: shootErr } = await supabase
        .from(cfg.shootTable).select('*').order('display_order', { ascending: true });
      var { data: itemRows, error: itemErr } = await supabase
        .from(cfg.itemTable).select('*').order('display_order', { ascending: true });

      el(cfg.els.loading).style.display = 'none';

      if (shootErr || itemErr) {
        console.error(shootErr || itemErr);
        el(cfg.els.empty).textContent = 'Could not load this gallery. Please refresh.';
        el(cfg.els.empty).style.display = 'block';
        return;
      }

      var itemsByShoot = {};
      (itemRows || []).forEach(function (it) {
        var ref = parseStorageRef(it.storage_path);
        if (ref) {
          it.embed = ref;
          it.url = embedPlayerUrl(ref);
          it.thumb = embedThumbUrl(ref);
        } else {
          it.url = storagePublicUrl(it.storage_path);
          if (cfg.mediaType !== 'video') it.small = storagePublicUrl(dbmSmallPath(it.storage_path));
        }
        if (!itemsByShoot[it[cfg.itemShootFk]]) itemsByShoot[it[cfg.itemShootFk]] = [];
        itemsByShoot[it[cfg.itemShootFk]].push(it);
      });

      state.shoots = (shootRows || []).map(function (s) {
        var items = itemsByShoot[s.id] || [];
        var cover = items.find(function (it) { return it.id === s[cfg.coverFk]; }) || items[0];
        var shoot = { id: s.id, category: s.category, name: s.name, display_order: s.display_order, cover: cover, items: items };
        shoot[cfg.coverFk] = s[cfg.coverFk];
        return shoot;
      }).filter(function (s) { return s.items.length > 0; });

      renderGallery();
      populateShootSelect();
    }

    function renderCounts() {
      var counts = { all: state.shoots.filter(function (s) { return s.category !== 'weddings'; }).length, events: 0, portraits: 0, fashion: 0, studio: 0, weddings: 0 };
      state.shoots.forEach(function (s) { if (counts[s.category] !== undefined) counts[s.category] += (s.category === 'weddings' && cfg.mediaType !== 'video') ? s.items.length : 1; });
      Object.keys(counts).forEach(function (key) {
        var node = el(cfg.els.countPrefix + key);
        if (node) node.textContent = counts[key];
      });
    }

    function mediaTag(item, extraAttrs) {
      if (item && item.embed) {
        return '<div class="dbm-media dbm-embed-thumb" ' + (extraAttrs || '') +
          ' style="background-image:url(\'' + item.thumb + '\')">' +
          '<span class="dbm-play-badge">' + PLAY_SVG + '</span></div>';
      }
      if (cfg.mediaType === 'video') {
        return '<video class="dbm-media" src="' + item.url + '" ' + (extraAttrs || '') + ' muted playsinline preload="metadata"></video>';
      }
      return '<img class="dbm-media" src="' + (item.small || item.url) + '" data-full="' + item.url + '" onerror="if(this.dataset.full&&this.src!==this.dataset.full){this.src=this.dataset.full}" alt="Dream Big Media ' + cfg.sectionName + ' photography in Nottingham" loading="lazy" decoding="async" ' + (extraAttrs || '') + '>';
    }

    // Weddings & engagements live in their own band under the main gallery
    function renderWedBand() {
      var band = el('dbmWedBand'), wall = el('dbmWedWall');
      if (!band || !wall) return;
      var set = { name: 'Weddings & engagements', category: 'weddings', items: [] };
      state.shoots.forEach(function (s) { if (s.category === 'weddings') set.items = set.items.concat(s.items); });
      if (!set.items.length) { band.style.display = 'none'; return; }
      band.style.display = '';
      var sig = set.items.length + ':' + set.items.slice(0, 9).map(function (it) { return it.id || it.url; }).join(',');
      if (state.wedSig === sig) return;
      state.wedSig = sig;
      var cta = band.querySelector('.dbm-wed-cta');
      if (cta) cta.innerHTML = 'See all ' + set.items.length + ' wedding photos &rarr;';
      wall.innerHTML = '';
      set.items.slice(0, 9).forEach(function (item, i) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'dbm-reveal';
        b.setAttribute('aria-label', 'Open wedding photo ' + (i + 1));
        b.style.transitionDelay = (i % 3) * 90 + 'ms';
        var img = document.createElement('img');
        img.alt = 'Wedding and engagement photography in Nottingham by Dream Big Media';
        img.loading = 'lazy'; img.decoding = 'async';
        var done = function () { img.classList.add('loaded'); };
        img.addEventListener('load', done);
        img.addEventListener('error', function () { if (item.url && img.src !== item.url) img.src = item.url; else done(); });
        img.src = item.small || item.url;
        if (img.complete && img.naturalWidth) done();
        b.appendChild(img);
        b.addEventListener('click', function () { dbmTrack('wedding_band_open', { index: i + 1 }); openLightbox(set, item, cfg.mediaType); });
        wall.appendChild(b);
        if (window.dbmReveal) window.dbmReveal(b); else b.classList.add('in');
      });
    }

    function renderGallery() {
      var gallery = el(cfg.els.gallery);
      if (cfg.mediaType !== 'video') renderWedBand();
      var filtered = state.currentFilter === 'all' ? state.shoots.filter(function (s) { return state.organizeMode || s.category !== 'weddings'; }) : state.shoots.filter(function (s) { return s.category === state.currentFilter; });
      gallery.innerHTML = '';
      el(cfg.els.empty).style.display = (filtered.length === 0 && state.shoots.length > 0) ? 'block' : 'none';

      // Weddings & engagements: show every photo as its own tile, mixed together,
      // so visitors can scroll the whole set (like the old Cudjoe's wedding page).
      if (state.currentFilter === 'weddings' && cfg.mediaType !== 'video' && !state.organizeMode) {
        var allSet = { name: 'Weddings & engagements', category: 'weddings', items: [] };
        filtered.forEach(function (s) { allSet.items = allSet.items.concat(s.items); });
        allSet.items.forEach(function (item, i) {
          var tile = document.createElement('div');
          tile.className = 'dbm-card';
          tile.innerHTML = mediaTag(item);
          var m = tile.querySelector('.dbm-media');
          m.setAttribute('alt', 'Wedding and engagement photography in Nottingham by Dream Big Media');
          var done = function () { m.classList.add('loaded'); tile.classList.add('loaded'); };
          if (m.complete && m.naturalWidth) done(); else { m.addEventListener('load', done); m.addEventListener('error', done); }
          if (window.dbmReveal) { tile.classList.add('dbm-reveal'); tile.style.transitionDelay = (i % 6) * 60 + 'ms'; window.dbmReveal(tile); }
          m.addEventListener('click', function () { openLightbox(allSet, item, cfg.mediaType); });
          gallery.appendChild(tile);
        });
        return;
      }

      filtered.forEach(function (shoot, idx) {
        var cover = shoot.cover;
        if (!cover) return;
        var card = document.createElement('div');
        card.className = 'dbm-card' + (state.organizeMode ? ' organize-mode' : '');
        card.setAttribute('data-shoot-id', shoot.id);
        if (state.mergeSelection.indexOf(shoot.id) !== -1) card.classList.add('merge-selected');

        var tagLabel = (shoot.name && shoot.name.trim()) ? shoot.name : shoot.category;
        card.innerHTML =
          mediaTag(cover) +
          '<span class="dbm-card-tag">' + tagLabel + '</span>' +
          (state.organizeMode ? '<button class="dbm-card-cover-btn" aria-label="Manage media"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg></button>' : '') +
          (state.organizeMode ? '<div class="dbm-card-move"><button class="dbm-move-left" aria-label="Move earlier" ' + (idx === 0 ? 'disabled' : '') + '>&#8249;</button><button class="dbm-move-right" aria-label="Move later" ' + (idx === filtered.length - 1 ? 'disabled' : '') + '>&#8250;</button><button class="dbm-delete-shoot" aria-label="Delete shoot" title="Delete this shoot">&times;</button></div>' : '');

        var mediaEl = card.querySelector('.dbm-media');
        if (cfg.mediaType !== 'video') {
          mediaEl.setAttribute('alt', 'Dream Big Media ' + tagLabel + ' ' + shoot.category + ' shoot in Nottingham');
        }
        // v2: fade/blur-up once the image is ready, stop the shimmer
        var markLoaded = function () { mediaEl.classList.add('loaded'); card.classList.add('loaded'); };
        if (mediaEl.tagName === 'IMG') {
          if (mediaEl.complete && mediaEl.naturalWidth) markLoaded(); else { mediaEl.addEventListener('load', markLoaded); mediaEl.addEventListener('error', markLoaded); }
        } else if (mediaEl.tagName === 'VIDEO') {
          mediaEl.addEventListener('loadeddata', markLoaded);
          if (window.matchMedia('(hover: hover)').matches) {
            card.addEventListener('mouseenter', function () { if (!state.organizeMode) { var pr = mediaEl.play(); if (pr && pr.catch) pr.catch(function () {}); } });
            card.addEventListener('mouseleave', function () { mediaEl.pause(); try { mediaEl.currentTime = 0; } catch (e) {} });
          }
        } else {
          markLoaded();
        }
        if (!state.organizeMode && window.dbmReveal) {
          card.classList.add('dbm-reveal');
          card.style.transitionDelay = (idx % 6) * 60 + 'ms';
          window.dbmReveal(card);
        }

        mediaEl.addEventListener('click', function () {
          if (state.organizeMode) {
            toggleMergeSelection(shoot.id, card);
          } else {
            openLightbox(shoot, cover, cfg.mediaType);
          }
        });

        var coverBtn = card.querySelector('.dbm-card-cover-btn');
        if (coverBtn) coverBtn.addEventListener('click', function (e) { e.stopPropagation(); openCoverPicker(shoot); });

        var moveLeftBtn = card.querySelector('.dbm-move-left');
        var moveRightBtn = card.querySelector('.dbm-move-right');
        var deleteShootBtn = card.querySelector('.dbm-delete-shoot');
        if (moveLeftBtn) moveLeftBtn.addEventListener('click', function (e) { e.stopPropagation(); moveShoot(shoot.id, -1, filtered); });
        if (moveRightBtn) moveRightBtn.addEventListener('click', function (e) { e.stopPropagation(); moveShoot(shoot.id, 1, filtered); });
        if (deleteShootBtn) {
          deleteShootBtn.addEventListener('click', async function (e) {
            e.stopPropagation();
            var shootName = (shoot.name && shoot.name.trim()) ? shoot.name : shoot.category;
            var confirmed = confirm('Delete the entire "' + shootName + '" shoot and all its photos/videos? This cannot be undone.');
            if (!confirmed) return;
            var paths = shoot.items.map(function (it) { return it.storage_path; }).filter(function (p) { return !isEmbedRef(p); });
            if (paths.length) await supabase.storage.from(cfg.bucket).remove(cfg.mediaType === 'video' ? paths : paths.concat(paths.map(dbmSmallPath)));
            await supabase.from(cfg.shootTable).delete().eq('id', shoot.id);
            await loadShoots();
          });
        }

        if (state.organizeMode) {
          // Pointer-event drag: works on desktop (mouse) and mobile (touch)
          card.style.touchAction = 'none';
          card.addEventListener('pointerdown', function (e) {
            // Only drag from the card background, not from buttons
            if (e.target.closest('button') || e.target.closest('label')) return;
            e.preventDefault();
            card.setPointerCapture(e.pointerId);
            state.dragSrcId = shoot.id;
            card.classList.add('dragging');
          });

          card.addEventListener('pointermove', function (e) {
            if (state.dragSrcId !== shoot.id) return;
            // Find which card we're hovering over
            var els = document.elementsFromPoint(e.clientX, e.clientY);
            var overCard = null;
            for (var i = 0; i < els.length; i++) {
              var candidate = els[i].closest ? els[i].closest('.dbm-card[data-shoot-id]') : null;
              if (candidate && candidate !== card) { overCard = candidate; break; }
            }
            gallery.querySelectorAll('.dbm-card').forEach(function (c) { c.classList.remove('drag-over'); });
            if (overCard) overCard.classList.add('drag-over');
          });

          card.addEventListener('pointerup', function (e) {
            if (state.dragSrcId !== shoot.id) return;
            card.classList.remove('dragging');
            var els = document.elementsFromPoint(e.clientX, e.clientY);
            var overCard = null;
            for (var i = 0; i < els.length; i++) {
              var candidate = els[i].closest ? els[i].closest('.dbm-card[data-shoot-id]') : null;
              if (candidate && candidate !== card) { overCard = candidate; break; }
            }
            gallery.querySelectorAll('.dbm-card').forEach(function (c) { c.classList.remove('drag-over'); });
            if (overCard) {
              var targetId = overCard.getAttribute('data-shoot-id');
              if (targetId && targetId !== shoot.id) reorderShoots(shoot.id, targetId, filtered);
            }
            state.dragSrcId = null;
          });

          card.addEventListener('pointercancel', function () {
            card.classList.remove('dragging');
            gallery.querySelectorAll('.dbm-card').forEach(function (c) { c.classList.remove('drag-over'); });
            state.dragSrcId = null;
          });
        }

        gallery.appendChild(card);
      });

      renderCounts();
    }

    // Reflect a reordered filtered list back into the global state.shoots array,
    // leaving shoots from other categories in their existing positions. This is
    // the step that was missing before: previously the reordered copy was thrown
    // away, so state.shoots kept its old order and the grid never moved.
    function applyFilteredOrder(newFiltered) {
      var inFiltered = {};
      newFiltered.forEach(function (s) { inFiltered[s.id] = true; });
      var queue = newFiltered.slice();
      state.shoots = state.shoots.map(function (s) {
        return inFiltered[s.id] ? queue.shift() : s;
      });
    }

    // Write the current global order to the DB as display_order 0..n.
    async function persistOrder() {
      var updates = state.shoots.map(function (s, idx) {
        s.display_order = idx;
        return supabase.from(cfg.shootTable).update({ display_order: idx }).eq('id', s.id);
      });
      await Promise.all(updates);
    }

    async function moveShoot(id, offset, currentList) {
      var idx = currentList.findIndex(function (s) { return s.id === id; });
      var newIdx = idx + offset;
      if (idx === -1 || newIdx < 0 || newIdx >= currentList.length) return;
      var reordered = currentList.slice();
      var moved = reordered.splice(idx, 1)[0];
      reordered.splice(newIdx, 0, moved);
      applyFilteredOrder(reordered);
      renderGallery();
      await persistOrder();
    }

    async function reorderShoots(srcId, targetId, currentList) {
      var srcIdx = currentList.findIndex(function (s) { return s.id === srcId; });
      var targetIdx = currentList.findIndex(function (s) { return s.id === targetId; });
      if (srcIdx === -1 || targetIdx === -1) return;
      var reordered = currentList.slice();
      var moved = reordered.splice(srcIdx, 1)[0];
      reordered.splice(targetIdx, 0, moved);
      applyFilteredOrder(reordered);
      renderGallery();
      await persistOrder();
    }

    var nameSaveHandler = null;
    var sectionSaveHandler = null;
    var addMoreHandler = null;

    function openCoverPicker(shoot) {
      var nameInput = el(cfg.els.nameInput);
      var nameSaveBtn = el(cfg.els.saveNameBtn);
      var addMoreInput = el(cfg.els.addMoreInput);
      var coverStatus = el(cfg.els.coverStatus);

      nameInput.value = shoot.name || '';
      if (coverStatus) coverStatus.textContent = shoot.category === 'weddings' && cfg.mediaType !== 'video'
        ? 'Weddings: tap a photo to make it the big photo at the top of the wedding page. The first 9 photos show on the homepage, so use \u21E4 to move a photo to the start.'
        : '';

      // name save handler
      if (nameSaveHandler) nameSaveBtn.removeEventListener('click', nameSaveHandler);
      nameSaveHandler = async function () {
        var newName = nameInput.value.trim();
        await supabase.from(cfg.shootTable).update({ name: newName || null }).eq('id', shoot.id);
        shoot.name = newName;
        renderGallery();
        if (coverStatus) { coverStatus.textContent = 'Saved.'; setTimeout(function () { coverStatus.textContent = ''; }, 1200); }
      };
      nameSaveBtn.addEventListener('click', nameSaveHandler);

      // move shoot to another section (category)
      var sectionSelect = el(cfg.els.sectionSelect);
      var sectionBtn = el(cfg.els.saveSectionBtn);
      if (sectionSelect && sectionBtn) {
        sectionSelect.value = shoot.category || 'events';
        if (sectionSaveHandler) sectionBtn.removeEventListener('click', sectionSaveHandler);
        sectionSaveHandler = async function () {
          var newCat = sectionSelect.value;
          if (newCat === shoot.category) return;
          var res = await supabase.from(cfg.shootTable).update({ category: newCat }).eq('id', shoot.id).select();
          if (res.error || !res.data || !res.data.length) {
            if (coverStatus) coverStatus.textContent = 'Could not move: ' + ((res.error && res.error.message) || 'try logging in again.');
            return;
          }
          shoot.category = newCat;
          renderCounts();
          renderGallery();
          if (coverStatus) { coverStatus.textContent = 'Moved to ' + sectionSelect.options[sectionSelect.selectedIndex].text + '.'; setTimeout(function () { coverStatus.textContent = ''; }, 1600); }
        };
        sectionBtn.addEventListener('click', sectionSaveHandler);
      }

      // add more photos/videos handler
      if (addMoreInput) {
        if (addMoreHandler) addMoreInput.removeEventListener('change', addMoreHandler);
        addMoreHandler = async function () {
          var files = Array.from(addMoreInput.files);
          if (!files.length) return;
          if (coverStatus) coverStatus.textContent = 'Uploading…';
          try {
            var baseOrder = shoot.items.reduce(function (m, it) { return Math.max(m, it.display_order || 0); }, -1);
            for (var i = 0; i < files.length; i++) {
              var file = files[i];
              if (cfg.mediaType !== 'video') file = await dbmOptimizeImage(file);
              var ext = (/\.([a-zA-Z0-9]+)$/.exec(file.name) || ['', cfg.mediaType === 'video' ? 'mp4' : 'jpg'])[1];
              var path = shoot.id + '/' + Date.now() + '-' + i + '.' + ext;
              var { error: uploadErr } = await supabase.storage.from(cfg.bucket).upload(path, file);
              if (uploadErr) throw uploadErr;
              if (cfg.mediaType !== 'video') await dbmUploadSmall(cfg.bucket, path, file);
              var payload = { storage_path: path, display_order: baseOrder + 1 + i };
              payload[cfg.itemShootFk] = shoot.id;
              var { data: newItem, error: itemErr } = await supabase.from(cfg.itemTable).insert(payload).select().single();
              if (itemErr) throw itemErr;
              newItem.url = supabase.storage.from(cfg.bucket).getPublicUrl(path).data.publicUrl;
              shoot.items.push(newItem);
            }
            if (coverStatus) coverStatus.textContent = 'Added.';
            addMoreInput.value = '';
            await loadShoots();
            openCoverPicker(shoot);
          } catch (err) {
            if (coverStatus) coverStatus.textContent = 'Failed: ' + (err.message || 'try again');
          }
        };
        addMoreInput.addEventListener('change', addMoreHandler);
      }

      // build photo/video grid with reorder + delete
      var grid = el(cfg.els.coverGrid);
      grid.innerHTML = '';
      shoot.items.forEach(function (item, itemIdx) {
        var pick = document.createElement('div');
        pick.className = 'dbm-cover-pick' + (item.id === (shoot.cover && shoot.cover.id) ? ' is-current' : '');
        pick.innerHTML =
          mediaTag(item) +
          '<div class="dbm-pick-actions">' +
            '<button class="dbm-pick-first" title="Move to the start" ' + (itemIdx === 0 ? 'disabled' : '') + '>&#8676;</button>' +
            '<button class="dbm-pick-up" title="Move earlier" ' + (itemIdx === 0 ? 'disabled' : '') + '>&#8593;</button>' +
            '<button class="dbm-pick-down" title="Move later" ' + (itemIdx === shoot.items.length - 1 ? 'disabled' : '') + '>&#8595;</button>' +
            '<button class="dbm-cover-delete" title="Delete">&times;</button>' +
          '</div>';

        pick.querySelector('.dbm-media').addEventListener('click', async function () {
          shoot.cover = item;
          shoot[cfg.coverFk] = item.id;
          el(cfg.els.coverModal).classList.remove('show');
          renderGallery();
          var patch = {}; patch[cfg.coverFk] = item.id;
          await supabase.from(cfg.shootTable).update(patch).eq('id', shoot.id);
        });

        pick.querySelector('.dbm-pick-first').addEventListener('click', async function (e) {
          e.stopPropagation();
          if (itemIdx === 0) return;
          var minOrder = shoot.items.reduce(function (m, it) { return Math.min(m, it.display_order || 0); }, 0);
          item.display_order = minOrder - 1;
          shoot.items.splice(itemIdx, 1); shoot.items.unshift(item);
          await supabase.from(cfg.itemTable).update({ display_order: item.display_order }).eq('id', item.id);
          state.wedSig = null;
          renderGallery();
          openCoverPicker(shoot);
        });

        pick.querySelector('.dbm-pick-up').addEventListener('click', async function (e) {
          e.stopPropagation();
          if (itemIdx === 0) return;
          var swapItem = shoot.items[itemIdx - 1];
          var tmpOrder = item.display_order; item.display_order = swapItem.display_order; swapItem.display_order = tmpOrder;
          shoot.items.splice(itemIdx, 1); shoot.items.splice(itemIdx - 1, 0, item);
          await supabase.from(cfg.itemTable).update({ display_order: item.display_order }).eq('id', item.id);
          await supabase.from(cfg.itemTable).update({ display_order: swapItem.display_order }).eq('id', swapItem.id);
          openCoverPicker(shoot);
        });

        pick.querySelector('.dbm-pick-down').addEventListener('click', async function (e) {
          e.stopPropagation();
          if (itemIdx === shoot.items.length - 1) return;
          var swapItem = shoot.items[itemIdx + 1];
          var tmpOrder = item.display_order; item.display_order = swapItem.display_order; swapItem.display_order = tmpOrder;
          shoot.items.splice(itemIdx, 1); shoot.items.splice(itemIdx + 1, 0, item);
          await supabase.from(cfg.itemTable).update({ display_order: item.display_order }).eq('id', item.id);
          await supabase.from(cfg.itemTable).update({ display_order: swapItem.display_order }).eq('id', swapItem.id);
          openCoverPicker(shoot);
        });

        pick.querySelector('.dbm-cover-delete').addEventListener('click', async function (e) {
          e.stopPropagation();
          if (shoot.items.length <= 1) {
            alert('This is the only item in this shoot. Use "Delete shoot" in Organize mode instead.');
            return;
          }
          if (!confirm('Delete this permanently? This cannot be undone.')) return;
          if (!isEmbedRef(item.storage_path)) await supabase.storage.from(cfg.bucket).remove(cfg.mediaType === 'video' ? [item.storage_path] : [item.storage_path, dbmSmallPath(item.storage_path)]);
          await supabase.from(cfg.itemTable).delete().eq('id', item.id);
          shoot.items = shoot.items.filter(function (p) { return p.id !== item.id; });
          if (!shoot.cover || shoot.cover.id === item.id) {
            shoot.cover = shoot.items[0];
            shoot[cfg.coverFk] = shoot.items[0].id;
            var patch2 = {}; patch2[cfg.coverFk] = shoot.cover.id;
            await supabase.from(cfg.shootTable).update(patch2).eq('id', shoot.id);
          }
          renderGallery();
          openCoverPicker(shoot);
        });

        grid.appendChild(pick);
      });
      el(cfg.els.coverModal).classList.add('show');
    }
    el(cfg.els.cancelCover).addEventListener('click', function () { el(cfg.els.coverModal).classList.remove('show'); });
    el(cfg.els.coverModal).addEventListener('click', function (e) { if (e.target === this) this.classList.remove('show'); });

    // Wire the "Add more" button to programmatically trigger the hidden file input
    // (input is at body level outside the modal for reliable browser file picker behaviour)
    var addMoreBtn = document.getElementById(cfg.els.addMoreInput.replace('Input', 'Label'));
    if (addMoreBtn) {
      addMoreBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        var input = el(cfg.els.addMoreInput);
        if (input) { input.value = ''; input.click(); }
      });
    }

    el(cfg.els.organizeBtn).addEventListener('click', function () {
      state.organizeMode = !state.organizeMode;
      this.classList.toggle('active', state.organizeMode);
      el(cfg.els.organizeHint).style.display = state.organizeMode ? 'block' : 'none';
      if (!state.organizeMode) state.mergeSelection = [];
      updateMergeButton();
      renderGallery();
    });

    function toggleMergeSelection(id, cardEl) {
      var idx = state.mergeSelection.indexOf(id);
      if (idx === -1) { state.mergeSelection.push(id); cardEl.classList.add('merge-selected'); }
      else { state.mergeSelection.splice(idx, 1); cardEl.classList.remove('merge-selected'); }
      updateMergeButton();
    }

    function updateMergeButton() {
      var btn = el(cfg.els.mergeBtn);
      el(cfg.els.mergeCount).textContent = state.mergeSelection.length;
      btn.style.display = (isAdmin && state.organizeMode) ? 'inline-block' : 'none';
      btn.disabled = state.mergeSelection.length < 2;
    }

    el(cfg.els.mergeBtn).addEventListener('click', async function () {
      if (state.mergeSelection.length < 2) return;
      var targetId = state.mergeSelection[0];
      var othersIds = state.mergeSelection.slice(1);

      for (var i = 0; i < othersIds.length; i++) {
        var patch = {}; patch[cfg.itemShootFk] = targetId;
        await supabase.from(cfg.itemTable).update(patch).eq(cfg.itemShootFk, othersIds[i]);
        await supabase.from(cfg.shootTable).delete().eq('id', othersIds[i]);
      }

      state.mergeSelection = [];
      updateMergeButton();
      await loadShoots();
    });

    function refreshGalleryAdminUI() {
      el(cfg.els.uploadBtn).style.display = isAdmin ? 'inline-flex' : 'none';
      el(cfg.els.organizeBtn).style.display = isAdmin ? 'inline-block' : 'none';
      if (!isAdmin) {
        state.organizeMode = false;
        state.mergeSelection = [];
        el(cfg.els.organizeHint).style.display = 'none';
      }
      updateMergeButton();
      renderGallery();
    }
    adminUIRefreshers.push(refreshGalleryAdminUI);

    document.querySelectorAll('[' + cfg.els.filterAttr + ']').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('[' + cfg.els.filterAttr + ']').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        state.currentFilter = btn.getAttribute(cfg.els.filterAttr);
        dbmTrack('gallery_filter', { filter: state.currentFilter, media_type: cfg.mediaType });
        var gal = el(cfg.els.gallery);
        if (gal && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          gal.classList.add('dbm-switching');
          setTimeout(function () { renderGallery(); gal.classList.remove('dbm-switching'); }, 220);
        } else {
          renderGallery();
        }
      });
    });

    var uploadModal = el(cfg.els.uploadModal);
    function updateNewShootNameVisibility() {
      var wrap = el(cfg.els.newShootNameWrap);
      if (wrap) wrap.style.display = el(cfg.els.shootSelect).value === '__new__' ? 'block' : 'none';
    }

    el(cfg.els.uploadBtn).addEventListener('click', function () {
      el(cfg.els.uploadStatus).textContent = '';
      if (el(cfg.els.newShootNameInput)) el(cfg.els.newShootNameInput).value = '';
      if (cfg.els.linkInput && el(cfg.els.linkInput)) el(cfg.els.linkInput).value = '';
      populateShootSelect();
      updateNewShootNameVisibility();
      uploadModal.classList.add('show');
    });
    el(cfg.els.cancelUpload).addEventListener('click', function () {
      uploadModal.classList.remove('show');
      el(cfg.els.fileInput).value = '';
      if (el(cfg.els.newShootNameInput)) el(cfg.els.newShootNameInput).value = '';
      if (cfg.els.linkInput && el(cfg.els.linkInput)) el(cfg.els.linkInput).value = '';
    });
    uploadModal.addEventListener('click', function (e) { if (e.target === this) this.classList.remove('show'); });
    el(cfg.els.shootSelect).addEventListener('change', updateNewShootNameVisibility);

    function populateShootSelect() {
      var select = el(cfg.els.shootSelect);
      var currentVal = select.value;
      select.innerHTML = '<option value="__new__">+ Create new shoot</option>';
      state.shoots.forEach(function (s) {
        var opt = document.createElement('option');
        opt.value = s.id;
        var label = (s.name && s.name.trim()) ? s.name : s.category;
        opt.textContent = label + ' (' + s.items.length + ' item(s))';
        select.appendChild(opt);
      });
      if (currentVal) select.value = currentVal;
    }

    function fileExt(filename, fallback) {
      var m = /\.([a-zA-Z0-9]+)$/.exec(filename);
      return m ? m[1].toLowerCase() : fallback;
    }

    el(cfg.els.saveUpload).addEventListener('click', async function () {
      var fileInput = el(cfg.els.fileInput);
      var category = el(cfg.els.catSelect).value;
      var shootChoice = el(cfg.els.shootSelect).value;
      var status = el(cfg.els.uploadStatus);

      var linkEl = cfg.els.linkInput ? el(cfg.els.linkInput) : null;
      var linkVal = linkEl ? linkEl.value.trim() : '';
      var linkRef = linkVal ? parseVideoLink(linkVal) : null;
      var hasFiles = fileInput.files && fileInput.files.length;

      if (linkVal && !linkRef) {
        status.textContent = 'That does not look like a YouTube or Vimeo link. Check it and try again.';
        return;
      }
      if (!linkRef && !hasFiles) {
        status.textContent = linkEl ? 'Paste a video link, or choose a file.' : 'Choose at least one file.';
        return;
      }
      status.textContent = linkRef ? 'Saving…' : 'Uploading…';

      try {
        var shootId = shootChoice;
        var newShootName = (el(cfg.els.newShootNameInput) && el(cfg.els.newShootNameInput).value.trim()) || null;
        if (shootChoice === '__new__') {
          var maxOrder = state.shoots.reduce(function (m, s) { return Math.max(m, s.display_order || 0); }, -1);
          var insertPayload = { category: category, display_order: maxOrder + 1 };
          if (newShootName) insertPayload.name = newShootName;
          var { data: newShoot, error: shootErr } = await supabase
            .from(cfg.shootTable).insert(insertPayload).select().single();
          if (shootErr) throw shootErr;
          shootId = newShoot.id;
        }

        // When adding to an existing shoot, start ordering after its last item.
        var baseOrder = 0;
        if (shootChoice !== '__new__') {
          var existingShoot = state.shoots.find(function (s) { return String(s.id) === String(shootId); });
          if (existingShoot) baseOrder = existingShoot.items.reduce(function (m, it) { return Math.max(m, it.display_order || 0); }, -1) + 1;
        }

        if (linkRef) {
          // External YouTube / Vimeo video, stored as a link with no file upload.
          var embedPayload = { storage_path: embedRefToStorage(linkRef), display_order: baseOrder };
          embedPayload[cfg.itemShootFk] = shootId;
          var { data: embedRow, error: embedErr } = await supabase
            .from(cfg.itemTable).insert(embedPayload).select().single();
          if (embedErr) throw embedErr;
          if (shootChoice === '__new__') {
            var patchE = {}; patchE[cfg.coverFk] = embedRow.id;
            await supabase.from(cfg.shootTable).update(patchE).eq('id', shootId);
          }
        } else {
          var files = Array.from(fileInput.files);
          for (var i = 0; i < files.length; i++) {
            var file = files[i];
            if (cfg.mediaType !== 'video') file = await dbmOptimizeImage(file);
            var path = shootId + '/' + Date.now() + '-' + i + '.' + fileExt(file.name, cfg.mediaType === 'video' ? 'mp4' : 'jpg');
            var { error: uploadErr } = await supabase.storage.from(cfg.bucket).upload(path, file);
            if (uploadErr) throw uploadErr;
            if (cfg.mediaType !== 'video') await dbmUploadSmall(cfg.bucket, path, file);

            var itemPayload = { storage_path: path, display_order: baseOrder + i };
            itemPayload[cfg.itemShootFk] = shootId;
            var { data: itemRow, error: itemErr } = await supabase
              .from(cfg.itemTable).insert(itemPayload).select().single();
            if (itemErr) throw itemErr;

            if (shootChoice === '__new__' && i === 0) {
              var patch = {}; patch[cfg.coverFk] = itemRow.id;
              await supabase.from(cfg.shootTable).update(patch).eq('id', shootId);
            }
          }
        }

        status.textContent = 'Added.';
        await loadShoots();
        setTimeout(function () {
          uploadModal.classList.remove('show');
          fileInput.value = '';
          if (linkEl) linkEl.value = '';
          status.textContent = '';
        }, 700);
      } catch (err) {
        console.error(err);
        status.textContent = (linkRef ? 'Could not save: ' : 'Upload failed: ') + (err.message || 'try again.');
      }
    });

    return { loadShoots: loadShoots, renderGallery: renderGallery };
  }

  // ---------- Lightbox (shared by photos and videos) ----------
  var lightboxSet = [];
  var lightboxIndex = 0;
  var lightboxMediaType = 'image';

  function showLightboxItem() {
    var item = lightboxSet[lightboxIndex];
    var imgEl = el('dbmLightboxImg');
    var videoEl = el('dbmLightboxVideo');
    var embedEl = el('dbmLightboxEmbed');
    if (item && item.embed) {
      imgEl.style.display = 'none';
      videoEl.pause();
      videoEl.style.display = 'none';
      videoEl.src = '';
      embedEl.style.display = 'block';
      embedEl.src = item.url;
    } else if (lightboxMediaType === 'video') {
      if (embedEl) embedEl.src = '';
      if (embedEl) embedEl.style.display = 'none';
      imgEl.style.display = 'none';
      videoEl.style.display = 'block';
      videoEl.src = item.url;
      videoEl.muted = false;
    } else {
      if (embedEl) embedEl.src = '';
      if (embedEl) embedEl.style.display = 'none';
      videoEl.pause();
      videoEl.style.display = 'none';
      imgEl.style.display = 'block';
      if (imgEl.getAttribute('src') !== item.url) {
        imgEl.classList.add('swap');
        imgEl.onload = function () { imgEl.classList.remove('swap'); };
        setTimeout(function () { imgEl.classList.remove('swap'); }, 700);
        imgEl.src = item.url;
      }
    }
    var counter = el('dbmLightboxCounter');
    var prevBtn = el('dbmLightboxPrev');
    var nextBtn = el('dbmLightboxNext');
    var hint = el('dbmLightboxHint');
    if (lightboxSet.length > 1) {
      counter.textContent = (lightboxIndex + 1) + ' / ' + lightboxSet.length;
      counter.style.display = 'block';
      prevBtn.style.display = 'flex';
      nextBtn.style.display = 'flex';
      hint.style.display = 'block';
    } else {
      counter.style.display = 'none';
      prevBtn.style.display = 'none';
      nextBtn.style.display = 'none';
      hint.style.display = 'none';
    }
  }
  function openLightbox(shoot, item, mediaType) {
    dbmTrack('view_shoot', { shoot_name: (shoot.name && shoot.name.trim()) ? shoot.name : (shoot.category || 'untitled'), shoot_category: shoot.category || '', media_type: mediaType });
    lightboxSet = shoot.items;
    lightboxMediaType = mediaType;
    lightboxIndex = lightboxSet.findIndex(function (p) { return p.id === item.id; });
    if (lightboxIndex < 0) lightboxIndex = 0;
    showLightboxItem();
    el('dbmLightbox').classList.add('show');
  }
  function closeLightbox() {
    el('dbmLightbox').classList.remove('show');
    el('dbmLightboxImg').src = '';
    el('dbmLightboxVideo').pause();
    el('dbmLightboxVideo').src = '';
    var embClose = el('dbmLightboxEmbed');
    if (embClose) { embClose.src = ''; embClose.style.display = 'none'; }
    lightboxSet = [];
    lightboxIndex = 0;
  }
  function lightboxPrev() { if (!lightboxSet.length) return; lightboxIndex = (lightboxIndex - 1 + lightboxSet.length) % lightboxSet.length; showLightboxItem(); }
  function lightboxNext() { if (!lightboxSet.length) return; lightboxIndex = (lightboxIndex + 1) % lightboxSet.length; showLightboxItem(); }

  el('dbmLightboxClose').addEventListener('click', closeLightbox);
  el('dbmLightboxPrev').addEventListener('click', function (e) { e.stopPropagation(); lightboxPrev(); });
  el('dbmLightboxNext').addEventListener('click', function (e) { e.stopPropagation(); lightboxNext(); });
  el('dbmLightbox').addEventListener('click', function (e) { if (e.target === this) closeLightbox(); });
  (function () {
    var sx = 0, sy = 0;
    el('dbmLightbox').addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    el('dbmLightbox').addEventListener('touchend', function (e) {
      var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { if (dx < 0) lightboxNext(); else lightboxPrev(); }
    }, { passive: true });
  })();
  document.addEventListener('keydown', function (e) {
    if (!el('dbmLightbox').classList.contains('show')) return;
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowLeft') lightboxPrev();
    if (e.key === 'ArrowRight') lightboxNext();
  });

  // ---------- Instantiate the two galleries ----------
  var photoGallery = createGalleryController({
    shootTable: 'shoots', itemTable: 'photos', itemShootFk: 'shoot_id', coverFk: 'cover_photo_id',
    bucket: 'photos', mediaType: 'image', sectionName: 'photo',
    els: {
      gallery: 'dbmGallery', loading: 'dbmLoading', empty: 'dbmEmpty', filterAttr: 'data-filter',
      countPrefix: 'cnt-', uploadBtn: 'dbmUploadBtn', organizeBtn: 'dbmOrganizeBtn', organizeHint: 'dbmOrganizeHint',
      mergeBtn: 'dbmMergeBtn', mergeCount: 'dbmMergeCount', uploadModal: 'dbmModalBackdrop', fileInput: 'dbmFileInput',
      catSelect: 'dbmCatSelect', shootSelect: 'dbmShootSelect', saveUpload: 'dbmSaveUpload', cancelUpload: 'dbmCancelUpload',
      uploadStatus: 'dbmUploadStatus', coverModal: 'dbmCoverModalBackdrop', coverGrid: 'dbmCoverGrid', cancelCover: 'dbmCancelCover',
      nameInput: 'dbmShootNameInput', saveNameBtn: 'dbmSaveShootName', sectionSelect: 'dbmShootSectionSelect', saveSectionBtn: 'dbmShootSaveSection',
      newShootNameInput: 'dbmNewShootName', newShootNameWrap: 'dbmNewShootNameWrap',
      addMoreInput: 'dbmAddMorePhotosInput', coverStatus: 'dbmCoverStatus'
    }
  });

  var videoGallery = createGalleryController({
    shootTable: 'video_shoots', itemTable: 'videos', itemShootFk: 'shoot_id', coverFk: 'cover_video_id',
    bucket: 'videos', mediaType: 'video', sectionName: 'video',
    els: {
      gallery: 'dbmVideoGallery', loading: 'dbmVideoLoading', empty: 'dbmVideoEmpty', filterAttr: 'data-vfilter',
      countPrefix: 'vcnt-', uploadBtn: 'dbmUploadVideoBtn', organizeBtn: 'dbmOrganizeVideoBtn', organizeHint: 'dbmOrganizeVideoHint',
      mergeBtn: 'dbmMergeVideoBtn', mergeCount: 'dbmMergeVideoCount', uploadModal: 'dbmVideoModalBackdrop', fileInput: 'dbmVideoFileInput', linkInput: 'dbmVideoLinkInput',
      catSelect: 'dbmVideoCatSelect', shootSelect: 'dbmVideoShootSelect', saveUpload: 'dbmSaveVideoUpload', cancelUpload: 'dbmCancelVideoUpload',
      uploadStatus: 'dbmVideoUploadStatus', coverModal: 'dbmVideoCoverModalBackdrop', coverGrid: 'dbmVideoCoverGrid', cancelCover: 'dbmCancelVideoCover',
      nameInput: 'dbmVideoShootNameInput', saveNameBtn: 'dbmSaveVideoShootName', sectionSelect: 'dbmVideoShootSectionSelect', saveSectionBtn: 'dbmVideoShootSaveSection',
      newShootNameInput: 'dbmNewVideoShootName', newShootNameWrap: 'dbmNewVideoShootNameWrap',
      addMoreInput: 'dbmAddMoreVideosInput', coverStatus: 'dbmVideoCoverStatus'
    }
  });

  // ---------- Site settings (editable text + colors) ----------
  var siteSettings = {};

  async function loadSiteSettings() {
    var { data, error } = await supabase.from('site_settings').select('*');
    if (error) { console.error('Could not load site settings', error); return; }
    siteSettings = {};
    (data || []).forEach(function (row) { siteSettings[row.key] = row.value; });
    applySiteSettings();
  }

  function applySiteSettings() {
    if (siteSettings.hero_eyebrow) el('dbmHeroEyebrow').textContent = siteSettings.hero_eyebrow;
    if (siteSettings.hero_heading) {
      var h1 = el('dbmHeroHeading');
      h1.innerHTML = '';
      siteSettings.hero_heading.split('|').forEach(function (part) {
        var outer = document.createElement('span'); outer.className = 'dbm-line';
        var inner = document.createElement('span'); inner.textContent = part.trim();
        outer.appendChild(inner); h1.appendChild(outer);
      });
    }
    if (siteSettings.hero_body) el('dbmHeroBody').textContent = siteSettings.hero_body;
    if (siteSettings.contact_heading) el('dbmContactHeading').textContent = siteSettings.contact_heading;
    if (siteSettings.contact_body) el('dbmContactBody').textContent = siteSettings.contact_body;

    if (siteSettings.color_paper) document.body.style.setProperty('--paper', siteSettings.color_paper);
    if (siteSettings.color_ink) document.body.style.setProperty('--ink', siteSettings.color_ink);
    if (siteSettings.color_accent) document.body.style.setProperty('--accent', siteSettings.color_accent);

    if (siteSettings.social_instagram) {
      el('dbmContactInstagram').href = siteSettings.social_instagram;
      el('dbmSocialInstagram').href = siteSettings.social_instagram;
    }
    if (siteSettings.social_tiktok) el('dbmSocialTiktok').href = siteSettings.social_tiktok;
    if (siteSettings.social_facebook) el('dbmSocialFacebook').href = siteSettings.social_facebook;

    document.querySelectorAll('[data-nav-key]').forEach(function (btn) {
      var key = btn.getAttribute('data-nav-key');
      if (siteSettings[key]) btn.textContent = siteSettings[key];
    });

    applyPricing();
    applyPricesVisibility();
    applyLogoTitleTransform();
    applyExtras();
  }

  // ---------- v2: showreel, about, WhatsApp, booking + deposit links ----------
  var currentReel = null;
  function applyShowreel() {
    var link = (siteSettings.showreel_url || '').trim();
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) link = '';
    if (link === currentReel) return;
    currentReel = link;
    var hero = el('dbmHero'), reel = el('dbmHeroReel');
    reel.innerHTML = '';
    if (!link) { hero.classList.remove('has-reel'); return; }
    var ref = parseVideoLink(link);
    if (ref) {
      var f = document.createElement('iframe');
      f.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture');
      f.setAttribute('tabindex', '-1');
      f.title = 'Showreel';
      f.src = ref.provider === 'youtube'
        ? 'https://www.youtube.com/embed/' + ref.id + '?autoplay=1&mute=1&loop=1&playlist=' + ref.id + '&controls=0&playsinline=1&modestbranding=1&rel=0&disablekb=1'
        : 'https://player.vimeo.com/video/' + ref.id + '?background=1&autoplay=1&loop=1&muted=1';
      reel.appendChild(f);
    } else if (/^https?:\/\//i.test(link)) {
      var v = document.createElement('video');
      v.src = link; v.muted = true; v.loop = true; v.autoplay = true; v.playsInline = true;
      v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
      reel.appendChild(v);
      var pr = v.play(); if (pr && pr.catch) pr.catch(function () {});
    } else { hero.classList.remove('has-reel'); return; }
    hero.classList.add('has-reel');
  }

  function waLink() {
    var digits = String(siteSettings.whatsapp_number || '').replace(/[^0-9]/g, '');
    if (!digits) return '';
    if (digits.indexOf('0') === 0) digits = '44' + digits.slice(1);
    return 'https://wa.me/' + digits + '?text=' + encodeURIComponent("Hi Samuel, I found you on your website and I'd like to ask about a shoot.");
  }

  function applyExtras() {
    applyShowreel();
    if (siteSettings.about_heading) el('dbmAboutHeading').textContent = siteSettings.about_heading;
    if (siteSettings.about_body) el('dbmAboutBody').textContent = siteSettings.about_body;
    var img = (siteSettings.about_image_url || '').trim();
    el('dbmAbout').classList.toggle('no-photo', !img);
    if (img) el('dbmAboutImg').src = img;

    var wa = waLink();
    document.querySelectorAll('.dbm-wa-link').forEach(function (a) {
      a.href = wa || '#';
      if (a.id === 'dbmWaFloat') a.classList.toggle('show', !!wa);
      else if (!a.closest('#dbmContactWhatsappCard')) a.style.display = wa ? '' : 'none';
    });
    el('dbmContactWhatsappCard').style.display = wa ? '' : 'none';

    var book = (siteSettings.booking_url || '').trim();
    el('dbmContactBookCard').style.display = book ? '' : 'none';
    if (book) el('dbmBookCallLink').href = book;

    var dep = (siteSettings.deposit_url || '').trim();
    el('dbmDepositBtn').style.display = dep ? 'inline-block' : 'none';
    if (dep) el('dbmDepositBtn').href = dep;

    if (siteSettings.reply_note) el('dbmReplyNote').textContent = siteSettings.reply_note;
  }

  // ---------- Prices page visibility ----------
  // Stored in site_settings under "prices_hidden" ("1" = hidden, anything else = visible).
  // When hidden, visitors don't see the Prices tab or section. You (logged in) always
  // keep the tab so you can reach the toggle in the admin controls.
  function applyPricesVisibility() {
    var hidden = siteSettings.prices_hidden === '1';
    var navBtn = document.querySelector('.dbm-nav button[data-section="prices"]');
    if (navBtn) navBtn.style.display = (hidden && !isAdmin) ? 'none' : '';
    // If a visitor is somehow on the Prices section while it's hidden, send them home.
    if (hidden && !isAdmin && el('dbmPricesSection').style.display !== 'none') {
      dbmShowSection('work');
    }
    var hideForVisitor = hidden && !isAdmin;
    document.querySelectorAll('.dbm-service-link').forEach(function (l) {
      if (!l.getAttribute('data-orig')) l.setAttribute('data-orig', l.innerHTML);
      l.innerHTML = hideForVisitor ? 'Get a quote &rarr;' : l.getAttribute('data-orig');
    });
    var vb = el('dbmPricesVisibilityBtn');
    if (vb) vb.textContent = hidden ? 'Show Prices page' : 'Hide Prices page';
    var note = el('dbmPricesVisibilityNote');
    if (note) note.textContent = (isAdmin && hidden)
      ? 'The Prices page is hidden from visitors. You can still see it here while logged in.'
      : '';
  }

  // ---------- Editable pricing ----------
  // Every editable price/label in the Prices section carries a data-price-key.
  // Saved values live in site_settings under the single key "pricing_json".
  function pricesEls() {
    return document.querySelectorAll('#dbmPricesSection [data-price-key]');
  }

  function applyPricing() {
    if (!siteSettings.pricing_json) return;
    var data;
    try { data = JSON.parse(siteSettings.pricing_json); } catch (e) { return; }
    pricesEls().forEach(function (elm) {
      var k = elm.getAttribute('data-price-key');
      if (data[k] !== undefined) elm.textContent = data[k];
    });
  }

  function gatherPricing() {
    var data = {};
    pricesEls().forEach(function (elm) {
      data[elm.getAttribute('data-price-key')] = elm.textContent.trim();
    });
    return data;
  }

  var pricesSnapshot = null;

  function setPricesEditing(on) {
    var section = el('dbmPricesSection');
    section.classList.toggle('editing', on);
    pricesEls().forEach(function (elm) { elm.setAttribute('contenteditable', on ? 'true' : 'false'); });
    el('dbmPricesEditBtn').style.display = on ? 'none' : 'inline-block';
    el('dbmPricesSaveBtn').style.display = on ? 'inline-block' : 'none';
    el('dbmPricesCancelBtn').style.display = on ? 'inline-block' : 'none';
  }

  function refreshPricesAdminUI() {
    el('dbmPricesAdmin').style.display = isAdmin ? 'block' : 'none';
    if (!isAdmin) setPricesEditing(false);
    applyPricesVisibility();
  }
  adminUIRefreshers.push(refreshPricesAdminUI);

  el('dbmPricesVisibilityBtn').addEventListener('click', async function () {
    var btn = this;
    var status = el('dbmPricesStatus');
    var next = siteSettings.prices_hidden === '1' ? '0' : '1';
    btn.disabled = true;
    status.textContent = 'Saving…';
    try {
      var { error } = await supabase.from('site_settings').upsert([{ key: 'prices_hidden', value: next }]);
      if (error) throw error;
      siteSettings.prices_hidden = next;
      applyPricesVisibility();
      status.textContent = next === '1' ? 'Prices page hidden from visitors.' : 'Prices page is now visible.';
      setTimeout(function () { status.textContent = ''; }, 2500);
    } catch (err) {
      console.error(err);
      status.textContent = 'Could not save: ' + (err.message || 'unknown error');
    } finally {
      btn.disabled = false;
    }
  });

  el('dbmPricesEditBtn').addEventListener('click', function () {
    pricesSnapshot = gatherPricing();
    setPricesEditing(true);
  });

  el('dbmPricesCancelBtn').addEventListener('click', function () {
    if (pricesSnapshot) {
      pricesEls().forEach(function (elm) {
        var k = elm.getAttribute('data-price-key');
        if (pricesSnapshot[k] !== undefined) elm.textContent = pricesSnapshot[k];
      });
    }
    setPricesEditing(false);
    el('dbmPricesStatus').textContent = '';
  });

  el('dbmPricesSaveBtn').addEventListener('click', async function () {
    var status = el('dbmPricesStatus');
    status.textContent = 'Saving…';
    try {
      var json = JSON.stringify(gatherPricing());
      var { error } = await supabase.from('site_settings').upsert([{ key: 'pricing_json', value: json }]);
      if (error) throw error;
      siteSettings.pricing_json = json;
      setPricesEditing(false);
      status.textContent = 'Saved.';
      setTimeout(function () { status.textContent = ''; }, 1500);
    } catch (err) {
      console.error(err);
      status.textContent = 'Could not save: ' + (err.message || 'unknown error');
    }
  });

  window.addEventListener('resize', function () { applyLogoTitleTransform(); });
  function applyLogoTitleTransform() {
    var logoScale = parseFloat(siteSettings.logo_size) || 1;
    var logoX = parseFloat(siteSettings.logo_pos_x) || 0;
    var logoY = parseFloat(siteSettings.logo_pos_y) || 0;
    var titleScale = parseFloat(siteSettings.title_size) || 1;
    var titleX = parseFloat(siteSettings.title_pos_x) || 0;
    var titleY = parseFloat(siteSettings.title_pos_y) || 0;

    // Real size (not a visual-only scale) so the header grows with the logo and its bottom line stays below it.
    var mark = el('dbmLogoMark'), text = el('dbmLogoText');
    var small = window.innerWidth < 700;
    // New logo (DREAM / BIG / MEDIA around the DB mark) needs more room than the old mark-only icon.
    var base = small ? 70 : 92;
    var markPx = Math.round(base * Math.max(0.6, Math.min(logoScale, small ? 1.2 : 1.3)));
    // Older saved title offsets were set to clear the visually-scaled logo; the logo now takes real space, so remove that.
    titleX = titleX - Math.max(0, Math.round(40 * logoScale) - 40);
    if (small) { titleScale = Math.min(titleScale, 1.3); titleX = Math.min(titleX, 8); }
    mark.style.width = markPx + 'px'; mark.style.height = markPx + 'px';
    mark.style.transform = 'translate(' + logoX + 'px, ' + logoY + 'px)';
    text.style.zoom = titleScale;
    text.style.transform = 'translate(' + titleX + 'px, ' + titleY + 'px)';
  }

  // ---------- Draggable logo & title (admin only) ----------
  function makeDraggable(elId, xKey, yKey) {
    var node = el(elId);
    var dragging = false;
    var startX, startY, baseX, baseY;

    node.addEventListener('mousedown', function (e) {
      if (!node.classList.contains('draggable')) return;
      dragging = true;
      node.classList.add('dragging');
      startX = e.clientX;
      startY = e.clientY;
      baseX = parseFloat(siteSettings[xKey]) || 0;
      baseY = parseFloat(siteSettings[yKey]) || 0;
      e.preventDefault();
    });

    document.addEventListener('mousemove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - startX;
      var dy = e.clientY - startY;
      siteSettings[xKey] = baseX + dx;
      siteSettings[yKey] = baseY + dy;
      applyLogoTitleTransform();
    });

    document.addEventListener('mouseup', async function () {
      if (!dragging) return;
      dragging = false;
      node.classList.remove('dragging');
      var patch = {};
      patch[xKey] = String(siteSettings[xKey]);
      patch[yKey] = String(siteSettings[yKey]);
      var rows = Object.keys(patch).map(function (key) { return { key: key, value: patch[key] }; });
      await supabase.from('site_settings').upsert(rows);
    });
  }
  makeDraggable('dbmLogoMark', 'logo_pos_x', 'logo_pos_y');
  makeDraggable('dbmLogoText', 'title_pos_x', 'title_pos_y');

  function refreshLogoDraggableState() {
    el('dbmLogoMark').classList.toggle('draggable', isAdmin);
    el('dbmLogoText').classList.toggle('draggable', isAdmin);
  }
  adminUIRefreshers.push(refreshLogoDraggableState);

  function openSettingsModal() {
    el('dbmSetHeroEyebrow').value = siteSettings.hero_eyebrow || '';
    el('dbmSetHeroHeading').value = siteSettings.hero_heading || '';
    el('dbmSetHeroBody').value = siteSettings.hero_body || '';
    el('dbmSetContactHeading').value = siteSettings.contact_heading || '';
    el('dbmSetContactBody').value = siteSettings.contact_body || '';
    el('dbmSetColorPaper').value = siteSettings.color_paper || '#f5f5f0';
    el('dbmSetColorInk').value = siteSettings.color_ink || '#0a0a0a';
    el('dbmSetColorAccent').value = siteSettings.color_accent || '#8c1d18';
    el('dbmSetSocialInstagram').value = siteSettings.social_instagram || '';
    el('dbmSetSocialTiktok').value = siteSettings.social_tiktok || '';
    el('dbmSetSocialFacebook').value = siteSettings.social_facebook || '';
    el('dbmSetNavWork').value = siteSettings.nav_label_work || 'Work';
    el('dbmSetNavVideos').value = siteSettings.nav_label_videos || 'Videos';
    el('dbmSetNavReviews').value = siteSettings.nav_label_reviews || 'Reviews';
    el('dbmSetNavFaq').value = siteSettings.nav_label_faq || 'FAQ';
    el('dbmSetNavContact').value = siteSettings.nav_label_contact || 'Contact';
    el('dbmSetShowreel').value = siteSettings.showreel_url || '';
    el('dbmSetAboutHeading').value = siteSettings.about_heading || el('dbmAboutHeading').textContent;
    el('dbmSetAboutBody').value = siteSettings.about_body || el('dbmAboutBody').textContent;
    el('dbmSetAboutImage').value = siteSettings.about_image_url || '';
    el('dbmSetWhatsapp').value = siteSettings.whatsapp_number || '';
    el('dbmSetBookingUrl').value = siteSettings.booking_url || '';
    el('dbmSetDepositUrl').value = siteSettings.deposit_url || '';
    el('dbmSetReplyNote').value = siteSettings.reply_note || el('dbmReplyNote').textContent;
    el('dbmSetLogoSize').value = siteSettings.logo_size || '1';
    el('dbmSetTitleSize').value = siteSettings.title_size || '1';
    el('dbmSettingsStatus').textContent = '';
    el('dbmSettingsModalBackdrop').classList.add('show');
  }

  el('dbmSiteSettingsBtn').addEventListener('click', openSettingsModal);
  el('dbmCancelSettings').addEventListener('click', function () { el('dbmSettingsModalBackdrop').classList.remove('show'); });
  el('dbmSettingsModalBackdrop').addEventListener('click', function (e) { if (e.target === this) this.classList.remove('show'); });

  el('dbmSetLogoSize').addEventListener('input', function () {
    siteSettings.logo_size = this.value;
    applyLogoTitleTransform();
  });
  el('dbmSetTitleSize').addEventListener('input', function () {
    siteSettings.title_size = this.value;
    applyLogoTitleTransform();
  });
  el('dbmResetLogoLayout').addEventListener('click', function () {
    siteSettings.logo_size = '1';
    siteSettings.logo_pos_x = '0';
    siteSettings.logo_pos_y = '0';
    siteSettings.title_size = '1';
    siteSettings.title_pos_x = '0';
    siteSettings.title_pos_y = '0';
    el('dbmSetLogoSize').value = '1';
    el('dbmSetTitleSize').value = '1';
    applyLogoTitleTransform();
  });

  el('dbmSaveSettings').addEventListener('click', async function () {
    var status = el('dbmSettingsStatus');
    status.textContent = 'Saving…';

    var updates = {
      hero_eyebrow: el('dbmSetHeroEyebrow').value,
      hero_heading: el('dbmSetHeroHeading').value,
      hero_body: el('dbmSetHeroBody').value,
      contact_heading: el('dbmSetContactHeading').value,
      contact_body: el('dbmSetContactBody').value,
      color_paper: el('dbmSetColorPaper').value,
      color_ink: el('dbmSetColorInk').value,
      color_accent: el('dbmSetColorAccent').value,
      social_instagram: el('dbmSetSocialInstagram').value,
      social_tiktok: el('dbmSetSocialTiktok').value,
      social_facebook: el('dbmSetSocialFacebook').value,
      nav_label_work: el('dbmSetNavWork').value,
      nav_label_videos: el('dbmSetNavVideos').value,
      nav_label_reviews: el('dbmSetNavReviews').value,
      nav_label_faq: el('dbmSetNavFaq').value,
      nav_label_contact: el('dbmSetNavContact').value,
      showreel_url: el('dbmSetShowreel').value.trim(),
      about_heading: el('dbmSetAboutHeading').value,
      about_body: el('dbmSetAboutBody').value,
      about_image_url: el('dbmSetAboutImage').value.trim(),
      whatsapp_number: el('dbmSetWhatsapp').value.trim(),
      booking_url: el('dbmSetBookingUrl').value.trim(),
      deposit_url: el('dbmSetDepositUrl').value.trim(),
      reply_note: el('dbmSetReplyNote').value,
      logo_size: el('dbmSetLogoSize').value,
      title_size: el('dbmSetTitleSize').value,
      logo_pos_x: String(siteSettings.logo_pos_x || 0),
      logo_pos_y: String(siteSettings.logo_pos_y || 0),
      title_pos_x: String(siteSettings.title_pos_x || 0),
      title_pos_y: String(siteSettings.title_pos_y || 0)
    };

    try {
      var rows = Object.keys(updates).map(function (key) { return { key: key, value: updates[key] }; });
      var { error } = await supabase.from('site_settings').upsert(rows);
      if (error) throw error;
      siteSettings = Object.assign({}, siteSettings, updates);
      applySiteSettings();
      status.textContent = 'Saved.';
      setTimeout(function () { el('dbmSettingsModalBackdrop').classList.remove('show'); status.textContent = ''; }, 700);
    } catch (err) {
      console.error(err);
      status.textContent = 'Could not save: ' + (err.message || 'unknown error');
    }
  });

  // ---------- Testimonials ----------
  var testimonialsCache = [];

  function dbmEscape(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  function starsHtml(rating) {
    var r = Math.max(1, Math.min(5, parseInt(rating, 10) || 5));
    return '<p class="dbm-testimonial-stars" aria-label="' + r + ' out of 5 stars" ' +
      'style="color:#e0a500;letter-spacing:3px;font-size:17px;margin-bottom:8px;">' +
      '★'.repeat(r) + '☆'.repeat(5 - r) + '</p>';
  }

  function buildTestimonialCard(t) {
    var card = document.createElement('div');
    card.className = 'dbm-testimonial-card';
    card.innerHTML = starsHtml(t.rating) +
      '<p class="dbm-testimonial-quote">&ldquo;' + dbmEscape(t.quote) + '&rdquo;</p>' +
      '<p class="dbm-testimonial-name">' + dbmEscape(t.client_name) + '</p>';
    return card;
  }

  async function loadTestimonials() {
    var { data, error } = await supabase.from('testimonials').select('*').order('display_order', { ascending: true });
    if (error) { console.error(error); return; }
    testimonialsCache = data || [];

    var teaserList = el('dbmTestimonialsList');
    if (teaserList) {
      teaserList.innerHTML = '';
      testimonialsCache.slice(0, 3).forEach(function (t) { teaserList.appendChild(buildTestimonialCard(t)); });
    }

    // One real review above the prices: the first that talks about price or value.
    var priceBox = el('dbmPriceReview');
    if (priceBox) {
      priceBox.innerHTML = '';
      var pick = testimonialsCache.find(function (t) { return /price|value|afford/i.test(t.quote || ''); }) || testimonialsCache[0];
      if (pick) priceBox.appendChild(buildTestimonialCard(pick));
    }

    var fullList = el('dbmReviewsList');
    if (fullList) {
      fullList.innerHTML = '';
      testimonialsCache.forEach(function (t) { fullList.appendChild(buildTestimonialCard(t)); });
    }
  }

  function renderTestimonialsEditList() {
    var container = el('dbmTestimonialsEditList');
    container.innerHTML = '';
    testimonialsCache.forEach(function (t, idx) {
      var row = document.createElement('div');
      row.className = 'dbm-testimonial-edit-row';
      row.innerHTML =
        '<label>Client name</label>' +
        '<input type="text" class="dbm-t-name" value="' + (t.client_name || '').replace(/"/g, '&quot;') + '">' +
        '<label>Quote</label>' +
        '<textarea class="dbm-t-quote" rows="3">' + (t.quote || '') + '</textarea>' +
        '<label>Rating</label>' +
        '<select class="dbm-t-rating">' +
          [5, 4, 3, 2, 1].map(function (n) {
            return '<option value="' + n + '"' + ((parseInt(t.rating, 10) || 5) === n ? ' selected' : '') + '>' + n + (n === 1 ? ' star' : ' stars') + '</option>';
          }).join('') +
        '</select>' +
        '<div class="dbm-testimonial-row-actions">' +
          '<button class="dbm-testimonial-move-btn dbm-t-up" ' + (idx === 0 ? 'disabled' : '') + '>&#8593; Move up</button>' +
          '<button class="dbm-testimonial-move-btn dbm-t-down" ' + (idx === testimonialsCache.length - 1 ? 'disabled' : '') + '>&#8595; Move down</button>' +
          '<button class="dbm-testimonial-save-btn dbm-t-save">Save</button>' +
          '<button class="dbm-testimonial-delete-btn dbm-t-delete">Delete</button>' +
        '</div>';

      row.querySelector('.dbm-t-save').addEventListener('click', async function () {
        var name = row.querySelector('.dbm-t-name').value.trim();
        var quote = row.querySelector('.dbm-t-quote').value.trim();
        var rating = parseInt(row.querySelector('.dbm-t-rating').value, 10) || 5;
        if (!name || !quote) { el('dbmTestimonialsStatus').textContent = 'Name and quote cannot be empty.'; return; }
        el('dbmTestimonialsStatus').textContent = 'Saving…';
        var { error } = await supabase.from('testimonials').update({ client_name: name, quote: quote, rating: rating }).eq('id', t.id);
        if (error) { el('dbmTestimonialsStatus').textContent = 'Could not save: ' + error.message; return; }
        t.client_name = name; t.quote = quote; t.rating = rating;
        el('dbmTestimonialsStatus').textContent = 'Saved.';
        await loadTestimonials();
        setTimeout(function () { el('dbmTestimonialsStatus').textContent = ''; }, 1200);
      });

      row.querySelector('.dbm-t-delete').addEventListener('click', async function () {
        var confirmed = confirm('Delete this testimonial permanently?');
        if (!confirmed) return;
        await supabase.from('testimonials').delete().eq('id', t.id);
        await loadTestimonials();
        renderTestimonialsEditList();
      });

      row.querySelector('.dbm-t-up').addEventListener('click', async function () {
        await moveTestimonial(idx, -1);
      });
      row.querySelector('.dbm-t-down').addEventListener('click', async function () {
        await moveTestimonial(idx, 1);
      });

      container.appendChild(row);
    });
  }

  async function moveTestimonial(idx, offset) {
    var newIdx = idx + offset;
    if (newIdx < 0 || newIdx >= testimonialsCache.length) return;
    var reordered = testimonialsCache.slice();
    var moved = reordered.splice(idx, 1)[0];
    reordered.splice(newIdx, 0, moved);
    var updates = reordered.map(function (t, i) {
      return supabase.from('testimonials').update({ display_order: i }).eq('id', t.id);
    });
    await Promise.all(updates);
    await loadTestimonials();
    renderTestimonialsEditList();
  }

  el('dbmTestimonialsBtn').addEventListener('click', function () {
    el('dbmTestimonialsStatus').textContent = '';
    renderTestimonialsEditList();
    el('dbmTestimonialsModalBackdrop').classList.add('show');
  });
  el('dbmCancelTestimonials').addEventListener('click', function () { el('dbmTestimonialsModalBackdrop').classList.remove('show'); });
  el('dbmTestimonialsModalBackdrop').addEventListener('click', function (e) { if (e.target === this) this.classList.remove('show'); });

  el('dbmAddTestimonialBtn').addEventListener('click', async function () {
    var maxOrder = testimonialsCache.reduce(function (m, t) { return Math.max(m, t.display_order || 0); }, -1);
    var { error } = await supabase.from('testimonials').insert({
      client_name: 'New client',
      quote: 'Edit this quote…',
      rating: 5,
      display_order: maxOrder + 1
    });
    if (error) { el('dbmTestimonialsStatus').textContent = 'Could not add: ' + error.message; return; }
    await loadTestimonials();
    renderTestimonialsEditList();
  });

  // ---------- Analytics helper ----------
  // Sends a GA4 event. Skipped while you're logged in as admin so your own visits don't skew the data.
  function dbmTrack(name, params) {
    try { if (typeof gtag === 'function' && !isAdmin) gtag('event', name, params || {}); } catch (e) {}
  }
  var dbmFormStarted = false;
  el('dbmContactForm').addEventListener('focusin', function () {
    if (!dbmFormStarted) { dbmFormStarted = true; dbmTrack('form_start', { form_name: 'enquiry' }); }
  });

  // ---------- Contact form ----------
  el('dbmContactForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    var status = el('dbmContactFormStatus');
    var submitBtn = el('dbmContactSubmit');
    var name = el('dbmContactName').value.trim();
    var email = el('dbmContactEmail').value.trim();
    var message = el('dbmContactMessage').value.trim();
    var shootType = el('dbmContactType').value;
    var shootDate = el('dbmContactDate').value;
    var location = el('dbmContactLocation').value.trim();
    var budget = el('dbmContactBudget').value;
    var source = el('dbmContactSource').value;

    if (!name || !email || !message || !shootType) {
      status.textContent = 'Please fill in the fields marked *.';
      dbmTrack('form_error', { form_name: 'enquiry', reason: 'missing_required' });
      return;
    }

    submitBtn.disabled = true;
    status.textContent = 'Sending…';

    try {
      var res = await fetch(SUPABASE_URL + '/functions/v1/gallery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: SUPABASE_PUBLISHABLE_KEY },
        body: JSON.stringify({
          action: 'contact',
          name: name,
          email: email,
          shootType: shootType,
          date: shootDate,
          location: location,
          budget: budget,
          source: source,
          message: message,
          website: el('dbmContactWebsite') ? el('dbmContactWebsite').value : ''
        })
      });
      var result = await res.json().catch(function () { return {}; });
      if (res.status === 429) throw new Error('too_many');
      if (!res.ok || !result.ok) throw new Error(result.error || 'Send failed');
      status.textContent = 'Thanks ' + name.split(' ')[0] + ", your enquiry's in. I'll be in touch soon.";
      dbmTrack('generate_lead', { shoot_type: shootType, budget: budget || 'not_sure', found_via: source || 'not_given', has_date: shootDate ? 'yes' : 'no', currency: 'GBP' });
      el('dbmContactForm').reset();
    } catch (err) {
      console.error(err);
      status.textContent = err && err.message === 'too_many'
        ? "You've sent a few already. Please wait a little or email directly."
        : 'Something went wrong sending that. Please try emailing directly instead.';
      dbmTrack('form_error', { form_name: 'enquiry', reason: 'send_failed' });
    } finally {
      submitBtn.disabled = false;
    }
  });

  // ---------- Sections (Work / Videos / FAQ / Contact) ----------
  function dbmShowSection(name) {
    dbmTrack('section_view', { section_name: name });
    el('dbmWorkSection').style.display = name === 'work' ? 'block' : 'none';
    el('dbmVideosSection').style.display = name === 'videos' ? 'block' : 'none';
    el('dbmReviewsSection').style.display = name === 'reviews' ? 'block' : 'none';
    el('dbmFaqSection').style.display = name === 'faq' ? 'block' : 'none';
    el('dbmPricesSection').style.display = name === 'prices' ? 'block' : 'none';
    el('dbmContactSection').style.display = name === 'contact' ? 'block' : 'none';
    el('dbmTestimonialsTeaser').style.display = name === 'work' ? 'block' : 'none';
    el('dbmHomeExtras').style.display = name === 'work' ? 'block' : 'none';
    ['dbmWorkSection', 'dbmVideosSection', 'dbmReviewsSection', 'dbmFaqSection', 'dbmPricesSection', 'dbmContactSection'].forEach(function (id) {
      var node = el(id);
      if (node.style.display !== 'none') { node.classList.remove('dbm-fade-in'); void node.offsetWidth; node.classList.add('dbm-fade-in'); }
    });
    document.querySelector('.dbm-hero').style.display = name === 'work' ? 'block' : 'none';
    document.querySelectorAll('.dbm-nav button').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-section') === name);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  window.dbmShowSection = dbmShowSection;

  el('dbmSeeAllReviewsBtn').addEventListener('click', function () { dbmShowSection('reviews'); });

  el('dbmLogoHome').addEventListener('click', function () { dbmShowSection('work'); });
  el('dbmLogoHome').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); dbmShowSection('work'); }
  });
  document.querySelectorAll('.dbm-nav button').forEach(function (btn) {
    btn.addEventListener('click', function () { dbmShowSection(btn.getAttribute('data-section')); });
  });
  el('dbmBurger').addEventListener('click', function () {
    document.querySelector('.dbm-nav').classList.toggle('mobile-open');
  });
  document.querySelectorAll('.dbm-nav button').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelector('.dbm-nav').classList.remove('mobile-open');
    });
  });

  var faqList = el('dbmFaqList');
  FAQS.forEach(function (item) {
    var div = document.createElement('div');
    div.className = 'dbm-faq-item';
    div.innerHTML = '<button class="dbm-faq-q"><span>' + item.q + '</span><span class="dbm-faq-q-icon">+</span></button><div class="dbm-faq-a"><p>' + item.a + '</p></div>';
    div.querySelector('.dbm-faq-q').addEventListener('click', function () { div.classList.toggle('open'); });
    faqList.appendChild(div);
  });

  // ---------- v2: scroll reveal, sticky header, quick-enquiry shortcuts ----------
  var revealObserver = ('IntersectionObserver' in window) ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); revealObserver.unobserve(en.target); } });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }) : null;
  window.dbmReveal = function (node) { if (revealObserver) revealObserver.observe(node); else node.classList.add('in'); };
  document.querySelectorAll('.dbm-reveal').forEach(window.dbmReveal);

  var header = document.querySelector('.dbm-header');
  window.addEventListener('scroll', function () { header.classList.toggle('scrolled', window.scrollY > 40); }, { passive: true });

  function startEnquiry(type, note) {
    dbmTrack('enquiry_start', { shoot_type: type || 'none', from_package: note ? 'yes' : 'no' });
    dbmShowSection('contact');
    if (type) el('dbmContactType').value = type;
    if (note && !el('dbmContactMessage').value.trim()) el('dbmContactMessage').value = note;
    setTimeout(function () { el('dbmContactName').focus({ preventScroll: true }); }, 500);
  }

  // Service cards are plain links to their own pages (Jan 2027); this only counts the clicks.
  document.querySelectorAll('.dbm-service').forEach(function (a) {
    a.addEventListener('click', function () { dbmTrack('service_click', { service: a.getAttribute('data-go-type') }); });
  });

  var PKG_TYPES = { 'wedding': 'Wedding', 'monthly': 'Monthly content', 'portraits': 'Portrait / fashion shoot', 'event': 'Event', 'content': 'Content day (photo + video)', 'youtube': 'YouTube video' };
  el('dbmPricesSection').addEventListener('click', function (e) {
    if (this.classList.contains('editing')) return;
    var card = e.target.closest('.dbm-pkg-card');
    if (!card) return;
    var row = card.parentElement, heading = row.previousElementSibling;
    while (heading && !heading.classList.contains('dbm-pkg-heading')) heading = heading.previousElementSibling;
    var headText = heading ? heading.textContent.trim() : '';
    var key = Object.keys(PKG_TYPES).find(function (k) { return headText.toLowerCase().indexOf(k) !== -1; });
    var pkgName = (card.querySelector('.dbm-pkg-name') || {}).textContent || '';
    var pkgPrice = (card.querySelector('.dbm-pkg-price') || {}).textContent || '';
    startEnquiry(key ? PKG_TYPES[key] : '', "I'm interested in the " + headText + ' ' + pkgName.trim() + ' package (' + pkgPrice.trim() + ').\n\n');
  });

  // ---------- Small grid copies ----------
  // The grid shows an 800px copy (name.sm.webp) so the page stays light;
  // the full photo only loads when someone opens it.
  function dbmSmallPath(path) { return String(path).replace(/\.[^.\/]+$/, '') + '.sm.webp'; }
  async function dbmMakeSmall(file) {
    var bmp = await createImageBitmap(file);
    var s = Math.min(1, 800 / Math.max(bmp.width, bmp.height));
    var cur = bmp, cw = bmp.width, ch = bmp.height, tw = Math.round(cw * s), th = Math.round(ch * s);
    while (cw / 2 >= tw && ch / 2 >= th) {
      var step = document.createElement('canvas'); step.width = Math.round(cw / 2); step.height = Math.round(ch / 2);
      var sx = step.getContext('2d'); sx.imageSmoothingQuality = 'high'; sx.drawImage(cur, 0, 0, step.width, step.height);
      cur = step; cw = step.width; ch = step.height;
    }
    var c = document.createElement('canvas'); c.width = tw; c.height = th;
    var ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(cur, 0, 0, tw, th);
    return new Promise(function (r) { c.toBlob(r, 'image/webp', 0.82); });
  }
  async function dbmUploadSmall(bucket, path, file) {
    try {
      var small = await dbmMakeSmall(file);
      if (small) await supabase.storage.from(bucket).upload(dbmSmallPath(path), small, { contentType: 'image/webp', upsert: true, cacheControl: '31536000' });
    } catch (e) { /* the grid falls back to the full photo */ }
  }

  // ---------- Image optimiser ----------
  // Resizes photos to max 2400px on the long edge and saves as WebP (~60-80% smaller).
  // Falls back to the original file if the browser can't convert it.
  async function dbmOptimizeImage(file) {
    try {
      if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type)) return file;
      var bmp = await createImageBitmap(file);
      var max = 2400, s = Math.min(1, max / Math.max(bmp.width, bmp.height));
      var c = document.createElement('canvas');
      c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      var blob = await new Promise(function (r) { c.toBlob(r, 'image/webp', 0.85); });
      if (!blob || blob.type !== 'image/webp' || blob.size >= file.size) return file;
      return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.webp', { type: 'image/webp' });
    } catch (e) { return file; }
  }

  // Links like /#contact or /#reviews open that section.
  function openFromHash() {
    var name = location.hash.slice(1);
    if (name === 'prices' && siteSettings.prices_hidden === '1' && !isAdmin) return;
    if (['videos', 'prices', 'reviews', 'faq', 'contact'].indexOf(name) !== -1) dbmShowSection(name);
  }
  window.addEventListener('hashchange', openFromHash);

  // ---------- Boot ----------
  (async function init() {
    var readyFallback = setTimeout(function () { document.body.classList.add('dbm-ready'); }, 500);
    await checkSession();
    await loadSiteSettings();
    clearTimeout(readyFallback);
    document.body.classList.add('dbm-ready');
    try {
      var enq = new URLSearchParams(location.search).get('enquire');
      if (enq !== null) startEnquiry(enq);
      else openFromHash();
    } catch (e) {}
    await loadTestimonials();
    await photoGallery.loadShoots();
    await videoGallery.loadShoots();
  })();
})();
