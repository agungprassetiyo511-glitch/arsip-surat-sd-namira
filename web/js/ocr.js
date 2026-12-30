/**
 * ocr.js — Pembaca Otomatis Scan Surat (Foto via Tesseract.js & PDF via PDF.js)
 * Mengekstrak Nomor Surat, Tanggal, Perihal, Kategori, Asal/Tujuan, Data Siswa/PTK,
 * dan Isi Ringkas secara otomatis dari scan surat manual (Surat Masuk & Keluar).
 */
(function (global) {
  const MONTHS_MAP = {
    januari: '01', jan: '01',
    februari: '02', pebruari: '02', feb: '02',
    maret: '03', mar: '03',
    april: '04', apr: '04',
    mei: '05', may: '05',
    juni: '06', jun: '06',
    juli: '07', jul: '07',
    agustus: '08', agt: '08', agu: '08', aug: '08',
    september: '09', sep: '09', sept: '09',
    oktober: '10', okt: '10', oct: '10',
    november: '11', nopember: '11', nov: '11',
    desember: '12', des: '12', dec: '12'
  };

  let tesseractPromise = null;
  let pdfjsPromise = null;

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = resolve;
      s.onerror = () => reject(new Error(`Gagal memuat pustaka pemindai (${src}). Pastikan perangkat terhubung ke internet.`));
      document.head.appendChild(s);
    });
  }

  async function ensureTesseract() {
    if (global.Tesseract) return global.Tesseract;
    if (!tesseractPromise) {
      tesseractPromise = loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js')
        .then(() => global.Tesseract);
    }
    return tesseractPromise;
  }

  async function ensurePdfJs() {
    if (global.pdfjsLib) return global.pdfjsLib;
    if (!pdfjsPromise) {
      pdfjsPromise = loadScript('https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js')
        .then(() => {
          global.pdfjsLib.GlobalWorkerOptions.workerSrc =
            'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
          return global.pdfjsLib;
        });
    }
    return pdfjsPromise;
  }

  async function extractTextFromImage(fileOrDataUrl, onProgress) {
    const Tesseract = await ensureTesseract();
    const res = await Tesseract.recognize(fileOrDataUrl, 'ind+eng', {
      logger: (m) => {
        if (onProgress && m.status) {
          const pct = typeof m.progress === 'number' ? Math.round(m.progress * 100) : 0;
          if (m.status === 'recognizing text') {
            onProgress(`Membaca teks scan surat... ${pct}%`);
          } else if (m.status.includes('loading')) {
            onProgress('Menyiapkan mesin pembaca teks (OCR)...');
          }
        }
      }
    });
    return (res?.data?.text || '').trim();
  }

  async function extractTextFromPdf(file, onProgress) {
    if (onProgress) onProgress('Membaca dokumen PDF...');
    const pdfjsLib = await ensurePdfJs();
    const buffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;

    let fullText = '';
    const pagesToRead = Math.min(pdf.numPages, 2);
    for (let p = 1; p <= pagesToRead; p++) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      const pageStr = tc.items.map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim();
      if (pageStr) fullText += pageStr + '\n';
    }

    // Jika PDF berupa hasil scan gambar (teks kosong/sangat sedikit), render halaman 1 ke canvas lalu jalankan OCR
    if (fullText.trim().length < 30) {
      if (onProgress) onProgress('PDF berupa gambar scan — menjalankan OCR halaman 1...');
      const page = await pdf.getPage(1);
      const viewport = page.getViewport({ scale: 2.0 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d');
      await page.render({ canvasContext: ctx, viewport }).promise;
      const imgDataUrl = canvas.toDataURL('image/png');
      fullText = await extractTextFromImage(imgDataUrl, onProgress);
    }

    return fullText.trim();
  }

  function parseIndonesianDate(text) {
    // 1. Format "30 Desember 2026" atau "5 Jan 2027"
    const mWord = text.match(/\b(\d{1,2})\s+(Januari|Februari|Pebruari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Nopember|Desember|Jan|Feb|Mar|Apr|Jun|Jul|Agt|Agu|Sep|Sept|Okt|Nov|Des)\s+(20\d{2})\b/i);
    if (mWord) {
      const day = String(parseInt(mWord[1], 10)).padStart(2, '0');
      const month = MONTHS_MAP[mWord[2].toLowerCase()];
      const year = mWord[3];
      if (month) return `${year}-${month}-${day}`;
    }
    // 2. Format "30/12/2026" atau "30-12-2026"
    const mNum = text.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](20\d{2})\b/);
    if (mNum) {
      const d = parseInt(mNum[1], 10);
      const mo = parseInt(mNum[2], 10);
      if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) {
        return `${mNum[3]}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }
    return '';
  }

  function cleanLine(str) {
    return String(str || '').replace(/^[:.\-\s]+/, '').replace(/\s+/g, ' ').trim();
  }

  function parseLetterText(rawText) {
    const normalized = String(rawText || '').replace(/\r/g, '');
    const lines = normalized.split('\n').map((l) => l.trim()).filter(Boolean);
    const lower = normalized.toLowerCase();

    // 1. Deteksi apakah surat berasal dari SD Namira (Surat Keluar) atau Instansi Luar (Surat Masuk)
    const headerChunk = lines.slice(0, 8).join(' ').toLowerCase();
    const isFromNamira =
      headerChunk.includes('namira') ||
      headerChunk.includes('69943849') ||
      headerChunk.includes('102052915046') ||
      headerChunk.includes('sekolahdasarnamira');

    let kategori = isFromNamira ? 'surat_keluar' : 'surat_masuk';
    let jenisSurat = 'Pemberitahuan / Edaran';

    if (/mutasi\s+keluar|keterangan\s+pindah|pindah\s+sekolah/.test(lower) && isFromNamira) {
      kategori = 'mutasi_keluar';
    } else if (/penerimaan\s+siswa|diterima\s+sebagai\s+peserta\s+didik|ppdb/.test(lower) && isFromNamira) {
      kategori = 'penerimaan_siswa';
    } else if (kategori === 'surat_keluar') {
      if (/peminjaman\s+(gedung|aula|fasilitas|ruang)/.test(lower)) {
        jenisSurat = 'Peminjaman Gedung / Fasilitas';
      } else if (/peminjaman\s+(barang|alat|perlengkapan|sound|tenda|kursi)/.test(lower)) {
        jenisSurat = 'Peminjaman Barang / Alat';
      } else if (/(penambahan|tambah)\s+(guru|tendik|ptk)|verval\s*ptk/.test(lower)) {
        jenisSurat = 'Permohonan Tambah Guru / Tendik';
      } else if (/surat\s+tugas|memberikan\s+tugas/.test(lower)) {
        jenisSurat = 'Surat Tugas';
      } else if (/undangan|mengharap\s+kehadiran/.test(lower)) {
        jenisSurat = 'Undangan';
      } else if (/panggilan\s+orang\s+tua|panggilan\s+wali/.test(lower)) {
        jenisSurat = 'Panggilan Orang Tua';
      } else if (/aktif\s+belajar|siswa\s+aktif/.test(lower)) {
        jenisSurat = 'Keterangan Siswa Aktif';
      } else if (/kelakuan\s+baik/.test(lower)) {
        jenisSurat = 'Keterangan Kelakuan Baik';
      } else if (/surat\s+keputusan|memutuskan/.test(lower)) {
        jenisSurat = 'Surat Keputusan (SK)';
      } else if (/rekomendasi/.test(lower)) {
        jenisSurat = 'Surat Rekomendasi';
      } else if (/pengantar/.test(lower)) {
        jenisSurat = 'Surat Pengantar';
      } else if (/permohonan/.test(lower)) {
        jenisSurat = 'Permohonan';
      }
    }

    // 2. Ekstrak Nomor Surat
    let nomor = '';
    const nomorMatch =
      normalized.match(/(?:Nomor|No\.?)\s*[:;.]\s*([A-Za-z0-9\/\.\-_ ]{4,50})/i) ||
      normalized.match(/\b(\d{2,3}(?:\.\d+)?\/\d{1,4}\/[A-Za-z0-9.\-_\/]{3,35})\b/);
    if (nomorMatch) {
      nomor = cleanLine(nomorMatch[1]).split(/\s{2,}|\n/)[0].trim();
    }

    // 3. Ekstrak Tanggal Surat
    const tanggal = parseIndonesianDate(normalized);

    // 4. Ekstrak Sifat Surat
    let sifat = 'Biasa';
    const sifatMatch = normalized.match(/Sifat\s*[:;.]\s*(Biasa|Penting|Segera|Rahasia)/i);
    if (sifatMatch) {
      const s = sifatMatch[1].toLowerCase();
      sifat = s.charAt(0).toUpperCase() + s.slice(1);
    }

    // 5. Ekstrak Perihal / Hal
    let perihal = '';
    const halMatch = normalized.match(/(?:Perihal|Hal)\s*[:;.]\s*([^\n]{3,140})/i);
    if (halMatch) {
      perihal = cleanLine(halMatch[1]);
    } else {
      // Cari judul huruf kapital (mis. SURAT TUGAS / SURAT KETERANGAN ...)
      const titleLine = lines.find((l) => /^SURAT\s+[A-Z\s\/]{4,60}$/.test(l));
      if (titleLine) perihal = titleLine;
    }

    // 6. Ekstrak Pengirim / Tujuan
    let asalTujuan = '';
    if (kategori === 'surat_masuk') {
      // Ambil baris kop instansi pengirim (hindari baris alamat/telp/email)
      const senderLines = lines
        .slice(0, 6)
        .filter((l) => l.length > 4 && !/^(jl\.|jalan|telp|email|e-mail|npsn|nss|kode pos|nomor|tanggal)/i.test(l));
      asalTujuan = senderLines.slice(0, 2).join(' — ');
    } else {
      const kepadaMatch = normalized.match(/(?:Kepada\s+Yth\.?|Yth\.?)\s*[:;.]?\s*\n?([^\n]{3,100})/i);
      if (kepadaMatch) {
        asalTujuan = cleanLine(kepadaMatch[1]).replace(/^Bapak\/Ibu\s+/i, 'Bapak/Ibu ');
      }
    }

    // 7. Ekstrak Data Siswa / PTK jika terdeteksi
    const grabField = (pattern) => {
      const m = normalized.match(pattern);
      return m ? cleanLine(m[1]) : '';
    };

    const namaObj = grabField(/Nama(?:\s+Lengkap)?\s*[:;.]\s*([^\n]{2,80})/i);
    const nisn = grabField(/NISN\s*[:;.]\s*([0-9]{6,15})/i);
    const nis = grabField(/(?:NIS|Nomor\s+Induk\s+Siswa)\s*[:;.]\s*([A-Za-z0-9\-]{3,25})/i);
    const nik = grabField(/NIK\s*[:;.]\s*([0-9]{10,20})/i);
    const ttl = grabField(/Tempat\s*,?\s*Tanggal\s+Lahir\s*[:;.]\s*([^\n]{4,70})/i);
    const ortu = grabField(/(?:Nama\s+)?Orang\s*Tua(?:\s*\/\s*Wali)?\s*[:;.]\s*([^\n]{2,70})/i);
    const sekolahTujuan = grabField(/(?:Pindah\s+ke|Sekolah\s+Tujuan)\s*[:;.]\s*([^\n]{3,90})/i);
    const alasan = grabField(/Alasan(?:\s+Pindah)?\s*[:;.]\s*([^\n]{3,120})/i);
    const acaraHari = grabField(/Hari\s*,?\s*Tanggal\s*[:;.]\s*([^\n]{4,60})/i);
    const acaraWaktu = grabField(/(?:Waktu|Pukul)\s*[:;.]\s*([^\n]{3,50})/i);
    const acaraTempat = grabField(/(?:Tempat|Gedung\s*\/\s*Fasilitas)\s*[:;.]\s*([^\n]{3,90})/i);

    // 8. Ringkasan isi surat dari teks hasil scan (bersihkan baris kop awal)
    const bodyLines = lines.slice(Math.min(4, Math.floor(lines.length / 4)));
    const isiRingkas = bodyLines.join('\n').slice(0, 900).trim();

    return {
      rawText: normalized,
      kategori,
      jenisSurat,
      nomor,
      tanggal,
      sifat,
      perihal,
      asalTujuan,
      isiRingkas,
      siswa: {
        nama: namaObj,
        nisn,
        nis,
        ttl,
        ortuNama: ortu,
        sekolahTujuan,
        alasanMutasi: alasan
      },
      ptk: {
        nama: namaObj,
        nik,
        ttl
      },
      acara: {
        hari: acaraHari,
        waktu: acaraWaktu,
        tempat: acaraTempat
      }
    };
  }

  async function scanFileAndParse(file, onProgress) {
    if (!file) throw new Error('File surat belum dipilih.');
    let text = '';
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      text = await extractTextFromPdf(file, onProgress);
    } else if (file.type.startsWith('image/')) {
      text = await extractTextFromImage(file, onProgress);
    } else {
      throw new Error('Format file harus berupa Foto/Gambar (JPG/PNG) atau PDF.');
    }
    if (onProgress) onProgress('Menganalisis isi surat & mengisi form otomatis...');
    return parseLetterText(text);
  }

  global.ArsipOCR = {
    scanFileAndParse,
    parseLetterText
  };
})(window);
