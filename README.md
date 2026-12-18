# Specimen Zero - Server Multiplayer

1. Taruh `index.html` (game), `server.js`, `package.json` dalam satu folder.
2. `npm install` lalu `npm start`.
3. Buka alamat yang tampil (mis. `http://192.168.1.5:3000`) di semua HP/PC satu WiFi.
4. Satu pemain tekan **Buat room**, yang lain isi kode room lalu **Gabung**.

Online (internet): deploy folder ini ke Render / Railway / Fly.io (Node, start: `npm start`), lalu buka
URL-nya (https otomatis memakai wss). Kalau game dibuka dari tempat lain, isi kolom **Alamat server**
di menu mabar, mis. `game-kamu.onrender.com`.

Opsi: `PORT=8080 MAX_PLAYERS=6 npm start`. Cek server hidup: `/healthz`.
Server hanya meneruskan pesan antarpemain; AI monster tetap dihitung di pemain pertama yang masuk (host).
Jika server tak terjangkau dan kolom alamat kosong, game otomatis kembali ke PeerJS seperti sebelumnya.
