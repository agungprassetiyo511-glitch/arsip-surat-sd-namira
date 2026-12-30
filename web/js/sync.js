/**
 * sync.js — Ekspor Excel (CSV), Backup/Restore JSON, dan Cloud Sync API
 */
(function (global) {
  const CATEGORY_LABELS = {
    surat_masuk: 'Surat Masuk',
    surat_keluar: 'Surat Keluar',
    penerimaan_siswa: 'Penerimaan Siswa',
    mutasi_keluar: 'Mutasi Keluar Siswa'
  };

  function csvEscape(val) {
    const str = String(val ?? '').replace(/\r?\n/g, ' ');
    if (/[",;]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function triggerDownload(filename, content, mimeType) {
    // Support Android WebView native bridge if available
    if (global.AndroidBridge && typeof global.AndroidBridge.saveFile === 'function') {
      try {
        global.AndroidBridge.saveFile(filename, content, mimeType);
        return true;
      } catch (err) {
        console.warn('AndroidBridge.saveFile fallback:', err);
      }
    }

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 300);
    return true;
  }

  function exportToCSV(letters, filenamePrefix = 'rekap-arsip-sd-namira') {
    const headers = [
      'No',
      'Kategori',
      'Jenis Surat Keluar',
      'Nomor Surat',
      'Tanggal Surat',
      'Tanggal Diterima',
      'Sifat',
      'Asal / Tujuan',
      'Perihal',
      'Status',
      'Nama Siswa',
      'NISN',
      'Kelas',
      'Tahun Pelajaran',
      'Sekolah Asal / Tujuan Mutasi',
      'Alasan Mutasi / Disposisi'
    ];

    const rows = letters.map((item, idx) => {
      const s = item.siswa || {};
      const sekolahTerkait =
        item.kategori === 'mutasi_keluar'
          ? s.sekolahTujuan || ''
          : item.kategori === 'penerimaan_siswa'
          ? s.asalSekolah || ''
          : '';
      const keterangan =
        item.kategori === 'mutasi_keluar'
          ? s.alasanMutasi || ''
          : item.disposisi || item.isiRingkas || '';
      const jenisKeluar =
        item.kategori === 'surat_keluar' ? item.jenisSuratCustom || item.jenisSurat || '' : '';

      return [
        idx + 1,
        CATEGORY_LABELS[item.kategori] || item.kategori,
        jenisKeluar,
        item.nomor,
        item.tanggal,
        item.tanggalTerima || '',
        item.sifat || 'Biasa',
        item.asalTujuan || '',
        item.perihal || '',
        item.status || '',
        s.nama || '',
        s.nisn || '',
        s.kelas || '',
        s.tahunAjaran || '',
        sekolahTerkait,
        keterangan
      ].map(csvEscape);
    });

    // UTF-8 BOM so Microsoft Excel parses Indonesian characters cleanly
    const csvContent = '\uFEFF' + [headers.map(csvEscape).join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const today = new Date().toISOString().slice(0, 10);
    triggerDownload(`${filenamePrefix}-${today}.csv`, csvContent, 'text/csv;charset=utf-8;');
  }

  async function exportBackupJSON() {
    const [letters, settings] = await Promise.all([
      global.ArsipDB.getRawAllLetters(),
      global.ArsipDB.getSettings()
    ]);

    const payload = {
      app: 'Arsip Surat SD Namira Kraksaan',
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      settings,
      letters
    };

    const today = new Date().toISOString().slice(0, 10);
    triggerDownload(
      `backup-arsip-sd-namira-${today}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8;'
    );
  }

  async function importBackupJSON(file) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!parsed || !Array.isArray(parsed.letters)) {
      throw new Error('Format file backup tidak valid.');
    }
    const result = await global.ArsipDB.mergeLetters(parsed.letters);
    if (parsed.settings && typeof parsed.settings === 'object') {
      await global.ArsipDB.saveSettings(parsed.settings);
    }
    return result;
  }

  async function syncWithServer() {
    const settings = await global.ArsipDB.getSettings();
    const apiUrl = (settings.apiUrl || '').trim().replace(/\/+$/, '');
    if (!apiUrl) {
      return { ok: false, offline: true, message: 'URL API belum diatur (Mode Offline).' };
    }

    const headers = {
      'Content-Type': 'application/json'
    };
    if (settings.apiToken) {
      headers['Authorization'] = `Bearer ${settings.apiToken.trim()}`;
    }

    const localLetters = await global.ArsipDB.getRawAllLetters();
    const response = await fetch(`${apiUrl}/api/sync`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        letters: localLetters,
        settings: {
          yayasan: settings.yayasan,
          schoolName: settings.schoolName,
          akreditasi: settings.akreditasi,
          nss: settings.nss,
          npsn: settings.npsn,
          kodeSurat: settings.kodeSurat,
          address: settings.address,
          city: settings.city,
          phone: settings.phone,
          email: settings.email,
          website: settings.website,
          principalName: settings.principalName,
          principalNip: settings.principalNip
        }
      })
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => response.statusText);
      throw new Error(`Server menolak sinkronisasi (${response.status}): ${errText}`);
    }

    const data = await response.json();
    const merged = await global.ArsipDB.mergeLetters(data.letters || []);
    return {
      ok: true,
      added: merged.added,
      updated: merged.updated,
      totalRemote: (data.letters || []).length
    };
  }

  global.ArsipSync = {
    CATEGORY_LABELS,
    exportToCSV,
    exportBackupJSON,
    importBackupJSON,
    syncWithServer
  };
})(window);
