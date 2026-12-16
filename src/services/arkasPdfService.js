import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

// ============================================================================
// LAYANAN PEMBACA FILE PDF OUTPUT RESMI ARKAS 4 (Web / Browser Memory)
// Mendukung 2 format resmi ARKAS 4:
//   1. KERTAS KERJA RENCANA KEGIATAN DAN ANGGARAN SEKOLAH (RKAS)
//   2. BUKU KAS UMUM (BKU) PENATAUSAHAAN
// Menggunakan koordinat geometri (X, Y) dari pdfjs-dist agar angka terpotong
// baris maupun teks multi-baris di tabel sempit terbaca presisi 100%.
// ============================================================================

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const ALLOCATION_COLUMN_META = [
  { sumber_dana: 'BOSP Reguler', jenis_belanja: 'Belanja Operasi' },
  { sumber_dana: 'BOSP Reguler', jenis_belanja: 'Belanja Modal' },
  { sumber_dana: 'BOSP Daerah', jenis_belanja: 'Belanja Operasi' },
  { sumber_dana: 'BOSP Daerah', jenis_belanja: 'Belanja Modal' },
  { sumber_dana: 'BOSP Afirmasi', jenis_belanja: 'Belanja Operasi' },
  { sumber_dana: 'BOSP Afirmasi', jenis_belanja: 'Belanja Modal' },
  { sumber_dana: 'BOSP Kinerja', jenis_belanja: 'Belanja Operasi' },
  { sumber_dana: 'BOSP Kinerja', jenis_belanja: 'Belanja Modal' },
  { sumber_dana: 'SiLPA', jenis_belanja: 'Belanja Operasi' },
  { sumber_dana: 'SiLPA', jenis_belanja: 'Belanja Modal' },
  { sumber_dana: 'BOSP Lainnya', jenis_belanja: 'Belanja Operasi' },
  { sumber_dana: 'BOSP Lainnya', jenis_belanja: 'Belanja Modal' },
];

function parseIndoInt(str) {
  if (!str) return 0;
  const digits = String(str).replace(/[^\d]/g, '');
  return digits ? Number(digits) : 0;
}

function groupItemsByVisualLines(items, yTolerance = 3.5) {
  const sorted = [...items].sort((a, b) => a.topY - b.topY || a.x - b.x);
  const lines = [];
  for (const item of sorted) {
    if (!item.str || !item.str.trim()) continue;
    const last = lines[lines.length - 1];
    if (last && Math.abs(item.topY - last.topY) <= yTolerance) {
      last.items.push(item);
      last.topY = (last.topY * (last.items.length - 1) + item.topY) / last.items.length;
    } else {
      lines.push({ topY: item.topY, items: [item] });
    }
  }
  for (const line of lines) {
    line.items.sort((a, b) => a.x - b.x);
    line.text = line.items.map((it) => it.str.trim()).join(' ').replace(/\s+/g, ' ').trim();
  }
  return lines;
}

async function extractAllPdfPages(arrayBuffer) {
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer),
    standardFontDataUrl: './pdfjs/standard_fonts/',
    cMapUrl: './pdfjs/cmaps/',
    cMapPacked: true,
  });
  const pdf = await loadingTask.promise;
  const pages = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1.0 });
    const textContent = await page.getTextContent();
    const items = (textContent.items || [])
      .filter((it) => it.str && it.str.trim().length > 0)
      .map((it) => {
        const x = it.transform[4];
        const y = it.transform[5];
        const topY = viewport.height - y;
        return {
          str: it.str,
          x,
          topY,
          w: it.width || 0,
          centerX: x + (it.width || 0) / 2,
        };
      });

    pages.push({
      pageNum,
      width: viewport.width,
      height: viewport.height,
      items,
      lines: groupItemsByVisualLines(items),
    });
  }
  return pages;
}

function extractProfileFromRkasPages(pages) {
  const page1 = pages[0];
  const lastPage = pages[pages.length - 1];
  const profil = {
    nama_sekolah: '',
    npsn: '',
    alamat: '',
    kecamatan: '',
    kabupaten_kota: '',
    provinsi: '',
    tahun_anggaran: 2026,
    total_anggaran: 0,
    nama_kepsek: '',
    nip_kepsek: '',
    nama_bendahara: '',
    nip_bendahara: '',
    nama_komite: '',
    kota_ttd: 'Denpasar',
  };

  if (page1) {
    const fullTopText = page1.lines.map((l) => l.text).join('\n');
    const taMatch = fullTopText.match(/TAHUN\s+ANGGARAN\s*:\s*(\d{4})/i);
    if (taMatch) profil.tahun_anggaran = Number(taMatch[1]);

    // Baca label metadata Page 1 dengan toleransi koordinat Y (±5pt) agar label & nilai tidak terpisah
    const readRightValue = (labelRegex) => {
      const lbl = page1.items.find((it) => labelRegex.test(it.str.trim()));
      if (!lbl) return '';
      const rowItems = page1.items
        .filter((it) => Math.abs(it.topY - lbl.topY) <= 5 && it.x > lbl.x + 8)
        .sort((a, b) => a.x - b.x);
      return rowItems
        .map((it) => it.str.trim())
        .join(' ')
        .replace(/^:\s*/, '')
        .replace(/\s+/g, ' ')
        .trim();
    };

    const npsnVal = readRightValue(/^NPSN\b/i);
    if (npsnVal) profil.npsn = npsnVal.replace(/\D/g, '') || npsnVal;

    const namaVal = readRightValue(/^Nama Sekolah\b/i);
    if (namaVal) profil.nama_sekolah = namaVal;

    const alamatVal = readRightValue(/^Alamat\b/i);
    if (alamatVal) {
      profil.alamat = alamatVal;
      const kecMatch = alamatVal.match(/Kec\.\s*([^,]+)/i);
      if (kecMatch) profil.kecamatan = kecMatch[1].trim();
    }

    const kabVal = readRightValue(/^Kabupaten\b/i);
    if (kabVal) {
      profil.kabupaten_kota = kabVal;
      profil.kota_ttd = kabVal.replace(/^(Kota|Kabupaten|Kab\.)\s+/i, '').trim() || 'Denpasar';
    }

    const provVal = readRightValue(/^Provinsi\b/i);
    if (provVal) profil.provinsi = provVal;

    for (const line of page1.lines) {
      const txt = line.text;
      if (/Total Penerimaan/i.test(txt)) {
        const nums = txt.match(/[\d.]+/g);
        if (nums && nums.length > 0) {
          profil.total_anggaran = parseIndoInt(nums[nums.length - 1]);
        }
      }
    }

    // Fallback jika footer halaman 1 memuat NPSN & Nama Sekolah
    if (!profil.npsn || !profil.nama_sekolah) {
      const footerMatch = fullTopText.match(/NPSN\s*:\s*(\d+)\s*,\s*Nama Sekolah\s*:\s*(.+?)(?:\s+Halaman|$)/i);
      if (footerMatch) {
        if (!profil.npsn) profil.npsn = footerMatch[1].trim();
        if (!profil.nama_sekolah) profil.nama_sekolah = footerMatch[2].trim();
      }
    }
  }

  // Ekstraksi Tanda Tangan Komite, Kepala Sekolah, & Bendahara di halaman terakhir
  if (lastPage) {
    // Cari dari bawah agar tidak tertukar dengan header tabel atau baris "Jumlah" di atas halaman
    const revLines = [...lastPage.lines].reverse();
    const komiteHeader = revLines.find((l) => /Komite Sekolah|Kepala Sekolah|Bendahara Sekolah/i.test(l.text));
    const jumlahTotalLine = revLines.find((l) => /^Jumlah\b/i.test(l.text));
    const footerLine = revLines.find((l) => /Kertas Kerja\s*-\s*NPSN|Halaman\s+\d+\s+dari/i.test(l.text));

    let startSigY = lastPage.height * 0.65;
    if (komiteHeader) {
      startSigY = komiteHeader.topY - 22;
    } else if (jumlahTotalLine) {
      startSigY = jumlahTotalLine.topY + 10;
    }

    const endSigY = footerLine ? footerLine.topY - 5 : lastPage.height - 15;

    const sigItems = lastPage.items.filter((it) => it.topY > startSigY && it.topY < endSigY);
    const w = lastPage.width || 842;

    const leftLines = groupItemsByVisualLines(sigItems.filter((i) => i.centerX < w * 0.34)).map((l) => l.text);
    const midLines = groupItemsByVisualLines(
      sigItems.filter((i) => i.centerX >= w * 0.34 && i.centerX < w * 0.67)
    ).map((l) => l.text);
    const rightLines = groupItemsByVisualLines(sigItems.filter((i) => i.centerX >= w * 0.67)).map((l) => l.text);

    const filterRoleAndDate = (lines, roleRegex) =>
      lines.filter(
        (t) =>
          !roleRegex.test(t) &&
          !/^Kec\.|^Kota|^Kab\.|\d{2}\s+(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\s+\d{4}/i.test(
            t
          )
      );

    const komiteClean = filterRoleAndDate(leftLines, /Komite Sekolah/i);
    if (komiteClean.length > 0) {
      profil.nama_komite = komiteClean.join(' ').trim();
    }

    const kepsekClean = filterRoleAndDate(midLines, /Kepala Sekolah/i);
    const kepsekNipIdx = kepsekClean.findIndex((t) => /NIP/i.test(t));
    if (kepsekNipIdx !== -1) {
      profil.nip_kepsek = kepsekClean[kepsekNipIdx].replace(/^NIP\s*:?\s*/i, '').trim();
      profil.nama_kepsek = kepsekClean.slice(0, kepsekNipIdx).join(' ').trim();
    } else if (kepsekClean.length > 0) {
      profil.nama_kepsek = kepsekClean.join(' ').trim();
    }

    const bendClean = filterRoleAndDate(rightLines, /Bendahara Sekolah/i);
    const bendNipIdx = bendClean.findIndex((t) => /NIP/i.test(t));
    if (bendNipIdx !== -1) {
      profil.nip_bendahara = bendClean[bendNipIdx].replace(/^NIP\s*:?\s*/i, '').trim();
      profil.nama_bendahara = bendClean.slice(0, bendNipIdx).join(' ').trim();
    } else if (bendClean.length > 0) {
      profil.nama_bendahara = bendClean.join(' ').trim();
    }
  }

  return profil;
}

function detectRkasColumnLayout(page) {
  // Cari baris header "Kode Rekening", "Uraian Kegiatan", "Jumlah", dan "Belanja Operasi / Modal"
  // Penting: batasi pada pita Y yang sama (|deltaY| <= 40) agar tidak tertukar dengan "Jumlah" pada tabel A. PENERIMAAN!
  const kodeRekItem = page.items.find((it) => /Kode Rekening/i.test(it.str));
  if (!kodeRekItem) return null;

  const uraianItem = page.items.find(
    (it) =>
      Math.abs(it.topY - kodeRekItem.topY) <= 40 &&
      /Uraian Kegiatan|Uraian/i.test(it.str) &&
      it.x > kodeRekItem.x + 30
  );
  if (!uraianItem) return null;

  const jumlahItem = page.items.find(
    (it) =>
      Math.abs(it.topY - kodeRekItem.topY) <= 40 &&
      /^Jumlah$/i.test(it.str.trim()) &&
      it.x > uraianItem.x + 30
  );
  if (!jumlahItem) return null;

  const headerTopY = Math.min(kodeRekItem.topY, uraianItem.topY, jumlahItem.topY) - 18;
  // Cari batas bawah header berdasarkan sub-header Operasi / Modal
  const opModalItems = page.items.filter(
    (it) =>
      it.topY >= headerTopY &&
      it.topY <= headerTopY + 80 &&
      /^(?:Belanja\s+)?(Operasi|Modal)$/i.test(it.str.trim()) &&
      it.x > jumlahItem.x + 10
  );

  // Urutkan 12 kolom alokasi berdasarkan X
  const sortedOpModal = [...opModalItems].sort((a, b) => a.centerX - b.centerX);
  const headerBottomY =
    sortedOpModal.length > 0
      ? Math.max(...sortedOpModal.map((it) => it.topY)) + 5
      : Math.max(kodeRekItem.topY, uraianItem.topY, jumlahItem.topY) + 28;

  // Kelompokkan 12 centerX (Operasi/Modal)
  const allocCenters = [];
  for (const item of sortedOpModal) {
    const last = allocCenters[allocCenters.length - 1];
    if (!last || Math.abs(item.centerX - last) > 10) {
      allocCenters.push(item.centerX);
    }
  }

  // Ambil item isi tabel pada halaman ini untuk mendeteksi batas kiri sebenarnya dari kolom left-aligned
  // (karena teks header di PDF ARKAS rata-tengah sedangkan teks isi rata-kiri!)
  const footerItem = page.items.find((it) => /Kertas Kerja\s*-\s*NPSN|Halaman\s+\d+\s+dari/i.test(it.str));
  const bodyLimitY = footerItem ? footerItem.topY - 6 : page.height - 18;
  const sampleBody = page.items.filter((it) => it.topY > headerBottomY && it.topY < bodyLimitY);

  const rekSamples = sampleBody.filter((it) => /^\d\.\d\.\d{2}\./.test(it.str.trim()));
  const kegSamples = sampleBody.filter(
    (it) =>
      /^\d{2}\.(\d{2}\.)?(\d{2}\.)?$/.test(it.str.trim()) &&
      it.x > kodeRekItem.x + 15 &&
      it.x < uraianItem.x
  );

  const kodeKegItem = page.items.find(
    (it) =>
      it.topY >= headerTopY &&
      it.topY <= headerBottomY &&
      it.x > kodeRekItem.x + 25 &&
      it.x < uraianItem.x - 10 &&
      /(Kode|Kegiatan)/i.test(it.str)
  );

  const xKodeRek =
    rekSamples.length > 0
      ? Math.min(...rekSamples.map((it) => it.x)) - 3
      : kodeRekItem.x - 14;

  const xKodeKeg =
    kegSamples.length > 0
      ? Math.min(...kegSamples.map((it) => it.x)) - 3
      : kodeKegItem
      ? kodeKegItem.x - 10
      : xKodeRek + 70;

  const uraianSamples = sampleBody.filter(
    (it) =>
      it.x > xKodeKeg + 22 &&
      it.x < jumlahItem.x - 15 &&
      !/^\d{2}\.(\d{2}\.)?(\d{2}\.)?$/.test(it.str.trim())
  );

  const xUraian =
    uraianSamples.length > 0
      ? Math.min(...uraianSamples.map((it) => it.x)) - 4
      : kodeKegItem
      ? kodeKegItem.x + kodeKegItem.w + 4
      : uraianItem.x - 55;

  const allocWidth = allocCenters.length >= 2 ? allocCenters[1] - allocCenters[0] : 34;
  const alloc0LeftEdge = allocCenters.length > 0 ? allocCenters[0] - allocWidth / 2 : jumlahItem.x + 35;
  const xJumlah = Math.min(jumlahItem.x - 16, alloc0LeftEdge - 54);

  return {
    headerBottomY,
    xKodeRek,
    xKodeKeg,
    xUraian,
    xJumlah,
    jumlahCenterX: jumlahItem.centerX,
    allocCenters,
  };
}

function parseKertasKerjaRkasPages(pages, fileName) {
  const profil = extractProfileFromRkasPages(pages);
  const tahunAnggaran = profil.tahun_anggaran || 2026;

  let cachedLayout = null;
  const logicalRows = [];

  for (const page of pages) {
    const detected = detectRkasColumnLayout(page);
    if (detected) cachedLayout = detected;
    if (!cachedLayout) continue;

    const layout = cachedLayout;
    const footerItem = page.items.find((it) => /Kertas Kerja\s*-\s*NPSN|Halaman\s+\d+\s+dari/i.test(it.str));
    const footerLimitY = footerItem ? footerItem.topY - 6 : page.height - 18;

    // Abaikan baris total "Jumlah" di halaman terakhir
    const totalRowLine =
      page.pageNum === pages.length
        ? page.lines.find((l) => l.topY > layout.headerBottomY && /^Jumlah\b/i.test(l.text))
        : null;
    const bottomLimitY = totalRowLine ? Math.min(footerLimitY, totalRowLine.topY - 4) : footerLimitY;

    const bodyItems = page.items.filter(
      (it) => it.topY > layout.headerBottomY && it.topY < bottomLimitY
    );
    const bodyLines = groupItemsByVisualLines(bodyItems, 3.2);

    // Hitung lebar tiap kolom alokasi & batas tepat antar kolom angka (Jumlah vs 12 kolom alokasi)
    const allocCenters = layout.allocCenters;
    const allocWidth =
      allocCenters.length >= 2 ? allocCenters[1] - allocCenters[0] : 34;
    const alloc0LeftEdge =
      allocCenters.length > 0 ? allocCenters[0] - allocWidth / 2 : layout.xJumlah + 60;

    const assignNumericColIdx = (itemCenterX) => {
      if (allocCenters.length === 0 || itemCenterX < alloc0LeftEdge) {
        return 0; // Kolom Jumlah
      }
      let bestIdx = 1;
      let bestDist = Infinity;
      for (let c = 0; c < allocCenters.length; c++) {
        const dist = Math.abs(itemCenterX - allocCenters[c]);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = c + 1;
        }
      }
      return bestIdx;
    };

    for (const line of bodyLines) {
      // Cek apakah ada nomor urut integer di kolom paling kiri
      const noUrutItems = line.items.filter((it) => it.x < layout.xKodeRek);
      const noUrutStr = noUrutItems.map((it) => it.str.trim()).join('');
      const hasNewNoUrut = /^\d+$/.test(noUrutStr);

      let currentRow;
      if (hasNewNoUrut) {
        currentRow = {
          noUrut: Number(noUrutStr),
          kodeRekParts: [],
          kodeKegParts: [],
          uraianParts: [],
          numCols: Array.from({ length: Math.max(13, allocCenters.length + 1) }, () => []),
          pageNum: page.pageNum,
        };
        logicalRows.push(currentRow);
      } else {
        currentRow = logicalRows[logicalRows.length - 1];
      }

      if (!currentRow) continue;

      for (const item of line.items) {
        if (item.x < layout.xKodeRek) continue; // sudah diproses sbg noUrut
        const txt = item.str.trim();
        if (!txt) continue;

        if (item.x < layout.xKodeKeg) {
          currentRow.kodeRekParts.push(txt);
        } else if (item.x < layout.xUraian) {
          currentRow.kodeKegParts.push(txt);
        } else if (item.x < layout.xJumlah) {
          currentRow.uraianParts.push(txt);
        } else {
          const colIdx = assignNumericColIdx(item.centerX);
          currentRow.numCols[colIdx].push(txt);
        }
      }
    }
  }

  // Konversi logicalRows menjadi struktur hierarkis + ekstrak leaf items
  let currentStandar = '';
  let currentProgram = '';
  let currentKegiatan = '';
  let currentNamaRekening = '';

  const allTableRows = [];
  const extractedItems = [];

  for (const row of logicalRows) {
    let kodeRek = row.kodeRekParts.join('').replace(/\s+/g, '').trim();
    let kodeKeg = row.kodeKegParts.join('').replace(/\s+/g, '').trim();
    const uraian = row.uraianParts.join(' ').replace(/\s+/g, ' ').trim();

    // Jika pdfjs menggabungkan Kode Rekening (mis. 5.1.02.01.01.0024) dan Kode Kegiatan (02.02.01.)
    // karena jarak antar kolom sangat rapat, pisahkan secara otomatis:
    if (kodeRek && !kodeKeg) {
      const splitMatch = kodeRek.match(/^(\d+\.\d+\.\d{2}\.\d{2}\.\d{2}\.\d{4})(\d{2}\.\d{2}\.\d{2}\.?)$/);
      if (splitMatch) {
        kodeRek = splitMatch[1];
        kodeKeg = splitMatch[2];
      }
    }

    // Gabungkan fragmen angka terpotong baris tanpa spasi (misal "210.262.64" + "8" => 210262648)
    const parsedNums = row.numCols.map((parts) => parseIndoInt(parts.join('')));
    const jumlah = parsedNums[0] || 0;

    // Identifikasi sumber dana & jenis belanja dari kolom alokasi [1..12]
    let sumberDana = 'BOSP Reguler';
    let jenisBelanja = kodeRek.startsWith('5.2.') ? 'Belanja Modal' : 'Belanja Operasi';
    for (let idx = 1; idx < parsedNums.length; idx++) {
      if (parsedNums[idx] > 0 && ALLOCATION_COLUMN_META[idx - 1]) {
        sumberDana = ALLOCATION_COLUMN_META[idx - 1].sumber_dana;
        jenisBelanja = ALLOCATION_COLUMN_META[idx - 1].jenis_belanja;
        break;
      }
    }

    allTableRows.push({
      no_urut: row.noUrut,
      kode_rekening: kodeRek,
      kode_kegiatan: kodeKeg,
      uraian,
      jumlah,
      sumber_dana: sumberDana,
      jenis_belanja: jenisBelanja,
      halaman: row.pageNum,
    });

    // Update konteks hierarki RKAS
    if (!kodeRek && kodeKeg) {
      const segs = kodeKeg.replace(/\.$/, '').split('.').filter(Boolean);
      if (segs.length === 1) currentStandar = uraian;
      else if (segs.length === 2) currentProgram = uraian;
      else if (segs.length >= 3) currentKegiatan = uraian;
      continue;
    }

    if (kodeRek) {
      // Baris sub-judul Kode Rekening (belum punya prefix "001. ", "002. ", dll.)
      const isLeafComponent = /^\d{2,4}\.\s+/.test(uraian);
      if (!isLeafComponent) {
        currentNamaRekening = uraian;
        continue;
      }

      if (jumlah > 0) {
        const cleanKodeKeg = kodeKeg.replace(/\.$/, '');
        const kegiatanLabel = [cleanKodeKeg, currentKegiatan || currentProgram || currentStandar]
          .filter(Boolean)
          .join(' - ');

        extractedItems.push({
          id_item: `RKAS-${tahunAnggaran}-${row.noUrut}`,
          no_bpu: `RKAS-${String(row.noUrut).padStart(3, '0')}`,
          no_urut: row.noUrut,
          tanggal_transaksi: `${tahunAnggaran}-01-01`,
          kode_rekening: kodeRek,
          nama_rekening: currentNamaRekening || 'Belanja Barang dan Jasa',
          kode_kegiatan: cleanKodeKeg,
          nama_kegiatan: kegiatanLabel || 'Kegiatan RKAS Sekolah',
          uraian,
          volume: 1,
          satuan: 'Paket',
          harga_satuan: jumlah,
          nominal: jumlah,
          ppn: 0,
          pph21: 0,
          pph22: 0,
          pph23: 0,
          pajak_daerah: 0,
          sumber_dana: sumberDana,
          jenis_belanja: jenisBelanja,
          jenis_dokumen_sumber: 'RKAS_PDF',
        });
      }
    }
  }

  if (extractedItems.length === 0) {
    throw new Error(
      `PDF "${fileName}" terdeteksi sebagai Kertas Kerja RKAS, namun tidak ditemukan item rincian belanja bernominal > 0.`
    );
  }

  const totalExtracted = extractedItems.reduce((acc, it) => acc + it.nominal, 0);

  return {
    docType: 'RKAS_KERTAS_KERJA',
    docLabel: 'Kertas Kerja RKAS ARKAS 4 (PDF)',
    fileName,
    totalPages: pages.length,
    profil,
    totalTableRows: allTableRows.length,
    previewColumns: ['no_urut', 'kode_rekening', 'kode_kegiatan', 'uraian', 'jumlah', 'sumber_dana', 'jenis_belanja'],
    rawPreview: allTableRows.slice(0, 15),
    allTableRows,
    extractedBku: extractedItems,
    totalNominal: totalExtracted,
  };
}

function parseBkuPdfPages(pages, fileName) {
  const profil = extractProfileFromRkasPages(pages);
  const extractedItems = [];
  const allRows = [];

  for (const page of pages) {
    const tglItem = page.items.find((it) => /^Tanggal$/i.test(it.str.trim()));
    const rekItem = page.items.find((it) => /Kode Rekening/i.test(it.str));
    const buktiItem = page.items.find((it) => /No\.?\s*Bukti/i.test(it.str));
    const uraianItem = page.items.find((it) => /^Uraian$/i.test(it.str.trim()));
    const keluarItem = page.items.find((it) => /Pengeluaran/i.test(it.str));
    const saldoItem = page.items.find((it) => /^Saldo$/i.test(it.str.trim()));

    if (!uraianItem || !keluarItem) continue;

    const headerY = Math.max(uraianItem.topY, keluarItem.topY) + 6;
    const xRek = rekItem ? rekItem.x - 5 : (tglItem?.x || 40) + 100;
    const xBukti = buktiItem ? buktiItem.x - 5 : xRek + 75;
    const xUraian = uraianItem.x - 8;
    const xKeluar = keluarItem.x - 15;
    const xSaldo = saldoItem ? saldoItem.x - 10 : keluarItem.x + 80;

    const bodyLines = page.lines.filter((l) => l.topY > headerY && !/Halaman\s+\d+|Jumlah/i.test(l.text));

    let cur = null;
    for (const line of bodyLines) {
      const leftText = line.items
        .filter((it) => it.x < xRek)
        .map((it) => it.str.trim())
        .join(' ');
      const dateMatch = leftText.match(/(\d{2})[-/](\d{2})[-/](\d{4})/);

      if (dateMatch) {
        cur = {
          tanggal: `${dateMatch[3]}-${dateMatch[2]}-${dateMatch[1]}`,
          kodeRek: [],
          noBukti: [],
          uraian: [],
          keluar: [],
        };
        allRows.push(cur);
      }
      if (!cur) continue;

      for (const it of line.items) {
        const txt = it.str.trim();
        if (!txt) continue;
        if (it.x >= xRek && it.x < xBukti) cur.kodeRek.push(txt);
        else if (it.x >= xBukti && it.x < xUraian) cur.noBukti.push(txt);
        else if (it.x >= xUraian && it.x < xKeluar) cur.uraian.push(txt);
        else if (it.x >= xKeluar && it.x < xSaldo) cur.keluar.push(txt);
      }
    }
  }

  allRows.forEach((r, idx) => {
    const nominal = parseIndoInt(r.keluar.join(''));
    const uraian = r.uraian.join(' ').replace(/\s+/g, ' ').trim();
    const noBukti = r.noBukti.join('').trim() || `BPU-${String(idx + 1).padStart(2, '0')}`;
    if (nominal <= 0 || !uraian) return;
    if (/terima dana|penerimaan|saldo awal|pergeseran|tarik tunai|pungut pajak|setor pajak/i.test(uraian)) {
      return;
    }

    extractedItems.push({
      id_item: `BKU-PDF-${idx + 1}-${noBukti}`,
      no_bpu: noBukti,
      no_urut: idx + 1,
      tanggal_transaksi: r.tanggal,
      kode_rekening: r.kodeRek.join('').trim() || '5.1.02.01.01.0024',
      nama_rekening: 'Belanja Barang dan Jasa',
      kode_kegiatan: '',
      nama_kegiatan: 'Penatausahaan BKU ARKAS 4',
      uraian,
      volume: 1,
      satuan: 'Paket',
      harga_satuan: nominal,
      nominal,
      ppn: 0,
      pph21: 0,
      pph22: 0,
      pph23: 0,
      pajak_daerah: 0,
      sumber_dana: 'BOSP Reguler',
      jenis_belanja: 'Belanja Operasi',
      jenis_dokumen_sumber: 'BKU_PDF',
    });
  });

  if (extractedItems.length === 0) {
    throw new Error(`Tidak ditemukan transaksi pengeluaran pada PDF BKU "${fileName}".`);
  }

  return {
    docType: 'BKU_ARKAS',
    docLabel: 'Buku Kas Umum (BKU) ARKAS 4 (PDF)',
    fileName,
    totalPages: pages.length,
    profil,
    totalTableRows: extractedItems.length,
    previewColumns: ['no_bpu', 'tanggal_transaksi', 'kode_rekening', 'uraian', 'nominal'],
    rawPreview: extractedItems.slice(0, 15),
    allTableRows: extractedItems,
    extractedBku: extractedItems,
    totalNominal: extractedItems.reduce((acc, it) => acc + it.nominal, 0),
  };
}

export async function parseArkasPdfBuffer(arrayBuffer, fileName = 'arkas.pdf') {
  const pages = await extractAllPdfPages(arrayBuffer);
  if (!pages || pages.length === 0) {
    throw new Error('File PDF kosong atau tidak dapat dibaca.');
  }

  const page1Text = pages[0].lines.map((l) => l.text).join(' ');
  const isKertasKerja =
    /KERTAS KERJA|RENCANA KEGIATAN DAN ANGGARAN SEKOLAH|BOSP REGULER/i.test(page1Text);
  const isBku = /BUKU KAS UMUM/i.test(page1Text) && /Pengeluaran/i.test(page1Text);

  if (isKertasKerja) {
    return parseKertasKerjaRkasPages(pages, fileName);
  }
  if (isBku) {
    return parseBkuPdfPages(pages, fileName);
  }

  // Fallback jika header halaman 1 berbeda namun memiliki kolom RKAS
  if (detectRkasColumnLayout(pages[0])) {
    return parseKertasKerjaRkasPages(pages, fileName);
  }

  throw new Error(
    `Format PDF "${fileName}" belum dikenali sebagai Kertas Kerja RKAS atau Buku Kas Umum (BKU) ARKAS 4.`
  );
}
