# Kebijakan distribusi dan pemberitahuan keamanan Sorot

Pembaruan: 23 Desember 2026

## Status distribusi

**Sorot 1.0.23 Stable adalah satu-satunya versi yang tersedia untuk distribusi publik.**

Seluruh build sebelum 1.0.23 telah ditarik dari kanal distribusi publik setelah maintainer mengidentifikasi masalah keamanan serius. Jangan mengunduh, memasang, menjalankan, menguji, atau membagikan ulang paket lama. Build tersebut tidak lagi didukung.

Pemberitahuan publik: [Penarikan build lama Sorot](../public/security/sorot-withdrawal.html).

## Artefak aktif

| Versi | Kanal | Status | Artefak |
| --- | --- | --- | --- |
| 1.0.23 | `stable` | `released` | `.deb`, Python wheel |

Paket `.deb` ditujukan untuk keluarga Debian/Ubuntu yang kompatibel. Python wheel membutuhkan interpreter dan dependensi yang sesuai. Arch Linux, Fedora, dan openSUSE belum memiliki paket native Sorot 1.0.23 yang dipublikasikan dan lolos pengujian. Jangan memasang paket dari keluarga distro yang berbeda.

## Verifikasi

Sebelum mengunduh atau memasang:
1. Baca [laporan QA 1.0.23](../apps/sorot/releases/1.0.23/TEST-REPORT.md).
2. Cocokkan file dengan [SHA256SUMS](../apps/sorot/releases/1.0.23/SHA256SUMS).
3. Periksa manifest serta dependensi paket pada lingkungan Linux yang digunakan.

SHA-256 mendeteksi perubahan file terhadap checksum yang diterbitkan; SHA-256 bukan tanda tangan digital dan bukan pengganti verifikasi identitas penerbit.

## Kebijakan rilis selanjutnya

Setiap versi baru memerlukan:
- artefak final, manifest dan checksum yang cocok byte-for-byte;
- pengujian unit, integrasi, packaging, dan smoke test lingkungan target;
- review terhadap izin aplikasi, penyimpanan lokal, integrasi ekstensi, dan operasi yang membutuhkan hak istimewa;
- laporan QA yang menjelaskan cakupan dan batas kompatibilitas;
- persetujuan maintainer sebelum status stable;
- sinkronisasi katalog website dan Software Center dari satu sumber kanonis.

Versi lama yang ditarik tidak boleh dikembalikan ke kanal publik. Riwayat Git dapat mempertahankan jejak audit, tetapi bukan kanal distribusi atau izin untuk memakai ulang build tersebut.

## Sumber kanonis

- Indeks versi publik: `apps/sorot/releases/index.json`
- Manifest, checksum, dan artefak stable: `apps/sorot/releases/1.0.23/`
- Validator: `apps/sorot/validate_releases.py`
- Sinkronisasi indeks katalog: `scripts/sync_distribution_index.py`
- Pemberitahuan keamanan: `docs/SECURITY_ADVISORY_SOROT.md`
