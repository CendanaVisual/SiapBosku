import * as XLSX from 'xlsx';

// ============================================================================
// LAYANAN IMPOR & TEMPLATE BKU ARKAS 4 VIA EXCEL (.xlsx / .xls) & CSV
// Solusi resmi & aman ketika file arkas.db desktop terenkripsi SQLCipher:
// Operator cukup mengunggah hasil ekspor/konversi BKU ARKAS ke Excel/CSV
// ============================================================================

function parseNumber(val) {
  if (typeof val === 'number' && !Number.isNaN(val)) return val;
  if (!val) return 0;
  const cleaned = String(val)
    .replace(/rp\.?/gi, '')
    .replace(/\s+/g, '')
    .replace(/\./g, '')
    .replace(/,/g, '.');
  const num = Number(cleaned);
  return Number.isNaN(num) ? 0 : num;
}

function normalizeDate(val) {
  if (!val) return '2027-01-15';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10);
  }
  // Excel serial date number
  if (typeof val === 'number' && val > 25000 && val < 80000) {
    const utcDays = Math.floor(val - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  const s = String(val).trim();
  // DD/MM/YYYY atau DD-MM-YYYY
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  // YYYY-MM-DD
  const ymd = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
  }
  return '2027-01-15';
}

function findColumnKey(rowKeys, patterns) {
  for (const pat of patterns) {
    const found = rowKeys.find((k) => pat.test(k.toLowerCase().trim()));
    if (found) return found;
  }
  return null;
}

export function parseArkasExcelOrCsvBuffer(arrayBuffer, fileName = 'bku.xlsx') {
  const workbook = XLSX.read(arrayBuffer, { type: 'array', cellDates: true });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('File Excel/CSV tidak memiliki sheet data.');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
  if (!rawRows || rawRows.length === 0) {
    throw new Error('Sheet pertama pada file Excel/CSV kosong.');
  }

  const keys = Object.keys(rawRows[0]);
  const colBpu = findColumnKey(keys, [/^no[._\s]*bpu/, /^no[._\s]*bukti/, /bukti/, /bpu/]);
  const colTgl = findColumnKey(keys, [/tanggal/, /tgl/]);
  const colRek = findColumnKey(keys, [/kode[._\s]*rek/, /kodering/, /rekening/]);
  const colKeg = findColumnKey(keys, [/kegiatan/, /program/]);
  const colUraian = findColumnKey(keys, [/uraian/, /keterangan/, /belanja/, /nama[._\s]*barang/]);
  const colVol = findColumnKey(keys, [/^vol/, /^qty/, /jumlah[._\s]*barang/]);
  const colSat = findColumnKey(keys, [/satuan/, /unit/]);
  const colHarga = findColumnKey(keys, [/harga[._\s]*satuan/, /harga/]);
  const colNominal = findColumnKey(keys, [
    /pengeluaran/,
    /kredit/,
    /nominal/,
    /jumlah/,
    /nilai/,
    /total/,
    /bruto/,
  ]);
  const colPpn = findColumnKey(keys, [/^ppn/]);
  const colPph21 = findColumnKey(keys, [/pph\s*21/]);
  const colPph22 = findColumnKey(keys, [/pph\s*22/]);
  const colPph23 = findColumnKey(keys, [/pph\s*23/]);
  const colPajakDaerah = findColumnKey(keys, [/pajak[._\s]*daerah/, /restoran/, /mamin/]);
  const colSumber = findColumnKey(keys, [/sumber[._\s]*dana/, /dana/]);

  const extracted = [];
  rawRows.forEach((r, idx) => {
    const uraian = String((colUraian ? r[colUraian] : '') || '').trim();
    const nominal = parseNumber(colNominal ? r[colNominal] : 0);
    const noBpuRaw = String((colBpu ? r[colBpu] : '') || '').trim();

    if (!uraian || nominal <= 0) return;

    // Lewati baris saldo awal / penerimaan / pungut atau setor pajak
    if (/saldo awal|penerimaan|terima dana|pergeseran|tarik tunai|pungut pajak|setor pajak|terima pajak/i.test(uraian)) {
      return;
    }

    const vol = parseNumber(colVol ? r[colVol] : 1) || 1;
    const harga = parseNumber(colHarga ? r[colHarga] : 0) || (vol > 0 ? Math.round(nominal / vol) : nominal);
    const noBpu = noBpuRaw || `BPU-${String(extracted.length + 1).padStart(2, '0')}`;

    extracted.push({
      id_item: `XLS-${Date.now()}-${idx + 1}`,
      no_bpu: noBpu,
      tanggal_transaksi: normalizeDate(colTgl ? r[colTgl] : ''),
      kode_rekening: String((colRek ? r[colRek] : '') || '5.1.02.01.01.0024').trim(),
      nama_rekening: 'Belanja Barang dan Jasa',
      kode_kegiatan: '',
      nama_kegiatan: String((colKeg ? r[colKeg] : '') || 'Kegiatan Operasional Sekolah').trim(),
      uraian,
      volume: vol,
      satuan: String((colSat ? r[colSat] : '') || 'Paket').trim(),
      harga_satuan: harga,
      nominal,
      ppn: parseNumber(colPpn ? r[colPpn] : 0),
      pph21: parseNumber(colPph21 ? r[colPph21] : 0),
      pph22: parseNumber(colPph22 ? r[colPph22] : 0),
      pph23: parseNumber(colPph23 ? r[colPph23] : 0),
      pajak_daerah: parseNumber(colPajakDaerah ? r[colPajakDaerah] : 0),
      sumber_dana: String((colSumber ? r[colSumber] : '') || 'BOSP Reguler').trim(),
    });
  });

  if (extracted.length === 0) {
    throw new Error(
      `Tidak ditemukan baris pengeluaran BKU yang valid pada "${fileName}". Pastikan ada kolom Uraian dan Pengeluaran/Nominal (> 0).`
    );
  }

  return {
    sheetName: firstSheetName,
    columns: keys,
    rawPreview: rawRows.slice(0, 10),
    totalRows: rawRows.length,
    extractedBku: extracted,
  };
}

export function downloadArkasBkuExcelTemplate() {
  const rows = [
    {
      'No. BPU': 'BPU-01',
      Tanggal: '2027-01-15',
      'Kode Rekening': '5.1.02.01.01.0024',
      Kegiatan: '03.03 Pelaksanaan Administrasi Kegiatan Sekolah',
      Uraian: 'Contoh: Belanja ATK Kertas HVS F4 (hapus/ganti baris ini dengan data BKU Anda)',
      Volume: 10,
      Satuan: 'Rim',
      'Harga Satuan': 58000,
      Pengeluaran: 580000,
      PPN: 0,
      'PPh 22': 0,
      'PPh 23': 0,
      'Pajak Daerah': 0,
      'Sumber Dana': 'BOSP Reguler',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'BKU_ARKAS');
  XLSX.writeFile(wb, 'Template_Impor_BKU_ARKAS_SiapBosKu.xlsx');
}
