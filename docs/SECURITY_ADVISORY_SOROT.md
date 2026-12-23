# Pemberitahuan Keamanan Sorot

**Diperbarui: 23 Desember 2026**  
**Status distribusi: hanya Sorot 1.0.23 Stable**

## Penarikan build lama

Seluruh build Sorot sebelum **1.0.23** telah ditarik dari distribusi publik setelah maintainer mengidentifikasi masalah keamanan serius pada build lama.

Build lama tidak lagi direkomendasikan untuk instalasi, pengujian, maupun penggunaan sehari-hari. Jangan mengunduh, memasang, menjalankan, atau membagikan ulang paket dan arsip lama.

Pemberitahuan ini tidak memuat detail eksploitasi atau instruksi reproduksi. Penarikan dilakukan untuk mengurangi paparan pengguna; ini bukan klaim bahwa masalah telah diaudit atau diverifikasi secara independen oleh pihak ketiga.

## Versi yang masih tersedia

**Sorot 1.0.23 — Stable** adalah satu-satunya versi yang diterbitkan untuk distribusi publik.

Artefak:
- Paket Debian `.deb` untuk keluarga Debian/Ubuntu yang kompatibel.
- Python wheel untuk lingkungan Python yang memenuhi dependensi.

Sebelum memasang, baca [laporan QA 1.0.23](../apps/sorot/releases/1.0.23/TEST-REPORT.md), periksa dependensi, lalu verifikasi checksum pada [SHA256SUMS](../apps/sorot/releases/1.0.23/SHA256SUMS). Checksum membantu mendeteksi perubahan file; checksum bukan tanda tangan digital penerbit.

Arch Linux, Fedora, dan openSUSE belum memiliki paket native Sorot 1.0.23 yang dipublikasikan dan lolos pengujian. Jangan memasang paket dari keluarga distro lain.

## Status distribusi

Daftar versi aktif, katalog website, indeks unduhan, dan mirror Software Center hanya memuat Sorot 1.0.23. Artefak lama dihapus dari pohon rilis aktif repository. Riwayat commit Git tetap dapat mencatat keadaan sebelumnya untuk audit maintainer; riwayat tersebut bukan kanal distribusi atau izin menggunakan build yang ditarik.

## Melaporkan salinan lama

Jika menemukan mirror, tautan, atau dokumentasi publik yang masih menawarkan versi lama, laporkan melalui [GitHub Issues](https://github.com/M-TamDre07/Linux-Software-Lab/issues). Jangan unggah password, token, data pribadi, atau detail eksploitasi pada issue publik.
