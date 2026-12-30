/**
 * db.js — IndexedDB Offline-First Database untuk Arsip Surat SD Namira Kraksaan
 */
(function (global) {
  const DB_NAME = 'ArsipSuratSDNamiraDB';
  const DB_VERSION = 1;
  const STORE_LETTERS = 'letters';
  const STORE_SETTINGS = 'settings';

  function resolveDefaultApiUrl() {
    if (
      typeof location !== 'undefined' &&
      location.protocol === 'https:' &&
      location.hostname &&
      location.hostname !== 'appassets.androidplatform.net'
    ) {
      return location.origin;
    }
    return (typeof global.ARSIP_DEFAULT_CLOUD_URL === 'string' && global.ARSIP_DEFAULT_CLOUD_URL) || '';
  }

  const DEFAULT_SETTINGS = {
    key: 'school_profile',
    yayasan: '',
    schoolName: 'SD NAMIRA KRAKSAAN',
    akreditasi: 'AKREDITASI A',
    nss: '102052915046',
    npsn: '69943849',
    kodeSurat: 'SD-NAMIRA',
    address: 'Jl. Raya Panglima Sudirman No. 170 Kraksaan - Kab. Probolinggo 67282, Jawa Timur, Indonesia',
    city: 'Kraksaan',
    phone: '(0335) 840 1731/ 0822-2881-2015',
    email: 'sekolahdasarnamira@gmail.com',
    website: '',
    principalName: 'ASTUTIK, S.Pd.I',
    principalNip: '3180201380',
    logoDataUrl: '',
    ttdDataUrl: '',
    kopImageDataUrl: '',
    apiUrl: resolveDefaultApiUrl(),
    apiToken: ''
  };

  function getSampleLetters() {
    const now = new Date();
    const year = now.getFullYear();
    const iso = (mOffset, day) => {
      const d = new Date(year, Math.max(0, now.getMonth() - mOffset), day);
      return d.toISOString().slice(0, 10);
    };

    return [
      {
        id: 'sample-masuk-001',
        kategori: 'surat_masuk',
        nomor: `420/118/426.101/${year}`,
        tanggal: iso(0, 10),
        tanggalTerima: iso(0, 11),
        sifat: 'Penting',
        asalTujuan: 'Dinas Pendidikan dan Kebudayaan Kab. Probolinggo',
        perihal: 'Undangan Rapat Koordinasi Pelaksanaan Asesmen Sumatif & Dapodik Semester Genap',
        status: 'Diproses',
        disposisi: 'Mohon Operator Dapodik & Waka Kurikulum hadir tepat waktu membawa rekap data siswa terbaru.',
        isiRingkas: 'Rapat koordinasi dilaksanakan di Aula Disdikdaya Kab. Probolinggo pukul 08.30 WIB.',
        siswa: null,
        attachment: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      {
        id: 'sample-keluar-001',
        kategori: 'surat_keluar',
        jenisSurat: 'Pemberitahuan / Edaran',
        jenisSuratCustom: '',
        nomor: `421.2/001/SD-NAMIRA/XII/${year}`,
        tanggal: iso(0, 14),
        tanggalTerima: '',
        sifat: 'Biasa',
        asalTujuan: 'Orang Tua / Wali Murid Kelas I – VI SD Namira Kraksaan',
        perihal: 'Pemberitahuan Pembagian Rapor dan Libur Akhir Semester',
        status: 'Selesai',
        disposisi: '',
        isiRingkas: 'Dengan hormat, kami beritahukan kepada Bapak/Ibu Orang Tua/Wali Murid SD Namira Kraksaan bahwa kegiatan pembagian rapor semester akan dilaksanakan pada hari Sabtu pukul 08.00 WIB di ruang kelas masing-masing.',
        detailKeluar: null,
        siswa: null,
        attachment: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      {
        id: 'sample-keluar-002',
        kategori: 'surat_keluar',
        jenisSurat: 'Undangan',
        jenisSuratCustom: '',
        nomor: `005/002/SD-NAMIRA/XII/${year}`,
        tanggal: iso(0, 16),
        tanggalTerima: '',
        sifat: 'Penting',
        asalTujuan: 'Bapak/Ibu Komite Sekolah & Wali Murid SD Namira Kraksaan',
        perihal: 'Undangan Rapat Program Kerja Semester Genap & Parenting',
        status: 'Selesai',
        disposisi: '',
        isiRingkas: 'Dengan hormat, mengharap kehadiran Bapak/Ibu dalam kegiatan rapat koordinasi program sekolah dan parenting yang akan dilaksanakan pada:',
        detailKeluar: {
          tugasNama: '',
          tugasJabatan: '',
          acaraHari: `Sabtu, 10 Januari ${year + 1}`,
          acaraWaktu: '08.30 WIB s.d. selesai',
          acaraTempat: 'Aula SD Namira Kraksaan'
        },
        siswa: null,
        attachment: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      {
        id: 'sample-keluar-003',
        kategori: 'surat_keluar',
        jenisSurat: 'Surat Tugas',
        jenisSuratCustom: '',
        nomor: `094/003/SD-NAMIRA/XII/${year}`,
        tanggal: iso(0, 17),
        tanggalTerima: '',
        sifat: 'Segera',
        asalTujuan: 'Ustadz Ahmad Fauzi, S.Pd.',
        perihal: 'Mengikuti Workshop Implementasi Kurikulum & Penguatan Literasi SD',
        status: 'Selesai',
        disposisi: '',
        isiRingkas: 'Harap membawa laptop dan dokumen perangkat ajar semester berjalan.',
        detailKeluar: {
          tugasNama: 'Ahmad Fauzi, S.Pd.',
          tugasJabatan: 'Guru Kelas V / Koordinator Kurikulum',
          acaraHari: `Senin, 12 Januari ${year + 1}`,
          acaraWaktu: '08.00 WIB – 14.00 WIB',
          acaraTempat: 'Aula Dinas Pendidikan Kab. Probolinggo'
        },
        siswa: null,
        attachment: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      {
        id: 'sample-penerimaan-001',
        kategori: 'penerimaan_siswa',
        nomor: `421.2/002/SD-NAMIRA/XII/${year}`,
        tanggal: iso(1, 18),
        tanggalTerima: '',
        sifat: 'Penting',
        asalTujuan: 'Orang Tua/Wali a.n. Muhammad Rayyan Al-Fatih',
        perihal: 'Surat Keterangan Penerimaan Siswa Baru (PPDB) a.n. Muhammad Rayyan Al-Fatih',
        status: 'Selesai',
        disposisi: '',
        isiRingkas: 'Dinyatakan diterima sebagai peserta didik baru Tahun Pelajaran 2026/2027 di SD Namira Kraksaan.',
        siswa: {
          jenisPenerimaan: 'Siswa Baru (PPDB)',
          tahunAjaran: `${year}/${year + 1}`,
          nama: 'Muhammad Rayyan Al-Fatih',
          jk: 'Laki-laki',
          nisn: '3184567890',
          nis: 'PPDB-2026-014',
          ttl: 'Probolinggo, 14 Maret 2019',
          kelas: 'I (Satu)',
          ortuNama: 'Budi Santoso',
          ortuAlamat: 'Jl. Imam Bonjol No. 24, Sidomukti, Kraksaan',
          asalSekolah: 'TK Islam Namira Kraksaan',
          sekolahTujuan: '',
          tanggalPindah: '',
          alasanMutasi: ''
        },
        attachment: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      {
        id: 'sample-mutasi-001',
        kategori: 'mutasi_keluar',
        nomor: `421.2/003/SD-NAMIRA/XII/${year}`,
        tanggal: iso(0, 20),
        tanggalTerima: '',
        sifat: 'Penting',
        asalTujuan: 'SD Islam Terpadu Al-Falah Surabaya',
        perihal: 'Surat Keterangan Pindah / Mutasi Keluar a.n. Aisyah Putri Ramadhani',
        status: 'Selesai',
        disposisi: '',
        isiRingkas: 'Selama menjadi siswa/siswi di SD Namira, yang bersangkutan menunjukkan perilaku baik dan tidak memiliki tunggakan administrasi maupun akademik apapun.',
        siswa: {
          jenisPenerimaan: '',
          tahunAjaran: `${year}/${year + 1}`,
          nama: 'Aisyah Putri Ramadhani',
          jk: 'Perempuan',
          nisn: '0159823411',
          nis: '22045',
          ttl: 'Probolinggo, 08 Agustus 2016',
          kelas: 'IV (Empat)',
          ortuNama: 'Hendra Wijaya',
          ortuAlamat: 'Perum Kraksaan Permai Blok C-12, Kraksaan',
          asalSekolah: '',
          sekolahTujuan: 'SD Islam Terpadu Al-Falah, Kota Surabaya',
          tanggalPindah: iso(0, 22),
          alasanMutasi: 'Mengikuti pindah tugas dinas orang tua ke Kota Surabaya'
        },
        attachment: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    ];
  }

  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_LETTERS)) {
          const store = db.createObjectStore(STORE_LETTERS, { keyPath: 'id' });
          store.createIndex('kategori', 'kategori', { unique: false });
          store.createIndex('tanggal', 'tanggal', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
          db.createObjectStore(STORE_SETTINGS, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return dbPromise;
  }

  async function txStore(storeName, mode = 'readonly') {
    const db = await openDB();
    return db.transaction(storeName, mode).objectStore(storeName);
  }

  async function getAllLetters() {
    const store = await txStore(STORE_LETTERS, 'readonly');
    return new Promise((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result || []).filter((item) => !item.deleted);
        items.sort((a, b) => {
          const dateCmp = (b.tanggal || '').localeCompare(a.tanggal || '');
          if (dateCmp !== 0) return dateCmp;
          return (b.updatedAt || '').localeCompare(a.updatedAt || '');
        });
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function getRawAllLetters() {
    const store = await txStore(STORE_LETTERS, 'readonly');
    return new Promise((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveLetter(letter) {
    const now = new Date().toISOString();
    const record = {
      ...letter,
      id: letter.id || `srt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: letter.createdAt || now,
      updatedAt: now,
      deleted: false
    };
    const store = await txStore(STORE_LETTERS, 'readwrite');
    return new Promise((resolve, reject) => {
      const req = store.put(record);
      req.onsuccess = () => resolve(record);
      req.onerror = () => reject(req.error);
    });
  }

  async function deleteLetter(id) {
    const store = await txStore(STORE_LETTERS, 'readwrite');
    return new Promise((resolve, reject) => {
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const existing = getReq.result;
        if (!existing) {
          resolve();
          return;
        }
        // Soft-delete so cloud sync can propagate deletion safely
        existing.deleted = true;
        existing.updatedAt = new Date().toISOString();
        const putReq = store.put(existing);
        putReq.onsuccess = () => resolve();
        putReq.onerror = () => reject(putReq.error);
      };
      getReq.onerror = () => reject(getReq.error);
    });
  }

  async function clearAllLetters() {
    const store = await txStore(STORE_LETTERS, 'readwrite');
    return new Promise((resolve, reject) => {
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async function getSettings() {
    const store = await txStore(STORE_SETTINGS, 'readonly');
    return new Promise((resolve, reject) => {
      const req = store.get('school_profile');
      req.onsuccess = () => {
        const stored = req.result || {};
        const merged = { ...DEFAULT_SETTINGS, ...stored };
        // Auto-upgrade old placeholder school profile to official SD Namira Kraksaan Kop Surat
        if (stored.npsn === '20546890' || stored.email === 'tu@sdnamirakraksaan.sch.id') {
          merged.akreditasi = DEFAULT_SETTINGS.akreditasi;
          merged.nss = DEFAULT_SETTINGS.nss;
          merged.npsn = DEFAULT_SETTINGS.npsn;
          merged.address = DEFAULT_SETTINGS.address;
          merged.phone = DEFAULT_SETTINGS.phone;
          merged.email = DEFAULT_SETTINGS.email;
        }
        if (!stored.principalName || stored.principalName === 'Kepala Sekolah SD Namira Kraksaan, S.Pd.') {
          merged.principalName = DEFAULT_SETTINGS.principalName;
          merged.principalNip = DEFAULT_SETTINGS.principalNip;
        }
        resolve(merged);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function saveSettings(partial) {
    const current = await getSettings();
    const merged = { ...current, ...partial, key: 'school_profile' };
    const store = await txStore(STORE_SETTINGS, 'readwrite');
    return new Promise((resolve, reject) => {
      const req = store.put(merged);
      req.onsuccess = () => resolve(merged);
      req.onerror = () => reject(req.error);
    });
  }

  async function seedIfEmpty() {
    const existing = await getRawAllLetters();
    const seededFlag = localStorage.getItem('sd_namira_seeded');
    if (existing.length === 0 && !seededFlag) {
      await loadSampleData();
      localStorage.setItem('sd_namira_seeded', '1');
    }
  }

  async function loadSampleData() {
    const samples = getSampleLetters();
    const store = await txStore(STORE_LETTERS, 'readwrite');
    await Promise.all(
      samples.map(
        (item) =>
          new Promise((res, rej) => {
            const req = store.put(item);
            req.onsuccess = () => res();
            req.onerror = () => rej(req.error);
          })
      )
    );
  }

  async function mergeLetters(incomingLetters = []) {
    const localAll = await getRawAllLetters();
    const map = new Map(localAll.map((item) => [item.id, item]));
    let added = 0;
    let updated = 0;

    for (const remote of incomingLetters) {
      if (!remote || !remote.id) continue;
      const local = map.get(remote.id);
      if (!local) {
        map.set(remote.id, remote);
        added++;
      } else if ((remote.updatedAt || '') > (local.updatedAt || '')) {
        map.set(remote.id, remote);
        updated++;
      }
    }

    const store = await txStore(STORE_LETTERS, 'readwrite');
    await Promise.all(
      Array.from(map.values()).map(
        (rec) =>
          new Promise((res, rej) => {
            const req = store.put(rec);
            req.onsuccess = () => res();
            req.onerror = () => rej(req.error);
          })
      )
    );

    return { added, updated };
  }

  global.ArsipDB = {
    DEFAULT_SETTINGS,
    openDB,
    getAllLetters,
    getRawAllLetters,
    saveLetter,
    deleteLetter,
    clearAllLetters,
    getSettings,
    saveSettings,
    seedIfEmpty,
    loadSampleData,
    mergeLetters
  };
})(window);
