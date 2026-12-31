const en = {
  title: 'Pingcardia — see how your connection behaves',
  tabLive: 'Your connection', tabRoute: 'Route demo', get: 'Get the Windows app', getOther: 'See the app on GitHub',
  toward: 'to GitHub, {city}', host: 'to GitHub', measuring: 'Finding the nearest server…',
  wait: 'Measuring', good: 'Steady', shaky: 'Jumpy', slow: 'Slow', drops: 'Dropping out', down: 'No answer',
  waitText: 'One request per second. The shape appears as answers come back.',
  goodText: 'Answers come back at an even pace.',
  shakyText: 'The delay keeps changing. Calls and games will feel uneven.',
  slowText: 'Every answer takes long to come back.',
  dropsText: '{n} requests in the last half minute never came back.',
  downText: 'Nothing is coming back. Check your Wi-Fi or cable.',
  offlineText: 'Your device says it is offline.',
  median: 'Typical', jitter: 'Jitter', p95: 'Worst 5%', lost: 'Unanswered',
  now: 'now', ago: '{n} s ago', agoShort: '{n} s', none: 'no answer',
  more: 'The Windows app also tests your speed and shows your real route.',
  how: 'How this works',
  sample: 'Sample data', scenes: 'What goes wrong',
  sFine: 'Nothing', sIsp: 'Provider', sWifi: 'Wi-Fi', sFull: 'Full line',
  fineT: 'All clear', fineX: 'Router 4 ignores most pings, but everything behind it answers. That is harmless.', fineA: 'Nothing to do.',
  ispT: 'It breaks at your provider', ispX: '12% of the packets stop at the provider’s first router. Your home network is fine.', ispA: 'The app’s report is your proof for the provider.',
  wifiT: 'It breaks inside your home', wifiX: '7% is already lost on the way to your own router, so nothing further on is to blame.', wifiA: 'Move closer, or use a cable.',
  fullT: 'Your line is full', fullX: 'Nothing is lost, but every packet waits 86 ms in a queue at the edge of your line.', fullA: 'Pause large downloads or backups.',
  you: 'You', limits: 'rarely answers', cause: 'starts here', gone: '{n}% lost',
  fibre: '1 main fibre = 1% of packets',
  only: 'A browser cannot see the routers on your real route. The Windows app can.',
  howLatency: '<b>Delay.</b> Once per second your browser asks the server that hosts this page, GitHub Pages, for a tiny file and times the answer. This is always higher than a ping, because the browser and the web server need time too.',
  howShape: '<b>Shape.</b> Thickness is the delay, over the last two minutes. A gap is a request without an answer within 4 seconds.',
  howPrivacy: '<b>Privacy.</b> We store nothing and run no server of our own. As with any website, its host, GitHub, sees your public IP address. Measuring stops while this tab is hidden.',
  close: 'Close', chart: 'Delay over the last two minutes, drawn as a cable of fibres', noGl: 'This browser has 3D turned off, so the delay is drawn as a line.',
};
const id = {
  title: 'Pingcardia — lihat kondisi koneksimu',
  tabLive: 'Koneksimu', tabRoute: 'Demo jalur', get: 'Unduh untuk Windows', getOther: 'Lihat aplikasinya di GitHub',
  toward: 'ke GitHub, {city}', host: 'ke GitHub', measuring: 'Mencari server terdekat…',
  wait: 'Mengukur', good: 'Stabil', shaky: 'Naik turun', slow: 'Lambat', drops: 'Sering putus', down: 'Tidak ada jawaban',
  waitText: 'Satu permintaan tiap detik. Bentuknya muncul begitu jawaban datang.',
  goodText: 'Jawaban datang dengan irama yang rata.',
  shakyText: 'Jedanya berubah-ubah. Telepon dan game bakal terasa tersendat.',
  slowText: 'Setiap jawaban butuh waktu lama untuk kembali.',
  dropsText: '{n} permintaan dalam setengah menit terakhir tidak pernah kembali.',
  downText: 'Tidak ada yang kembali. Cek Wi-Fi atau kabelmu.',
  offlineText: 'Perangkatmu sedang offline.',
  median: 'Biasanya', jitter: 'Jitter', p95: '5% terburuk', lost: 'Tak terjawab',
  now: 'sekarang', ago: '{n} dtk lalu', agoShort: '{n} dtk', none: 'tidak ada jawaban',
  more: 'Aplikasi Windows-nya juga bisa tes kecepatan dan melihat jalur aslimu.',
  how: 'Cara kerjanya',
  sample: 'Data contoh', scenes: 'Yang bermasalah',
  sFine: 'Tidak ada', sIsp: 'Provider', sWifi: 'Wi-Fi', sFull: 'Jalur penuh',
  fineT: 'Semua aman', fineX: 'Router ke-4 jarang membalas ping, tapi semua yang di belakangnya menjawab. Itu tidak berbahaya.', fineA: 'Tidak perlu apa-apa.',
  ispT: 'Putusnya di provider', ispX: '12% paket berhenti di router pertama provider. Jaringan rumahmu baik-baik saja.', ispA: 'Laporan dari aplikasinya bisa jadi bukti ke provider.',
  wifiT: 'Putusnya di dalam rumah', wifiX: '7% sudah hilang sebelum sampai ke router sendiri, jadi yang di belakangnya tidak salah.', wifiA: 'Dekati router, atau pakai kabel.',
  fullT: 'Jalurmu penuh', fullX: 'Tidak ada yang hilang, tapi tiap paket antre 86 ms di ujung jalurmu.', fullA: 'Hentikan dulu unduhan atau backup besar.',
  you: 'Kamu', limits: 'jarang membalas', cause: 'mulai di sini', gone: '{n}% hilang',
  fibre: '1 serat utama = 1% paket',
  only: 'Browser tidak bisa melihat router di jalur aslimu. Aplikasi Windows bisa.',
  howLatency: '<b>Jeda.</b> Tiap detik browser meminta file mungil ke server yang menampung halaman ini, GitHub Pages, dan menghitung waktu jawabannya. Angkanya selalu di atas ping, karena browser dan server web juga butuh waktu.',
  howShape: '<b>Bentuk.</b> Tebalnya adalah jeda selama dua menit terakhir. Celah berarti permintaan yang tidak dijawab dalam 4 detik.',
  howPrivacy: '<b>Privasi.</b> Kami tidak menyimpan apa pun dan tidak punya server sendiri. Seperti situs lain, penampungnya, GitHub, melihat alamat IP publikmu. Pengukuran berhenti selama tab ini tidak dibuka.',
  close: 'Tutup', chart: 'Jeda selama dua menit terakhir, digambar sebagai kabel serat', noGl: 'Tampilan 3D di browser ini mati, jadi jedanya digambar sebagai garis.',
};
const all = { en, id };
let code = 'en';
try { code = localStorage.getItem('lang') === 'id' ? 'id' : 'en'; } catch { /* storage is blocked */ }

export const lang = () => code;
export const words = all;
export const t = (k, v = {}) => (all[code][k] ?? k).replace(/\{(\w+)\}/g, (_, n) => v[n]);
export function setLang(c) {
  code = c;
  try { localStorage.setItem('lang', c); } catch { /* storage is blocked */ }
}
export function paint(root = document) {
  document.documentElement.lang = code;
  document.title = t('title');
  for (const e of root.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t);
  for (const e of root.querySelectorAll('[data-html]')) e.innerHTML = t(e.dataset.html);   // our own texts only
  for (const e of root.querySelectorAll('[data-label]')) e.setAttribute('aria-label', t(e.dataset.label));
}
