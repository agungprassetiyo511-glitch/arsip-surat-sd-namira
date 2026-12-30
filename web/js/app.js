/**
 * app.js — Controller Utama Aplikasi Arsip Surat SD Namira Kraksaan
 */
(function () {
  const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  const VIEW_META = {
    dashboard: {
      title: 'Dashboard Arsip Surat',
      subtitle: 'SD Namira Kraksaan — Ringkasan surat masuk, keluar, penerimaan & mutasi siswa'
    },
    semua: {
      title: 'Semua Arsip Surat',
      subtitle: 'Seluruh dokumen surat masuk, keluar, penerimaan siswa, dan mutasi keluar'
    },
    surat_masuk: {
      title: 'Arsip Surat Masuk',
      subtitle: 'Catatan surat masuk dari Dinas, Yayasan, Orang Tua, dan Instansi terkait'
    },
    surat_keluar: {
      title: 'Arsip Surat Keluar',
      subtitle: 'Surat undangan, edaran, tugas, dan surat resmi keluar SD Namira Kraksaan'
    },
    penerimaan_siswa: {
      title: 'Penerimaan Siswa (PPDB / Masuk)',
      subtitle: 'Arsip dan cetak resmi Surat Keterangan Penerimaan Siswa Baru & Pindahan'
    },
    mutasi_keluar: {
      title: 'Surat Siswa Mutasi Keluar',
      subtitle: 'Arsip dan cetak resmi Surat Keterangan Pindah / Mutasi Keluar Siswa'
    },
    pengaturan: {
      title: 'Pengaturan Kop Surat & Sinkronisasi',
      subtitle: 'Sesuaikan identitas sekolah, logo, TTD Kepala Sekolah, Backup & Cloud Sync'
    }
  };

  const state = {
    currentNav: 'dashboard',
    letters: [],
    settings: null,
    pendingAttachments: [], // [{ id, label, name, type, size, dataUrl }]
    currentPrintHtml: '',
    paperSize: localStorage.getItem('sd_namira_paper_size') === 'F4' ? 'F4' : 'A4',
    redaksiEditedManually: false
  };

  function getLetterAttachments(letter) {
    if (!letter) return [];
    if (Array.isArray(letter.attachments) && letter.attachments.length > 0) {
      return letter.attachments;
    }
    if (letter.attachment && letter.attachment.dataUrl) {
      return [{ id: 'legacy-1', label: 'Scan Surat', ...letter.attachment }];
    }
    return [];
  }

  const $ = (id) => document.getElementById(id);

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(message, type = 'success') {
    const container = $('toast-container');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 3200);
  }

  function todayISO() {
    const d = new Date();
    const tzOffset = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - tzOffset).toISOString().slice(0, 10);
  }

  function generateAutoLetterNumber(kategori, dateIso, jenisSurat = '') {
    let year, monthIdx;
    if (dateIso && /^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
      const [y, m] = dateIso.split('-').map(Number);
      year = y;
      monthIdx = m - 1;
    } else {
      const d = new Date();
      year = d.getFullYear();
      monthIdx = d.getMonth();
    }

    const roman = ROMAN_MONTHS[monthIdx] || 'I';
    const kode = (state.settings?.kodeSurat || 'SD-NAMIRA').trim();

    // Ambil seluruh surat di tahun yang sama (otomatis reset ke 001 saat berganti tahun!)
    const sameYearLetters = state.letters.filter((l) => {
      const sameYear = (l.tanggal || '').startsWith(String(year));
      if (kategori === 'surat_masuk') return sameYear && l.kategori === 'surat_masuk';
      return sameYear && l.kategori !== 'surat_masuk';
    });

    // Cari nomor urut tertinggi di tahun tersebut agar tidak pernah duplikat meski ada surat dihapus
    let maxSeq = 0;
    for (const l of sameYearLetters) {
      const parts = String(l.nomor || '').split('/');
      const parsed = parts.length >= 2 ? parseInt(parts[1], 10) : NaN;
      if (!isNaN(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
    const nextNum = Math.max(sameYearLetters.length, maxSeq) + 1;
    const seq = String(nextNum).padStart(3, '0');

    if (kategori === 'penerimaan_siswa') {
      return `421.2/${seq}/PPDB-${kode}/${roman}/${year}`;
    }
    if (kategori === 'mutasi_keluar') {
      return `421.2/${seq}/MTS-${kode}/${roman}/${year}`;
    }
    if (kategori === 'surat_masuk') {
      return `SM/${seq}/${kode}/${roman}/${year}`;
    }
    // Klasifikasi nomor surat keluar sekolah (standar Kemendikbud)
    if (jenisSurat === 'Undangan') {
      return `005/${seq}/${kode}/${roman}/${year}`;
    }
    if (jenisSurat === 'Surat Tugas') {
      return `094/${seq}/${kode}/${roman}/${year}`;
    }
    if (jenisSurat === 'Permohonan Tambah Guru / Tendik') {
      return `800/${seq}/${kode}/${roman}/${year}`;
    }
    if (jenisSurat === 'Surat Keputusan (SK)') {
      return `421.2/${seq}/SK-${kode}/${roman}/${year}`;
    }
    return `421.2/${seq}/${kode}/${roman}/${year}`;
  }

  /* ======================== INITIALIZATION ======================== */
  async function init() {
    await ArsipDB.openDB();
    await ArsipDB.seedIfEmpty();
    await reloadState();
    bindEvents();
    registerServiceWorker();
    navigate('dashboard');
    // Silent background sync with Cloudflare D1 when online
    silentCloudSync();
  }

  async function silentCloudSync() {
    if (localStorage.getItem('sd_namira_auto_sync') === 'off') return;
    if (!navigator.onLine || !state.settings?.apiUrl) return;
    try {
      const res = await ArsipSync.syncWithServer();
      if (res.ok && (res.added > 0 || res.updated > 0)) {
        await reloadState();
      }
      if (res.ok) {
        $('sync-dot').className = 'sync-dot';
        $('sync-status-text').textContent = 'Tersinkron (Cloudflare)';
      }
    } catch {
      $('sync-dot').className = 'sync-dot offline';
      $('sync-status-text').textContent = 'Offline (Tersimpan Lokal)';
    }
  }

  async function reloadState() {
    const [letters, settings] = await Promise.all([
      ArsipDB.getAllLetters(),
      ArsipDB.getSettings()
    ]);
    state.letters = letters;
    state.settings = settings;
    applyBranding();
    updateCounts();
    populateYearFilter();
    renderCurrentView();
  }

  function applyBranding() {
    const s = state.settings;
    if (!s) return;
    const schoolName = s.schoolName || 'SD Namira Kraksaan';
    if ($('sidebar-school-name')) $('sidebar-school-name').textContent = schoolName;
    if ($('hero-school-subtitle')) $('hero-school-subtitle').textContent = `${schoolName} • Arsip Digital`;
    const logoSrc = s.logoDataUrl || './assets/logo-sd-namira.svg';
    if ($('sidebar-logo')) $('sidebar-logo').src = logoSrc;
    if ($('hero-logo')) $('hero-logo').src = logoSrc;

    const dot = $('sync-dot');
    const txt = $('sync-status-text');
    const toggleBtn = $('btn-hero-sync-toggle');
    const syncEnabled = localStorage.getItem('sd_namira_auto_sync') !== 'off' && Boolean(s.apiUrl && s.apiUrl.trim());
    if (toggleBtn) toggleBtn.classList.toggle('is-on', syncEnabled);

    if (syncEnabled) {
      if (dot) dot.className = 'sync-dot';
      if (txt) txt.textContent = 'Cloud Sync Aktif';
    } else {
      if (dot) dot.className = 'sync-dot offline';
      if (txt) txt.textContent = 'Mode Offline (Lokal)';
    }
  }

  function updateCounts() {
    const counts = {
      semua: state.letters.length,
      surat_masuk: 0,
      surat_keluar: 0,
      penerimaan_siswa: 0,
      mutasi_keluar: 0
    };
    for (const item of state.letters) {
      if (counts[item.kategori] !== undefined) counts[item.kategori]++;
    }
    Object.entries(counts).forEach(([key, val]) => {
      const badge = $(`badge-${key}`);
      if (badge) badge.textContent = val;
    });

    if ($('tile-badge-masuk')) $('tile-badge-masuk').textContent = counts.surat_masuk;
    if ($('tile-badge-keluar')) $('tile-badge-keluar').textContent = counts.surat_keluar;
    if ($('tile-badge-penerimaan')) $('tile-badge-penerimaan').textContent = counts.penerimaan_siswa;
    if ($('tile-badge-mutasi')) $('tile-badge-mutasi').textContent = counts.mutasi_keluar;

    const pendingCount = state.letters.filter((l) => l.status !== 'Selesai').length;
    if ($('hero-notif-dot')) {
      $('hero-notif-dot').style.display = pendingCount > 0 ? 'block' : 'none';
    }
  }

  function populateYearFilter() {
    const select = $('filter-year');
    const prev = select.value;
    const years = new Set([String(new Date().getFullYear())]);
    state.letters.forEach((l) => {
      if (l.tanggal && l.tanggal.length >= 4) years.add(l.tanggal.slice(0, 4));
    });
    const sorted = Array.from(years).sort((a, b) => b.localeCompare(a));
    select.innerHTML =
      '<option value="semua">Semua Tahun</option>' +
      sorted.map((y) => `<option value="${y}">${y}</option>`).join('');
    if (Array.from(select.options).some((o) => o.value === prev)) {
      select.value = prev;
    }
  }

  /* ======================== NAVIGATION ======================== */
  function navigate(target) {
    state.currentNav = target;
    document.body.classList.toggle('on-dashboard', target === 'dashboard');

    document.querySelectorAll('.nav-item, .bottom-nav-item').forEach((btn) => {
      const navTarget = btn.dataset.nav;
      const isMatch =
        navTarget === target ||
        (btn.classList.contains('bottom-nav-item') &&
          navTarget === 'semua' &&
          ['surat_masuk', 'surat_keluar', 'mutasi_keluar'].includes(target));
      btn.classList.toggle('active', isMatch);
    });

    const meta = VIEW_META[target] || VIEW_META.dashboard;
    $('page-title').textContent = meta.title;
    $('page-subtitle').textContent = meta.subtitle;

    document.querySelectorAll('.view-section').forEach((sec) => sec.classList.remove('active'));

    if (target === 'dashboard') {
      $('view-dashboard').classList.add('active');
    } else if (target === 'pengaturan') {
      $('view-settings').classList.add('active');
      fillSettingsForms();
    } else {
      $('view-archive').classList.add('active');
      $('filter-category').value = target === 'semua' ? 'semua' : target;
    }

    renderCurrentView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderCurrentView() {
    if (state.currentNav === 'dashboard') {
      renderDashboard();
    } else if (state.currentNav !== 'pengaturan') {
      renderArchiveList();
    }
  }

  /* ======================== DASHBOARD RENDER ======================== */
  function renderDashboard() {
    // 1. Hero Circular Progress Ring & Bar
    const total = state.letters.length;
    const done = state.letters.filter((l) => l.status === 'Selesai').length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    const circumference = 251.2;
    const offset = circumference - (circumference * pct) / 100;

    if ($('hero-ring-circle')) $('hero-ring-circle').style.strokeDashoffset = String(offset);
    if ($('hero-ring-pct')) $('hero-ring-pct').textContent = `${pct}%`;
    if ($('hero-done-count')) $('hero-done-count').textContent = String(done);
    if ($('hero-total-count')) $('hero-total-count').textContent = String(total);
    if ($('hero-progress-bar')) $('hero-progress-bar').style.width = `${pct}%`;

    // 2. Horizontal Gradient Category Cards
    ['surat_masuk', 'surat_keluar', 'penerimaan_siswa', 'mutasi_keluar'].forEach((catKey) => {
      const items = state.letters.filter((l) => l.kategori === catKey);
      const catDone = items.filter((l) => l.status === 'Selesai').length;
      const catPct = items.length > 0 ? Math.round((catDone / items.length) * 100) : 0;
      if ($(`card-count-${catKey}`)) $(`card-count-${catKey}`).textContent = `*${items.length} Surat`;
      if ($(`card-bar-${catKey}`)) $(`card-bar-${catKey}`).style.width = `${catPct}%`;
      if ($(`card-pct-${catKey}`)) $(`card-pct-${catKey}`).textContent = `${catPct}%`;
    });

    // 3. Aktivitas Arsip Terbaru (Card Style)
    const icons = {
      surat_masuk: '📥',
      surat_keluar: '📤',
      penerimaan_siswa: '🎓',
      mutasi_keluar: '🚶'
    };
    const recent = state.letters.slice(0, 6);
    const recentEl = $('recent-list-container');
    if (recent.length === 0) {
      recentEl.innerHTML = `
        <div class="activity-card" style="justify-content:center;padding:26px;">
          <span style="color:var(--text-muted);">Belum ada arsip surat. Ketuk tombol <strong>Catat Surat</strong> di atas.</span>
        </div>
      `;
    } else {
      recentEl.innerHTML = recent
        .map((item, idx) => {
          const catLabel =
            item.kategori === 'surat_keluar' && item.jenisSurat
              ? item.jenisSuratCustom || item.jenisSurat
              : ArsipSync.CATEGORY_LABELS[item.kategori] || item.kategori;
          const timeBadge = idx === 0 ? 'Terbaru' : ArsipTemplates.formatDateID(item.tanggal);
          const studentSub = item.siswa?.nama ? ` • ${esc(item.siswa.nama)}` : '';
          return `
            <div class="activity-card">
              <div class="activity-icon ${item.kategori}">${icons[item.kategori] || '📄'}</div>
              <div class="activity-main">
                <div class="activity-top">
                  <div class="activity-title">${esc(item.perihal)}</div>
                  <span class="activity-time">${esc(timeBadge)}</span>
                </div>
                <div class="activity-sub">${esc(catLabel)} • ${esc(item.nomor)}${studentSub}</div>
              </div>
              <div class="activity-actions">
                <button class="btn btn-outline btn-sm" data-action="print" data-id="${item.id}" title="Cetak Resmi">Cetak</button>
                <button class="btn btn-ghost btn-sm" data-action="edit" data-id="${item.id}">Edit</button>
              </div>
            </div>
          `;
        })
        .join('');
    }
  }

  /* ======================== ARCHIVE LIST RENDER ======================== */
  function syncJenisKeluarFilterVisibility() {
    const cat = $('filter-category').value;
    const jenisSelect = $('filter-jenis-keluar');
    const show = cat === 'surat_keluar' || cat === 'semua';
    jenisSelect.style.display = show ? '' : 'none';
    if (!show) jenisSelect.value = 'semua';
  }

  function getFilteredLetters() {
    syncJenisKeluarFilterVisibility();
    const query = ($('filter-search').value || '').trim().toLowerCase();
    const cat = $('filter-category').value;
    const jenisFilter = $('filter-jenis-keluar').value;
    const year = $('filter-year').value;
    const status = $('filter-status').value;

    return state.letters.filter((item) => {
      if (cat !== 'semua' && item.kategori !== cat) return false;
      if (jenisFilter !== 'semua') {
        if (item.kategori !== 'surat_keluar') return false;
        if ((item.jenisSurat || '') !== jenisFilter) return false;
      }
      if (year !== 'semua' && !(item.tanggal || '').startsWith(year)) return false;
      if (status !== 'semua' && item.status !== status) return false;
      if (query) {
        const s = item.siswa || {};
        const d = item.detailKeluar || {};
        const haystack = [
          item.nomor,
          item.perihal,
          item.asalTujuan,
          item.disposisi,
          item.isiRingkas,
          item.jenisSurat,
          item.jenisSuratCustom,
          d.tugasNama,
          d.acaraTempat,
          d.pinjamKegiatan,
          d.pinjamBarang,
          item.detailPtk?.nama,
          item.detailPtk?.nik,
          item.detailPtk?.jenis,
          s.nama,
          s.nisn,
          s.nis,
          s.kelas,
          s.ortuNama,
          s.sekolahTujuan,
          s.asalSekolah
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }

  function statusClass(st) {
    if (st === 'Selesai') return 'selesai';
    if (st === 'Diproses') return 'diproses';
    return 'belum';
  }

  function renderArchiveList() {
    const list = getFilteredLetters();
    const tbody = $('archive-table-body');
    const mobileWrap = $('archive-mobile-cards');

    if (list.length === 0) {
      const emptyHTML = `
        <div class="empty-state">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
          <p>Tidak ditemukan arsip surat yang cocok dengan filter.</p>
          <button class="btn btn-primary btn-sm btn-empty-add">+ Tambah Surat Baru</button>
        </div>
      `;
      tbody.innerHTML = `<tr><td colspan="6">${emptyHTML}</td></tr>`;
      mobileWrap.innerHTML = emptyHTML;
      document.querySelectorAll('.btn-empty-add').forEach((btn) => {
        btn.onclick = () =>
          openLetterModal(null, $('filter-category').value === 'semua' ? 'surat_masuk' : $('filter-category').value);
      });
      return;
    }

    tbody.innerHTML = list
      .map((item) => {
        const catLabel = ArsipSync.CATEGORY_LABELS[item.kategori] || item.kategori;
        const s = item.siswa || {};
        let detailExtra = '';
        if (item.kategori === 'penerimaan_siswa' && s.nama) {
          detailExtra = `<div class="doc-meta">🎓 <strong>${esc(s.nama)}</strong> • Kelas ${esc(s.kelas || '-')} • ${esc(s.jenisPenerimaan || 'PPDB')}</div>`;
        } else if (item.kategori === 'mutasi_keluar' && s.nama) {
          detailExtra = `<div class="doc-meta">🚶 <strong>${esc(s.nama)}</strong> (NISN: ${esc(s.nisn || '-')}) &rarr; ${esc(s.sekolahTujuan || '-')}</div>`;
        } else if (item.disposisi) {
          detailExtra = `<div class="doc-meta">📝 Disposisi: ${esc(item.disposisi)}</div>`;
        }

        const atts = getLetterAttachments(item);
        const attachBtn = atts.length > 0
          ? `<button class="btn btn-outline btn-sm" data-action="attachment" data-id="${item.id}" title="Lihat ${atts.length} Lampiran Scan">📎 ${atts.length}</button>`
          : '';

        const subCatLabel =
          item.kategori === 'surat_keluar' && item.jenisSurat
            ? `<div class="doc-date" style="margin-top:4px;font-weight:600;color:#1e40af;">${esc(item.jenisSuratCustom || item.jenisSurat)}</div>`
            : '';

        return `
          <tr>
            <td>
              <div class="doc-number">${esc(item.nomor)}</div>
              <div class="doc-date">${ArsipTemplates.formatDateID(item.tanggal)}</div>
            </td>
            <td>
              <span class="badge badge-${item.kategori}">${esc(catLabel)}</span>
              ${subCatLabel}
            </td>
            <td>
              <div class="doc-title">${esc(item.perihal)}</div>
              ${detailExtra}
            </td>
            <td>
              <div style="font-weight:500;">${esc(item.asalTujuan || s.sekolahTujuan || '-')}</div>
              <div class="doc-date">Sifat: ${esc(item.sifat || 'Biasa')}</div>
            </td>
            <td><span class="status-pill ${statusClass(item.status)}">${esc(item.status || 'Selesai')}</span></td>
            <td>
              <div class="row-actions">
                ${attachBtn}
                <button class="btn btn-outline btn-sm" data-action="print" data-id="${item.id}" title="Cetak Surat Resmi">Cetak</button>
                <button class="btn btn-ghost btn-sm" data-action="edit" data-id="${item.id}">Edit</button>
                <button class="btn btn-ghost btn-sm" style="color:var(--danger);" data-action="delete" data-id="${item.id}" title="Hapus">Hapus</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    mobileWrap.innerHTML = list
      .map((item) => {
        const catLabel = ArsipSync.CATEGORY_LABELS[item.kategori] || item.kategori;
        const s = item.siswa || {};
        const studentLine = s.nama
          ? `<div class="doc-meta" style="margin-top:4px;"><strong>Siswa:</strong> ${esc(s.nama)} (${esc(s.kelas || '-')})${s.sekolahTujuan ? ` &rarr; ${esc(s.sekolahTujuan)}` : ''}</div>`
          : '';
        const atts = getLetterAttachments(item);
        const attachBtn = atts.length > 0
          ? `<button class="btn btn-outline btn-sm" data-action="attachment" data-id="${item.id}">📎 ${atts.length} Scan</button>`
          : '';

        const mobileSub =
          item.kategori === 'surat_keluar' && item.jenisSurat
            ? ` • ${esc(item.jenisSuratCustom || item.jenisSurat)}`
            : '';

        return `
          <div class="doc-card">
            <div class="doc-card-top">
              <span class="badge badge-${item.kategori}">${esc(catLabel)}${mobileSub}</span>
              <span class="status-pill ${statusClass(item.status)}">${esc(item.status || 'Selesai')}</span>
            </div>
            <div class="doc-number">${esc(item.nomor)}</div>
            <div class="doc-title" style="margin-top:4px;">${esc(item.perihal)}</div>
            <div class="doc-meta">${ArsipTemplates.formatDateID(item.tanggal)} • ${esc(item.asalTujuan || s.sekolahTujuan || '-')}</div>
            ${studentLine}
            <div class="doc-card-actions">
              <button class="btn btn-primary btn-sm" data-action="print" data-id="${item.id}">🖨️ Cetak Surat</button>
              ${attachBtn}
              <button class="btn btn-outline btn-sm" data-action="edit" data-id="${item.id}">Edit</button>
              <button class="btn btn-ghost btn-sm" style="color:var(--danger);margin-left:auto;" data-action="delete" data-id="${item.id}">Hapus</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  /* ======================== FORM MODAL LOGIC ======================== */
  function generateDraftRedaksi() {
    const school = state.settings?.schoolName || 'SD Namira Kraksaan';
    const cat = $('field-kategori').value;
    const jenis = $('field-jenis-keluar').value || 'Pemberitahuan / Edaran';
    const perihal = $('field-perihal').value.trim();
    const asalTujuan = $('field-asal-tujuan').value.trim();
    const siswaNama = $('field-siswa-nama').value.trim();
    const siswaKelas = $('field-siswa-kelas').value || 'I (Satu)';
    const tahunAjaran = $('field-tahun-ajaran').value.trim() || `${new Date().getFullYear()}/${new Date().getFullYear() + 1}`;
    const sekolahTujuan = $('field-sekolah-tujuan').value.trim();
    const kegiatan = $('field-pinjam-kegiatan') ? $('field-pinjam-kegiatan').value.trim() : '';
    const ptkNama = $('field-ptk-nama') ? $('field-ptk-nama').value.trim() : '';
    const ptkJenis = $('field-ptk-jenis') ? $('field-ptk-jenis').value : 'Guru / Tendik';

    if (cat === 'surat_masuk') {
      const pengirim = asalTujuan || 'instansi pengirim';
      const hal = perihal ? ` mengenai "${perihal}"` : '';
      return `Surat masuk dari ${pengirim}${hal} telah diterima oleh Tata Usaha ${school} untuk dicatat dan ditindaklanjuti sesuai disposisi Kepala Sekolah.`;
    }

    if (cat === 'penerimaan_siswa') {
      const nama = siswaNama ? `a.n. ${siswaNama} ` : '';
      return `Peserta didik ${nama}yang dinyatakan diterima di Kelas ${siswaKelas} Tahun Pelajaran ${tahunAjaran} diharapkan segera melengkapi berkas daftar ulang di bagian Tata Usaha ${school} sesuai jadwal yang ditetapkan.`;
    }

    if (cat === 'mutasi_keluar') {
      const tujuan = sekolahTujuan ? ` di ${sekolahTujuan}` : ' di sekolah tujuan';
      return `Berkas rapor asli, surat keterangan berkelakuan baik, serta proses pengeluaran data peserta didik pada aplikasi Dapodik telah disiapkan untuk kelengkapan pendaftaran${tujuan}.`;
    }

    // Sub-kategori Surat Keluar
    const halText = perihal || 'kegiatan sekolah';
    switch (jenis) {
      case 'Undangan':
        return `Dengan hormat, mengharap kehadiran Bapak/Ibu pada kegiatan ${halText} yang diselenggarakan oleh ${school}, yang insyaAllah akan dilaksanakan pada:`;
      case 'Panggilan Orang Tua':
        return `Dengan hormat, mengharap kehadiran Bapak/Ibu Orang Tua/Wali Murid ke ${school} untuk melakukan koordinasi dan pembinaan terkait ${halText}, yang akan dilaksanakan pada:`;
      case 'Surat Tugas':
        return `Harap melaksanakan tugas ${halText} dengan penuh tanggung jawab serta menyampaikan laporan hasil kegiatan kepada Kepala ${school} setelah selesai bertugas.`;
      case 'Keterangan Siswa Aktif':
        return `Surat keterangan ini diberikan kepada peserta didik ${siswaNama ? `a.n. ${siswaNama} ` : ''}(Kelas ${siswaKelas} Tahun Pelajaran ${tahunAjaran}) untuk dipergunakan sebagai syarat ${halText}.`;
      case 'Keterangan Kelakuan Baik':
        return `Selama mengikuti pendidikan di ${school}, peserta didik ${siswaNama ? `a.n. ${siswaNama} ` : ''}senantiasa menjaga akhlak mulia, bersikap disiplin, serta menaati seluruh tata tertib sekolah.`;
      case 'Peminjaman Gedung / Fasilitas':
        return `Untuk kelancaran kegiatan ${kegiatan || halText}, kami juga memohon izin persiapan/penataan lokasi sebelum acara dimulai dan siap mematuhi seluruh tata tertib penggunaan fasilitas.`;
      case 'Peminjaman Barang / Alat':
        return `Seluruh perlengkapan yang dipinjam akan dipergunakan khusus untuk mendukung kelancaran kegiatan ${kegiatan || halText} dan akan segera kami kembalikan sesuai jadwal.`;
      case 'Permohonan Tambah Guru / Tendik':
        return `Pengajuan penambahan PTK baru ${ptkNama ? `a.n. ${ptkNama} ` : ''}(${ptkJenis}) ini sangat dibutuhkan untuk memenuhi rasio rombongan belajar dan kelancaran pelayanan pendidikan di ${school}.`;
      case 'Permohonan':
        return `Dengan hormat, melalui surat ini kami mengajukan ${halText} guna mendukung kelancaran program kegiatan di ${school}. Besar harapan kami Bapak/Ibu berkenan mengabulkan permohonan ini.`;
      case 'Surat Pengantar':
        return `Dengan hormat, bersama surat ini kami sampaikan dokumen/berkas terkait ${halText} dari ${school} agar dapat diterima dan diproses sebagaimana mestinya.`;
      case 'Surat Keputusan (SK)':
        return `Kesatu: Menetapkan ${halText} di lingkungan ${school}.\nKedua: Segala biaya yang timbul akibat pelaksanaan keputusan ini dibebankan pada anggaran sekolah yang relevan.\nKetiga: Keputusan ini berlaku sejak tanggal ditetapkan.`;
      case 'Surat Rekomendasi':
        return `Dengan hormat, Kepala ${school} memberikan rekomendasi terkait ${halText} karena yang bersangkutan dinilai layak, berkompeten, dan memenuhi persyaratan yang ditentukan.`;
      case 'Pemberitahuan / Edaran':
      default:
        return `Dengan hormat, bersama surat ini kami beritahukan kepada ${asalTujuan || 'Bapak/Ibu Orang Tua/Wali Murid'} terkait ${halText}. Atas perhatian dan kerja sama Bapak/Ibu kami ucapkan terima kasih.`;
    }
  }

  function refreshAutoRedaksi(force = false) {
    if (!force && state.redaksiEditedManually) return;
    const field = $('field-isi-ringkas');
    if (field) {
      field.value = generateDraftRedaksi();
    }
  }

  function isStudentRequiredForForm(cat, jenisKeluar) {
    if (cat === 'penerimaan_siswa' || cat === 'mutasi_keluar') return true;
    return cat === 'surat_keluar' && (jenisKeluar === 'Keterangan Siswa Aktif' || jenisKeluar === 'Keterangan Kelakuan Baik');
  }

  function setFormCategoryUI(cat) {
    $('field-kategori').value = cat;
    document.querySelectorAll('#category-selector .cat-choice').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.cat === cat);
    });

    const isMasuk = cat === 'surat_masuk';
    const isKeluar = cat === 'surat_keluar';
    const isPenerimaan = cat === 'penerimaan_siswa';
    const isMutasi = cat === 'mutasi_keluar';
    const jenisKeluar = $('field-jenis-keluar').value || 'Pemberitahuan / Edaran';
    const isStudent = isStudentRequiredForForm(cat, jenisKeluar);
    const isPinjamGedung = isKeluar && jenisKeluar === 'Peminjaman Gedung / Fasilitas';
    const isPinjamBarang = isKeluar && jenisKeluar === 'Peminjaman Barang / Alat';
    const isPinjam = isPinjamGedung || isPinjamBarang;
    const isPtk = isKeluar && jenisKeluar === 'Permohonan Tambah Guru / Tendik';
    const isEvent =
      isKeluar &&
      ['Undangan', 'Panggilan Orang Tua', 'Surat Tugas', 'Peminjaman Gedung / Fasilitas', 'Peminjaman Barang / Alat'].includes(jenisKeluar);
    const isTugas = isKeluar && jenisKeluar === 'Surat Tugas';

    $('wrap-jenis-keluar').style.display = isKeluar ? 'flex' : 'none';
    $('wrap-jenis-keluar-custom').style.display = isKeluar && jenisKeluar === 'Lainnya' ? 'flex' : 'none';
    $('wrap-tanggal-terima').style.display = isMasuk ? 'flex' : 'none';
    $('wrap-disposisi').style.display = isMasuk ? 'flex' : 'none';

    const labelAsal = $('label-asal-tujuan');
    const inputAsal = $('field-asal-tujuan');
    if (isMasuk) {
      labelAsal.innerHTML = 'Pengirim / Asal Surat <span class="req">*</span>';
      inputAsal.placeholder = 'Contoh: Dinas Pendidikan Kab. Probolinggo';
    } else if (isPenerimaan) {
      labelAsal.innerHTML = 'Penerima Surat (Orang Tua / Wali)';
      inputAsal.placeholder = 'Otomatis terisi dari nama orang tua/siswa';
    } else if (isMutasi) {
      labelAsal.innerHTML = 'Ditujukan Kepada (Sekolah Tujuan)';
      inputAsal.placeholder = 'Otomatis terisi dari sekolah tujuan mutasi';
    } else if (isTugas) {
      labelAsal.innerHTML = 'Tujuan / Penerima Surat Tugas';
      inputAsal.placeholder = 'Contoh: Ustadz/Ustadzah yang ditugaskan';
    } else if (isStudent) {
      labelAsal.innerHTML = 'Penerima / Pihak Terkait';
      inputAsal.placeholder = 'Otomatis terisi dari nama siswa/orang tua';
    } else {
      labelAsal.innerHTML = 'Tujuan / Penerima Surat <span class="req">*</span>';
      inputAsal.placeholder = 'Contoh: Orang Tua/Wali Murid Kelas I – VI';
    }

    document.querySelectorAll('.event-only').forEach((el) => {
      el.style.display = isEvent ? (el.classList.contains('form-section-title') ? 'block' : 'flex') : 'none';
    });
    document.querySelectorAll('.pinjam-only').forEach((el) => {
      el.style.display = isPinjam ? 'flex' : 'none';
    });
    document.querySelectorAll('.barang-only').forEach((el) => {
      el.style.display = isPinjamBarang ? 'flex' : 'none';
    });
    document.querySelectorAll('.tugas-only').forEach((el) => {
      el.style.display = isTugas ? 'flex' : 'none';
    });
    document.querySelectorAll('.ptk-only').forEach((el) => {
      el.style.display = isPtk ? (el.classList.contains('form-section-title') ? 'block' : 'flex') : 'none';
    });
    if (isPtk && !$('field-asal-tujuan').value.trim()) {
      $('field-asal-tujuan').value = 'Kepala Dinas Pendidikan dan Kebudayaan Kab. Probolinggo';
    }

    if ($('event-section-heading')) {
      $('event-section-heading').textContent = isPinjamGedung
        ? 'Rincian Peminjaman Gedung / Fasilitas (Tampil di Surat Cetak)'
        : isPinjamBarang
        ? 'Rincian Peminjaman Barang / Alat (Tampil di Tabel Surat Cetak)'
        : 'Rincian Pelaksanaan / Penugasan (Otomatis Tampil di Surat Cetak)';
    }
    if ($('label-acara-hari')) {
      $('label-acara-hari').textContent = isPinjamBarang ? 'Tanggal Peminjaman' : 'Hari, Tanggal Pelaksanaan';
    }
    if ($('label-acara-waktu')) {
      $('label-acara-waktu').textContent = isPinjamBarang ? 'Tanggal Pengembalian' : 'Waktu / Pukul';
      $('field-acara-waktu').placeholder = isPinjamBarang
        ? 'Contoh: Minggu, 15 Juni 2027'
        : 'Contoh: 08.00 WIB s.d. selesai';
    }
    if ($('label-acara-tempat')) {
      $('label-acara-tempat').textContent = isPinjamGedung
        ? 'Gedung / Fasilitas yang Dipinjam'
        : isPinjamBarang
        ? 'Lokasi Penggunaan Barang'
        : 'Tempat Pelaksanaan';
      $('field-acara-tempat').placeholder = isPinjamGedung
        ? 'Contoh: Gedung Islamic Center Kraksaan / Aula Dinas Pendidikan'
        : 'Contoh: Halaman / Aula SD Namira Kraksaan';
    }
    document.querySelectorAll('.student-only').forEach((el) => {
      el.style.display = isStudent ? (el.classList.contains('form-section-title') ? 'block' : 'flex') : 'none';
    });
    document.querySelectorAll('.penerimaan-only').forEach((el) => {
      el.style.display = isPenerimaan ? 'flex' : 'none';
    });
    document.querySelectorAll('.mutasi-only').forEach((el) => {
      el.style.display = isMutasi ? 'flex' : 'none';
    });

    $('label-kelas').textContent = isPenerimaan ? 'Diterima di Kelas' : isMutasi ? 'Kelas Terakhir' : 'Kelas Saat Ini';
    $('label-nis-reg').textContent = isPenerimaan ? 'NIS / No. Pendaftaran' : 'Nomor Induk Siswa (NIS)';

    $('field-siswa-nama').required = isStudent;
    $('field-sekolah-tujuan').required = isMutasi;
  }

  function renderAttachmentPreview() {
    const box = $('attachment-preview-box');
    const list = state.pendingAttachments || [];
    if (list.length === 0) {
      box.innerHTML = '';
      return;
    }

    box.innerHTML = list
      .map((att, idx) => {
        const thumb = att.type.startsWith('image/')
          ? `<img class="upload-thumb" src="${att.dataUrl}" alt="Lampiran" />`
          : `<div class="upload-thumb" style="display:flex;align-items:center;justify-content:center;font-weight:700;background:#fee2e2;color:#991b1b;">PDF</div>`;
        const kb = Math.max(1, Math.round((att.size || att.dataUrl.length * 0.75) / 1024));
        return `
          <div class="upload-preview-item" style="align-items:flex-start;">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
              ${thumb}
              <div style="min-width:0;flex:1;">
                <input
                  type="text"
                  class="form-control att-label-input"
                  data-att-idx="${idx}"
                  list="attachment-label-presets"
                  value="${esc(att.label || '')}"
                  placeholder="Label berkas (mis. Surat Sekolah Baru / Permohonan Ortu)"
                  style="padding:5px 9px;font-size:12px;margin-bottom:4px;"
                />
                <div style="font-size:11.5px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                  ${esc(att.name)} • ${kb} KB
                </div>
              </div>
            </div>
            <button type="button" class="btn btn-ghost btn-sm btn-remove-att" data-att-idx="${idx}" style="color:var(--danger);flex-shrink:0;">Hapus</button>
          </div>
        `;
      })
      .join('');

    box.querySelectorAll('.att-label-input').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const i = Number(e.target.dataset.attIdx);
        if (state.pendingAttachments[i]) {
          state.pendingAttachments[i].label = e.target.value;
        }
      });
    });

    box.querySelectorAll('.btn-remove-att').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const i = Number(e.currentTarget.dataset.attIdx);
        state.pendingAttachments.splice(i, 1);
        renderAttachmentPreview();
      });
    });
  }

  function openLetterModal(existingLetter = null, defaultCategory = 'surat_masuk') {
    const form = $('letter-form');
    form.reset();
    $('field-lampiran').value = '';

    const today = todayISO();
    const year = new Date().getFullYear();

    if (existingLetter) {
      $('modal-form-title').textContent = 'Edit Arsip Surat';
      $('field-id').value = existingLetter.id;
      $('field-jenis-keluar').value = existingLetter.jenisSurat || 'Pemberitahuan / Edaran';
      $('field-jenis-keluar-custom').value = existingLetter.jenisSuratCustom || '';
      setFormCategoryUI(existingLetter.kategori);
      $('field-nomor').value = existingLetter.nomor || '';
      $('field-tanggal').value = existingLetter.tanggal || today;
      $('field-tanggal-terima').value = existingLetter.tanggalTerima || '';
      $('field-sifat').value = existingLetter.sifat || 'Biasa';
      $('field-asal-tujuan').value = existingLetter.asalTujuan || '';
      $('field-status').value = existingLetter.status || 'Selesai';
      $('field-perihal').value = existingLetter.perihal || '';
      $('field-disposisi').value = existingLetter.disposisi || '';
      $('field-isi-ringkas').value = existingLetter.isiRingkas || '';

      const d = existingLetter.detailKeluar || {};
      if ($('field-pinjam-kegiatan')) $('field-pinjam-kegiatan').value = d.pinjamKegiatan || '';
      if ($('field-pinjam-barang')) $('field-pinjam-barang').value = d.pinjamBarang || '';
      $('field-tugas-nama').value = d.tugasNama || '';
      $('field-tugas-jabatan').value = d.tugasJabatan || '';
      $('field-acara-hari').value = d.acaraHari || '';
      $('field-acara-waktu').value = d.acaraWaktu || '';
      $('field-acara-tempat').value = d.acaraTempat || '';

      const ptk = existingLetter.detailPtk || {};
      if ($('field-ptk-nama')) $('field-ptk-nama').value = ptk.nama || '';
      if ($('field-ptk-nik')) $('field-ptk-nik').value = ptk.nik || '';
      if ($('field-ptk-jenis')) $('field-ptk-jenis').value = ptk.jenis || 'Guru Kelas';
      if ($('field-ptk-jk')) $('field-ptk-jk').value = ptk.jk || 'Perempuan';
      if ($('field-ptk-ttl')) $('field-ptk-ttl').value = ptk.ttl || '';
      if ($('field-ptk-pendidikan')) $('field-ptk-pendidikan').value = ptk.pendidikan || '';
      if ($('field-ptk-sk')) $('field-ptk-sk').value = ptk.sk || '';

      const s = existingLetter.siswa || {};
      $('field-jenis-penerimaan').value = s.jenisPenerimaan || 'Siswa Baru (PPDB)';
      $('field-tahun-ajaran').value = s.tahunAjaran || `${year}/${year + 1}`;
      $('field-siswa-nama').value = s.nama || '';
      $('field-siswa-jk').value = s.jk || 'Laki-laki';
      $('field-siswa-nisn').value = s.nisn || '';
      $('field-siswa-nis').value = s.nis || '';
      $('field-siswa-ttl').value = s.ttl || '';
      $('field-siswa-kelas').value = s.kelas || 'I (Satu)';
      $('field-ortu-nama').value = s.ortuNama || '';
      $('field-ortu-alamat').value = s.ortuAlamat || '';
      $('field-asal-sekolah').value = s.asalSekolah || '';
      $('field-sekolah-tujuan').value = s.sekolahTujuan || '';
      $('field-tanggal-pindah').value = s.tanggalPindah || today;
      $('field-alasan-mutasi').value = s.alasanMutasi || '';

      state.pendingAttachments = getLetterAttachments(existingLetter).map((a) => ({ ...a }));
      state.redaksiEditedManually = Boolean(existingLetter.isiRingkas && existingLetter.isiRingkas.trim());
    } else {
      $('modal-form-title').textContent = 'Catat Arsip Surat Baru';
      $('field-id').value = '';
      $('field-jenis-keluar').value = 'Pemberitahuan / Edaran';
      $('field-jenis-keluar-custom').value = '';
      setFormCategoryUI(defaultCategory);
      $('field-tanggal').value = today;
      $('field-tanggal-terima').value = today;
      $('field-tanggal-pindah').value = today;
      $('field-tahun-ajaran').value = `${year}/${year + 1}`;
      $('field-nomor').value = generateAutoLetterNumber(defaultCategory, today, $('field-jenis-keluar').value);
      $('field-status').value = defaultCategory === 'surat_masuk' ? 'Diproses' : 'Selesai';
      state.pendingAttachments = [];
      state.redaksiEditedManually = false;
      refreshAutoRedaksi(true);
    }

    renderAttachmentPreview();
    if ($('ocr-status-bar')) {
      $('ocr-status-bar').style.display = 'none';
      $('ocr-status-bar').textContent = '';
    }
    if ($('field-ocr-upload')) $('field-ocr-upload').value = '';
    openModal('modal-form');
  }

  async function handleOcrScanFile(file) {
    if (!file) return;
    const statusEl = $('ocr-status-bar');
    const setStatus = (msg, isError = false) => {
      if (!statusEl) return;
      statusEl.style.display = 'block';
      statusEl.style.color = isError ? '#b91c1c' : '#1e40af';
      statusEl.style.borderColor = isError ? '#fecaca' : '#bfdbfe';
      statusEl.textContent = msg;
    };

    try {
      setStatus('⏳ Melampirkan file scan & mulai membaca isi surat...');
      // 1. Otomatis lampirkan file scan ke Multi-Lampiran
      const prevLen = state.pendingAttachments.length;
      await handleFilesSelect([file]);
      if (state.pendingAttachments.length > prevLen) {
        state.pendingAttachments[state.pendingAttachments.length - 1].label = 'Scan Surat Asli (Arsip Manual)';
        renderAttachmentPreview();
      }

      // 2. Jalankan OCR / Pembaca PDF dan isi form otomatis
      const parsed = await ArsipOCR.scanFileAndParse(file, (msg) => setStatus(`⏳ ${msg}`));

      if (parsed.kategori) {
        if (parsed.kategori === 'surat_keluar' && parsed.jenisSurat) {
          $('field-jenis-keluar').value = parsed.jenisSurat;
        }
        setFormCategoryUI(parsed.kategori);
      }

      if (parsed.nomor) $('field-nomor').value = parsed.nomor;
      if (parsed.tanggal) {
        $('field-tanggal').value = parsed.tanggal;
        if (parsed.kategori === 'surat_masuk') $('field-tanggal-terima').value = parsed.tanggal;
      }
      if (parsed.sifat) $('field-sifat').value = parsed.sifat;
      if (parsed.asalTujuan) $('field-asal-tujuan').value = parsed.asalTujuan;
      if (parsed.perihal) $('field-perihal').value = parsed.perihal;
      if (parsed.isiRingkas) {
        $('field-isi-ringkas').value = parsed.isiRingkas;
        state.redaksiEditedManually = true;
      }
      $('field-status').value = 'Selesai';

      // Isi data siswa / PTK / acara jika terdeteksi di hasil scan
      if (parsed.siswa) {
        if (parsed.siswa.nama) $('field-siswa-nama').value = parsed.siswa.nama;
        if (parsed.siswa.jk) $('field-siswa-jk').value = parsed.siswa.jk;
        if (parsed.siswa.nisn) $('field-siswa-nisn').value = parsed.siswa.nisn;
        if (parsed.siswa.nis) $('field-siswa-nis').value = parsed.siswa.nis;
        if (parsed.siswa.ttl) $('field-siswa-ttl').value = parsed.siswa.ttl;
        if (parsed.siswa.kelas) $('field-siswa-kelas').value = parsed.siswa.kelas;
        if (parsed.siswa.tahunAjaran) $('field-tahun-ajaran').value = parsed.siswa.tahunAjaran;
        if (parsed.siswa.ortuNama) $('field-ortu-nama').value = parsed.siswa.ortuNama;
        if (parsed.siswa.ortuAlamat) $('field-ortu-alamat').value = parsed.siswa.ortuAlamat;
        if (parsed.siswa.asalSekolah) $('field-asal-sekolah').value = parsed.siswa.asalSekolah;
        if (parsed.siswa.sekolahTujuan) {
          $('field-sekolah-tujuan').value = parsed.siswa.sekolahTujuan;
          if (!$('field-asal-tujuan').value) $('field-asal-tujuan').value = parsed.siswa.sekolahTujuan;
        }
        if (parsed.siswa.tanggalPindah) $('field-tanggal-pindah').value = parsed.siswa.tanggalPindah;
        if (parsed.siswa.alasanMutasi) $('field-alasan-mutasi').value = parsed.siswa.alasanMutasi;
      }
      if (parsed.ptk && parsed.kategori === 'surat_keluar' && parsed.jenisSurat === 'Permohonan Tambah Guru / Tendik') {
        if (parsed.ptk.nama && $('field-ptk-nama')) $('field-ptk-nama').value = parsed.ptk.nama;
        if (parsed.ptk.nik && $('field-ptk-nik')) $('field-ptk-nik').value = parsed.ptk.nik;
        if (parsed.ptk.jk && $('field-ptk-jk')) $('field-ptk-jk').value = parsed.ptk.jk;
        if (parsed.ptk.ttl && $('field-ptk-ttl')) $('field-ptk-ttl').value = parsed.ptk.ttl;
        if (parsed.ptk.pendidikan && $('field-ptk-pendidikan')) $('field-ptk-pendidikan').value = parsed.ptk.pendidikan;
      }
      if (parsed.acara) {
        if (parsed.acara.hari && $('field-acara-hari')) $('field-acara-hari').value = parsed.acara.hari;
        if (parsed.acara.waktu && $('field-acara-waktu')) $('field-acara-waktu').value = parsed.acara.waktu;
        if (parsed.acara.tempat && $('field-acara-tempat')) $('field-acara-tempat').value = parsed.acara.tempat;
      }

      const detectedSummary = [
        ArsipSync.CATEGORY_LABELS[parsed.kategori] || parsed.kategori,
        parsed.nomor ? `No: ${parsed.nomor}` : null,
        parsed.siswa?.nama ? `Siswa: ${parsed.siswa.nama}` : null,
        parsed.tanggal ? `Tgl: ${parsed.tanggal}` : null
      ]
        .filter(Boolean)
        .join(' • ');

      if (statusEl) {
        statusEl.style.display = 'block';
        statusEl.style.color = '#1e40af';
        statusEl.style.borderColor = '#bfdbfe';
        statusEl.innerHTML = `
          <div>✅ Scan selesai dibaca (${esc(detectedSummary)}). Silakan cek kolom di bawah lalu klik <strong>Simpan Arsip</strong>.</div>
          <details style="margin-top:6px;font-weight:400;font-size:11.5px;color:#334155;">
            <summary style="cursor:pointer;font-weight:600;color:#2563eb;">Lihat teks mentah hasil scan</summary>
            <pre style="white-space:pre-wrap;background:#f8fafc;border:1px solid #e2e8f0;padding:8px;border-radius:8px;max-height:140px;overflow:auto;margin:6px 0 0;font-family:inherit;">${esc(parsed.rawText || '(kosong)')}</pre>
          </details>
        `;
      }
      showToast('Isi surat berhasil dibaca & diisikan ke kolom otomatis!', 'success');
    } catch (err) {
      setStatus(`⚠️ File scan sudah terlampir, namun pembacaan teks otomatis gagal: ${err.message}. Silakan isi manual kolom di bawah.`, true);
      showToast('File tetap terlampir; silakan lengkapi data surat secara manual.', 'info');
    } finally {
      if ($('field-ocr-upload')) $('field-ocr-upload').value = '';
    }
  }

  function defaultAttachmentLabel(cat, count) {
    if (cat === 'mutasi_keluar') {
      const presets = [
        'Surat Kesediaan Menerima (Sekolah Baru)',
        'Surat Permohonan Orang Tua',
        'Scan Surat Mutasi SD Namira (Berstempel)'
      ];
      return presets[count] || `Lampiran Mutasi #${count + 1}`;
    }
    if (cat === 'penerimaan_siswa') {
      const presets = [
        'Surat Pindah / Mutasi (Sekolah Lama)',
        'Scan Surat Penerimaan SD Namira (Berstempel)',
        'Berkas Pendukung PPDB'
      ];
      return presets[count] || `Lampiran Penerimaan #${count + 1}`;
    }
    return `Scan Lampiran #${count + 1}`;
  }

  async function handleFilesSelect(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const maxFiles = 6;
    const maxPdfBytes = 4.5 * 1024 * 1024;
    const cat = $('field-kategori').value;
    let addedCount = 0;

    for (const file of files) {
      if (state.pendingAttachments.length >= maxFiles) {
        showToast(`Maksimal ${maxFiles} lampiran per surat.`, 'error');
        break;
      }

      if (file.size > maxPdfBytes && !file.type.startsWith('image/')) {
        showToast(`"${file.name}" dilewati (ukuran PDF maks. 4.5 MB).`, 'error');
        continue;
      }

      const suggestedLabel = defaultAttachmentLabel(cat, state.pendingAttachments.length);

      if (file.type.startsWith('image/')) {
        try {
          const compressedDataUrl = await compressImage(file, 1280, 0.74);
          state.pendingAttachments.push({
            id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            label: suggestedLabel,
            name: file.name,
            type: 'image/jpeg',
            size: Math.round(compressedDataUrl.length * 0.75),
            dataUrl: compressedDataUrl
          });
          addedCount++;
        } catch (err) {
          showToast(`Gagal memproses "${file.name}": ${err.message}`, 'error');
        }
      } else {
        try {
          const dataUrl = await readAsDataURL(file);
          state.pendingAttachments.push({
            id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            label: suggestedLabel,
            name: file.name,
            type: file.type || 'application/pdf',
            size: file.size,
            dataUrl
          });
          addedCount++;
        } catch (err) {
          showToast(`Gagal membaca "${file.name}".`, 'error');
        }
      }
    }

    $('field-lampiran').value = '';
    renderAttachmentPreview();
    if (addedCount > 0) {
      showToast(`${addedCount} file lampiran ditambahkan (total ${state.pendingAttachments.length} berkas).`, 'info');
    }
  }

  function compressImage(file, maxDim = 1400, quality = 0.78) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = () => reject(new Error('Gambar tidak terbaca'));
        img.src = e.target.result;
      };
      reader.onerror = () => reject(new Error('Gagal membaca file'));
      reader.readAsDataURL(file);
    });
  }

  async function handleSaveLetter(e) {
    e.preventDefault();
    const kategori = $('field-kategori').value;
    const jenisSurat = kategori === 'surat_keluar' ? $('field-jenis-keluar').value : '';
    const jenisSuratCustom =
      kategori === 'surat_keluar' && jenisSurat === 'Lainnya'
        ? $('field-jenis-keluar-custom').value.trim()
        : '';
    const isStudent = isStudentRequiredForForm(kategori, jenisSurat);
    const hasEventDetails =
      kategori === 'surat_keluar' &&
      ['Undangan', 'Panggilan Orang Tua', 'Surat Tugas', 'Peminjaman Gedung / Fasilitas', 'Peminjaman Barang / Alat'].includes(jenisSurat);

    const detailKeluar = hasEventDetails
      ? {
          pinjamKegiatan: $('field-pinjam-kegiatan') ? $('field-pinjam-kegiatan').value.trim() : '',
          pinjamBarang: $('field-pinjam-barang') ? $('field-pinjam-barang').value.trim() : '',
          tugasNama: $('field-tugas-nama').value.trim(),
          tugasJabatan: $('field-tugas-jabatan').value.trim(),
          acaraHari: $('field-acara-hari').value.trim(),
          acaraWaktu: $('field-acara-waktu').value.trim(),
          acaraTempat: $('field-acara-tempat').value.trim()
        }
      : null;

    const isPtk = kategori === 'surat_keluar' && jenisSurat === 'Permohonan Tambah Guru / Tendik';
    const detailPtk = isPtk
      ? {
          nama: $('field-ptk-nama') ? $('field-ptk-nama').value.trim() : '',
          nik: $('field-ptk-nik') ? $('field-ptk-nik').value.trim() : '',
          jenis: $('field-ptk-jenis') ? $('field-ptk-jenis').value : 'Guru Kelas',
          jk: $('field-ptk-jk') ? $('field-ptk-jk').value : 'Perempuan',
          ttl: $('field-ptk-ttl') ? $('field-ptk-ttl').value.trim() : '',
          pendidikan: $('field-ptk-pendidikan') ? $('field-ptk-pendidikan').value.trim() : '',
          sk: $('field-ptk-sk') ? $('field-ptk-sk').value.trim() : ''
        }
      : null;

    const siswa = isStudent
      ? {
          jenisPenerimaan: $('field-jenis-penerimaan').value,
          tahunAjaran: $('field-tahun-ajaran').value.trim(),
          nama: $('field-siswa-nama').value.trim(),
          jk: $('field-siswa-jk').value,
          nisn: $('field-siswa-nisn').value.trim(),
          nis: $('field-siswa-nis').value.trim(),
          ttl: $('field-siswa-ttl').value.trim(),
          kelas: $('field-siswa-kelas').value,
          ortuNama: $('field-ortu-nama').value.trim(),
          ortuAlamat: $('field-ortu-alamat').value.trim(),
          asalSekolah: $('field-asal-sekolah').value.trim(),
          sekolahTujuan: $('field-sekolah-tujuan').value.trim(),
          tanggalPindah: $('field-tanggal-pindah').value,
          alasanMutasi: $('field-alasan-mutasi').value.trim()
        }
      : null;

    let asalTujuan = $('field-asal-tujuan').value.trim();
    if (!asalTujuan && kategori === 'penerimaan_siswa' && siswa?.nama) {
      asalTujuan = `Orang Tua/Wali a.n. ${siswa.nama}`;
    } else if (!asalTujuan && kategori === 'mutasi_keluar' && siswa?.sekolahTujuan) {
      asalTujuan = siswa.sekolahTujuan;
    } else if (!asalTujuan && kategori === 'surat_keluar' && jenisSurat === 'Surat Tugas' && detailKeluar?.tugasNama) {
      asalTujuan = detailKeluar.tugasNama;
    } else if (!asalTujuan && kategori === 'surat_keluar' && siswa?.nama) {
      asalTujuan = `Orang Tua/Wali a.n. ${siswa.nama}`;
    }

    let perihal = $('field-perihal').value.trim();
    if (!perihal && kategori === 'penerimaan_siswa' && siswa?.nama) {
      perihal = `Surat Keterangan Penerimaan Siswa a.n. ${siswa.nama}`;
    } else if (!perihal && kategori === 'mutasi_keluar' && siswa?.nama) {
      perihal = `Surat Keterangan Mutasi Keluar a.n. ${siswa.nama}`;
    } else if (!perihal && kategori === 'surat_keluar' && siswa?.nama) {
      perihal = `Surat ${jenisSurat} a.n. ${siswa.nama}`;
    }

    const existingId = $('field-id').value;
    const existing = existingId ? state.letters.find((l) => l.id === existingId) : null;

    const payload = {
      id: existingId || undefined,
      createdAt: existing?.createdAt,
      kategori,
      jenisSurat,
      jenisSuratCustom,
      detailKeluar,
      detailPtk,
      nomor: $('field-nomor').value.trim(),
      tanggal: $('field-tanggal').value,
      tanggalTerima: kategori === 'surat_masuk' ? $('field-tanggal-terima').value : '',
      sifat: $('field-sifat').value,
      asalTujuan,
      perihal,
      status: $('field-status').value,
      disposisi: $('field-disposisi').value.trim(),
      isiRingkas: $('field-isi-ringkas').value.trim(),
      siswa,
      attachment: null,
      attachments: state.pendingAttachments.map((a) => ({
        ...a,
        label: (a.label || '').trim() || a.name
      }))
    };

    const saved = await ArsipDB.saveLetter(payload);
    closeModal('modal-form');
    await reloadState();
    showToast(existingId ? 'Arsip surat berhasil diperbarui.' : 'Arsip surat berhasil disimpan.');
    silentCloudSync();

    // Auto-offer print preview for student letters if newly created
    if (!existingId && (kategori === 'penerimaan_siswa' || kategori === 'mutasi_keluar')) {
      openPrintPreview(saved);
    }
  }

  /* ======================== PRINT & ATTACHMENT VIEWERS ======================== */
  function applyPaperSizeUI(size) {
    const chosen = size === 'F4' ? 'F4' : 'A4';
    state.paperSize = chosen;
    localStorage.setItem('sd_namira_paper_size', chosen);

    document.querySelectorAll('#paper-size-selector .paper-size-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.paper === chosen);
    });
    if ($('print-btn-paper-label')) {
      $('print-btn-paper-label').textContent = chosen;
    }

    const previewPaper = document.querySelector('#preview-paper-container .official-paper');
    if (previewPaper) {
      previewPaper.classList.toggle('paper-f4', chosen === 'F4');
    }

    // Update dynamic @page size rule for browser print dialog
    let styleEl = document.getElementById('dynamic-page-size');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'dynamic-page-size';
      document.head.appendChild(styleEl);
    }
    const pageDim = chosen === 'F4' ? '215mm 330mm' : '210mm 297mm';
    styleEl.textContent = `@media print { @page { size: ${pageDim}; margin: 0; } }`;
  }

  function openPrintPreview(letter) {
    const html = ArsipTemplates.buildOfficialLetterHTML(letter, state.settings);
    state.currentPrintHtml = html;
    $('modal-preview-title').textContent = `Pratinjau Cetak — ${letter.nomor}`;
    $('preview-paper-container').innerHTML = html;
    applyPaperSizeUI(state.paperSize);
    openModal('modal-preview');
  }

  function openAgendaPrintPreview(letters, titleLabel) {
    const html = ArsipTemplates.buildAgendaReportHTML(letters, state.settings, titleLabel);
    state.currentPrintHtml = html;
    $('modal-preview-title').textContent = titleLabel;
    $('preview-paper-container').innerHTML = html;
    applyPaperSizeUI(state.paperSize);
    openModal('modal-preview');
  }

  function executePrint() {
    applyPaperSizeUI(state.paperSize);
    $('print-area').innerHTML = state.currentPrintHtml;
    const printPaper = document.querySelector('#print-area .official-paper');
    if (printPaper) {
      printPaper.classList.toggle('paper-f4', state.paperSize === 'F4');
    }
    // Support Android WebView native PrintManager bridge with paper size
    if (window.AndroidBridge && typeof window.AndroidBridge.printDocumentWithSize === 'function') {
      try {
        window.AndroidBridge.printDocumentWithSize(
          $('modal-preview-title').textContent || 'Arsip SD Namira',
          state.paperSize
        );
        return;
      } catch (err) {
        console.warn('AndroidBridge printWithSize fallback:', err);
      }
    } else if (window.AndroidBridge && typeof window.AndroidBridge.printDocument === 'function') {
      try {
        window.AndroidBridge.printDocument($('modal-preview-title').textContent || 'Arsip SD Namira');
        return;
      } catch (err) {
        console.warn('AndroidBridge print fallback:', err);
      }
    }
    window.print();
  }

  function openAttachmentViewer(letter) {
    const atts = getLetterAttachments(letter);
    if (atts.length === 0) return;

    const tabsEl = $('attachment-tabs');
    const body = $('attachment-viewer-body');
    const dl = $('btn-download-attachment');

    function showAttachmentAt(index) {
      const att = atts[index];
      if (!att) return;
      const labelTitle = att.label || att.name || `Lampiran ${index + 1}`;
      $('modal-attachment-title').textContent = `Lampiran (${index + 1}/${atts.length}) — ${labelTitle}`;

      dl.href = att.dataUrl;
      dl.download = att.name || `lampiran-${index + 1}`;
      dl.onclick = (e) => {
        if (window.AndroidBridge && typeof window.AndroidBridge.saveBase64File === 'function') {
          e.preventDefault();
          window.AndroidBridge.saveBase64File(att.name || `lampiran-${index + 1}`, att.dataUrl);
        }
      };

      if (att.type.startsWith('image/')) {
        body.innerHTML = `<img src="${att.dataUrl}" alt="${esc(labelTitle)}" style="max-width:100%;max-height:64vh;border-radius:12px;border:1px solid var(--border);" />`;
      } else {
        body.innerHTML = `
          <iframe src="${att.dataUrl}" style="width:100%;height:64vh;border:1px solid var(--border);border-radius:12px;" title="Pratinjau PDF"></iframe>
          <p style="font-size:12px;color:var(--text-muted);margin-top:8px;">Jika PDF tidak tampil langsung di layar HP, klik tombol <strong>Unduh File Ini</strong> di bawah.</p>
        `;
      }

      tabsEl.querySelectorAll('button').forEach((btn, i) => {
        btn.className = i === index ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm';
      });
    }

    if (atts.length > 1) {
      tabsEl.style.display = 'flex';
      tabsEl.innerHTML = atts
        .map(
          (att, i) =>
            `<button type="button" class="${i === 0 ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}" data-tab-idx="${i}">${i + 1}. ${esc(att.label || att.name)}</button>`
        )
        .join('');
      tabsEl.querySelectorAll('button').forEach((btn) => {
        btn.addEventListener('click', () => showAttachmentAt(Number(btn.dataset.tabIdx)));
      });
    } else {
      tabsEl.style.display = 'none';
      tabsEl.innerHTML = '';
    }

    showAttachmentAt(0);
    openModal('modal-attachment');
  }

  /* ======================== SETTINGS & SYNC ======================== */
  function fillSettingsForms() {
    const s = state.settings || ArsipDB.DEFAULT_SETTINGS;
    $('set-yayasan').value = s.yayasan || '';
    $('set-school-name').value = s.schoolName || '';
    if ($('set-akreditasi')) $('set-akreditasi').value = s.akreditasi || 'AKREDITASI A';
    if ($('set-nss')) $('set-nss').value = s.nss || '102052915046';
    $('set-npsn').value = s.npsn || '';
    $('set-kode-surat').value = s.kodeSurat || 'SD-NAMIRA';
    $('set-address').value = s.address || '';
    $('set-city').value = s.city || 'Kraksaan';
    $('set-phone').value = s.phone || '';
    $('set-email').value = s.email || '';
    $('set-website').value = s.website || '';
    $('set-principal').value = s.principalName || '';
    $('set-principal-nip').value = s.principalNip || '';
    $('set-api-url').value = s.apiUrl || '';
    $('set-api-token').value = s.apiToken || '';
  }

  async function handleSaveSchoolSettings(e) {
    e.preventDefault();
    const updates = {
      yayasan: $('set-yayasan').value.trim(),
      schoolName: $('set-school-name').value.trim() || 'SD NAMIRA KRAKSAAN',
      akreditasi: $('set-akreditasi') ? $('set-akreditasi').value.trim() : 'AKREDITASI A',
      nss: $('set-nss') ? $('set-nss').value.trim() : '102052915046',
      npsn: $('set-npsn').value.trim(),
      kodeSurat: $('set-kode-surat').value.trim() || 'SD-NAMIRA',
      address: $('set-address').value.trim(),
      city: $('set-city').value.trim() || 'Kraksaan',
      phone: $('set-phone').value.trim(),
      email: $('set-email').value.trim(),
      website: $('set-website').value.trim(),
      principalName: $('set-principal').value.trim(),
      principalNip: $('set-principal-nip').value.trim()
    };

    const logoFile = $('set-logo-file').files[0];
    if (logoFile) {
      updates.logoDataUrl = await readAsDataURL(logoFile);
    }
    const ttdFile = $('set-ttd-file').files[0];
    if (ttdFile) {
      updates.ttdDataUrl = await readAsDataURL(ttdFile);
    }
    const kopFile = $('set-kop-file') && $('set-kop-file').files[0];
    if (kopFile) {
      updates.kopImageDataUrl = await compressImage(kopFile, 1600, 0.92);
    }

    await ArsipDB.saveSettings(updates);
    $('set-logo-file').value = '';
    $('set-ttd-file').value = '';
    if ($('set-kop-file')) $('set-kop-file').value = '';
    await reloadState();
    showToast('Pengaturan identitas & Kop Surat berhasil disimpan.');
  }

  function readAsDataURL(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      r.readAsDataURL(file);
    });
  }

  async function handleRunSync() {
    try {
      showToast('Menghubungi server sinkronisasi...', 'info');
      const res = await ArsipSync.syncWithServer();
      if (res.offline) {
        showToast(res.message, 'info');
        return;
      }
      await reloadState();
      showToast(`Sinkronisasi sukses! (${res.added} baru, ${res.updated} diperbarui)`);
    } catch (err) {
      $('sync-dot').className = 'sync-dot error';
      showToast(err.message || 'Gagal sinkronisasi dengan server.', 'error');
    }
  }

  /* ======================== MODALS HELPER ======================== */
  function openModal(id) {
    $(id).classList.add('open');
  }

  function closeModal(id) {
    $(id).classList.remove('open');
  }

  /* ======================== EVENT BINDINGS ======================== */
  function bindEvents() {
    // Sidebar & bottom nav
    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => navigate(btn.dataset.nav));
    });

    // Dashboard jumps & quick add
    document.querySelectorAll('[data-jump]').forEach((el) => {
      el.addEventListener('click', () => navigate(el.dataset.jump));
    });
    document.querySelectorAll('[data-quick-add]').forEach((btn) => {
      btn.addEventListener('click', () => openLetterModal(null, btn.dataset.quickAdd));
    });

    // Topbar & FAB add
    const openAdd = () => {
      const cat =
        ['surat_masuk', 'surat_keluar', 'penerimaan_siswa', 'mutasi_keluar'].includes(state.currentNav)
          ? state.currentNav
          : 'surat_masuk';
      openLetterModal(null, cat);
    };
    $('btn-add-letter').addEventListener('click', openAdd);
    $('fab-add-letter').addEventListener('click', openAdd);
    if ($('btn-hero-cta')) $('btn-hero-cta').addEventListener('click', openAdd);

    if ($('btn-hero-sync-toggle')) {
      $('btn-hero-sync-toggle').addEventListener('click', async () => {
        const currentlyOff = localStorage.getItem('sd_namira_auto_sync') === 'off';
        localStorage.setItem('sd_namira_auto_sync', currentlyOff ? 'on' : 'off');
        applyBranding();
        if (currentlyOff) {
          showToast('Sinkronisasi Cloud otomatis: AKTIF', 'info');
          await handleRunSync();
        } else {
          showToast('Sinkronisasi Cloud otomatis: NONAKTIF (Mode Offline)', 'info');
        }
      });
    }

    if ($('btn-hero-notif')) {
      $('btn-hero-notif').addEventListener('click', () => {
        navigate('semua');
        const pending = state.letters.some((l) => l.status === 'Belum Diproses');
        $('filter-status').value = pending ? 'Belum Diproses' : 'Diproses';
        renderArchiveList();
        showToast('Menampilkan surat yang perlu ditindaklanjuti.', 'info');
      });
    }

    if ($('tile-print-agenda')) {
      $('tile-print-agenda').addEventListener('click', () => {
        openAgendaPrintPreview(state.letters, 'BUKU AGENDA ARSIP SURAT — SD NAMIRA KRAKSAAN');
      });
    }

    if ($('tile-export-excel')) {
      $('tile-export-excel').addEventListener('click', () => {
        ArsipSync.exportToCSV(state.letters);
        showToast('File Rekapan Excel (CSV) berhasil diunduh.');
      });
    }

    // Category choice inside form
    document.querySelectorAll('#category-selector .cat-choice').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = btn.dataset.cat;
        setFormCategoryUI(cat);
        if (!$('field-id').value) {
          $('field-nomor').value = generateAutoLetterNumber(cat, $('field-tanggal').value, $('field-jenis-keluar').value);
          $('field-status').value = cat === 'surat_masuk' ? 'Diproses' : 'Selesai';
          refreshAutoRedaksi(false);
        }
      });
    });

    $('field-jenis-keluar').addEventListener('change', () => {
      const cat = $('field-kategori').value;
      setFormCategoryUI(cat);
      if (!$('field-id').value && cat === 'surat_keluar') {
        $('field-nomor').value = generateAutoLetterNumber(cat, $('field-tanggal').value, $('field-jenis-keluar').value);
        refreshAutoRedaksi(false);
      }
    });

    // Tandai jika pengguna mengedit redaksi secara manual agar tidak tertimpa otomatis
    $('field-isi-ringkas').addEventListener('input', () => {
      state.redaksiEditedManually = true;
    });

    if ($('btn-gen-redaksi')) {
      $('btn-gen-redaksi').addEventListener('click', () => {
        state.redaksiEditedManually = false;
        refreshAutoRedaksi(true);
        showToast('Redaksi surat dibuat ulang sesuai jenis & data surat.', 'info');
      });
    }

    // Perbarui redaksi otomatis saat kolom kunci berubah (selama belum diedit manual)
    [
      'field-perihal',
      'field-asal-tujuan',
      'field-siswa-nama',
      'field-siswa-kelas',
      'field-tahun-ajaran',
      'field-sekolah-tujuan',
      'field-pinjam-kegiatan',
      'field-ptk-nama',
      'field-ptk-jenis'
    ].forEach((id) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener('input', () => {
        if (!$('field-id').value) refreshAutoRedaksi(false);
      });
      el.addEventListener('change', () => {
        if (!$('field-id').value) refreshAutoRedaksi(false);
      });
    });

    $('field-tanggal').addEventListener('change', () => {
      if (!$('field-id').value) {
        $('field-nomor').value = generateAutoLetterNumber(
          $('field-kategori').value,
          $('field-tanggal').value,
          $('field-jenis-keluar').value
        );
      }
    });

    $('btn-gen-number').addEventListener('click', () => {
      $('field-nomor').value = generateAutoLetterNumber(
        $('field-kategori').value,
        $('field-tanggal').value,
        $('field-jenis-keluar').value
      );
    });

    // Auto-fill Perihal when typing student name for convenience
    $('field-siswa-nama').addEventListener('blur', () => {
      const nama = $('field-siswa-nama').value.trim();
      const cat = $('field-kategori').value;
      if (!nama || $('field-perihal').value.trim()) return;
      if (cat === 'penerimaan_siswa') {
        $('field-perihal').value = `Surat Keterangan Penerimaan Siswa a.n. ${nama}`;
      } else if (cat === 'mutasi_keluar') {
        $('field-perihal').value = `Surat Keterangan Pindah / Mutasi Keluar a.n. ${nama}`;
      } else if (cat === 'surat_keluar') {
        $('field-perihal').value = `Surat ${$('field-jenis-keluar').value} a.n. ${nama}`;
      }
    });

    if ($('btn-dash-scan-manual')) {
      $('btn-dash-scan-manual').addEventListener('click', () => {
        openLetterModal(null, 'surat_masuk');
        setTimeout(() => {
          if ($('field-ocr-upload')) $('field-ocr-upload').click();
        }, 120);
      });
    }

    if ($('field-ocr-upload')) {
      $('field-ocr-upload').addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
          handleOcrScanFile(e.target.files[0]);
        }
      });
    }

    $('field-lampiran').addEventListener('change', (e) => handleFilesSelect(e.target.files));
    $('letter-form').addEventListener('submit', handleSaveLetter);

    // Filters
    ['filter-search', 'filter-category', 'filter-jenis-keluar', 'filter-year', 'filter-status'].forEach((id) => {
      $(id).addEventListener('input', renderArchiveList);
      $(id).addEventListener('change', renderArchiveList);
    });

    // Row / Card / Recent actions via event delegation
    document.body.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const id = btn.dataset.id;
      const action = btn.dataset.action;
      const letter = state.letters.find((l) => l.id === id);
      if (!letter) return;

      if (action === 'edit') {
        openLetterModal(letter);
      } else if (action === 'print') {
        openPrintPreview(letter);
      } else if (action === 'attachment') {
        openAttachmentViewer(letter);
      } else if (action === 'delete') {
        if (confirm(`Hapus arsip surat "${letter.nomor}" — ${letter.perihal}?`)) {
          await ArsipDB.deleteLetter(id);
          await reloadState();
          showToast('Arsip surat telah dihapus.', 'info');
          silentCloudSync();
        }
      }
    });

    // Close modals
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-backdrop').forEach((bg) => {
      bg.addEventListener('click', (e) => {
        if (e.target === bg) bg.classList.remove('open');
      });
    });

    // Print & Export buttons
    document.querySelectorAll('#paper-size-selector .paper-size-btn').forEach((btn) => {
      btn.addEventListener('click', () => applyPaperSizeUI(btn.dataset.paper));
    });
    $('btn-do-print').addEventListener('click', executePrint);
    $('btn-print-agenda').addEventListener('click', () => {
      openAgendaPrintPreview(state.letters, 'BUKU AGENDA ARSIP SURAT — SD NAMIRA KRAKSAAN');
    });
    $('btn-print-filtered').addEventListener('click', () => {
      const list = getFilteredLetters();
      const catVal = $('filter-category').value;
      const catTitle = catVal === 'semua' ? 'BUKU AGENDA ARSIP SURAT' : `REKAP ARSIP ${(ArsipSync.CATEGORY_LABELS[catVal] || '').toUpperCase()}`;
      openAgendaPrintPreview(list, catTitle);
    });
    $('btn-export-csv').addEventListener('click', () => {
      ArsipSync.exportToCSV(getFilteredLetters());
      showToast('File Excel (CSV) berhasil diunduh.');
    });

    // Settings & Sync
    $('form-school-settings').addEventListener('submit', handleSaveSchoolSettings);
    $('btn-reset-branding').addEventListener('click', async () => {
      await ArsipDB.saveSettings({ logoDataUrl: '', ttdDataUrl: '', kopImageDataUrl: '' });
      await reloadState();
      showToast('Logo, Kop Surat & tanda tangan dikembalikan ke default resmi SD Namira.', 'info');
    });

    $('form-sync-settings').addEventListener('submit', async (e) => {
      e.preventDefault();
      await ArsipDB.saveSettings({
        apiUrl: $('set-api-url').value.trim(),
        apiToken: $('set-api-token').value.trim()
      });
      await reloadState();
      showToast('Konfigurasi Cloud Sync disimpan.');
    });
    $('btn-test-sync').addEventListener('click', handleRunSync);
    $('btn-sync-now').addEventListener('click', handleRunSync);

    $('btn-backup-json').addEventListener('click', async () => {
      await ArsipSync.exportBackupJSON();
      showToast('File Backup JSON berhasil dibuat.');
    });

    $('input-restore-json').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const res = await ArsipSync.importBackupJSON(file);
        await reloadState();
        showToast(`Restore sukses! ${res.added} surat ditambahkan, ${res.updated} diperbarui.`);
      } catch (err) {
        showToast('Gagal restore backup: ' + err.message, 'error');
      } finally {
        e.target.value = '';
      }
    });

    $('btn-load-demo').addEventListener('click', async () => {
      await ArsipDB.loadSampleData();
      await reloadState();
      showToast('Data contoh SD Namira Kraksaan berhasil dimuat.');
    });

    $('btn-clear-all').addEventListener('click', async () => {
      if (confirm('PERINGATAN: Hapus SEMUA data arsip lokal di perangkat ini? Pastikan Anda sudah melakukan Backup JSON terlebih dahulu.')) {
        await ArsipDB.clearAllLetters();
        localStorage.setItem('sd_namira_seeded', '1');
        await reloadState();
        showToast('Seluruh arsip lokal telah dikosongkan.', 'info');
      }
    });
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
