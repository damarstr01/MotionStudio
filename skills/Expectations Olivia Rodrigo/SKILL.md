---
name: expectations-lyric-edit
description: "Generate a Full 9:16 (1080x1920, 60fps, 29.13s, 1748 frames, 2 exact 14.40s beat-locked cycles) Apple Multi-OS UI Kinetic Lyric Edit video ('Expectations — Olivia Rodrigo' remix — macOS Sonoma 3D floating Apple App-Icon Carousel with Camera/App Store/Music cards orbiting left-to-right + card-attached kinetic words 'i won't / settle / for / a guy' & 'i'm not / kissin / any / boy', Dark Favorites Profile focus-rack & horizontal directional motion-blurred whip-pan into 'Bio | Actor' + highlighted 'fake job / passive' lyrics + 1-frame beat blackout, Moody Spotlight Portrait + upside-down beat flash + glowing white orb snap-jump + dark Gaussian blur transition, Dark 3x5 heart-tagged Photo-Wall + counter-clockwise looping glowing orb + neon lime-yellow Homemade Apple cursive 'But Baby / Pain-Fully' + white/black scanline strobe glitch, Crisp White iMessage Rounded Photo Bubble elastic rise + vertical-blurred snap-zoom closeup + word-by-word 'i'm not / unattractive', macOS Sequoia Forest Desktop Photos window -> overlapping Finder 'raw highlights' with bold single-line yellow 'My Heart / Mistakes' + floating glass Dock + real photo-band RGB datamosh, Instagram Stories left-to-right swipe trio with beat exposure flash + rising zooming dark iOS Spotlight Search Bar typing 'now i take / these days' + snare flash, and Crimson #BA0920 Apple Music live-typing lyrics 'expectations / Careful consideration / I've got expectations' scrolling smoothly) from 12 user photos (1-11 photos also supported via --allow-repeat) with lossless original audio included and zero third-party watermarks. Works across Claude Web (browser chat uploads), Claude Code/Desktop, OpenAI Codex, and Google Antigravity via Dual-Engine rendering (zero-Node Headless Chrome/Edge CDP 60fps with true GPU SVG directional motion blur + automatic Pure-Python Pillow/OpenCV fallback). Trigger on /expectations-lyric-edit, 'editkan', 'buatkan video', 'expectations', or 'render template'."
---

# Expectations Lyric Edit — Automated Full 9:16 60fps Apple Multi-OS UI Video Template Skill (Claude, Codex, Antigravity — Web & Desktop/CLI)

Gunakan skill ini saat pengguna memanggil `/expectations-lyric-edit` atau meminta pembuatan video dari template ini (termasuk perintah singkat seperti **"editkan"**, **"buatkan video"**, **"bikin video"**, **"render"**, atau **"pakai template ini"**).

Template ini menghasilkan video vertikal **Full 9:16 (`1080 × 1920`, `60 fps`, `1.748` frame, `29,13 detik`, 2 siklus simetris persis `14,40 detik`, tanpa bar hitam)** yang mereplikasi presisi seluruh **9 scene Apple Multi-OS UI** (*3D Apple App-Icon Carousel macOS Sonoma → Dark Favorites Profile & `Bio | Actor` Highlighted Lyrics + 1-Frame Beat Blackout → Upside-Down Flash & Moody Spotlight Portrait + Glowing White Orb + Dark Gaussian Blur → 3×5 Dark Photo-Wall + Counter-Clockwise Orb + Neon Cursive `But Baby` / `Pain-Fully` + Strobe Scanline Glitch → Crisp White iMessage Bubble + Snap-Zoom Closeup `i'm not` / `unattractive` → macOS Sequoia Photos + Overlapping Finder `raw highlights` `My Heart` / `Mistakes` + Glass Dock + Photo-Band RGB Datamosh → Instagram Stories Swipe Trio + Dark iOS Spotlight Search Bar `now i take` / `these days` + Snare Flash → Crimson `#BA0920` Apple Music Lyrics `expectations`*) hanya dari **foto-foto pengguna** (ideal **12 foto unik**; atau `1–11` foto dengan `--allow-repeat`) — **tanpa watermark pihak ketiga** dan sudah termasuk **audio asli lossless**.

Seluruh lirik & teks UI Apple merupakan bagian dari audio & desain video sehingga **pengguna tidak wajib mengisi teks apa pun** — cukup lampirkan foto-foto!

---

## Struktur Folder Template (`<SKILL_DIR>`)

- `assets/foto/` — Folder lokal untuk **12 foto pengguna** (nama file bebas: `.jpg`, `.jpeg`, `.png`, `.webp`). Urutan otomatis mengikuti pengurutan nama file secara natural:
  - **Foto 1** → Carousel depan (Ikon Kamera), Avatar Profil Scene 2, Avatar & Mini Pill Instagram Stories Scene 7
  - **Foto 2** → Carousel kiri (Ikon App Store), **Hero Moody Spotlight** Scene 3 (dengan bola putih), & Tile Utama Besar macOS Photos Scene 6
  - **Foto 3** → Carousel kanan (Ikon Apple Music) & Tile #2 macOS Photos Scene 6
  - **Foto 4** → Poster Favorites #1 Scene 2 & Tile #4 macOS Photos Scene 6
  - **Foto 5** → **Hero Utama Finder `raw highlights`** Scene 6 (di belakang judul kuning **`My Heart`** / **`Mistakes`**), Poster Favorites #2, & Sumber Glitch RGB A
  - **Foto 6** → **Hero Instagram Story 1** Scene 7, Poster Favorites #3, Tile #3 macOS Photos, & Sumber Glitch RGB B
  - **Foto 7** → Poster Favorites #4 Scene 2 & Tile #5 macOS Photos Scene 6
  - **Foto 8** → **Hero Portrait `Bio | Actor`** Scene 2 (sebelah lirik sorotan `fake job` / `passive`) & Filmstrip Finder #4
  - **Foto 9** → **Hero Instagram Story 3** Scene 7 (tampil di atas Search Bar Scene 8) & Upside-Down Flash Scene 3
  - **Foto 10** → **Dinding Grid Foto 3×5** Scene 4 (latar bola orbit & neon cursive `But Baby` / `Pain-Fully`)
  - **Foto 11** → **Hero Gelembung Foto iMessage** Scene 5 (zoom close-up di samping `i'm not` / `unattractive`)
  - **Foto 12** → **Hero Instagram Story 2** Scene 7 & Tile #6 macOS Photos Scene 6
  - *(Jika pengguna punya `1–11` foto, tetap bisa dirender rapi dengan `--allow-repeat` atas persetujuan pengguna. Jika lebih dari `12` foto, 12 foto pertama dipakai secara default atau AI memilih 12 foto terbaik via `--fotos`.)*
- `assets/audio/` — Sudah berisi audio asli lossless (`default_audio.m4a`, AAC LC `44.1 kHz` stereo, `29,133s`). Pengguna **tidak perlu** mengunggah lagu.
- `reference/reference.mp4` — Contoh hasil jadi Full 9:16 ringan (`< 2 MB`) sebagai acuan visual.
- `template/` — **Dual-Engine Renderer 60fps** + font offline (`Inter`, `Homemade Apple`, `La Belle Aurore` dalam `.woff2` & `.ttf`):
  - **Engine 1 (Desktop / IDE / CLI)**: `index.html` + `styles.css` + `scene.js` + `render_chrome.py` (Headless Chrome/Edge/Chromium CDP **tanpa Node.js**, kalibrasi pixel-aligned antar-worker, 60 fps `1.748` frame, kurva C1-spline, dan **true GPU SVG directional motion blur** tanpa ghosting)
  - **Engine 2 (Cloud / Claude Web / Codex Cloud Auto-Fallback)**: `render_py.py` (100% Pure-Python `Pillow + OpenCV + NumPy` + font `.ttf` lokal — **tanpa perlu Chrome maupun Node.js**)
  - **Orchestrator**: `scripts/validate_assets.py` & `scripts/build_video.py` (`--engine auto` memilih engine terbaik secara otomatis)
- `output/<name_slug>/` — Folder default hasil video final `60 fps`, preview QC 20 frame, dan source project mandiri.

---

## Alur Kerja Wajib AI (Ikuti Secara Berurutan)

### Langkah 1: Deteksi Mode & Cek Kelengkapan Aset Foto

Tentukan terlebih dahulu di mana foto pengguna berada:

1. **Cek apakah pengguna sudah melampirkan foto langsung di chat** (misalnya di **Claude Web / Browser**, **Codex Web**, atau desktop chat — file unggahan biasanya berada di `/mnt/user-data/uploads/` atau direktori kerja chat).
2. **Jika tidak ada lampiran chat**, jalankan validator folder lokal dari `<SKILL_DIR>`:
   ```bash
   python <SKILL_DIR>/template/scripts/validate_assets.py --root <SKILL_DIR>
   ```

Tangani hasilnya sesuai kondisi berikut:

- **Kondisi A — Mode Workspace Lokal (Antigravity / Claude Code / Codex CLI / Desktop) & `assets/foto/` kosong atau `< 12` foto**:
  - Laporkan jumlah foto yang terdeteksi secara spesifik (misalnya: *"Folder `assets/foto/` masih kosong / baru berisi 6 foto (ideal 12 foto unik untuk seluruh 9 scene)."*).
  - Minta pengguna menaruh **hingga 12 foto** ke `assets/foto/` (atau melampirkannya langsung di chat).
  - **Jangan pernah** mengambil foto dari internet atau membuat foto palsu.
  - Jika pengguna hanya punya `1–11` foto dan ingin langsung lanjut, konfirmasi apakah boleh mengulang otomatis ke 12 slot menggunakan `--allow-repeat`.

- **Kondisi B — Mode Browser / Claude Web (`/expectations-lyric-edit`) & belum ada foto di folder maupun chat**:
  - Jangan menyuruh pengguna mengedit folder lokal.
  - Minta pengguna **melampirkan langsung di chat**:
    > *"Silakan lampirkan **12 foto** kamu langsung di chat ini (foto portrait paling disarankan; punya `1–11` foto juga bisa nanti diulang otomatis rapi!).*
    > *Slot hero terpenting:*
    > *- **Foto 1–3**: Kartu 3D Carousel pembuka (Ikon Kamera, App Store, Apple Music) & Spotlight Scene 3*
    > *- **Foto 5**: Hero utama jendela Finder (`My Heart` / `Mistakes`)*
    > *- **Foto 6, 9, 12**: Trio Instagram Stories*
    > *- **Foto 8**: Portrait `Bio | Actor` · **Foto 10**: Grid foto 3×5 · **Foto 11**: Gelembung foto iMessage*
    > *(Opsional: sebutkan **nama file output** jika diinginkan. Audio asli lossless sudah termasuk dan tidak ada teks wajib yang perlu diisi!)"*

- **Kondisi C — Foto lebih dari 12**:
  - Informasikan daftar foto yang terdeteksi. Jika pengguna sudah meminta langsung *"editkan"* tanpa memilih urutan, AI boleh memilih **12 foto terbaik** (memprioritaskan foto portrait tajam & wajah jelas di slot hero 1, 2, 5, 6, 8, 9, 10, 11, 12) lalu meneruskannya via `--fotos <f1> ... <f12>`, atau menanyakan pilihan pengguna bila ambigu.

---

### Langkah 2: Build & Render Video Full 9:16 60fps

Karena template ini **tidak membutuhkan teks wajib**, begitu 12 foto (atau `1–11` foto dengan persetujuan `--allow-repeat`) tersedia, **langsung jalankan `build_video.py`**!

`build_video.py` otomatis:
1. Membetulkan orientasi EXIF & mendeteksi titik fokus wajah (`objPos`) via OpenCV Haar cascade agar framing wajah setiap foto tidak terpotong aneh.
2. Menyalin proyek mandiri lengkap beserta `config.json`, `config.js`, font offline, dan audio lossless.
3. Memilih engine render terbaik (`--engine auto`):
   - **Headless Chrome / Edge / Chromium CDP** (`render_chrome.py`, tanpa Node.js, 60 fps `1.748` frame, true GPU SVG directional motion blur).
   - **Pure-Python Fallback** (`render_py.py`, `Pillow + OpenCV + bundled TTF`) jika Chrome tidak tersedia (misalnya di sandbox **Claude Web**).

#### Cara 1 — Mode Folder Lokal (Desktop / IDE / CLI)
```bash
python template/scripts/build_video.py \
  --name "<NAMA_OUTPUT_OPSIONAL>"
```
*(Flag `--name` bersifat opsional; default `--name expectations`. Tambahkan `--allow-repeat` bila foto `< 12`.)*
Hasil otomatis tersimpan di `output/<name_slug>/`.

#### Cara 2 — Mode Chat Upload / Claude Web (Mendukung `<SKILL_DIR>` Read-Only)
Gunakan flag `--fotos` dan `--output-dir` agar tidak perlu menulis apa pun ke `<SKILL_DIR>`:
```bash
python <SKILL_DIR>/template/scripts/build_video.py \
  --root <SKILL_DIR> \
  --name "<NAMA_OUTPUT>" \
  --fotos "<foto_1>" "<foto_2>" ... "<foto_12>" \
  --output-dir "<WRITABLE_OUTPUT_DIR>/<name_slug>"
```
*(Di Claude Web, arahkan `--output-dir` ke `/mnt/user-data/outputs/<name_slug>` lalu pastikan file `<name_slug>_9x16.mp4` dapat diunduh langsung dari chat.)*

Opsi tambahan yang tersedia:
- `--allow-repeat`: izinkan pengulangan otomatis jika jumlah foto `< 12`.
- `--imessage-time "<TEKS>"`: opsional ubah jam di Scene 5 iMessage (default `"Today 3:25 PM"`).
- `--finder-folder "<NAMA>"`: opsional ubah nama folder Finder Scene 6 (default `"raw highlights"`).
- `--preview-only`: render cepat 20 frame kunci (`preview_sheet.jpg`) sebelum render penuh.
- `--engine chrome` / `--engine python`: pilih engine secara eksplisit.
- `--workers 8`: jumlah worker paralel (default `8` untuk Chrome, max `4` untuk Python).

---

### Langkah 3: Quality Control & Penyampaian Hasil

Sebelum melaporkan selesai kepada pengguna:
1. Periksa secara visual file `qc_preview.jpg` (20 frame dari seluruh 9 scene × 2 siklus) di folder output untuk memastikan:
   - Seluruh foto pengguna tampil proporsional di 3D Carousel (`f0037`), Favorites (`f0177`), Bio/Actor (`f0219`), Moody Spotlight (`f0269`), 3×5 Photo-Wall (`f0355`), iMessage (`f0409`), macOS Photos & Finder `My Heart` / `Mistakes` (`f0445`, `f0497`, `f1369`), IG Stories Trio (`f0555`), Search Bar (`f0677`), dan Crimson Apple Music Lyrics (`f0825`, `f1697`).
   - Framing wajah rapi (tidak terpotong aneh), judul `My Heart` / `Mistakes` tetap 1 baris utuh, dan tidak ada frame kosong/glitch rusak/watermark asing.
2. Verifikasi file MP4 akhir dengan `ffprobe` (`1080×1920`, `60 fps`, `1.748` frames, `29.133s`, stream video H.264 + audio AAC lossless `44.1 kHz` aktif).
3. Sampaikan hasil akhir ke pengguna:
   - **Desktop / IDE / CLI**: berikan path `output/<name_slug>/<name_slug>_9x16.mp4`, `qc_preview.jpg`, dan source project `output/<name_slug>/project/`.
   - **Claude Web / Browser**: sajikan file `<name_slug>_9x16.mp4` langsung agar bisa diunduh dari chat.

---

## Aturan Tambahan

- **Jangan menimpa** isi folder `assets/`, `reference/`, atau `template/`.
- **Jangan menambahkan** watermark, username pihak ketiga, atau teks baru di luar desain template.
- Jika pengguna ingin menggeser titik crop foto tertentu setelah melihat hasil, edit nilai `"objPos"` pada slot terkait di `<output_dir>/project/config.json` & `config.js` lalu render ulang dengan `render_chrome.py` atau `render_py.py`.
