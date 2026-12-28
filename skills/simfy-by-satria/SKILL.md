---
name: simfy-by-satria
description: Simfy by Satria, skill buatan Satria. Membuat video promo/penjelasan produk (SaaS, app, website) bergaya "Frosted Glass Kinetic" yang bersih dan profesional (latar gradasi biru lembut, panel kaca seragam, UI produk nyata, teks kinetik satu font, tanpa dekorasi AI-slop). Input - HANYA front-end app/web pengguna (HTML/CSS/JS tampilan, komponen UI, atau screenshot; bukan backend) plus prompt pengguna; opsional voice over (VO), transkrip, dan backsound musik sendiri (bila berlirik, transkrip lirik wajib). SFX otomatis selalu ada di hasil. Output satu-satunya: file MP4. Dirancang hemat token agar jalan di Claude gratis. Gunakan setiap kali pengguna minta video promo/produk/iklan fitur/explainer/motion graphic dari source code atau app, atau menyebut Simfy / Simfy by Satria / Frosted Glass Kinetic, walau tanpa menyebut nama skill ini.
---

# Simfy by Satria (SaaS Frosted Glass Kinetic Video)

Satu gaya: terang, rapi, premium. Setiap elemen layar harus membawa informasi (data, status, tag, angka, grafik, teks). Dekorasi tanpa fungsi = AI-slop, jangan dibuat.

## Aturan hemat token (wajib, untuk Claude gratis)

- Jangan baca semua file referensi. Baca HANYA yang dibutuhkan langkahnya (lihat alur). `assets/*.html` dibaca hanya bila pengguna minta perangkat 3D atau butuh contoh kerapian.
- Baca source code secukupnya: `ls` struktur, lalu hanya README, package.json, dan 2-4 file UI/halaman utama (head -60). Jangan cat seluruh repo.
- Jangan tampilkan kode/file panjang di chat; tulis ke file langsung. Balasan ke pengguna maks 3-5 kalimat (kecuali daftar fakta, tabel kesesuaian, dan daftar perubahan).
- Satu storyboard singkat (tabel maks 8 baris) lalu langsung bangun. Jangan minta persetujuan berulang; konfirmasi daftar fakta (langkah 3) cukup sekali.
- QC cukup: lint + 1 frame uji. Jangan render ulang penuh kecuali ada kesalahan nyata. Perbaiki hanya bagian yang bermasalah.
- Default durasi 15 dtk bila pengguna tidak menyebut (paling murah).

## Alur

0. **Peringatan privasi (selalu, paling awal, 2 kalimat)**: "Kirim hanya front-end (HTML/CSS/JS tampilan, komponen UI, atau screenshot). Jangan kirim backend, file .env, API key, password, atau database." Bila pengguna ragu, tawarkan screenshot atau deskripsi fitur sebagai pengganti kode.
1. **Tanya sekali jalan** (satu pesan, `ask_user_input_v0` bila ada, maks 3 pertanyaan; lewati yang sudah jelas dari pesan pengguna):
   - Rasio 9:16 / 16:9 / 1:1 dan durasi 15 / 30 / 45 dtk (gabung ke satu pertanyaan bila perlu).
   - **Voice over + transkrip?** Tidak / Hanya transkrip (teks naskah + caption) / VO (pengguna unggah rekaman, atau naskah untuk direkam sendiri). Opsional; default Tidak.
   - **Backsound musik sendiri?** Tidak (pakai musik sintesis ringan atau tanpa musik) / Ya (pengguna unggah file). Bila musik BERLIRIK, transkrip lirik WAJIB diminta (lihat `references/vo-transcript.md`); tanpa transkrip, jangan pakai musik itu dan tawarkan versi tanpa musik.
2. **Baca input**: utama = kode/file front-end yang ditempel atau diunggah (+ prompt pengguna). Link hanya opsi: coba `web_fetch`; bila gagal atau isinya kosong (halaman dirender JS), JANGAN menebak. Minta pengguna menempel HTML terender (DevTools: klik kanan `<html>` > Copy > Copy outerHTML) atau screenshot. Bila input memuat backend atau rahasia (.env, kunci/token, config database, rute server), JANGAN dibaca atau dipakai: beri peringatan singkat agar dihapus/diganti, lanjutkan hanya dari bagian tampilan, dan jangan pernah menyalin nilai rahasia ke hasil atau storyboard. Fungsi fitur diambil dari teks tampilan (label, tombol, judul, copy) dan "lembar fitur" pengguna; bila belum jelas, minta lembar fitur singkat sekali saja (nama produk; 3-4 fitur: nama, fungsi 1 kalimat, manfaat). Jangan mengarang fitur.
3. **Daftar fakta (wajib sebelum animasi)**: baca `ls` struktur + 2-4 file UI utama secukupnya (CSS ikut, untuk hex dan font; bantu dengan `grep -ohiE '#[0-9a-f]{3,8}\b' | sort | uniq -c | sort -rn | head -12`). Tulis daftar singkat: nama produk; teks tombol dan label PERSIS (termasuk simbol seperti "+ Baru"); bentuk elemen UI (titik status, badge, ikon, tabel, dst); fitur yang terlihat; alur halaman (urutan layar/aksi); warna hex dari CSS (latar, panel, aksen, teks); font. Tampilkan ke pengguna, minta konfirmasi/koreksi, lalu lanjut. Hanya daftar ini yang boleh dipakai di video.
4. **Storyboard** (`references/story-and-scenes.md`): 6 beat, teks maks 6 kata per layar. Bila ada VO/transkrip, baca `references/vo-transcript.md` dan sinkronkan durasi scene dengan naskah.
5. **Bangun visual**: fitur sebagai komponen UI nyata (`references/ui-patterns.md`), gaya dari `references/style-bible.md`. **Kesetiaan visual**: pakai hex dari CSS apa adanya (bukan "mirip"; gaya skill hanya mengisi yang tidak ditentukan CSS); salin teks, label, dan bentuk elemen persis seperti file (titik status tetap titik, "+ Baru" tetap "+ Baru"). Slide penutup/CTA boleh memakai teks pemasaran, tapi tampilkan sebagai teks/headline, bukan sebagai tombol yang seolah-olah ada di app. **Anti-karangan**: hanya fitur, teks, dan alur dari daftar fakta; data yang tidak ada di file (angka, nama, grafik) pakai placeholder berlabel jelas, mis. "Contoh data" atau "[Nama]", dan hitungannya tetap konsisten. Untuk 9:16 WAJIB baca `references/safe-zone.md`: semua konten penting di dalam kotak aman x 120-960, y 290-1248 (aman TikTok, Reels, Shorts sekaligus; tanpa perlu bertanya platform).
6. **Audio otomatis**: selalu buat SFX dengan `python3 scripts/make_sfx.py <dir>` (whoosh, pop, click, riser, hit, shimmer; tanpa jaringan) dan tentukan cue SFX per beat sesuai `references/style-bible.md` bagian 7. Tidak perlu ditanyakan ke pengguna.
7. **Keluarkan output**: ikuti bagian Output (MP4) di bawah.
8. **QC**: `python3 scripts/lint_frame.py <scene.html ...>` dan (9:16) `python3 scripts/check_safezone.py <scene.html> --times <detik-detik penting>` sampai lulus; render 1 frame uji dan cek `references/anti-slop.md` dengan mata. **Cek kesesuaian sebelum menyerahkan hasil**: tampilkan tabel singkat (Aspek | Di video | Di file | Status cocok/tidak cocok) untuk warna, label tombol, elemen UI, dan alur. Perbaiki semua yang tidak cocok dulu, baru serahkan.

## Output (MP4)

Cek dulu node/chromium/ffmpeg dan font (`fc-list | grep -i jakarta`; bila tidak ada, pakai Inter lokal dan beri tahu). Pilih teknik yang jalan di sandbox (HTML+Playwright per frame + ffmpeg, atau Remotion). 30 fps, H.264, yuv420p, AAC, CRF 18, `-movflags +faststart`. Render video tanpa audio dulu, lalu gabungkan: tulis `cues.txt` (baris `detik nama_sfx`) dan jalankan `sh scripts/mix_audio.sh video.mp4 cues.txt <sfxdir> out.mp4 [musik] [vo]` (musik -18 dB, SFX -6 dB, limiter, durasi video terjaga). 1080x1920 / 1920x1080 / 1080x1080. Simpan ke `/mnt/user-data/outputs/`, kirim dengan `present_files`. Bila render gagal atau terlalu berat, jelaskan singkat apa yang gagal, lalu coba ulang dengan versi lebih ringan (durasi atau efek dikurangi) tanpa berhenti.

## Perangkat 3D (hanya bila diminta)

Satu laptop/ponsel 3D fungsional dengan UI produk di layar: `references/device-3d.md`.

## Larangan keras

Bola/objek 3D dekoratif, blob blur hias, swoosh, pill/badge melayang tanpa fungsi, emoji sebagai ikon, rotasi acak, lebih dari satu aksen warna, material panel berbeda-beda, lebih dari 3 ukuran font, data karangan atau placeholder tanpa label (Lorem, "Item 1", angka/nama yang tidak ada di file), teks internal bocor (nama gaya, nomor beat), musik/gambar berhak cipta (musik buatan pengguna boleh dipakai atas tanggung jawabnya), stok foto orang.

## Catatan jujur

Nilai gaya diturunkan dari referensi dan perbaikan yang disetujui pengguna, bukan nilai persis sumber. Claude tidak bisa merekam suara sendiri: VO berasal dari file pengguna atau naskah yang direkam/di-TTS oleh pengguna. Linter hanya menangkap pola dasar; periksa kontras dan kerapian dengan mata.
