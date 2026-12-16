import React, { useState, useRef } from 'react';
import {
  UploadCloud,
  Table2,
  Database,
  Play,
  Download,
  CheckCircle2,
  Search,
  Terminal,
  ArrowRight,
  School,
  Info,
  Lock,
  Unlock,
  KeyRound,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertTriangle,
  FileSpreadsheet,
  FileText,
  PlusCircle,
  X,
} from 'lucide-react';
import {
  inspectTableRows,
  runCustomSqliteQuery,
  extractSchoolProfileFromArkas,
} from '../services/arkasSqliteService';
import { downloadArkasBkuExcelTemplate } from '../services/arkasExcelService';
import { formatRupiah } from '../utils/terbilang';

const REQUIRED_PIN = 'siapbos123';

export default function SqliteInspectorTab({
  sqliteDb,
  sqliteFileInfo,
  tables,
  bkuList,
  excelPreview,
  pdfPreview,
  inspectorNotice,
  onClearNotice,
  onLoadFileBuffer,
  onAddManualBku,
  onImportSchoolProfile,
  onGoToBkuTab,
}) {
  // State Pengaman PIN ("siapbos123") untuk Modul 1: Pembaca SQLite & Table Inspector
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [pinError, setPinError] = useState('');

  const [selectedTable, setSelectedTable] = useState(tables[0]?.name || '');
  const [rowLimit, setRowLimit] = useState(10);
  const [isDragging, setIsDragging] = useState(false);
  const [customSql, setCustomSql] = useState(
    'SELECT no_bukti, tanggal_transaksi, kode_rekening, uraian, saldo, sumber_dana FROM kas_umum LIMIT 10;'
  );
  const [customResult, setCustomResult] = useState(null);
  const [sqlError, setSqlError] = useState('');
  const [tableFilter, setTableFilter] = useState('');
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualBku, setManualBku] = useState({
    no_bpu: 'BPU-01',
    tanggal_transaksi: new Date().toISOString().slice(0, 10),
    kode_rekening: '5.1.02.01.01.0024',
    nama_kegiatan: '03.03 Pelaksanaan Administrasi Kegiatan Sekolah',
    uraian: '',
    volume: 1,
    satuan: 'Paket',
    harga_satuan: 0,
    nominal: 0,
    ppn: 0,
    pph22: 0,
    pph23: 0,
    pajak_daerah: 0,
    sumber_dana: 'BOSP Reguler',
  });
  const fileInputRef = useRef(null);

  const handleVerifyPin = (e) => {
    e.preventDefault();
    if (pinInput.trim() === REQUIRED_PIN) {
      setIsUnlocked(true);
      setPinError('');
      setPinInput('');
    } else {
      setPinError('PIN Pengaman salah! Akses ke Modul Pembaca SQLite & Table Inspector ditolak.');
    }
  };

  if (!isUnlocked) {
    return (
      <div className="max-w-xl mx-auto my-6 rounded-3xl border-2 border-amber-300/80 bg-gradient-to-b from-[#fffdf8] via-[#fcf6e6] to-[#f8eed2] shadow-xl overflow-hidden">
        <div className="luxury-header-shimmer border-b border-amber-300/80 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-amber-800" />
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#16233b]">
              Proteksi Keamanan Modul 1 — SQLite & Impor BKU ARKAS
            </span>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#16233b] text-amber-300 border border-amber-400/50">
            Terkunci PIN
          </span>
        </div>

        <div className="p-8 text-center space-y-6">
          <div className="mx-auto w-28 h-28 rounded-full bg-white p-2 shadow-lg border-2 border-amber-400/80 flex items-center justify-center relative">
            <img
              src="./logo-siapbosku.gif"
              onError={(e) => {
                e.currentTarget.src = './logo-siapbosku.png';
              }}
              alt="Logo SiapBosKu"
              className="w-full h-full object-contain drop-shadow"
            />
            <div className="absolute -bottom-1 -right-1 w-9 h-9 rounded-full bg-[#16233b] text-amber-300 border-2 border-amber-300 flex items-center justify-center shadow-md">
              <Lock className="w-4 h-4" />
            </div>
          </div>

          <div className="space-y-2 max-w-md mx-auto">
            <h2 className="text-xl font-extrabold text-[#16233b]">
              Pembaca Database ARKAS & Impor BKU
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Menu ini digunakan untuk memuat file database ARKAS (<code className="font-mono">.db</code> /{' '}
              <code className="font-mono">.sqlite</code>), mengimpor Excel/CSV BKU ARKAS 4, dan menginspeksi
              struktur tabel sebelum disinkronkan ke Cloud Neon. Masukkan <strong>PIN Pengaman</strong> untuk membuka akses.
            </p>
          </div>

          <form onSubmit={handleVerifyPin} className="max-w-sm mx-auto space-y-4">
            <div className="relative">
              <KeyRound className="w-4 h-4 text-amber-700 absolute left-3.5 top-3.5" />
              <input
                type={showPin ? 'text' : 'password'}
                autoFocus
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  if (pinError) setPinError('');
                }}
                placeholder="Masukkan PIN Pengaman..."
                className="w-full pl-10 pr-10 py-3 text-sm font-mono font-bold tracking-widest text-center rounded-xl border-2 border-amber-300 bg-white focus:border-amber-600 focus:ring-4 focus:ring-amber-500/15 outline-none transition"
              />
              <button
                type="button"
                onClick={() => setShowPin(!showPin)}
                className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-700"
              >
                {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {pinError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold flex items-center justify-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{pinError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#16233b] via-[#1f3154] to-[#16233b] hover:from-[#1f3154] hover:to-[#29406b] text-amber-200 border border-amber-400/60 text-xs font-bold shadow-md transition"
              >
                <Unlock className="w-4 h-4 text-amber-400" />
                Buka Modul SQLite & Impor
              </button>
              <button
                type="button"
                onClick={onGoToBkuTab}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-amber-400/80 bg-white/80 hover:bg-amber-50 text-[#16233b] text-xs font-bold transition"
              >
                Lanjut ke Pengelompokan SPJ
                <ArrowRight className="w-3.5 h-3.5 text-amber-700" />
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  const activeTableName =
    selectedTable && tables.some((t) => t.name === selectedTable)
      ? selectedTable
      : tables[0]?.name || '';

  const activeTableMeta = tables.find((t) => t.name === activeTableName) || null;
  const previewData =
    sqliteDb && activeTableName
      ? inspectTableRows(sqliteDb, activeTableName, rowLimit, 0)
      : { columns: [], rows: [], total: 0 };

  const detectedProfile = sqliteDb ? extractSchoolProfileFromArkas(sqliteDb) : null;

  const handleFileChange = async (file) => {
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      await onLoadFileBuffer(buffer, file.name, file.size);
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      await handleFileChange(file);
    }
  };

  const handleExecuteCustomSql = (e) => {
    e.preventDefault();
    if (!sqliteDb || !customSql.trim()) return;
    setSqlError('');
    try {
      const res = runCustomSqliteQuery(sqliteDb, customSql);
      setCustomResult(res);
    } catch (err) {
      setSqlError(err.message || 'Gagal menjalankan kueri SQL.');
      setCustomResult(null);
    }
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    if (!manualBku.uraian.trim() || Number(manualBku.nominal) <= 0) return;
    await onAddManualBku({
      ...manualBku,
      id_item: `MANUAL-${Date.now()}`,
      volume: Number(manualBku.volume) || 1,
      harga_satuan: Number(manualBku.harga_satuan) || Number(manualBku.nominal),
      nominal: Number(manualBku.nominal) || 0,
      ppn: Number(manualBku.ppn) || 0,
      pph21: 0,
      pph22: Number(manualBku.pph22) || 0,
      pph23: Number(manualBku.pph23) || 0,
      pajak_daerah: Number(manualBku.pajak_daerah) || 0,
    });
    setManualBku((prev) => ({
      ...prev,
      uraian: '',
      nominal: 0,
      harga_satuan: 0,
    }));
    setShowManualForm(false);
  };

  const filteredTables = tables.filter((t) =>
    t.name.toLowerCase().includes(tableFilter.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Baris Status Modul Terbuka & Tombol Kunci Kembali */}
      <div className="rounded-2xl border border-amber-300/80 bg-gradient-to-r from-[#fffdf7] via-[#fbf3dc] to-[#fffdf7] px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
            <Unlock className="w-3.5 h-3.5 text-emerald-700" />
            Akses PIN Terverifikasi
          </span>
          <span className="text-slate-700 font-medium">
            Unggah file PDF Output ARKAS 4 (<code className="font-mono">.pdf</code> RKAS / BKU), Excel/CSV (<code className="font-mono">.xlsx</code>), atau SQLite (<code className="font-mono">.db</code>) ke Cloud Neon.
          </span>
        </div>
        <button
          type="button"
          onClick={() => setIsUnlocked(false)}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#16233b] hover:bg-[#223559] text-amber-200 border border-amber-400/50 text-xs font-bold transition shadow-sm"
        >
          <Lock className="w-3.5 h-3.5 text-amber-400" />
          Kunci Kembali Modul Ini
        </button>
      </div>

      {/* Notifikasi Diagnostik (Sukses / Error / Deteksi Enkripsi SQLCipher pada arkas.db) */}
      {inspectorNotice && (
        <div
          className={`rounded-2xl border-2 p-4 shadow-sm flex items-start justify-between gap-3 ${
            inspectorNotice.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : inspectorNotice.type === 'encrypted'
              ? 'bg-amber-50 border-amber-400 text-amber-950'
              : inspectorNotice.type === 'warning'
              ? 'bg-amber-50 border-amber-300 text-amber-900'
              : inspectorNotice.type === 'info'
              ? 'bg-blue-50 border-blue-300 text-blue-950'
              : 'bg-red-50 border-red-300 text-red-900'
          }`}
        >
          <div className="flex items-start gap-3">
            {inspectorNotice.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            )}
            <div className="text-xs space-y-1.5 leading-relaxed">
              <div className="font-extrabold text-sm">{inspectorNotice.title}</div>
              <p>{inspectorNotice.message}</p>
              {inspectorNotice.type === 'encrypted' && (
                <div className="mt-2 p-3 rounded-xl bg-white/85 border border-amber-300 space-y-1.5 text-slate-700">
                  <div className="font-bold text-[#16233b]">
                    Cara Resmi Memasukkan Data ARKAS 4 ke SiapBosKu (Langsung via PDF!):
                  </div>
                  <ol className="list-decimal list-inside space-y-1">
                    <li>
                      Buka aplikasi <strong>ARKAS 4</strong> → cetak/unduh <strong>Kertas Kerja RKAS (PDF)</strong> atau Laporan <strong>BKU (PDF)</strong> langsung dari aplikasi ARKAS 4.
                    </li>
                    <li>
                      Tarik &amp; lepas file <code className="font-mono">.pdf</code> tersebut langsung ke kotak upload di bawah — SiapBosKu membaca seluruh halaman PDF &amp; menyinkronkannya otomatis ke database Cloud Neon!
                    </li>
                    <li>
                      Atau unggah file Excel/CSV (<code className="font-mono">.xlsx</code> / <code className="font-mono">.csv</code>) atau gunakan tombol <strong>Input Manual</strong>.
                    </li>
                  </ol>
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClearNotice}
            className="p-1 rounded-lg hover:bg-black/5 shrink-0"
            title="Tutup pesan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Bagian Atas: Drag & Drop File (SQLite .db atau Excel/CSV BKU) + Panel Aksi */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`lg:col-span-2 rounded-2xl border-2 border-dashed p-6 transition cursor-pointer flex flex-col sm:flex-row items-center gap-5 ${
            isDragging
              ? 'border-amber-600 bg-amber-50/70'
              : 'border-amber-300 hover:border-amber-500 bg-white/95'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.xlsx,.xls,.csv,.db,.sqlite,.sqlite3,.arkas,*/*"
            onChange={(e) => handleFileChange(e.target.files?.[0])}
            className="hidden"
          />
          <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-700 shrink-0">
            <UploadCloud className="w-8 h-8" />
          </div>
          <div className="space-y-1.5 text-center sm:text-left flex-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
              ARKAS 4 PDF Reader (RKAS &amp; BKU) + Excel/CSV + SQLite → Cloud Neon
            </div>
            <h3 className="text-base font-bold text-[#16233b]">
              Tarik &amp; Lepas File PDF Output ARKAS 4 (<code className="font-mono">.pdf</code>), Excel (<code className="font-mono">.xlsx</code>/<code className="font-mono">.csv</code>), atau SQLite (<code className="font-mono">.db</code>)
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Mendukung langsung file cetak PDF dari ARKAS 4 (<strong>Kertas Kerja RKAS</strong> maupun <strong>Buku Kas Umum / BKU</strong>), file Excel/CSV, serta file SQLite tidak terenkripsi. Seluruh data otomatis disinkronkan ke database Cloud Neon.
            </p>
          </div>
        </div>

        {/* Panel Status & Aksi Template Excel / Tambah Manual */}
        <div className="rounded-2xl border border-amber-200/90 bg-white/95 p-5 flex flex-col justify-between space-y-4 shadow-sm">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Status Data BKU Cloud Neon
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                <Database className="w-3.5 h-3.5" />
                {bkuList.length} Item
              </span>
            </div>
            <div className="mt-2 font-bold text-sm text-[#16233b] truncate">
              {sqliteFileInfo?.name || 'Menunggu unggahan file / input data'}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {pdfPreview
                ? `${pdfPreview.docLabel}: ${pdfPreview.extractedBku.length} item (${pdfPreview.totalPages} hal)`
                : tables.length > 0
                ? `${tables.length} Tabel SQLite dimuat`
                : excelPreview
                ? `Excel: ${excelPreview.extractedBku.length} baris BKU`
                : `${bkuList.length} baris tersimpan di Cloud Neon`}
            </div>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={downloadArkasBkuExcelTemplate}
              className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-[#16233b] via-[#223559] to-[#16233b] hover:from-[#1f3154] hover:to-[#2b436e] text-amber-200 border border-amber-400/50 text-xs font-bold shadow-sm transition"
            >
              <Download className="w-4 h-4 text-amber-400" />
              Unduh Template Excel BKU (.xlsx)
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setShowManualForm((v) => !v)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-amber-300 hover:bg-amber-50 text-slate-700 text-xs font-semibold transition"
              >
                <PlusCircle className="w-3.5 h-3.5 text-amber-700" />
                Input Manual
              </button>
              <button
                type="button"
                onClick={onGoToBkuTab}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
              >
                Kelola SPJ ({bkuList.length})
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Form Input Manual BKU ke Cloud Neon */}
      {showManualForm && (
        <form
          onSubmit={handleManualSubmit}
          className="rounded-2xl border-2 border-amber-300 bg-white p-5 space-y-4 text-xs shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-amber-200 pb-2.5">
            <h3 className="text-sm font-extrabold text-[#16233b] flex items-center gap-2">
              <PlusCircle className="w-4 h-4 text-amber-700" />
              Tambah Transaksi Pengeluaran BKU Manual ke Cloud Neon
            </h3>
            <button
              type="button"
              onClick={() => setShowManualForm(false)}
              className="text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="font-bold text-slate-700 block mb-1">Nomor BPU / Bukti *</label>
              <input
                type="text"
                required
                value={manualBku.no_bpu}
                onChange={(e) => setManualBku({ ...manualBku, no_bpu: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">Tanggal Transaksi *</label>
              <input
                type="date"
                required
                value={manualBku.tanggal_transaksi}
                onChange={(e) => setManualBku({ ...manualBku, tanggal_transaksi: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">Kode Rekening *</label>
              <input
                type="text"
                required
                value={manualBku.kode_rekening}
                onChange={(e) => setManualBku({ ...manualBku, kode_rekening: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">Sumber Dana</label>
              <select
                value={manualBku.sumber_dana}
                onChange={(e) => setManualBku({ ...manualBku, sumber_dana: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="BOSP Reguler">BOSP Reguler</option>
                <option value="BOSP Kinerja">BOSP Kinerja</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="font-bold text-slate-700 block mb-1">Uraian Belanja *</label>
              <input
                type="text"
                required
                placeholder="Contoh: Belanja Kertas HVS F4 70gr"
                value={manualBku.uraian}
                onChange={(e) => setManualBku({ ...manualBku, uraian: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">Volume &amp; Satuan</label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min="1"
                  value={manualBku.volume}
                  onChange={(e) => {
                    const vol = Number(e.target.value) || 1;
                    setManualBku((prev) => ({
                      ...prev,
                      volume: vol,
                      nominal: vol * (Number(prev.harga_satuan) || 0),
                    }));
                  }}
                  className="w-20 px-2 py-2 rounded-lg border border-slate-300 text-center"
                />
                <input
                  type="text"
                  value={manualBku.satuan}
                  onChange={(e) => setManualBku({ ...manualBku, satuan: e.target.value })}
                  className="flex-1 px-2.5 py-2 rounded-lg border border-slate-300"
                />
              </div>
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">Total Nilai Pengeluaran (Rp) *</label>
              <input
                type="number"
                required
                min="1"
                value={manualBku.nominal}
                onChange={(e) => {
                  const nom = Number(e.target.value) || 0;
                  const vol = Number(manualBku.volume) || 1;
                  setManualBku({
                    ...manualBku,
                    nominal: nom,
                    harga_satuan: vol > 0 ? Math.round(nom / vol) : nom,
                  });
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono font-bold"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowManualForm(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-semibold"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-sm"
            >
              Simpan Transaksi ke Neon
            </button>
          </div>
        </form>
      )}

      {/* Pratinjau Hasil Pembacaan PDF Output ARKAS 4 (Kertas Kerja RKAS / BKU PDF) */}
      {pdfPreview && (
        <div className="space-y-4">
          {/* Ringkasan Profil Sekolah & Total PDF yang Terekstrak */}
          <div className="rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-[#fffdf8] via-[#fbf2d8] to-[#fffdf8] p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-amber-200/80 pb-3 mb-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-[#16233b] text-amber-300 border border-amber-400/60">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                    {pdfPreview.docLabel} • {pdfPreview.totalPages} Halaman
                  </div>
                  <h3 className="text-sm font-extrabold text-[#16233b]">
                    {pdfPreview.profil?.nama_sekolah || 'Satuan Pendidikan'} (NPSN:{' '}
                    {pdfPreview.profil?.npsn || '-'}) — TA {pdfPreview.profil?.tahun_anggaran || '-'}
                  </h3>
                </div>
              </div>
              <div className="flex items-center gap-4 text-right">
                <div>
                  <div className="text-[11px] text-slate-500">Item Belanja Tersinkron</div>
                  <div className="text-base font-extrabold text-[#16233b]">
                    {pdfPreview.extractedBku.length} Baris
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Total Nilai Anggaran</div>
                  <div className="text-base font-extrabold text-emerald-700 font-mono">
                    {formatRupiah(pdfPreview.totalNominal)}
                  </div>
                </div>
              </div>
            </div>

            {pdfPreview.profil && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-white/85 rounded-xl p-3 border border-amber-200/80">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Kepala Sekolah</div>
                  <div className="font-bold text-slate-900 mt-0.5">{pdfPreview.profil.nama_kepsek || '-'}</div>
                  <div className="font-mono text-[11px] text-slate-500">
                    NIP: {pdfPreview.profil.nip_kepsek || '-'}
                  </div>
                </div>
                <div className="bg-white/85 rounded-xl p-3 border border-amber-200/80">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Bendahara Sekolah</div>
                  <div className="font-bold text-slate-900 mt-0.5">{pdfPreview.profil.nama_bendahara || '-'}</div>
                  <div className="font-mono text-[11px] text-slate-500">
                    NIP: {pdfPreview.profil.nip_bendahara || '-'}
                  </div>
                </div>
                <div className="bg-white/85 rounded-xl p-3 border border-amber-200/80">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Komite &amp; Alamat</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    Komite: {pdfPreview.profil.nama_komite || '-'}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate" title={pdfPreview.profil.alamat}>
                    {pdfPreview.profil.alamat || '-'}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Table Inspector untuk Hasil Ekstraksi PDF */}
          <div className="rounded-2xl border border-amber-200/90 bg-white overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-amber-200/70 bg-amber-50/40 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Table2 className="w-5 h-5 text-amber-700" />
                <div>
                  <h3 className="text-sm font-bold text-[#16233b]">
                    PDF Table Inspector — {pdfPreview.extractedBku.length} Rincian Item Belanja Tersinkron ke Neon
                  </h3>
                  <p className="text-xs text-slate-500">
                    Menampilkan {Math.min(rowLimit, pdfPreview.extractedBku.length)} dari total{' '}
                    {pdfPreview.extractedBku.length} rincian komponen belanja ARKAS 4
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 font-medium">Tampilkan:</span>
                {[10, 25, 50, pdfPreview.extractedBku.length].map((lim, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setRowLimit(lim)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                      rowLimit === lim
                        ? 'bg-[#16233b] text-amber-300'
                        : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {idx === 3 ? 'Semua' : `${lim} Baris`}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto max-h-[480px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-mono">
                    <th className="py-2.5 px-3 border-r border-slate-200 w-12 text-center">No</th>
                    <th className="py-2.5 px-3 border-r border-slate-200 whitespace-nowrap">Kode Rekening</th>
                    <th className="py-2.5 px-3 border-r border-slate-200 whitespace-nowrap">Kode Keg</th>
                    <th className="py-2.5 px-3 border-r border-slate-200">Uraian Komponen &amp; Kegiatan</th>
                    <th className="py-2.5 px-3 border-r border-slate-200 whitespace-nowrap">Sumber Dana</th>
                    <th className="py-2.5 px-3 border-r border-slate-200 whitespace-nowrap">Jenis</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">Jumlah (Rp)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {pdfPreview.extractedBku.slice(0, rowLimit).map((item, idx) => (
                    <tr key={item.id_item || idx} className="hover:bg-amber-50/40">
                      <td className="py-2 px-3 border-r border-slate-100 text-center font-mono text-slate-500">
                        {item.no_urut || idx + 1}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-100 font-mono text-slate-800 whitespace-nowrap">
                        {item.kode_rekening}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-100 font-mono text-slate-700 whitespace-nowrap">
                        {item.kode_kegiatan || '-'}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-100">
                        <div className="font-semibold text-slate-900">{item.uraian}</div>
                        <div className="text-[11px] text-slate-500 truncate max-w-md">{item.nama_kegiatan}</div>
                      </td>
                      <td className="py-2 px-3 border-r border-slate-100 whitespace-nowrap font-semibold text-blue-800">
                        {item.sumber_dana}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-100 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            item.jenis_belanja === 'Belanja Modal'
                              ? 'bg-purple-100 text-purple-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {item.jenis_belanja}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                        {formatRupiah(item.nominal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Pratinjau Hasil Impor Excel / CSV BKU */}
      {excelPreview && (
        <div className="rounded-2xl border border-amber-200/90 bg-white overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-amber-200/70 bg-amber-50/40 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
              <div>
                <h3 className="text-sm font-bold text-[#16233b]">
                  Pratinjau Impor Excel/CSV ({excelPreview.sheetName}) — {excelPreview.extractedBku.length} Transaksi BKU Tersinkron
                </h3>
                <p className="text-xs text-slate-500">
                  Menampilkan 10 baris pertama dari {excelPreview.totalRows} baris di file
                </p>
              </div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-mono">
                  <th className="py-2.5 px-3 border-r border-slate-200 w-10 text-center">#</th>
                  {excelPreview.columns.map((col) => (
                    <th key={col} className="py-2.5 px-3 border-r border-slate-200 whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {excelPreview.rawPreview.map((row, idx) => (
                  <tr key={idx} className="hover:bg-amber-50/40">
                    <td className="py-2 px-3 border-r border-slate-100 text-center font-mono text-slate-400">
                      {idx + 1}
                    </td>
                    {excelPreview.columns.map((col) => (
                      <td key={col} className="py-2 px-3 border-r border-slate-100 font-mono text-slate-700 max-w-xs truncate">
                        {String(row[col] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Banner Deteksi Profil Sekolah di SQLite */}
      {detectedProfile && (
        <div className="rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50/90 via-yellow-50/70 to-amber-50/90 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#16233b] text-amber-300 border border-amber-400/50">
              <School className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-amber-800">
                Profil Sekolah Terdeteksi di Database SQLite ARKAS
              </div>
              <div className="text-sm font-bold text-[#16233b]">
                {detectedProfile.nama_sekolah} (NPSN: {detectedProfile.npsn}) — TA {detectedProfile.tahun_anggaran}
              </div>
              <div className="text-xs text-slate-600">
                Kepsek: {detectedProfile.nama_kepsek} • Bendahara: {detectedProfile.nama_bendahara}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onImportSchoolProfile(detectedProfile)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#16233b] hover:bg-[#23375c] text-amber-200 border border-amber-400/50 text-xs font-bold shadow-sm transition"
          >
            <Database className="w-3.5 h-3.5 text-amber-400" />
            Sinkronkan Profil Sekolah ke Cloud Neon
          </button>
        </div>
      )}

      {/* Bagian Utama: Daftar Seluruh Tabel & Table Inspector (10 Baris Pertama) untuk file SQLite */}
      {sqliteDb && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Sidebar Daftar Tabel */}
          <div className="lg:col-span-3 rounded-2xl border border-amber-200/80 bg-white/95 overflow-hidden flex flex-col shadow-sm">
            <div className="p-4 border-b border-amber-200/70 bg-amber-50/40">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#16233b] flex items-center gap-1.5">
                  <Database className="w-4 h-4 text-amber-700" />
                  Daftar Tabel ({tables.length})
                </h3>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={tableFilter}
                  onChange={(e) => setTableFilter(e.target.value)}
                  placeholder="Cari nama tabel..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-amber-300/80 focus:border-amber-600 outline-none bg-white"
                />
              </div>
            </div>

            <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
              {filteredTables.map((t) => {
                const isSelected = t.name === activeTableName;
                return (
                  <button
                    key={t.name}
                    type="button"
                    onClick={() => setSelectedTable(t.name)}
                    className={`w-full px-4 py-3 text-left flex items-center justify-between transition ${
                      isSelected
                        ? 'bg-amber-50/90 text-[#16233b] font-bold border-l-4 border-amber-600'
                        : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="truncate pr-2">
                      <div className="text-xs font-mono truncate">{t.name}</div>
                      <div className="text-[11px] text-slate-400 font-normal">
                        {t.columns.length} kolom
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        isSelected ? 'bg-[#16233b] text-amber-300' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {t.rowCount} baris
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Panel Table Inspector */}
          <div className="lg:col-span-9 space-y-6">
            <div className="rounded-2xl border border-amber-200/80 bg-white/95 overflow-hidden shadow-sm">
              <div className="px-5 py-4 border-b border-amber-200/70 bg-amber-50/40 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Table2 className="w-5 h-5 text-amber-700" />
                  <div>
                    <h3 className="text-sm font-bold text-[#16233b]">
                      Table Inspector:{' '}
                      <span className="font-mono text-amber-900 bg-amber-100/80 px-2 py-0.5 rounded border border-amber-300">
                        {activeTableName}
                      </span>
                    </h3>
                    <p className="text-xs text-slate-500">
                      Menampilkan {Math.min(rowLimit, previewData.rows.length)} dari total {previewData.total} baris untuk verifikasi struktur kolom ARKAS 4
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 font-medium">Tampilkan:</span>
                  {[10, 25, 50].map((lim) => (
                    <button
                      key={lim}
                      type="button"
                      onClick={() => setRowLimit(lim)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                        rowLimit === lim
                          ? 'bg-[#16233b] text-amber-300'
                          : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {lim} Baris
                    </button>
                  ))}
                </div>
              </div>

              {activeTableMeta && (
                <div className="px-5 py-3 bg-slate-50/80 border-b border-slate-200">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1">
                    <Info className="w-3.5 h-3.5 text-amber-600" />
                    Struktur Kolom Tabel ({activeTableMeta.columns.length} Kolom)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeTableMeta.columns.map((c) => (
                      <span
                        key={c.name}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-slate-200 text-xs font-mono text-slate-800"
                      >
                        {c.pk && (
                          <span className="text-[10px] font-bold px-1 rounded bg-amber-100 text-amber-800">
                            PK
                          </span>
                        )}
                        <span className="font-semibold">{c.name}</span>
                        <span className="text-[10px] text-slate-400">({c.type})</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="overflow-x-auto">
                {previewData.columns.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    Tidak ada kolom untuk ditampilkan.
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-mono">
                        <th className="py-2.5 px-3 border-r border-slate-200 w-10 text-center">#</th>
                        {previewData.columns.map((col) => (
                          <th key={col} className="py-2.5 px-3 border-r border-slate-200 whitespace-nowrap">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {previewData.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-amber-50/40">
                          <td className="py-2 px-3 border-r border-slate-100 text-center font-mono text-slate-400">
                            {rIdx + 1}
                          </td>
                          {previewData.columns.map((col) => (
                            <td
                              key={col}
                              className="py-2 px-3 border-r border-slate-100 font-mono text-slate-700 max-w-xs truncate"
                              title={String(row[col] ?? '')}
                            >
                              {row[col] === null || row[col] === undefined ? (
                                <span className="text-slate-300 italic">NULL</span>
                              ) : (
                                String(row[col])
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-amber-200/80 bg-white overflow-hidden shadow-sm">
              <div className="px-5 py-3.5 border-b border-slate-200 bg-[#16233b] text-white flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <Terminal className="w-4 h-4 text-amber-400" />
                  SQLite Query Runner (Uji Kueri Ekstraksi BKU ARKAS 4)
                </div>
                <span className="text-[11px] text-amber-200/70 font-mono">Read-Only Memory Execution</span>
              </div>
              <form onSubmit={handleExecuteCustomSql} className="p-4 space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={customSql}
                    onChange={(e) => setCustomSql(e.target.value)}
                    className="flex-1 font-mono text-xs px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-amber-600 outline-none"
                    placeholder="SELECT * FROM kas_umum LIMIT 10;"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#16233b] hover:bg-[#23375c] text-amber-200 text-xs font-bold transition shrink-0"
                  >
                    <Play className="w-3.5 h-3.5 text-amber-400" />
                    Jalankan SQL
                  </button>
                </div>

                {sqlError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-mono">
                    {sqlError}
                  </div>
                )}

                {customResult && (
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-200 font-mono text-slate-700">
                          {customResult.columns.map((c) => (
                            <th key={c} className="py-2 px-3 border-r border-slate-200">
                              {c}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {customResult.rows.map((r, i) => (
                          <tr key={i} className="hover:bg-slate-50">
                            {customResult.columns.map((c) => (
                              <td key={c} className="py-2 px-3 border-r border-slate-100 font-mono text-slate-700">
                                {String(r[c] ?? '')}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
