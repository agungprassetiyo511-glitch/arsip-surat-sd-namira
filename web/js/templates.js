/**
 * templates.js — Generator Cetak Surat Resmi & Buku Agenda SD Namira Kraksaan
 */
(function (global) {
  const MONTHS_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDateID(isoDate) {
    if (!isoDate) return '-';
    const parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    const year = parts[0];
    const monthIdx = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    if (isNaN(monthIdx) || isNaN(day) || !MONTHS_ID[monthIdx]) return isoDate;
    return `${day} ${MONTHS_ID[monthIdx]} ${year}`;
  }

  function renderKopSurat(settings) {
    // Gunakan gambar Kop Surat resmi asli SD Namira Kraksaan (100% sama persis)
    const kopSrc = settings.kopImageDataUrl || './assets/kop-sd-namira.png';
    return `
      <div class="kop-banner-wrap">
        <img class="kop-full-banner" src="${kopSrc}" alt="Kop Surat Resmi SD Namira Kraksaan" />
      </div>
    `;
  }

  function renderSignatureBlock(settings, dateIso) {
    const city = settings.city || 'Kraksaan';
    const formattedDate = formatDateID(dateIso || new Date().toISOString().slice(0, 10));
    const ttdImg = settings.ttdDataUrl
      ? `<img src="${settings.ttdDataUrl}" alt="Tanda Tangan Kepala Sekolah" />`
      : '';
    const nipLine =
      settings.principalNip && settings.principalNip !== '-'
        ? `<div>NIY. ${esc(settings.principalNip)}</div>`
        : '';

    return `
      <div class="ttd-wrap">
        <div class="ttd-box">
          <div>${esc(city)}, ${esc(formattedDate)}</div>
          <div>Kepala ${esc(settings.schoolName || 'SD Namira Kraksaan')},</div>
          <div class="ttd-space">${ttdImg}</div>
          <div class="ttd-name">${esc(settings.principalName || 'Kepala Sekolah')}</div>
          ${nipLine}
        </div>
      </div>
    `;
  }

  function renderParagraphs(text) {
    return String(text || '')
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => `<p>${esc(p)}</p>`)
      .join('');
  }

  function buildPenerimaanSiswaHTML(letter, settings) {
    const s = letter.siswa || {};
    const jenis = s.jenisPenerimaan || 'Siswa Baru (PPDB)';
    const isMutasiMasuk = jenis.toLowerCase().includes('pindahan') || jenis.toLowerCase().includes('mutasi');
    const judulSurat = isMutasiMasuk
      ? 'SURAT KETERANGAN PENERIMAAN SISWA PINDAHAN'
      : 'SURAT KETERANGAN PENERIMAAN SISWA BARU';

    return `
      <div class="official-paper">
        ${renderKopSurat(settings)}
        <div class="surat-judul-wrap">
          <div class="surat-judul">${judulSurat}</div>
          <div class="surat-nomor">Nomor: ${esc(letter.nomor)}</div>
        </div>

        <div class="surat-body">
          <p>Yang bertanda tangan di bawah ini Kepala ${esc(settings.schoolName || 'SD Namira Kraksaan')}, menerangkan dengan sesungguhnya bahwa peserta didik di bawah ini:</p>

          <table class="biodata-table">
            <tr><td>Nama Lengkap</td><td>:</td><td><strong>${esc(s.nama || '-')}</strong></td></tr>
            <tr><td>Jenis Kelamin</td><td>:</td><td>${esc(s.jk || '-')}</td></tr>
            <tr><td>Tempat, Tanggal Lahir</td><td>:</td><td>${esc(s.ttl || '-')}</td></tr>
            <tr><td>NISN</td><td>:</td><td>${esc(s.nisn || '-')}</td></tr>
            <tr><td>NIS / No. Pendaftaran</td><td>:</td><td>${esc(s.nis || '-')}</td></tr>
            <tr><td>Asal TK / Sekolah</td><td>:</td><td>${esc(s.asalSekolah || '-')}</td></tr>
            <tr><td>Nama Orang Tua / Wali</td><td>:</td><td>${esc(s.ortuNama || '-')}</td></tr>
            <tr><td>Alamat</td><td>:</td><td>${esc(s.ortuAlamat || '-')}</td></tr>
          </table>

          <p>Berdasarkan hasil seleksi dan verifikasi administrasi <strong>${esc(jenis)}</strong>, nama tersebut di atas dinyatakan <strong>DITERIMA</strong> sebagai peserta didik di <strong>${esc(settings.schoolName || 'SD Namira Kraksaan')}</strong> pada:</p>

          <table class="biodata-table">
            <tr><td>Kelas</td><td>:</td><td><strong>${esc(s.kelas || 'I (Satu)')}</strong></td></tr>
            <tr><td>Tahun Pelajaran</td><td>:</td><td><strong>${esc(s.tahunAjaran || '-')}</strong></td></tr>
          </table>

          ${letter.isiRingkas ? renderParagraphs(letter.isiRingkas) : ''}

          <p>Demikian surat keterangan penerimaan siswa ini dibuat dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.</p>
        </div>

        ${renderSignatureBlock(settings, letter.tanggal)}
      </div>
    `;
  }

  function buildMutasiKeluarHTML(letter, settings) {
    const s = letter.siswa || {};
    const schoolName = settings.schoolName || 'SD Namira Kraksaan';
    const catatanMutasi =
      (letter.isiRingkas || '').trim() ||
      `Selama menjadi siswa/siswi di ${schoolName}, yang bersangkutan menunjukkan perilaku baik dan tidak memiliki tunggakan administrasi maupun akademik apapun.`;

    return `
      <div class="official-paper">
        ${renderKopSurat(settings)}
        <div class="surat-judul-wrap">
          <div class="surat-judul">SURAT KETERANGAN PINDAH SEKOLAH</div>
          <div class="surat-nomor">Nomor: ${esc(letter.nomor)}</div>
        </div>

        <div class="surat-body">
          <p>Yang bertanda tangan di bawah ini, Kepala ${esc(schoolName)}, dengan ini menerangkan bahwa:</p>

          <table class="biodata-table">
            <tr><td>Nama Siswa</td><td>:</td><td><strong>${esc(s.nama || '-')}</strong></td></tr>
            ${s.jk ? `<tr><td>Jenis Kelamin</td><td>:</td><td>${esc(s.jk)}</td></tr>` : ''}
            <tr><td>NISN</td><td>:</td><td>${esc(s.nisn || '-')}</td></tr>
            ${s.nis ? `<tr><td>Nomor Induk Siswa (NIS)</td><td>:</td><td>${esc(s.nis)}</td></tr>` : ''}
            <tr><td>Tempat, Tanggal Lahir</td><td>:</td><td>${esc(s.ttl || '-')}</td></tr>
            <tr><td>Nama Orang Tua / Ibu Kandung</td><td>:</td><td>${esc(s.ortuNama || '-')}</td></tr>
            ${s.ortuAlamat ? `<tr><td>Alamat</td><td>:</td><td>${esc(s.ortuAlamat)}</td></tr>` : ''}
            <tr><td>Kelas Terakhir</td><td>:</td><td>${esc(s.kelas || '-')}</td></tr>
            <tr><td>Tahun Pelajaran</td><td>:</td><td>${esc(s.tahunAjaran || '-')}</td></tr>
          </table>

          <p>Benar merupakan siswa/siswi ${esc(schoolName)} dan pada tanggal <strong>${esc(formatDateID(s.tanggalPindah || letter.tanggal))}</strong> dinyatakan pindah sekolah dengan rincian sebagai berikut:</p>

          <table class="biodata-table">
            <tr><td>Alasan Pindah</td><td>:</td><td>${esc(s.alasanMutasi || 'Mengikuti Pekerjaan Orang Tua')}</td></tr>
            <tr><td>Sekolah Tujuan</td><td>:</td><td><strong>${esc(s.sekolahTujuan || letter.asalTujuan || '-')}</strong></td></tr>
          </table>

          ${renderParagraphs(catatanMutasi)}

          <p>Demikian surat keterangan pindah sekolah ini dibuat dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.</p>
        </div>

        ${renderSignatureBlock(settings, letter.tanggal)}
      </div>
    `;
  }

  function buildSuratKeluarHTML(letter, settings) {
    const jenis = letter.jenisSurat || 'Pemberitahuan / Edaran';
    const d = letter.detailKeluar || {};
    const s = letter.siswa || {};
    const schoolName = settings.schoolName || 'SD Namira Kraksaan';

    // 1. Format SURAT TUGAS
    if (jenis === 'Surat Tugas') {
      return `
        <div class="official-paper">
          ${renderKopSurat(settings)}
          <div class="surat-judul-wrap">
            <div class="surat-judul">SURAT TUGAS</div>
            <div class="surat-nomor">Nomor: ${esc(letter.nomor)}</div>
          </div>
          <div class="surat-body">
            <p>Yang bertanda tangan di bawah ini Kepala ${esc(schoolName)}, dengan ini memberikan tugas kepada:</p>
            <table class="biodata-table">
              <tr><td>Nama</td><td>:</td><td><strong>${esc(d.tugasNama || letter.asalTujuan || '-')}</strong></td></tr>
              <tr><td>Jabatan / NIP-NIY</td><td>:</td><td>${esc(d.tugasJabatan || '-')}</td></tr>
              <tr><td>Unit Kerja</td><td>:</td><td>${esc(schoolName)}</td></tr>
            </table>
            <p>Untuk melaksanakan tugas: <strong>${esc(letter.perihal)}</strong>, yang dilaksanakan pada:</p>
            <table class="biodata-table">
              <tr><td>Hari, Tanggal</td><td>:</td><td>${esc(d.acaraHari || formatDateID(letter.tanggal))}</td></tr>
              <tr><td>Waktu</td><td>:</td><td>${esc(d.acaraWaktu || '08.00 WIB s.d. selesai')}</td></tr>
              <tr><td>Tempat</td><td>:</td><td>${esc(d.acaraTempat || '-')}</td></tr>
            </table>
            ${letter.isiRingkas ? renderParagraphs(letter.isiRingkas) : ''}
            <p>Demikian surat tugas ini dibuat untuk dilaksanakan dengan penuh tanggung jawab.</p>
          </div>
          ${renderSignatureBlock(settings, letter.tanggal)}
        </div>
      `;
    }

    // 2. Format SURAT KETERANGAN SISWA AKTIF / KELAKUAN BAIK
    if (jenis === 'Keterangan Siswa Aktif' || jenis === 'Keterangan Kelakuan Baik') {
      const isAktif = jenis === 'Keterangan Siswa Aktif';
      const judul = isAktif ? 'SURAT KETERANGAN AKTIF BELAJAR' : 'SURAT KETERANGAN KELAKUAN BAIK';
      const pernyataan = isAktif
        ? `Bahwa nama tersebut di atas benar-benar tercatat sebagai peserta didik aktif pada <strong>${esc(schoolName)}</strong> pada Tahun Pelajaran <strong>${esc(s.tahunAjaran || '-')}</strong>.`
        : `Bahwa nama tersebut di atas benar-benar peserta didik <strong>${esc(schoolName)}</strong> dan selama menjadi siswa di sekolah kami senantiasa <strong>berkelakuan baik</strong>, menaati tata tertib sekolah, serta tidak pernah terlibat dalam tindakan yang melanggar norma dan aturan sekolah.`;

      return `
        <div class="official-paper">
          ${renderKopSurat(settings)}
          <div class="surat-judul-wrap">
            <div class="surat-judul">${judul}</div>
            <div class="surat-nomor">Nomor: ${esc(letter.nomor)}</div>
          </div>
          <div class="surat-body">
            <p>Yang bertanda tangan di bawah ini Kepala ${esc(schoolName)}, menerangkan dengan sesungguhnya bahwa:</p>
            <table class="biodata-table">
              <tr><td>Nama Lengkap</td><td>:</td><td><strong>${esc(s.nama || '-')}</strong></td></tr>
              <tr><td>Jenis Kelamin</td><td>:</td><td>${esc(s.jk || '-')}</td></tr>
              <tr><td>Tempat, Tanggal Lahir</td><td>:</td><td>${esc(s.ttl || '-')}</td></tr>
              <tr><td>NISN / NIS</td><td>:</td><td>${esc(s.nisn || '-')} / ${esc(s.nis || '-')}</td></tr>
              <tr><td>Kelas</td><td>:</td><td>${esc(s.kelas || '-')}</td></tr>
              <tr><td>Nama Orang Tua / Wali</td><td>:</td><td>${esc(s.ortuNama || '-')}</td></tr>
              <tr><td>Alamat</td><td>:</td><td>${esc(s.ortuAlamat || '-')}</td></tr>
            </table>
            <p>${pernyataan}</p>
            ${letter.isiRingkas ? `<p>${esc(letter.isiRingkas)}</p>` : ''}
            <p>Demikian surat keterangan ini dibuat dengan sebenarnya agar dapat dipergunakan sebagaimana mestinya.</p>
          </div>
          ${renderSignatureBlock(settings, letter.tanggal)}
        </div>
      `;
    }

    // 3. Format SURAT KEPUTUSAN (SK)
    if (jenis === 'Surat Keputusan (SK)') {
      const paragraphs = String(letter.isiRingkas || 'Menetapkan keputusan ini berlaku sejak tanggal ditetapkan dengan ketentuan apabila di kemudian hari terdapat kekeliruan akan diperbaiki sebagaimana mestinya.')
        .split(/\n+/)
        .filter((p) => p.trim())
        .map((p) => `<p>${esc(p)}</p>`)
        .join('');

      return `
        <div class="official-paper">
          ${renderKopSurat(settings)}
          <div class="surat-judul-wrap">
            <div class="surat-judul">SURAT KEPUTUSAN KEPALA ${esc(schoolName.toUpperCase())}</div>
            <div class="surat-nomor">Nomor: ${esc(letter.nomor)}</div>
            <div style="margin-top:8px;font-weight:700;">TENTANG<br>${esc((letter.perihal || '').toUpperCase())}</div>
          </div>
          <div class="surat-body">
            <p>Dengan memohon rahmat dan ridha Allah SWT, Kepala ${esc(schoolName)} menimbang dan memutuskan hal-hal sebagai berikut:</p>
            ${paragraphs}
            <p>Keputusan ini mulai berlaku sejak tanggal ditetapkan dan disampaikan kepada pihak terkait (${esc(letter.asalTujuan || 'yang bersangkutan')}) untuk dilaksanakan dengan penuh tanggung jawab.</p>
          </div>
          ${renderSignatureBlock(settings, letter.tanggal)}
        </div>
      `;
    }

    // 4. Format PERMOHONAN PEMINJAMAN GEDUNG / FASILITAS
    if (jenis === 'Peminjaman Gedung / Fasilitas') {
      const kegiatan = d.pinjamKegiatan || letter.perihal || 'Kegiatan Sekolah';
      return `
        <div class="official-paper">
          ${renderKopSurat(settings)}

          <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
            <tr>
              <td style="width:58%;vertical-align:top;">
                <table style="border-collapse:collapse;">
                  <tr><td style="width:80px;">Nomor</td><td style="width:12px;">:</td><td>${esc(letter.nomor)}</td></tr>
                  <tr><td>Sifat</td><td>:</td><td>${esc(letter.sifat || 'Penting')}</td></tr>
                  <tr><td>Perihal</td><td>:</td><td><strong>${esc(letter.perihal)}</strong></td></tr>
                </table>
              </td>
              <td style="width:42%;vertical-align:top;text-align:right;">
                ${esc(settings.city || 'Kraksaan')}, ${esc(formatDateID(letter.tanggal))}
              </td>
            </tr>
          </table>

          <div style="margin-bottom:16px;">
            <div>Kepada Yth.</div>
            <div><strong>${esc(letter.asalTujuan || '-')}</strong></div>
            <div>di Tempat</div>
          </div>

          <div class="surat-body">
            <p><em>Assalamu'alaikum Warahmatullahi Wabarakatuh.</em></p>
            <p>Dengan hormat, sehubungan dengan akan diselenggarakannya kegiatan <strong>${esc(kegiatan)}</strong> oleh ${esc(schoolName)}, bersama ini kami mengajukan permohonan izin peminjaman gedung/fasilitas yang Bapak/Ibu kelola, dengan rincian pelaksanaan sebagai berikut:</p>

            <table class="biodata-table">
              <tr><td>Nama Kegiatan</td><td>:</td><td><strong>${esc(kegiatan)}</strong></td></tr>
              <tr><td>Hari, Tanggal</td><td>:</td><td>${esc(d.acaraHari || formatDateID(letter.tanggal))}</td></tr>
              <tr><td>Waktu</td><td>:</td><td>${esc(d.acaraWaktu || '07.00 WIB s.d. selesai')}</td></tr>
              <tr><td>Gedung / Fasilitas</td><td>:</td><td><strong>${esc(d.acaraTempat || '-')}</strong></td></tr>
            </table>

            ${letter.isiRingkas ? renderParagraphs(letter.isiRingkas) : '<p>Selama menggunakan gedung/fasilitas tersebut, kami berkomitmen untuk menjaga kebersihan, keamanan, ketertiban, serta merawat seluruh sarana yang dipinjam dengan penuh tanggung jawab.</p>'}
            <p>Demikian surat permohonan peminjaman gedung/fasilitas ini kami sampaikan. Atas perhatian, izin, dan kerja sama Bapak/Ibu kami ucapkan terima kasih.</p>
            <p><em>Wassalamu'alaikum Warahmatullahi Wabarakatuh.</em></p>
          </div>

          ${renderSignatureBlock(settings, letter.tanggal)}
        </div>
      `;
    }

    // 5. Format PERMOHONAN PEMINJAMAN BARANG / ALAT
    if (jenis === 'Peminjaman Barang / Alat') {
      const kegiatan = d.pinjamKegiatan || letter.perihal || 'Kegiatan Sekolah';
      const rawItems = String(d.pinjamBarang || '')
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean);

      const itemsTableRows = rawItems.length
        ? rawItems
            .map((line, i) => {
              const parts = line.split(/\s*(?:—|–|-|:)\s*/);
              const namaBarang = parts[0] || line;
              const jumlahKet = parts.slice(1).join(' - ') || '1 Unit / Secukupnya';
              return `
                <tr>
                  <td style="text-align:center;">${i + 1}</td>
                  <td>${esc(namaBarang)}</td>
                  <td style="text-align:center;">${esc(jumlahKet)}</td>
                </tr>
              `;
            })
            .join('')
        : '<tr><td style="text-align:center;">1</td><td>Perlengkapan kegiatan sesuai keterangan surat</td><td style="text-align:center;">Secukupnya</td></tr>';

      return `
        <div class="official-paper">
          ${renderKopSurat(settings)}

          <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
            <tr>
              <td style="width:58%;vertical-align:top;">
                <table style="border-collapse:collapse;">
                  <tr><td style="width:80px;">Nomor</td><td style="width:12px;">:</td><td>${esc(letter.nomor)}</td></tr>
                  <tr><td>Sifat</td><td>:</td><td>${esc(letter.sifat || 'Penting')}</td></tr>
                  <tr><td>Perihal</td><td>:</td><td><strong>${esc(letter.perihal)}</strong></td></tr>
                </table>
              </td>
              <td style="width:42%;vertical-align:top;text-align:right;">
                ${esc(settings.city || 'Kraksaan')}, ${esc(formatDateID(letter.tanggal))}
              </td>
            </tr>
          </table>

          <div style="margin-bottom:16px;">
            <div>Kepada Yth.</div>
            <div><strong>${esc(letter.asalTujuan || '-')}</strong></div>
            <div>di Tempat</div>
          </div>

          <div class="surat-body">
            <p><em>Assalamu'alaikum Warahmatullahi Wabarakatuh.</em></p>
            <p>Dengan hormat, dalam rangka mendukung kelancaran kegiatan <strong>${esc(kegiatan)}</strong> di ${esc(schoolName)}, kami mengajukan permohonan peminjaman barang/perlengkapan dengan rincian sebagai berikut:</p>

            <table class="biodata-table">
              <tr><td>Nama Kegiatan</td><td>:</td><td><strong>${esc(kegiatan)}</strong></td></tr>
              <tr><td>Tanggal Peminjaman</td><td>:</td><td>${esc(d.acaraHari || formatDateID(letter.tanggal))}</td></tr>
              <tr><td>Tanggal Pengembalian</td><td>:</td><td>${esc(d.acaraWaktu || 'Setelah kegiatan selesai')}</td></tr>
              <tr><td>Lokasi Penggunaan</td><td>:</td><td>${esc(d.acaraTempat || schoolName)}</td></tr>
            </table>

            <p style="margin-bottom:6px;">Adapun daftar barang/alat yang kami ajukan untuk dipinjam adalah:</p>
            <table class="agenda-print-table" style="font-size:10.5pt;margin-top:4px;margin-bottom:12px;">
              <thead>
                <tr>
                  <th style="width:38px;">No</th>
                  <th>Nama Barang / Perlengkapan</th>
                  <th style="width:160px;">Jumlah / Keterangan</th>
                </tr>
              </thead>
              <tbody>${itemsTableRows}</tbody>
            </table>

            ${letter.isiRingkas ? renderParagraphs(letter.isiRingkas) : '<p>Kami bertanggung jawab penuh untuk menjaga dan mengembalikan seluruh barang/alat tersebut dalam keadaan baik dan lengkap sesuai jadwal pengembalian.</p>'}
            <p>Demikian surat permohonan peminjaman barang ini kami sampaikan. Atas bantuan dan kerja sama Bapak/Ibu kami ucapkan terima kasih.</p>
            <p><em>Wassalamu'alaikum Warahmatullahi Wabarakatuh.</em></p>
          </div>

          ${renderSignatureBlock(settings, letter.tanggal)}
        </div>
      `;
    }

    // 6. Format PERMOHONAN TAMBAH GURU / TENDIK (PTK) KE DINAS PENDIDIKAN
    if (jenis === 'Permohonan Tambah Guru / Tendik') {
      const ptk = letter.detailPtk || {};
      const tujuan = letter.asalTujuan || 'Kepala Dinas Pendidikan dan Kebudayaan Kab. Probolinggo';
      return `
        <div class="official-paper">
          ${renderKopSurat(settings)}

          <table style="width:100%;border-collapse:collapse;margin-bottom:14px;">
            <tr>
              <td style="width:58%;vertical-align:top;">
                <table style="border-collapse:collapse;">
                  <tr><td style="width:82px;">Nomor</td><td style="width:12px;">:</td><td>${esc(letter.nomor)}</td></tr>
                  <tr><td>Sifat</td><td>:</td><td>${esc(letter.sifat || 'Penting')}</td></tr>
                  <tr><td>Lampiran</td><td>:</td><td>1 (Satu) Berkas</td></tr>
                  <tr><td>Perihal</td><td>:</td><td><strong>${esc(letter.perihal || 'Permohonan Penambahan PTK Baru (Guru / Tendik) pada Dapodik')}</strong></td></tr>
                </table>
              </td>
              <td style="width:42%;vertical-align:top;text-align:right;">
                ${esc(settings.city || 'Kraksaan')}, ${esc(formatDateID(letter.tanggal))}
              </td>
            </tr>
          </table>

          <div style="margin-bottom:14px;">
            <div>Kepada Yth.</div>
            <div><strong>${esc(tujuan)}</strong></div>
            <div>c.q. Bidang Pembinaan Ketenagaan / Operator Dapodik Dinas</div>
            <div>di Kraksaan — Kabupaten Probolinggo</div>
          </div>

          <div class="surat-body">
            <p><em>Assalamu'alaikum Warahmatullahi Wabarakatuh.</em></p>
            <p>Dengan hormat, dalam rangka memenuhi kebutuhan tenaga pendidik dan kependidikan serta kelancaran proses pembelajaran dan administrasi di <strong>${esc(schoolName)}</strong> (NPSN: ${esc(settings.npsn || '69943849')}), bersama ini kami mengajukan permohonan penambahan PTK baru (<strong>${esc(ptk.jenis || 'Guru / Tendik')}</strong>) ke dalam sistem Dapodik/Verval PTK dengan biodata sebagai berikut:</p>

            <table class="biodata-table">
              <tr><td>Nama Lengkap</td><td>:</td><td><strong>${esc(ptk.nama || '-')}</strong></td></tr>
              <tr><td>NIK</td><td>:</td><td>${esc(ptk.nik || '-')}</td></tr>
              <tr><td>Tempat, Tanggal Lahir</td><td>:</td><td>${esc(ptk.ttl || '-')}</td></tr>
              <tr><td>Jenis Kelamin</td><td>:</td><td>${esc(ptk.jk || '-')}</td></tr>
              <tr><td>Pendidikan Terakhir</td><td>:</td><td>${esc(ptk.pendidikan || '-')}</td></tr>
              <tr><td>Jenis PTK / Jabatan</td><td>:</td><td><strong>${esc(ptk.jenis || 'Guru / Tendik')}</strong></td></tr>
              <tr><td>TMT / SK Pengangkatan</td><td>:</td><td>${esc(ptk.sk || '-')}</td></tr>
            </table>

            ${letter.isiRingkas ? `<p>${esc(letter.isiRingkas)}</p>` : ''}
            <p>Sebagai bahan pertimbangan dan kelengkapan verifikasi, bersama surat ini kami lampirkan berkas pendukung berupa fotokopi KTP &amp; KK, ijazah terakhir, SK pengangkatan Yayasan, serta Surat Pernyataan Tanggung Jawab Mutlak (SPTJM).</p>
            <p>Demikian surat permohonan ini kami sampaikan. Atas perhatian, persetujuan, dan bantuan Bapak/Ibu kami ucapkan terima kasih.</p>
            <p><em>Wassalamu'alaikum Warahmatullahi Wabarakatuh.</em></p>
          </div>

          ${renderSignatureBlock(settings, letter.tanggal)}
        </div>
      `;
    }

    // 7. Format Umum / Undangan / Panggilan Orang Tua / Edaran / Permohonan / Pengantar / Rekomendasi
    const paragraphs = String(letter.isiRingkas || 'Demikian surat ini kami sampaikan, atas perhatian dan kerja sama Bapak/Ibu kami ucapkan terima kasih.')
      .split(/\n+/)
      .filter((p) => p.trim())
      .map((p) => `<p>${esc(p)}</p>`)
      .join('');

    const hasEventBlock = (jenis === 'Undangan' || jenis === 'Panggilan Orang Tua') && (d.acaraHari || d.acaraWaktu || d.acaraTempat);
    const eventTableHtml = hasEventBlock
      ? `
        <table class="biodata-table">
          ${d.acaraHari ? `<tr><td>Hari, Tanggal</td><td>:</td><td><strong>${esc(d.acaraHari)}</strong></td></tr>` : ''}
          ${d.acaraWaktu ? `<tr><td>Waktu</td><td>:</td><td>${esc(d.acaraWaktu)}</td></tr>` : ''}
          ${d.acaraTempat ? `<tr><td>Tempat</td><td>:</td><td>${esc(d.acaraTempat)}</td></tr>` : ''}
          <tr><td>Acara / Keperluan</td><td>:</td><td>${esc(letter.perihal)}</td></tr>
        </table>
      `
      : '';

    return `
      <div class="official-paper">
        ${renderKopSurat(settings)}

        <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
          <tr>
            <td style="width:58%;vertical-align:top;">
              <table style="border-collapse:collapse;">
                <tr><td style="width:80px;">Nomor</td><td style="width:12px;">:</td><td>${esc(letter.nomor)}</td></tr>
                <tr><td>Sifat</td><td>:</td><td>${esc(letter.sifat || 'Biasa')}</td></tr>
                <tr><td>Perihal</td><td>:</td><td><strong>${esc(letter.perihal)}</strong></td></tr>
              </table>
            </td>
            <td style="width:42%;vertical-align:top;text-align:right;">
              ${esc(settings.city || 'Kraksaan')}, ${esc(formatDateID(letter.tanggal))}
            </td>
          </tr>
        </table>

        <div style="margin-bottom:16px;">
          <div>Kepada Yth.</div>
          <div><strong>${esc(letter.asalTujuan || '-')}</strong></div>
          <div>di Tempat</div>
        </div>

        <div class="surat-body">
          <p><em>Assalamu'alaikum Warahmatullahi Wabarakatuh.</em></p>
          ${paragraphs}
          ${eventTableHtml}
          <p>Demikian atas perhatian dan kehadiran/kerja sama Bapak/Ibu, kami sampaikan terima kasih.</p>
          <p><em>Wassalamu'alaikum Warahmatullahi Wabarakatuh.</em></p>
        </div>

        ${renderSignatureBlock(settings, letter.tanggal)}
      </div>
    `;
  }

  function buildDisposisiSuratMasukHTML(letter, settings) {
    return `
      <div class="official-paper">
        ${renderKopSurat(settings)}
        <div class="surat-judul-wrap">
          <div class="surat-judul">LEMBAR DISPOSISI SURAT MASUK</div>
        </div>

        <table class="agenda-print-table" style="font-size:11pt;">
          <tr>
            <th style="width:30%;text-align:left;">Nomor Surat</th>
            <td>${esc(letter.nomor)}</td>
          </tr>
          <tr>
            <th style="text-align:left;">Tanggal Surat</th>
            <td>${esc(formatDateID(letter.tanggal))}</td>
          </tr>
          <tr>
            <th style="text-align:left;">Tanggal Diterima</th>
            <td>${esc(formatDateID(letter.tanggalTerima || letter.tanggal))}</td>
          </tr>
          <tr>
            <th style="text-align:left;">Asal / Pengirim Surat</th>
            <td><strong>${esc(letter.asalTujuan || '-')}</strong></td>
          </tr>
          <tr>
            <th style="text-align:left;">Sifat / Status</th>
            <td>${esc(letter.sifat || 'Biasa')} — ${esc(letter.status || 'Diproses')}</td>
          </tr>
          <tr>
            <th style="text-align:left;">Perihal</th>
            <td>${esc(letter.perihal)}</td>
          </tr>
          <tr>
            <th style="text-align:left;">Isi Ringkas</th>
            <td>${esc(letter.isiRingkas || '-')}</td>
          </tr>
          <tr>
            <th style="text-align:left;height:110px;">Catatan Disposisi Kepala Sekolah</th>
            <td>${esc(letter.disposisi || '')}</td>
          </tr>
        </table>

        ${renderSignatureBlock(settings, letter.tanggalTerima || letter.tanggal)}
      </div>
    `;
  }

  function buildOfficialLetterHTML(letter, settings) {
    switch (letter.kategori) {
      case 'penerimaan_siswa':
        return buildPenerimaanSiswaHTML(letter, settings);
      case 'mutasi_keluar':
        return buildMutasiKeluarHTML(letter, settings);
      case 'surat_keluar':
        return buildSuratKeluarHTML(letter, settings);
      default:
        return buildDisposisiSuratMasukHTML(letter, settings);
    }
  }

  function buildAgendaReportHTML(letters, settings, titleLabel = 'BUKU AGENDA ARSIP SURAT') {
    const labels = global.ArsipSync.CATEGORY_LABELS;
    const rowsHtml = letters.length
      ? letters
          .map((item, idx) => {
            const s = item.siswa || {};
            const extra =
              item.kategori === 'penerimaan_siswa'
                ? `<br><small>Siswa: ${esc(s.nama || '-')} (Kelas ${esc(s.kelas || '-')})</small>`
                : item.kategori === 'mutasi_keluar'
                ? `<br><small>Siswa: ${esc(s.nama || '-')} &rarr; ${esc(s.sekolahTujuan || '-')}</small>`
                : '';

            const catDisplay =
              item.kategori === 'surat_keluar' && item.jenisSurat
                ? `${esc(labels[item.kategori])}<br><small>(${esc(item.jenisSuratCustom || item.jenisSurat)})</small>`
                : esc(labels[item.kategori] || item.kategori);

            return `
              <tr>
                <td style="text-align:center;">${idx + 1}</td>
                <td>${esc(item.nomor)}<br><small>${esc(formatDateID(item.tanggal))}</small></td>
                <td>${catDisplay}</td>
                <td>${esc(item.perihal)}${extra}</td>
                <td>${esc(item.asalTujuan || (s.sekolahTujuan || '-'))}</td>
                <td style="text-align:center;">${esc(item.status || '-')}</td>
              </tr>
            `;
          })
          .join('')
      : '<tr><td colspan="6" style="text-align:center;padding:18px;">Tidak ada data arsip pada filter yang dipilih.</td></tr>';

    return `
      <div class="official-paper">
        ${renderKopSurat(settings)}
        <div class="surat-judul-wrap">
          <div class="surat-judul">${esc(titleLabel)}</div>
          <div class="surat-nomor">Dicetak tanggal: ${esc(formatDateID(new Date().toISOString().slice(0, 10)))} • Total: ${letters.length} arsip</div>
        </div>

        <table class="agenda-print-table">
          <thead>
            <tr>
              <th style="width:32px;">No</th>
              <th style="width:140px;">No. Surat &amp; Tgl</th>
              <th style="width:105px;">Kategori</th>
              <th>Perihal &amp; Keterangan</th>
              <th style="width:135px;">Asal / Tujuan</th>
              <th style="width:75px;">Status</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>

        ${renderSignatureBlock(settings, new Date().toISOString().slice(0, 10))}
      </div>
    `;
  }

  global.ArsipTemplates = {
    formatDateID,
    buildOfficialLetterHTML,
    buildAgendaReportHTML
  };
})(window);
