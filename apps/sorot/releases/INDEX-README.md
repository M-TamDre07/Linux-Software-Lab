# Indeks publik Sorot

`index.json` adalah sumber kanonis versi Sorot yang boleh dipublikasikan. Saat ini indeks hanya memuat **Sorot 1.0.23 Stable**.

Build sebelum 1.0.23 telah ditarik dari distribusi publik setelah maintainer menemukan masalah keamanan serius. Jangan masukkan versi lama kembali ke indeks, katalog, mirror, atau tautan unduhan. Riwayat commit Git merupakan catatan audit, bukan kanal distribusi.

## Rilis berikutnya

1. Buat direktori baru untuk versi yang akan ditinjau.
2. Tambahkan hanya artefak final yang sudah diuji pada distro dan arsitektur target.
3. Buat `release.json`, `SHA256SUMS`, dan laporan QA dari byte artefak final.
4. Perbarui `index.json` hanya setelah review keamanan dan persetujuan maintainer.
5. Jalankan `python apps/sorot/validate_releases.py` dan tes integrasi.
6. Buka PR dan pastikan seluruh workflow CI lulus sebelum merge.

`public/data/distribution-index.json` serta mirror Software Center adalah file turunan. Jangan menambahkan versi lama secara manual ke file-file itu. Sinkronisasi harus berasal dari indeks kanonis.
