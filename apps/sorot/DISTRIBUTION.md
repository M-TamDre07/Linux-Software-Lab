# Integrasi distribusi Sorot

Dokumen ini menjelaskan hubungan antara manifest rilis kanonis, installer terminal, pemilih unduhan website, Software Center, dan GitHub Actions.

## Status publik

**Sorot 1.0.23 Stable adalah satu-satunya versi yang tersedia untuk distribusi publik.** Semua build sebelum 1.0.23 telah ditarik setelah maintainer mengidentifikasi masalah keamanan serius. Jangan unduh, pasang, jalankan, uji, atau bagikan ulang build tersebut.

Baca [pemberitahuan keamanan](../../public/security/sorot-withdrawal.html) dan [advisory maintainer](../../docs/SECURITY_ADVISORY_SOROT.md).

Artefak aktual:
- Debian `.deb` untuk keluarga Debian/Ubuntu yang kompatibel.
- Python wheel untuk lingkungan Python yang memiliki interpreter dan dependensi sesuai.

Arch Linux, Fedora, dan openSUSE belum memiliki paket native Sorot 1.0.23 yang dipublikasikan dan lolos pengujian. Indeks hanya boleh memuat versi 1.0.23. Katalog website, pemilih unduhan, dan mirror offline Software Center wajib mengikuti indeks kanonis yang sama.

## Pemilihan distro dan validasi

Installer terminal membaca `/etc/os-release` pada perangkat lokal. Browser tidak dapat membaca file tersebut, sehingga website meminta pengguna memilih distro secara manual. Website hanya boleh menampilkan artefak yang benar-benar tercatat pada manifest dan cocok dengan distro yang dipilih.

Jangan menyimpulkan dukungan hanya dari user-agent browser. Jangan menawarkan fallback memasang paket Debian pada Arch, Fedora, atau openSUSE. Target yang belum memiliki artefak native teruji tetap dicatat sebagai `planned`, bukan unduhan.

## Alur installer terminal

Unduh dan periksa skrip installer dari repository resmi:

~~~bash
curl --fail --location --show-error --max-time 30 \
  https://raw.githubusercontent.com/M-TamDre07/Linux-Software-Lab/main/apps/sorot/install.sh \
  --output /tmp/sorot-install.sh

sed -n '1,260p' /tmp/sorot-install.sh
~~~

Periksa sistem dan artefak yang tersedia:

~~~bash
bash /tmp/sorot-install.sh --detect
bash /tmp/sorot-install.sh --list
bash /tmp/sorot-install.sh --version 1.0.23 --dry-run
~~~

Setelah distro dan checksum diverifikasi, instal dari akun pengguna biasa. Installer akan meminta hak administratif hanya ketika package manager membutuhkannya. Jangan jalankan skrip installer itu sendiri dengan `sudo`.

~~~bash
bash /tmp/sorot-install.sh --version 1.0.23
~~~

Operasi opsional:

~~~bash
bash /tmp/sorot-install.sh --help
~~~

## Batas kompatibilitas saat ini

| Platform | Artefak 1.0.23 | Status |
| --- | --- | --- |
| Debian / Ubuntu kompatibel | `.deb` | Dipublikasikan; Debian 13 adalah target smoke-test CI saat ini. Turunan lain perlu pemeriksaan masing-masing. |
| Lingkungan Python kompatibel | `.whl` | Dipublikasikan; bukan paket native OS. |
| Arch Linux | `.pkg.tar.zst` | Belum dipublikasikan atau lolos uji instalasi bersih. |
| Fedora / RHEL | `.rpm` | Belum dipublikasikan. |
| openSUSE / SUSE | `.rpm` | Belum dipublikasikan. |
| Linux lain | — | Tidak ada paket native yang dinyatakan kompatibel. |

Status stable bukan jaminan semua distro, desktop environment, arsitektur, plugin Qt, Wayland/X11, atau konfigurasi Linux kompatibel. Checksum SHA-256 mendeteksi perubahan file terhadap metadata; checksum bukan tanda tangan penerbit.

## Release gate untuk maintainer

1. Bangun artefak final untuk distro dan arsitektur yang benar-benar akan didukung.
2. Buat `release.json`, `SHA256SUMS`, dan laporan QA dari artefak final.
3. Tinjau izin aplikasi, penyimpanan lokal, integrasi ekstensi, operasi istimewa, dan dependensi pihak ketiga.
4. Jalankan validator serta tes distribusi.
5. Buka pull request dan pastikan seluruh CI lulus.
6. Setelah persetujuan maintainer, sinkronkan indeks website dan mirror Software Center dari `apps/sorot/releases/index.json`.

Versi lama yang ditarik tidak boleh dikembalikan ke jalur publik. Riwayat Git adalah jejak audit, bukan kanal distribusi.
