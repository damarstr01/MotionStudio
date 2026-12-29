---
name: ref4-3d-lyric
description: Bikin video lirik gaya 3D (referensi 4) dari foto, cutout PNG, lagu, dan lirik pengguna. Pakai saat diminta "template 4", "3D lyric", atau meniru referensi 4.
---

# 3D lyric (referensi 4)

Baca `storyboard.json` untuk waktu dan isi tiap adegan, `storyboard.png` untuk tampilan, dan `analisis.md` untuk batasan.

## Masukan
- Lagu dan bagian yang dipakai (27 dtk)
- Lirik bertimestamp (tempel; jangan mengarang)
- 4-6 cutout PNG orang transparan, 2-3 foto
- Latar: lantai, sakura, padang, kerumunan (atau digambar sederhana)

## Langkah
1. Sesuaikan batas adegan ke baris lirik atau ketukan terdekat.
2. Susun tiap adegan sebagai lapisan 2.5D: latar, orang, teks, partikel. Gerakkan kamera dengan skala dan parallax.
3. Render preview 5 detik (detik 6-11, mencakup transisi gelap ke putih), bandingkan dengan referensi, tunggu persetujuan.
4. Render penuh 1024x576, 30 fps, MP4 H.264 + AAC.

## Aturan
- Karakter di referensi diganti cutout pengguna.
- Teks tetap terbaca: maksimal satu frasa per momen.
- Jelaskan bila sebuah efek cuma didekati.
