import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { neon } from '@neondatabase/serverless';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function loadLocalEnv() {
  const envPath = path.join(rootDir, '.env');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf-8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function normalizeNeonUrl(rawUrl) {
  if (!rawUrl) return '';
  let cleaned = rawUrl.trim();
  if (cleaned.startsWith('psql ')) {
    cleaned = cleaned.replace(/^psql\s+/, '').trim();
  }
  if ((cleaned.startsWith("'") && cleaned.endsWith("'")) || (cleaned.startsWith('"') && cleaned.endsWith('"'))) {
    cleaned = cleaned.slice(1, -1);
  }
  try {
    const urlObj = new URL(cleaned);
    urlObj.searchParams.delete('channel_binding');
    return urlObj.toString();
  } catch {
    return cleaned;
  }
}

async function main() {
  loadLocalEnv();
  const rawUrl = process.env.VITE_NEON_DATABASE_URL || process.env.NEON_DATABASE_URL;
  if (!rawUrl) {
    console.error('Error: VITE_NEON_DATABASE_URL tidak ditemukan di environment atau file .env');
    process.exit(1);
  }

  const dbUrl = normalizeNeonUrl(rawUrl);
  const sql = neon(dbUrl);

  console.log('Menghubungkan ke Neon PostgreSQL dan memperbarui skema tabel (termasuk kolom ARKAS 4 PDF)...');

  await sql`
    CREATE TABLE IF NOT EXISTS profil_sekolah (
      id SERIAL PRIMARY KEY,
      nama_sekolah VARCHAR(200) NOT NULL,
      npsn VARCHAR(30) NOT NULL,
      alamat TEXT,
      kelurahan_desa VARCHAR(100),
      kecamatan VARCHAR(100),
      kabupaten_kota VARCHAR(100),
      provinsi VARCHAR(100),
      kode_pos VARCHAR(20),
      telepon VARCHAR(50),
      email VARCHAR(120),
      website VARCHAR(150),
      nama_dinas VARCHAR(200) DEFAULT 'DINAS PENDIDIKAN KEPEMUDAAN DAN OLAHRAGA',
      pemerintah_daerah VARCHAR(200) DEFAULT 'PEMERINTAH KOTA DENPASAR',
      nama_kepsek VARCHAR(150) NOT NULL,
      nip_kepsek VARCHAR(50),
      nama_bendahara VARCHAR(150) NOT NULL,
      nip_bendahara VARCHAR(50),
      nama_pemeriksa VARCHAR(150),
      nip_pemeriksa VARCHAR(50),
      nama_komite VARCHAR(150),
      total_anggaran NUMERIC(15, 2) DEFAULT 0,
      tahun_anggaran INTEGER NOT NULL DEFAULT 2026,
      kota_ttd VARCHAR(100) DEFAULT 'Denpasar',
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS bku_arkas (
      id SERIAL PRIMARY KEY,
      id_item VARCHAR(100) UNIQUE NOT NULL,
      no_bpu VARCHAR(100) NOT NULL,
      no_urut INTEGER DEFAULT 0,
      tanggal_transaksi DATE NOT NULL,
      kode_rekening VARCHAR(100) NOT NULL,
      nama_rekening TEXT,
      kode_kegiatan VARCHAR(100),
      nama_kegiatan TEXT,
      uraian TEXT NOT NULL,
      volume NUMERIC(12, 2) DEFAULT 1,
      satuan VARCHAR(50) DEFAULT 'Paket',
      harga_satuan NUMERIC(15, 2) DEFAULT 0,
      nominal NUMERIC(15, 2) DEFAULT 0,
      ppn NUMERIC(15, 2) DEFAULT 0,
      pph21 NUMERIC(15, 2) DEFAULT 0,
      pph22 NUMERIC(15, 2) DEFAULT 0,
      pph23 NUMERIC(15, 2) DEFAULT 0,
      pajak_daerah NUMERIC(15, 2) DEFAULT 0,
      sumber_dana VARCHAR(100) DEFAULT 'BOSP Reguler',
      jenis_belanja VARCHAR(60) DEFAULT 'Belanja Operasi',
      jenis_dokumen_sumber VARCHAR(60) DEFAULT 'RKAS_PDF',
      sumber_file VARCHAR(200) DEFAULT 'Database Cloud Neon',
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS data_penyedia (
      id_penyedia SERIAL PRIMARY KEY,
      nama_toko VARCHAR(200) NOT NULL,
      alamat_toko TEXT,
      npwp VARCHAR(50),
      nama_pemilik VARCHAR(150) NOT NULL,
      jabatan_pemilik VARCHAR(100) DEFAULT 'Pemilik / Direktur',
      telepon VARCHAR(50),
      nama_bank VARCHAR(100),
      nomor_rekening VARCHAR(100),
      kategori_usaha VARCHAR(100) DEFAULT 'ATK & Perlengkapan Sekolah',
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS spj_pelengkap (
      id SERIAL PRIMARY KEY,
      no_bpu VARCHAR(100) UNIQUE NOT NULL,
      id_penyedia INTEGER REFERENCES data_penyedia(id_penyedia) ON DELETE SET NULL,
      no_surat_pesanan VARCHAR(150),
      tanggal_pesanan DATE,
      no_bast VARCHAR(150),
      tanggal_bast DATE,
      no_nota_toko VARCHAR(150),
      tanggal_lunas DATE,
      sumber_dana VARCHAR(100) DEFAULT 'BOSP Reguler',
      kode_rekening VARCHAR(100),
      nama_kegiatan TEXT,
      uraian_kwitansi TEXT,
      total_bruto NUMERIC(15, 2) DEFAULT 0,
      ppn NUMERIC(15, 2) DEFAULT 0,
      pph21 NUMERIC(15, 2) DEFAULT 0,
      pph22 NUMERIC(15, 2) DEFAULT 0,
      pph23 NUMERIC(15, 2) DEFAULT 0,
      pajak_daerah NUMERIC(15, 2) DEFAULT 0,
      items_json JSONB DEFAULT '[]'::jsonb,
      catatan TEXT,
      status_cetak VARCHAR(30) DEFAULT 'Siap Cetak',
      terakhir_dicetak TIMESTAMPTZ,
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS riwayat_cetak (
      id SERIAL PRIMARY KEY,
      no_bpu VARCHAR(100) NOT NULL,
      jenis_dokumen VARCHAR(100) NOT NULL,
      ukuran_kertas VARCHAR(20) DEFAULT 'A4',
      dicetak_oleh VARCHAR(100) DEFAULT 'Bendahara BOSP',
      total_nilai NUMERIC(15, 2) DEFAULT 0,
      waktu_cetak TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    )
  `;

  // Migrasi kolom tambahan aman pada tabel yang sudah ada
  await sql`ALTER TABLE profil_sekolah ADD COLUMN IF NOT EXISTS nama_komite VARCHAR(150)`;
  await sql`ALTER TABLE profil_sekolah ADD COLUMN IF NOT EXISTS total_anggaran NUMERIC(15, 2) DEFAULT 0`;
  await sql`ALTER TABLE bku_arkas ADD COLUMN IF NOT EXISTS no_urut INTEGER DEFAULT 0`;
  await sql`ALTER TABLE bku_arkas ADD COLUMN IF NOT EXISTS jenis_belanja VARCHAR(60) DEFAULT 'Belanja Operasi'`;
  await sql`ALTER TABLE bku_arkas ADD COLUMN IF NOT EXISTS jenis_dokumen_sumber VARCHAR(60) DEFAULT 'RKAS_PDF'`;

  await sql`CREATE INDEX IF NOT EXISTS idx_bku_arkas_no_bpu ON bku_arkas(no_bpu)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_bku_arkas_no_urut ON bku_arkas(no_urut)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_spj_pelengkap_no_bpu ON spj_pelengkap(no_bpu)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_riwayat_cetak_no_bpu ON riwayat_cetak(no_bpu)`;

  const cols = await sql`
    SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name IN ('profil_sekolah', 'bku_arkas')
      AND column_name IN ('nama_komite', 'total_anggaran', 'no_urut', 'jenis_belanja', 'jenis_dokumen_sumber')
    ORDER BY table_name, column_name
  `;
  console.log('Kolom migrasi ARKAS 4 PDF terverifikasi di Neon:', cols);
}

main().catch((err) => {
  console.error('Gagal menginisialisasi database Neon:', err);
  process.exit(1);
});
