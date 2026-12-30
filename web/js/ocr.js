/**
 * ocr.js — Pembaca Otomatis Scan Surat (Foto via Tesseract.js & PDF via PDF.js)
 * Merekonstruksi baris asli PDF berdasarkan koordinat (X, Y) agar tidak tergabung 1 baris,
 * lalu mengekstrak Nomor, Tanggal, Perihal, Kategori, Biodata Siswa/PTK, Sekolah Tujuan, dll.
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
      s.onerror = () =>
        reject(new Error(`Gagal memuat pustaka pemindai (${src}). Pastikan perangkat terhubung ke internet.`));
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

  /**
   * Rekonstruksi baris asli PDF memakai koordinat Y & jarak X antar potongan teks
   * sehingga baris tidak menyatu dan spasi kerning palsu (mis. "0 5 6" / "X II") hilang!
   */
  function reconstructPdfLines(items) {
    const rows = [];
    for (const item of items) {
      if (!item || typeof item.str !== 'string') continue;
      const text = item.str;
      if (!text && !item.hasEOL) continue;
      const x = item.transform ? item.transform[4] : 0;
      const y = item.transform ? item.transform[5] : 0;
      const w = item.width || 0;
      const h = Math.abs(item.transform ? item.transform[3] : 10) || 10;

      // Cari baris yang memiliki posisi Y hampir sama (toleransi ~4pt)
      let row = rows.find((r) => Math.abs(r.y - y) <= Math.max(3.5, h * 0.45));
      if (!row) {
        row = { y, items: [] };
        rows.push(row);
      }
      row.items.push({ x, w, h, str: text });
    }

    // Urutkan dari atas ke bawah (Y terbesar ke terkecil di sistem koordinat PDF)
    rows.sort((a, b) => b.y - a.y);

    const lines = rows.map((row) => {
      row.items.sort((a, b) => a.x - b.x);
      let line = '';
      let prevEnd = null;
      for (const part of row.items) {
        const s = part.str;
        if (prevEnd !== null && s.trim() !== '') {
          const gap = part.x - prevEnd;
          // Hanya sisipkan spasi jika jarak antar blok memang spasi kata (bukan kerning antar huruf)
          if (gap > Math.max(1.8, part.h * 0.16) && !line.endsWith(' ') && !s.startsWith(' ')) {
            line += ' ';
          }
        }
        line += s;
        prevEnd = part.x + part.w;
      }
      return line.replace(/\s+/g, ' ').trim();
    });

    return lines.filter(Boolean).join('\n');
  }

  async function extractTextFromPdf(file, onProgress) {
    if (onProgress) onProgress('Membaca struktur baris dokumen PDF...');
    const pdfjsLib = await ensurePdfJs();
    const buffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;

    let fullText = '';
    const pagesToRead = Math.min(pdf.numPages, 2);
    for (let p = 1; p <= pagesToRead; p++) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      const pageLines = reconstructPdfLines(tc.items || []);
      if (pageLines) fullText += pageLines + '\n';
    }

    // Jika PDF berupa hasil scanner gambar (teks kosong/sedikit), render halaman 1 -> OCR
    if (fullText.trim().length < 30) {
      if (onProgress) onProgress('PDF berupa gambar scan — menjalankan OCR halaman 1...');
      const page = await pdf.getPage(1);
      const viewport = page.getViewport({ scale: 2.2 });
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
    // Prioritaskan tanggal di bagian tanda tangan (mis. "Kraksaan, 30 Desember 2026")
    const cityDate = text.match(/(?:Kraksaan|Probolinggo|Tanggal)\s*[,:]?\s*(\d{1,2})\s+(Januari|Februari|Pebruari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Nopember|Desember|Jan|Feb|Mar|Apr|Jun|Jul|Agt|Agu|Sep|Sept|Okt|Nov|Des)\s+(20\d{2})/i);
    if (cityDate) {
      const day = String(parseInt(cityDate[1], 10)).padStart(2, '0');
      const month = MONTHS_MAP[cityDate[2].toLowerCase()];
      if (month) return `${cityDate[3]}-${month}-${day}`;
    }

    // Format "30 Desember 2026" (skip tanggal lahir 19xx/201x jika ada tahun 202x)
    const allWordDates = [...text.matchAll(/\b(\d{1,2})\s+(Januari|Februari|Pebruari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Nopember|Desember|Jan|Feb|Mar|Apr|Jun|Jul|Agt|Agu|Sep|Sept|Okt|Nov|Des)\s+(202\d)\b/gi)];
    if (allWordDates.length > 0) {
      const last = allWordDates[allWordDates.length - 1];
      const day = String(parseInt(last[1], 10)).padStart(2, '0');
      const month = MONTHS_MAP[last[2].toLowerCase()];
      if (month) return `${last[3]}-${month}-${day}`;
    }

    // Format angka "30/12/2026" atau "30-12-2026"
    const mNum = text.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](202\d)\b/);
    if (mNum) {
      const d = parseInt(mNum[1], 10);
      const mo = parseInt(mNum[2], 10);
      if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) {
        return `${mNum[3]}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }
    return '';
  }

  function cleanValue(str) {
    return String(str || '')
      .replace(/^[\s:.;\-–—]+/, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function cleanLetterNumber(raw) {
    let n = cleanValue(raw);
    // Potong jika teks kalimat berikutnya ikut terbawa
    n = n.replace(/\s+(Yang\s+bertanda|Dengan\s+ini|Lampiran|Sifat|Perihal|Hal|Kepada|Tanggal|Kraksaan|Probolinggo).*$/i, '');
    // Potong tepat setelah tahun (20xx) jika ada teks sisa di belakangnya
    const upToYear = n.match(/^(.+?20\d{2})\b/);
    if (upToYear) n = upToYear[1];
    // Rapikan spasi di sekitar tanda garis miring dan angka/romawi yang terpecah
    n = n.replace(/\s*\/\s*/g, '/');
    n = n.replace(/(\d)\s+(?=\d)/g, '$1');
    n = n.replace(/\b([IVX])\s+([IVX]+)\b/g, '$1$2');
    return n.trim();
  }

  function normalizeKelas(raw) {
    const s = String(raw || '').trim().toUpperCase();
    if (!s) return '';
    if (/\b(VI|6|ENAM)\b/.test(s)) return 'VI (Enam)';
    if (/\b(V|5|LIMA)\b/.test(s)) return 'V (Lima)';
    if (/\b(IV|4|EMPAT)\b/.test(s)) return 'IV (Empat)';
    if (/\b(III|3|TIGA)\b/.test(s)) return 'III (Tiga)';
    if (/\b(II|2|DUA)\b/.test(s)) return 'II (Dua)';
    if (/\b(I|1|SATU)\b/.test(s)) return 'I (Satu)';
    return '';
  }

  function normalizeGender(raw) {
    const s = String(raw || '').trim().toLowerCase();
    if (!s) return '';
    if (s.includes('perempuan') || s === 'p' || s.startsWith('p ') || s.includes('wanita')) return 'Perempuan';
    if (s.includes('laki') || s === 'l' || s.startsWith('l ') || s.includes('pria')) return 'Laki-laki';
    return '';
  }

  /**
   * Ambil nilai field biodata dengan pemotong batas baris & batas label berikutnya
   */
  function extractField(lines, text, labelRegex) {
    // 1. Cari per baris dulu (paling akurat!)
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(labelRegex);
      if (m) {
        let val = cleanValue(m[1] || '');
        // Jika nilai ada di baris berikutnya (misal label dan isi terpisah baris)
        if (!val && lines[i + 1] && !/:/.test(lines[i + 1])) {
          val = cleanValue(lines[i + 1]);
        }
        if (val) return val;
      }
    }
    // 2. Fallback dari teks utuh
    const mFull = text.match(labelRegex);
    return mFull ? cleanValue(mFull[1] || '') : '';
  }

  function parseLetterText(rawText) {
    const normalized = String(rawText || '').replace(/\r/g, '');
    const lines = normalized.split('\n').map((l) => l.trim()).filter(Boolean);
    const lower = normalized.toLowerCase();

    // 1. Deteksi apakah surat dari SD Namira (Surat Keluar) atau Instansi Luar (Surat Masuk)
    const headerChunk = lines.slice(0, 10).join(' ').toLowerCase();
    const isFromNamira =
      headerChunk.includes('namira') ||
      headerChunk.includes('69943849') ||
      headerChunk.includes('102052915046') ||
      headerChunk.includes('sekolahdasarnamira') ||
      /kepala\s+(?:sd|sekolah\s+dasar)\s+namira/i.test(normalized);

    let kategori = isFromNamira ? 'surat_keluar' : 'surat_masuk';
    let jenisSurat = 'Pemberitahuan / Edaran';

    if (/mutasi\s+keluar|keterangan\s+pindah|pindah\s+sekolah|surat\s+pindah/i.test(lower) && isFromNamira) {
      kategori = 'mutasi_keluar';
    } else if (/penerimaan\s+siswa|diterima\s+sebagai\s+peserta\s+didik|ppdb|mutasi\s+masuk/i.test(lower) && isFromNamira) {
      kategori = 'penerimaan_siswa';
    } else if (kategori === 'surat_keluar') {
      if (/peminjaman\s+(gedung|aula|fasilitas|ruang)/i.test(lower)) {
        jenisSurat = 'Peminjaman Gedung / Fasilitas';
      } else if (/peminjaman\s+(barang|alat|perlengkapan|sound|tenda|kursi)/i.test(lower)) {
        jenisSurat = 'Peminjaman Barang / Alat';
      } else if (/(penambahan|tambah)\s+(guru|tendik|ptk)|verval\s*ptk/i.test(lower)) {
        jenisSurat = 'Permohonan Tambah Guru / Tendik';
      } else if (/surat\s+tugas|memberikan\s+tugas/i.test(lower)) {
        jenisSurat = 'Surat Tugas';
      } else if (/undangan|mengharap\s+kehadiran/i.test(lower)) {
        jenisSurat = 'Undangan';
      } else if (/panggilan\s+orang\s+tua|panggilan\s+wali/i.test(lower)) {
        jenisSurat = 'Panggilan Orang Tua';
      } else if (/aktif\s+belajar|siswa\s+aktif/i.test(lower)) {
        jenisSurat = 'Keterangan Siswa Aktif';
      } else if (/kelakuan\s+baik/i.test(lower)) {
        jenisSurat = 'Keterangan Kelakuan Baik';
      } else if (/surat\s+keputusan|memutuskan/i.test(lower)) {
        jenisSurat = 'Surat Keputusan (SK)';
      } else if (/rekomendasi/i.test(lower)) {
        jenisSurat = 'Surat Rekomendasi';
      } else if (/pengantar/i.test(lower)) {
        jenisSurat = 'Surat Pengantar';
      } else if (/permohonan/i.test(lower)) {
        jenisSurat = 'Permohonan';
      }
    }

    // 2. Ekstrak Nomor Surat
    let nomor = '';
    const nomorLine = lines.find((l) => /^(?:Nomor|No\.?)\s*[:;.]/i.test(l));
    if (nomorLine) {
      const m = nomorLine.match(/^(?:Nomor|No\.?)\s*[:;.]\s*(.+)$/i);
      if (m) nomor = cleanLetterNumber(m[1]);
    }
    if (!nomor) {
      const mAny =
        normalized.match(/(?:Nomor|No\.?)\s*[:;.]\s*([A-Za-z0-9\/\.\-_ ]{4,60})/i) ||
        normalized.match(/\b(\d{2,3}(?:\.\d+)?\s*\/\s*\d[\d\s]{0,5}\s*\/[A-Za-z0-9.\-_\/\s]{4,35}20\d{2})\b/);
      if (mAny) nomor = cleanLetterNumber(mAny[1]);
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

    // 5. Ekstrak Biodata Siswa / PTK / Acara per baris
    const namaSiswa = extractField(
      lines,
      normalized,
      /^(?:Nama\s+Lengkap|Nama\s+Siswa|Nama\s+Peserta\s+Didik|Nama)\s*[:;.]\s*(.+)$/i
    );
    const jkRaw = extractField(lines, normalized, /^Jenis\s+Kelamin\s*[:;.]\s*(.+)$/i);
    const jk = normalizeGender(jkRaw);
    const ttl = extractField(
      lines,
      normalized,
      /^(?:Tempat\s*,?\s*(?:dan\s+)?Tanggal\s+Lahir|TTL)\s*[:;.]\s*(.+)$/i
    );
    const nisnNisLine = extractField(lines, normalized, /^(?:NISN\s*\/\s*NIS|NIS\s*\/\s*NISN)\s*[:;.]\s*(.+)$/i);
    let nisn = extractField(lines, normalized, /^NISN\s*[:;.]\s*([0-9\s]{6,18})/i).replace(/\s+/g, '');
    let nis = extractField(
      lines,
      normalized,
      /^(?:Nomor\s+Induk\s+Siswa|No\.?\s*Induk|NIS(?:\s*\/\s*No\.?\s*Pendaftaran)?)\s*[:;.]\s*([A-Za-z0-9\-\s]{2,25})/i
    );
    if (nisnNisLine) {
      const splitIds = nisnNisLine.split('/').map((x) => x.replace(/\s+/g, ''));
      if (!nisn && splitIds[0]) nisn = splitIds[0];
      if (!nis && splitIds[1]) nis = splitIds[1];
    }
    if (!nisn) {
      const mNisn = normalized.match(/NISN\s*[:;.]?\s*(\d{8,12})/i);
      if (mNisn) nisn = mNisn[1];
    }

    const kelasRaw = extractField(lines, normalized, /^(?:Kelas(?:\s*\/\s*Tahun\s+Pelajaran)?|Diterima\s+di\s+Kelas)\s*[:;.]\s*(.+)$/i);
    const kelas = normalizeKelas(kelasRaw);

    let tahunAjaran = '';
    const taMatch = normalized.match(/20\d{2}\s*\/\s*20\d{2}/);
    if (taMatch) tahunAjaran = taMatch[0].replace(/\s+/g, '');

    const ortuNama = extractField(
      lines,
      normalized,
      /^(?:Nama\s+Orang\s*Tua(?:\s*\/\s*Wali)?|Orang\s*Tua(?:\s*\/\s*Wali)?|Nama\s+(?:Ayah|Ibu|Wali))\s*[:;.]\s*(.+)$/i
    );
    const ortuAlamat = extractField(
      lines,
      normalized,
      /^(?:Alamat(?:\s+Orang\s*Tua|\s+Siswa)?)\s*[:;.]\s*(.+)$/i
    );
    const asalSekolah = extractField(
      lines,
      normalized,
      /^(?:Asal\s+(?:TK|Sekolah)(?:\s*\/\s*Sekolah)?|Sekolah\s+Asal)\s*[:;.]\s*(.+)$/i
    );
    let sekolahTujuan = extractField(
      lines,
      normalized,
      /^(?:Pindah\s+ke(?:\s+Sekolah)?|Sekolah\s+Tujuan|Tujuan\s+Pindah|Mutasi\s+ke)\s*[:;.]\s*(.+)$/i
    );
    if (!sekolahTujuan) {
      const mTujuan = normalized.match(/(?:pindah\s+ke|mutasi\s+ke)\s+(?:sekolah\s+)?((?:SD|SDN|SDI|SDIT|MI|MIN|MIS)[^\n.,;]{2,80})/i);
      if (mTujuan) sekolahTujuan = cleanValue(mTujuan[1]);
    }

    const alasanMutasi = extractField(
      lines,
      normalized,
      /^(?:Alasan\s+Pindah|Alasan\s+Mutasi|Alasan|Sebab\s+Pindah)\s*[:;.]\s*(.+)$/i
    );
    const tanggalPindahRaw = extractField(
      lines,
      normalized,
      /^(?:Terhitung\s+Mulai\s+Tanggal|Tanggal\s+(?:Efektif\s+)?Pindah|TMT\s+Pindah)\s*[:;.]\s*(.+)$/i
    );
    const tanggalPindah = parseIndonesianDate(tanggalPindahRaw) || tanggal;

    const nik = extractField(lines, normalized, /^NIK\s*[:;.]\s*([0-9\s]{10,20})/i).replace(/\s+/g, '');
    const pendidikan = extractField(lines, normalized, /^Pendidikan(?:\s+Terakhir)?\s*[:;.]\s*(.+)$/i);
    const acaraHari = extractField(lines, normalized, /^Hari\s*,?\s*Tanggal\s*[:;.]\s*(.+)$/i);
    const acaraWaktu = extractField(lines, normalized, /^(?:Waktu|Pukul)\s*[:;.]\s*(.+)$/i);
    const acaraTempat = extractField(lines, normalized, /^(?:Tempat|Gedung\s*\/\s*Fasilitas|Lokasi)\s*[:;.]\s*(.+)$/i);

    // 6. Ekstrak Perihal / Judul Surat (dengan fallback cerdas agar TIDAK pernah kosong!)
    let perihal = extractField(lines, normalized, /^(?:Perihal|Hal)\s*[:;.]\s*(.+)$/i);
    if (!perihal) {
      const titleLine = lines.find((l) => /^SURAT\s+[A-Z0-9\s\/\-]{4,70}$/.test(l));
      if (titleLine) {
        perihal = namaSiswa ? `${titleLine} a.n. ${namaSiswa}` : titleLine;
      }
    }
    if (!perihal) {
      if (kategori === 'mutasi_keluar') {
        perihal = namaSiswa
          ? `Surat Keterangan Pindah / Mutasi Keluar a.n. ${namaSiswa}`
          : 'Surat Keterangan Pindah / Mutasi Keluar Siswa';
      } else if (kategori === 'penerimaan_siswa') {
        perihal = namaSiswa
          ? `Surat Keterangan Penerimaan Siswa a.n. ${namaSiswa}`
          : 'Surat Keterangan Penerimaan Siswa';
      } else if (kategori === 'surat_keluar') {
        perihal = namaSiswa ? `Surat ${jenisSurat} a.n. ${namaSiswa}` : `Surat ${jenisSurat}`;
      } else {
        perihal = 'Surat Masuk (Arsip Scan Manual)';
      }
    }

    // 7. Ekstrak Asal / Tujuan Surat
    let asalTujuan = '';
    if (kategori === 'mutasi_keluar') {
      asalTujuan = sekolahTujuan || '';
    } else if (kategori === 'penerimaan_siswa') {
      asalTujuan = namaSiswa ? `Orang Tua/Wali a.n. ${namaSiswa}` : '';
    } else if (kategori === 'surat_masuk') {
      const senderLines = lines
        .slice(0, 6)
        .filter((l) => l.length > 4 && !/^(jl\.|jalan|telp|email|e-mail|npsn|nss|kode pos|nomor|tanggal|akreditasi)/i.test(l));
      asalTujuan = senderLines.slice(0, 2).join(' — ');
    } else {
      const kepadaIdx = lines.findIndex((l) => /^(?:Kepada\s+Yth\.?|Yth\.?)/i.test(l));
      if (kepadaIdx >= 0) {
        const inline = lines[kepadaIdx].replace(/^(?:Kepada\s+Yth\.?|Yth\.?)\s*[:;.]?\s*/i, '').trim();
        asalTujuan = inline || (lines[kepadaIdx + 1] || '');
      }
    }

    // 8. Ringkasan Isi Surat (hindari mengulang baris Kop Surat)
    const bodyStartIdx = lines.findIndex((l) =>
      /^(Yang\s+bertanda|Dengan\s+hormat|Assalamu|Berdasarkan|Sehubungan|Mengharap|Bersama\s+ini)/i.test(l)
    );
    const bodyLines = bodyStartIdx >= 0 ? lines.slice(bodyStartIdx) : lines.slice(Math.min(5, lines.length));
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
        nama: namaSiswa,
        jk,
        nisn,
        nis,
        ttl,
        kelas,
        tahunAjaran,
        ortuNama,
        ortuAlamat,
        asalSekolah,
        sekolahTujuan,
        tanggalPindah,
        alasanMutasi
      },
      ptk: {
        nama: namaSiswa,
        nik,
        jk,
        ttl,
        pendidikan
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
    if (onProgress) onProgress('Menganalisis isi surat & mengisi kolom otomatis...');
    return parseLetterText(text);
  }

  global.ArsipOCR = {
    scanFileAndParse,
    parseLetterText
  };
})(window);
