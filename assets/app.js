'use strict'
/* Bentuk data (kolom JSONB `data`, berdasarkan posisi). Kolom lama tidak pernah dipindah;
   kolom baru selalu di akhir baris supaya data lama tetap terbaca.
   0 pernikahan [nama, tanggal, batas]
   1 tugas      [nama, tenggat, catatan, selesai | kategori, prioritas, penanggung jawab, lampiran [[nama, tautan, berkas, ukuran]], kelompok, isi [[teks, selesai]]]
   2 agenda     [nama, tanggal, lokasi | jam, jenis]
   3 biaya      [nama, biaya, dibayar, catatan | kategori, jatuh tempo, cara bayar]
   4 vendor     [nama, kategori, kontak, status, catatan | harga, dibayar, whatsapp]
   5 tamu       [nama, jumlah, konfirmasi, kontak | kategori, undangan (Fisik/Digital)]
   6 lainnya    {lokasi, jam, monogram, tema, foto, orang, catatan, tonggak, kunci, ubah, papan}
     papan (Moodboard) dijelaskan di mood.js */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)]
const root = $('#root'), box = $('#box'), toastEl = $('#toast')
const calm = matchMedia('(prefers-reduced-motion:reduce)')
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const num = x => Number(x) || 0
const thousands = x => Math.round(num(x)).toLocaleString('id-ID')
const rp = x => (num(x) < 0 ? '-' : '') + 'Rp ' + thousands(Math.abs(num(x)))
const short = x => { const f = (v, u) => v.toLocaleString('id-ID', { maximumFractionDigits: 1 }) + u; return x >= 1e9 ? f(x / 1e9, ' M') : x >= 1e6 ? f(x / 1e6, ' jt') : x >= 1e3 ? f(x / 1e3, ' rb') : String(x) }
const sum = (a, f) => a.reduce((s, r) => s + num(f(r)), 0)
const pct = (a, b) => b > 0 ? Math.round(100 * a / b) : 0
const two = x => String(x).padStart(2, '0')
const iso = x => x.getFullYear() + '-' + two(x.getMonth() + 1) + '-' + two(x.getDate())
const isDate = x => /^\d{4}-\d{2}-\d{2}$/.test(x || '')
const fmt = (x, o) => isDate(x) ? new Date(x + 'T12:00').toLocaleDateString('id-ID', o) : ''
const long = x => fmt(x, { day: 'numeric', month: 'long', year: 'numeric' })
const dayDiff = x => Math.round((Date.parse(x) - Date.parse(iso(new Date()))) / 864e5)
const ic = (n, s = 20) => `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONS[n] || ''}</svg>`

const NAV = [['Beranda', 'house'], ['Checklist', 'list-checks'], ['Kalender', 'calendar-days'], ['Anggaran', 'wallet'], ['Vendor', 'store'], ['Daftar Tamu', 'users'], ['Pengaturan', 'settings'], ['Moodboard', 'swatch-book']]
/* Urutan menu di layar. Nomor halaman mengikuti NAV dan tidak berubah. */
const SIDE = [0, 1, 2, 7, 3, 4, 5, 6], DOCK = [0, 1, 7, 3], MORE = [2, 4, 5, 6]
const CATS = ['Administrasi', 'Venue', 'Catering', 'Dekorasi', 'Wedding Organizer', 'Dokumentasi', 'Busana', 'Seserahan', 'Undangan', 'Souvenir', 'Transportasi', 'Honeymoon', 'Lainnya']
const GUESS = [['Seserahan', /seserahan|mahar|hantaran/i], ['Catering', /cater|kater|makanan|menu|test food/i], ['Dokumentasi', /dokumentasi|foto|photo|video/i], ['Wedding Organizer', /organi[sz]er|\bwo\b|susunan acara|\bmc\b/i], ['Undangan', /undangan|tamu/i], ['Venue', /venue|gedung|lokasi|tempat acara/i], ['Dekorasi', /dekor|bunga|pelaminan/i], ['Busana', /busana|baju|gaun|jas\b|kebaya|rias|makeup|cincin/i], ['Souvenir', /souvenir|suvenir|hampers/i], ['Transportasi', /transport|mobil|bus\b/i], ['Honeymoon', /honeymoon|bulan madu/i], ['Administrasi', /dokumen|\bkua\b|administrasi|surat|anggaran/i]]
const COLORS = { Catering: '#2F5B8A', Venue: '#C9A458', Dekorasi: '#3F7560', Busana: '#D99C9C', Dokumentasi: '#5E93C4' }, REST = '#A3AEBB'
const VSTAT = ['Wishlist', 'Survei', 'Negosiasi', 'Dipesan', 'Selesai'], RSVP = ['Belum menjawab', 'Hadir', 'Tidak hadir']
const INVITE = ['Fisik', 'Digital'], UNSET = 'Belum ditentukan', invite = r => INVITE.includes(r[5]) ? r[5] : UNSET
const GROUPS = ['Keluarga mempelai pria', 'Keluarga mempelai wanita', 'Teman', 'Rekan kerja', 'Lainnya']
const THEMES = [['', 'Dusty Navy', '#345B82'], ['sage', 'Soft Sage', '#3F6654'], ['rose', 'Rosewood', '#85505A'], ['night', 'Deep Blue', '#24364B']]
const QUOTES = ['Whatever our souls are made of, his and mine are the same.|Emily Brontë', 'Rumah adalah siapa yang menunggu, bukan di mana.', 'Pelan-pelan saja. Yang penting berdua.', 'Hal kecil yang dikerjakan bersama akan menjadi cerita besar.', 'Every love story is beautiful, but ours is my favorite.', 'Satu tugas selesai, satu langkah lebih dekat.', 'Grow old along with me! The best is yet to be.|Robert Browning', 'Rencana boleh berubah. Kita tetap kita.', 'Dua keluarga, satu meja, banyak tawa.']

const fresh = () => [['', '', 0], ['Tentukan tanggal dan lokasi', 'Susun anggaran bersama', 'Buat daftar tamu awal', 'Survei tempat acara', 'Pilih katering', 'Pesan dokumentasi', 'Siapkan dokumen pernikahan', 'Kirim undangan', 'Finalisasi susunan acara'].map(x => [x, '', '', false]), [], [], [], []]
let d = fresh(), rev = 0, uid = '', page = 0, db, ready = false, queue = Promise.resolve(), month = new Date(), picked = iso(new Date()), seenAt = 0
const ui = { 1: { q: '', s: 'Semua', shut: {} }, 3: { q: '', s: 'Semua' }, 4: { q: '', s: 'Semua', c: 'Semua' }, 5: { q: '', s: 'Semua', c: 'Semua', u: 'Semua' } }
month.setDate(1)

/* ---------- pembacaan data ---------- */
const ex = () => d[6] && typeof d[6] === 'object' && !Array.isArray(d[6]) ? d[6] : {}
const list = k => Array.isArray(d[k]) ? d[k] : []
const guess = (...t) => { const s = t.join(' '); return (GUESS.find(g => g[1].test(s)) || ['Lainnya'])[0] }
const taskCat = r => r[4] || guess(r[0])
const costCat = r => r[4] || guess(r[0], r[3])
const guestCat = r => r[4] || GROUPS.find(g => g.toLowerCase() === String(r[3] || '').toLowerCase()) || 'Lainnya'
const picks = r => Array.isArray(r[7]) ? r[7].filter(Array.isArray) : []
const safeUrl = u => /^https?:\/\/[^\s"'<>]+$/i.test(u || '') ? u : ''
const subs = r => Array.isArray(r[9]) ? r[9].filter(Array.isArray) : []
const people = () => String(d[0]?.[0] || '').split(/\s*(?:&|\+|\bdan\b|\band\b)\s*/i).filter(Boolean).slice(0, 2)
const nameOf = id => ex().orang?.[id] || ''
const me = () => nameOf(uid)
const mono = () => { const m = String(ex().monogram || '').split(/\s*&\s*/).filter(Boolean), p = m.length === 2 ? m : people().map(x => x[0].toUpperCase()); return p.length === 2 ? p : CONFIG.monogram }
const payState = (cost, paid, how) => num(paid) <= 0 ? 'Belum dibayar' : num(cost) > 0 && num(paid) < num(cost) ? how === 'Cicilan' ? 'Cicilan' : 'DP' : 'Lunas'
const payTag = s => `<span class="tag ${{ Lunas: 'ok', DP: 'mid', Cicilan: 'mid' }[s] || 'bad'}">${s}</span>`
const waNumber = r => { let n = String(r[7] || (/^[\d\s+().-]{9,}$/.test(r[2] || '') ? r[2] : '')).replace(/\D/g, ''); if (n.startsWith('0')) n = '62' + n.slice(1); else if (n.startsWith('8')) n = '62' + n; return n.length >= 9 && n.length <= 15 ? n : '' }
const ago = t => { const m = Math.floor((Date.now() - t) / 6e4); return m < 1 ? 'baru saja' : m < 60 ? m + ' menit lalu' : m < 1440 ? Math.floor(m / 60) + ' jam lalu' : m < 43200 ? Math.floor(m / 1440) + ' hari lalu' : long(iso(new Date(t))) }
const dueText = x => { if (!isDate(x)) return ['', false]; const n = dayDiff(x); return [n < 0 ? 'Lewat ' + -n + ' hari' : n === 0 ? 'Hari ini' : n === 1 ? 'Besok' : n <= 7 ? n + ' hari lagi' : fmt(x, { day: 'numeric', month: x.slice(0, 4) === iso(new Date()).slice(0, 4) ? 'long' : 'short', ...(x.slice(0, 4) === iso(new Date()).slice(0, 4) ? {} : { year: 'numeric' }) }), n <= 7] }
function events() {
  const o = []
  list(2).forEach((r, i) => isDate(r[1]) && o.push({ date: r[1], time: r[3] || '', type: 'agenda', k: 2, i, t: r[0], s: [r[3] && r[3].replace(':', '.'), r[4], r[2]].filter(Boolean).join(' · ') }))
  list(1).forEach((r, i) => isDate(r[1]) && !r[3] && o.push({ date: r[1], time: '99', type: 'tugas', k: 1, i, t: r[0], s: 'Tenggat tugas' + (r[6] ? ' · ' + r[6] : '') }))
  list(3).forEach((r, i) => isDate(r[5]) && num(r[2]) < num(r[1]) && o.push({ date: r[5], time: '98', type: 'bayar', k: 3, i, t: r[0], s: 'Jatuh tempo · sisa ' + rp(num(r[1]) - num(r[2])) }))
  if (isDate(d[0]?.[1])) o.push({ date: d[0][1], time: '00', type: 'hari', k: 0, i: 0, t: 'Hari pernikahan', s: ex().lokasi || 'Our forever starts here' })
  return o.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
}
function budget() { const cap = num(d[0]?.[2]), total = sum(list(3), r => r[1]), paid = sum(list(3), r => r[2]); return { cap, total, paid, due: Math.max(0, sum(list(3), r => Math.max(0, num(r[1]) - num(r[2])))), left: cap - total } }
function slices() {
  const m = {}; list(3).forEach(r => { if (num(r[1]) > 0) { const c = costCat(r); m[c] = (m[c] || 0) + num(r[1]) } })
  let a = Object.entries(m).sort((x, y) => y[1] - x[1]), top = a.filter(x => x[0] !== 'Lainnya').slice(0, 5), used = new Set(top.map(x => COLORS[x[0]]).filter(Boolean)), spare = Object.values(COLORS).filter(c => !used.has(c))
  const out = top.map(([n, v]) => ({ n, v, c: COLORS[n] || spare.shift() })), rest = a.filter(x => !top.includes(x))
  if (rest.length) out.push({ n: rest.length === 1 ? rest[0][0] : 'Kategori lain', v: sum(rest, x => x[1]), c: REST })
  return out
}

/* ---------- sinkronisasi ---------- */
const table = () => db.from('wedding_plan')
const say = (t, ms = 3600) => { toastEl.textContent = t; toastEl.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => toastEl.classList.remove('on'), ms) }
async function load() {
  const { data: x, error } = await table().select('data,rev').eq('id', 1).maybeSingle()
  if (error || !x) throw Object.assign(Error('akses'), { denied: !error || /42501|PGRST301/.test(error.code || '') })
  rev = x.rev; if (Array.isArray(x.data)) d = x.data; seenAt = Date.now()
}
/* Simpan hanya berhasil bila `rev` di server masih sama. fn mengubah salinan data terbaru;
   mengembalikan false berarti entri yang dimaksud sudah tidak ada. */
function mutate(fn, what) {
  const job = queue.then(async () => {
    const n = structuredClone(d)
    for (let k = 0; k < 6; k++) if (!Array.isArray(n[k])) n[k] = []
    if (!n[6] || typeof n[6] !== 'object' || Array.isArray(n[6])) n[6] = {}
    if (fn(n) === false) return 'gone'
    n[6].ubah = { oleh: uid, apa: what, pada: Date.now() }
    let r
    try { r = await table().update({ data: n, rev: rev + 1 }).eq('id', 1).eq('rev', rev).select('rev').maybeSingle() } catch { return 'offline' }
    if (r.error) return 'offline'
    if (!r.data) { try { await load() } catch { return 'offline' } return 'conflict' }
    d = n; rev = r.data.rev; seenAt = Date.now(); return 'ok'
  })
  queue = job.catch(() => {})
  return job
}
const PROBLEM = { conflict: 'Pasanganmu baru saja mengubah data, jadi versi terbaru sudah dimuat. Isianmu masih ada. Periksa, lalu tekan Simpan lagi.', offline: 'Belum tersimpan. Periksa koneksi, lalu coba lagi.', gone: 'Entri ini sudah diubah atau dihapus pasanganmu. Tutup, lalu buka versi terbarunya.' }
async function quiet(fn, what, okText) {
  let r = await mutate(fn, what)
  if (r === 'ok') { if (okText) say(okText) } else say(r === 'offline' ? PROBLEM.offline : 'Pasanganmu baru saja mengubah data. Versi terbaru sudah dimuat, silakan coba lagi.', 5200)
  render(); return r === 'ok'
}
async function refresh(loud) {
  if (!ready) return
  try {
    await queue
    if (!loud) { const { data: x, error } = await table().select('rev').eq('id', 1).maybeSingle(); if (error || !x || x.rev === rev) return }
    if (!loud && (box.open || dragging() || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName))) return
    await load(); render(); say(loud ? 'Data sudah yang terbaru.' : 'Ada perubahan baru dari pasanganmu.')
  } catch { if (loud) say(PROBLEM.offline) }
}
setInterval(() => document.hidden || refresh(), 60000)
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - seenAt > 15000) refresh() })
const find = (rows, i, o) => { const s = JSON.stringify(o); return JSON.stringify(rows[i]) === s ? i : rows.findIndex(r => JSON.stringify(r) === s) }

/* ---------- masuk ---------- */
function loginView(mode = 'in', text = '') {
  ready = false; document.documentElement.dataset.theme = ''; document.title = 'Our Wedding Journey'
  const field = (l, t, a, eye) => `<label>${l}<span class="in"><input name="${t}" type="${t}" autocomplete="${a}" required ${t === 'password' ? 'minlength="8" placeholder="Minimal 8 karakter"' : 'placeholder="nama@email.com" inputmode="email" autocapitalize="none"'}>${eye ? `<button type="button" class="ico" data-a="eye" aria-label="Tampilkan kata sandi">${ic('eye')}</button>` : ''}</span></label>`
  const body = {
    in: field('Email', 'email', 'username') + field('Kata sandi', 'password', 'current-password', 1) + `<div class="acts"><button class="btn pri" value="in">Masuk</button><button class="btn" value="new">Buat akun</button></div><p class="msg" role="status">${esc(text)}</p><button type="button" class="lnk" data-a="mode" data-v="forgot">Lupa kata sandi?</button>`,
    forgot: '<p>Tulis email akunmu. Kami kirim tautan untuk membuat kata sandi baru.</p>' + field('Email', 'email', 'username') + `<div class="acts"><button class="btn pri" value="forgot">Kirim tautan</button></div><p class="msg" role="status"></p><button type="button" class="lnk" data-a="mode" data-v="in">Kembali ke halaman masuk</button>`,
    reset: field('Kata sandi baru', 'password', 'new-password', 1) + `<div class="acts"><button class="btn pri" value="reset">Simpan kata sandi</button></div><p class="msg" role="status">${esc(text)}</p>`
  }[mode]
  root.innerHTML = `<div class="login"><img class="fl a" src="assets/img/floral-tall.jpg" alt=""><img class="fl b" src="assets/img/floral-tall.jpg" alt=""><main class="enter"><div class="ttl"><img class="rings" src="assets/img/rings.jpg" alt="Lukisan cat air dua cincin pernikahan dengan bunga biru"><p class="script mono">${CONFIG.monogram.map(esc).join(' &amp; ')}</p><h1>Our Wedding Journey</h1></div><p class="tag" style="padding:0;background:none;border-radius:0;white-space:normal">Every beautiful beginning starts with a little planning.</p><form id="login">${body}</form></main></div>`
}
async function submitLogin(e) {
  e.preventDefault()
  const f = e.target, act = e.submitter?.value || f.querySelector('.pri').value, msg = f.querySelector('.msg'), email = f.elements.email?.value.trim(), password = f.elements.password?.value, bs = [...f.querySelectorAll('.btn')]
  if (bs[0].disabled) return
  bs.forEach(b => b.disabled = true); msg.textContent = 'Memeriksa akun…'
  try {
    if (act === 'forgot') {
      const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })
      msg.textContent = error ? error.status === 429 ? 'Terlalu banyak percobaan. Coba lagi nanti.' : 'Tautan belum terkirim. Periksa email dan koneksi.' : 'Jika email ini terdaftar, tautannya sudah dikirim. Cek juga folder spam.'; return
    }
    if (act === 'reset') {
      const { error } = await db.auth.updateUser({ password })
      if (error) { msg.textContent = 'Kata sandi belum tersimpan. Minta tautan baru bila tautan ini sudah lama.'; return }
      await open(); return
    }
    const { data, error } = act === 'new' ? await db.auth.signUp({ email, password }) : await db.auth.signInWithPassword({ email, password })
    if (error) { msg.textContent = error.status === 429 ? 'Terlalu banyak percobaan. Coba lagi nanti.' : act === 'new' ? 'Pendaftaran gagal. Periksa email dan sandi atau coba masuk.' : 'Periksa email dan kata sandi. Pastikan email sudah dikonfirmasi.'; return }
    if (!data.session) { msg.textContent = 'Cek kotak masuk dan spam untuk konfirmasi. Jika sudah punya akun, pilih Masuk.'; return }
    await open()
  } catch { msg.textContent = 'Periksa koneksi dan coba lagi.' } finally { bs.forEach(b => b.disabled = false) }
}
async function open() {
  const { data: { session } } = await db.auth.getSession()
  if (!session) return loginView()
  uid = session.user.id
  root.innerHTML = '<div class="shell"><aside class="side" aria-hidden="true"></aside><div id="app"><div class="page" role="status" aria-label="Memuat data"><div class="sk" style="height:64px;width:60%"></div><div class="sk" style="height:300px"></div><div class="sk" style="height:180px"></div></div></div></div>'
  try { await load() } catch (e) {
    if (e.denied) { await db.auth.signOut({ scope: 'local' }); return loginView('in', 'Akun ini belum memiliki akses. Pastikan memakai email yang diizinkan.') }
    root.innerHTML = `<div class="page"><h1>Data belum terbuka</h1><p>Koneksi sedang bermasalah. Data kalian tetap aman.</p><div><button class="btn pri" data-a="retry">Coba lagi</button></div></div>`; return
  }
  ready = true; page = Math.max(0, NAV.findIndex(n => slug(n[0]) === location.hash.slice(1))); shell(); render(true)
}
const slug = s => s.toLowerCase().replace(/\s/g, '-')

/* ---------- kerangka ---------- */
const monoHtml = () => { const [a, b] = mono(); return `<div class="monogram" role="img" aria-label="Monogram ${esc(a)} dan ${esc(b)}"><span>${esc(a)}</span><i>&amp;</i><span>${esc(b)}</span></div>` }
function shell() {
  let mini = false; try { mini = localStorage.getItem('wedding-mini') === '1' } catch {}
  root.innerHTML = `<div class="shell ${mini ? 'mini' : ''}"><aside class="side"><div class="top"><div id="mono"></div><button class="ico" data-a="mini"></button></div><nav aria-label="Navigasi utama">${SIDE.map(i => `<button data-a="go" data-v="${i}" title="${NAV[i][0]}">${ic(NAV[i][1])}<span>${NAV[i][0]}</span></button>`).join('')}</nav><div class="sync" id="sync"></div></aside><main id="app" tabindex="-1" style="outline:0"></main><nav class="dock" aria-label="Navigasi ponsel">${DOCK.map(i => `<button data-a="go" data-v="${i}">${ic(NAV[i][1], 21)}${NAV[i][0]}</button>`).join('')}<button data-a="more">${ic('ellipsis', 21)}Lainnya</button></nav></div>`
  miniIcon()
}
const miniIcon = () => { const m = $('.shell').classList.contains('mini'), b = $('[data-a=mini]'); b.innerHTML = ic(m ? 'panel-left-open' : 'panel-left-close'); b.setAttribute('aria-label', m ? 'Lebarkan menu' : 'Ciutkan menu') }
const lastChange = () => { const u = ex().ubah; return u?.pada ? `${esc(u.oleh === uid ? 'Kamu' : u.oleh === 'claude' ? 'Claude' : nameOf(u.oleh) || 'Pasanganmu')} memperbarui ${esc(u.apa || 'data')} ${ago(u.pada)}.` : 'Belum ada perubahan tersimpan.' }
function render(enter) {
  if (!ready) return
  document.documentElement.dataset.theme = THEMES.some(t => t[0] === ex().tema) ? ex().tema : ''
  $('#mono').innerHTML = monoHtml()
  $('#sync').innerHTML = `Tersinkron.<br>${lastChange()}<br><button class="lnk" data-a="refresh">Perbarui</button>`
  $$('[data-a=go]').forEach(b => +b.dataset.v === page ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'))
  !DOCK.includes(page) ? $('[data-a=more]').setAttribute('aria-current', 'page') : $('[data-a=more]').removeAttribute('aria-current')
  document.title = NAV[page][0] + ' · Our Wedding Journey'
  const app = $('#app'), html = [home, tasks, calendar, money, vendors, guests, settings, moodPage][page]()
  app.innerHTML = page ? `<div class="page ${enter ? 'enter' : ''}">${html}</div>` : `<div class="${enter ? 'enter' : ''}">${html}</div>`
  if (page in ui) drawList()
  if (page === 7) drawMood()
  tick(); if (enter && !calm.matches) $$('[data-up]').forEach(countUp)
}
function countUp(e) { const to = +e.dataset.up, t0 = performance.now(), f = t => { const p = Math.min(1, (t - t0) / 400); e.textContent = Math.round(to * (1 - (1 - p) ** 3)) + '%'; if (p < 1 && e.isConnected) requestAnimationFrame(f) }; requestAnimationFrame(f) }
const unfilter = u => Object.assign(u, { q: '', s: 'Semua' }, 'c' in u ? { c: 'Semua' } : {}, 'u' in u ? { u: 'Semua' } : {})
function go(i) { page = i; if (ui[i]) unfilter(ui[i]); history.replaceState(null, '', i ? '#' + slug(NAV[i][0]) : location.pathname); render(true); scrollTo(0, 0); $('#app').focus({ preventScroll: true }) }
function target() { const w = d[0]?.[1]; return isDate(w) ? new Date(w + 'T' + (/^\d\d:\d\d$/.test(ex().jam || '') ? ex().jam : '00:00')).getTime() : 0 }
function tick() {
  const c = $('#count'); if (!c) return
  const s = Math.floor((target() - Date.now()) / 1000)
  if (s < 0) { if (c.dataset.live) { delete c.dataset.live; render() } return }
  const v = [Math.floor(s / 86400), two(Math.floor(s / 3600) % 24), two(Math.floor(s / 60) % 60), two(s % 60)]
  c.querySelectorAll('b').forEach((b, i) => { if (b.textContent !== String(v[i])) b.textContent = v[i] })
}
setInterval(tick, 1000)

/* ---------- potongan tampilan ---------- */
const head = (t, s, k, l, i) => `<div class="head"><div><h1>${t}</h1><p>${s}</p></div>${l ? `<button class="btn pri" data-a="add" data-k="${k}">${ic(i, 18)}${l}</button>` : ''}</div>`
const empty = (b, t, k, l) => `<div class="empty"><b>${b}</b>${t}${l ? `<br><button class="btn" data-a="add" data-k="${k}">${ic('plus', 18)}${l}</button>` : ''}</div>`
const bar = (p, cls = '') => `<div class="bar ${cls}" aria-hidden="true"><i style="width:${Math.min(100, Math.max(0, p))}%"></i></div>`
const opts = (a, v) => a.map(o => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')
const search = (k, l) => `<div class="search">${ic('search', 18)}<input type="search" data-f="q" value="${esc(ui[k].q)}" placeholder="${l}" aria-label="${l}"></div>`
const pick = (k, f, a, l) => `<select data-f="${f}" aria-label="${l}">${a.map(o => `<option value="${esc(o)}"${o === ui[k][f] ? ' selected' : ''}>${o === 'Semua' ? 'Semua ' + (l === 'RSVP' ? l : l.toLowerCase()) : esc(o)}</option>`).join('')}</select>`
const has = (q, ...t) => !q || t.join(' ').toLowerCase().includes(q.toLowerCase())
function ring(p) { const r = 79.5, c = 2 * Math.PI * r; return `<div class="ring"><svg viewBox="0 0 168 168" role="img" aria-label="${p} persen tugas selesai"><circle cx="84" cy="84" r="${r}" fill="none" stroke="var(--line)" stroke-width="9"/>${p ? `<circle class="arc" cx="84" cy="84" r="${r}" fill="none" stroke="var(--main)" stroke-width="9" stroke-linecap="round" stroke-dasharray="${c * p / 100} ${c}" transform="rotate(-90 84 84)"/>` : ''}</svg><div><b data-up="${p}">${p}%</b></div></div>` }
function donut() {
  const s = slices(), t = sum(s, x => x.v), r = 101, c = 2 * Math.PI * r; let a = 0
  if (!t) return empty('Belum ada pengeluaran', 'Catat biaya pertama untuk melihat pembagian anggaran kalian.', 3, 'Tambah pengeluaran')
  const arcs = s.map(x => { const L = c * x.v / t, o = `<circle cx="114" cy="114" r="${r}" fill="none" stroke="${x.c}" stroke-width="26" stroke-dasharray="${Math.max(1, L - (s.length > 1 ? 2.5 : 0))} ${c}" stroke-dashoffset="${-a}" transform="rotate(-90 114 114)"><title>${esc(x.n)}: ${rp(x.v)} (${pct(x.v, t)}%)</title></circle>`; a += L; return o }).join('')
  return `<div class="chart"><div class="donut"><svg viewBox="0 0 228 228" role="img" aria-label="Estimasi per kategori: ${s.map(x => esc(x.n) + ' ' + pct(x.v, t) + ' persen').join(', ')}">${arcs}</svg><div><span>Estimasi</span><b>${short(t)}</b></div></div><ul class="legend num">${s.map(x => `<li><i style="background:${x.c}"></i><span>${esc(x.n)}</span>${rp(x.v)}<em>${pct(x.v, t)}%</em></li>`).join('')}</ul></div>`
}
function payBar(b) {
  return `<div>${bar(pct(b.paid, b.total))}<div class="barlab num"><span>Sudah dibayar <strong>${rp(b.paid)}</strong></span><span>Sisa tagihan <strong>${rp(b.due)}</strong></span></div></div>`
}
const over = b => b.cap && b.left < 0 ? `<p class="warn">${ic('triangle-alert', 18)}<span>Estimasi melewati batas anggaran sebesar <strong class="num">${rp(-b.left)}</strong>.</span></p>` : ''
const timeline = a => `<ul class="tl">${a.map(e => `<li><div class="d"><b>${+e.date.slice(8)}</b><span>${fmt(e.date, { month: 'short' })}</span></div><div class="m">${e.type === 'hari' ? ic('heart', 19) : '<i></i>'}</div><button data-a="open" data-k="${e.k}" data-i="${e.i}"><strong>${esc(e.t)}</strong><span>${esc(e.s)}</span></button></li>`).join('')}</ul>`
/* Foto barang di assets/p terenkripsi (AES-GCM). Kuncinya ada di data, jadi hanya terbuka setelah masuk. */
const pics = new Map()
function pic(ref) {
  if (!isPic(ref)) return Promise.resolve('')
  if (!pics.has(ref)) pics.set(ref, (async () => {
    if (stored(ref)) { const { data, error } = await store().download(ref); if (error) throw error; return URL.createObjectURL(data) }
    const raw = Uint8Array.from((ex().kunci || '').match(/../g) || [], h => parseInt(h, 16)), res = await fetch(`assets/p/${ref}.bin`)
    if (!res.ok) throw Error('foto')
    const b = await res.arrayBuffer(), key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt'])
    const img = new Blob([await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12))], { type: 'image/jpeg' })
    return new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(img) })
  })().catch(() => { pics.delete(ref); return '' }))
  return pics.get(ref)
}
/* Berkas unggahan: bucket privat `lampiran`, hanya untuk akun yang diizinkan. */
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', heif: 'image/heif', pdf: 'application/pdf', txt: 'text/plain', csv: 'text/csv', zip: 'application/zip', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }
const MAXFILE = 10485760, store = () => db.storage.from('lampiran'), stored = ref => /^[0-9a-f-]{36}\.[a-z]{3,4}$/.test(ref || '')
const extOf = n => (/\.([a-z0-9]+)$/i.exec(n || '') || ['', ''])[1].toLowerCase()
const isPic = ref => /^[0-9a-f]{8}$/.test(ref || '') || stored(ref) && /^(jpg|jpeg|png|webp|gif)$/.test(extOf(ref))
const sizeText = b => num(b) >= 1048576 ? (b / 1048576).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' MB' : num(b) ? Math.max(1, Math.round(b / 1024)) + ' KB' : ''
async function shrink(file) {
  if (!/^(jpg|jpeg|png|webp|heic|heif)$/.test(extOf(file.name)) && !/^image\/(jpeg|png|webp|hei[cf])$/.test(file.type)) return file
  try {
    const b = await createImageBitmap(file), s = Math.min(1, 1600 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * s); c.height = Math.round(b.height * s)
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height)
    const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .84)); return blob ? new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }) : file
  } catch { return file }
}
async function upload(file) {
  const e = extOf(file.name), ref = crypto.randomUUID() + '.' + e, { error } = await store().upload(ref, new File([file], ref, { type: MIME[e] }), { contentType: MIME[e] })
  if (error) throw error
  return ref
}
/* Hapus berkas yang tidak lagi dipakai tugas maupun moodboard. Gagal menghapus tidak mengganggu data. */
async function sweep(refs) { const used = new Set(list(1).flatMap(r => picks(r).map(z => z[2])).concat(pins().map(z => z.r))), a = refs.filter(r => stored(r) && !used.has(r)); if (a.length) try { await store().remove(a) } catch {} }
async function getFile(e) {
  const o = picks(list(1)[+e.dataset.i])[+e.dataset.v]; e.disabled = true
  try { const { data, error } = await store().download(o[2]); if (error) throw error; const a = document.createElement('a'), u = URL.createObjectURL(data), x = extOf(o[2]); a.href = u; a.download = extOf(o[0]) === x ? o[0] : o[0] + '.' + x; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000) } catch { say('File belum bisa dibuka. Periksa koneksi, lalu coba lagi.') } finally { e.disabled = false }
}
const loadPics = () => $$('img[data-pic]').forEach(async m => { const u = await pic(m.dataset.pic); if (u) { m.src = u; m.removeAttribute('data-pic') } else m.closest('.thumb')?.remove() })
const shop = u => /shopee/i.test(u) ? 'Lihat di Shopee' : /tokopedia/i.test(u) ? 'Lihat di Tokopedia' : 'Buka tautan'
const optHtml = (r, i) => picks(r).length ? `<ul class="picks">${picks(r).map((o, n) => `<li>${isPic(o[2]) ? `<button class="thumb sk" data-a="zoom" data-i="${i}" data-v="${n}" aria-label="Perbesar foto ${esc(o[0])}"><img data-pic="${esc(o[2])}" alt=""></button>` : ''}<div><span>${esc(o[0])}</span>${safeUrl(o[1]) ? `<a class="lnk" href="${esc(safeUrl(o[1]))}" target="_blank" rel="noopener noreferrer">${shop(o[1])}</a>` : ''}${stored(o[2]) && !isPic(o[2]) ? `<button class="lnk" data-a="getFile" data-i="${i}" data-v="${n}">${ic('download', 15)}Unduh ${extOf(o[2]).toUpperCase()}${o[3] ? ' · ' + sizeText(o[3]) : ''}</button>` : ''}</div></li>`).join('')}</ul>` : ''
const subHtml = (r, i) => subs(r).length ? `<ul class="subs">${subs(r).map((z, n) => `<li class="${z[1] ? 'done' : ''}"><label><span class="check"><input type="checkbox" data-a="sub" data-i="${i}" data-v="${n}" ${z[1] ? 'checked' : ''}><i>${ic('check', 13)}</i></span><span>${esc(z[0])}</span></label></li>`).join('')}</ul>` : ''
async function zoom(e) {
  const o = picks(list(1)[+e.dataset.i])[+e.dataset.v], u = await pic(o[2]); if (!u) return
  box.innerHTML = `<div class="sheet"><div class="sec"><h2 id="boxTitle">${esc(o[0])}</h2><button class="ico" data-a="close" aria-label="Tutup">${ic('x')}</button></div><img class="big" src="${u}" alt="Foto ${esc(o[0])}">${safeUrl(o[1]) ? `<a class="btn pri" href="${esc(o[1])}" target="_blank" rel="noopener noreferrer">${shop(o[1])}</a>` : ''}</div>`
  box.showModal()
}
function taskRow(r, i, slim) {
  const [due, near] = dueText(r[1]), sub = slim ? '' : [subs(r).length && `${subs(r).filter(z => z[1]).length} dari ${subs(r).length} isi selesai`, r[6], r[2]].filter(Boolean).map(esc).join(' · ')
  return `<li class="row ${r[3] ? 'done' : ''}"><label class="check"><input type="checkbox" data-a="done" data-i="${i}" ${r[3] ? 'checked' : ''} aria-label="Selesai: ${esc(r[0])}"><i>${ic('check', 15)}</i></label><button class="t" data-a="open" data-k="1" data-i="${i}"><strong>${esc(r[0])}</strong>${sub ? `<span>${sub}</span>` : ''}</button>${r[5] === 'Tinggi' && !r[3] ? '<span class="tag mid">Prioritas</span>' : ''}${due && !r[3] ? `<span class="due ${near ? 'near' : ''}">${due}</span>` : ''}${slim ? '' : `<button class="ico edit" data-a="open" data-k="1" data-i="${i}" aria-label="Edit ${esc(r[0])}" title="Edit">${ic('pencil', 17)}</button>` + subHtml(r, i) + optHtml(r, i)}</li>`
}
const order = a => a.sort((x, y) => (x.r[3] ? 1 : 0) - (y.r[3] ? 1 : 0) || (x.r[1] || '9').localeCompare(y.r[1] || '9') || (y.r[5] === 'Tinggi') - (x.r[5] === 'Tinggi') || x.i - y.i)
const withIndex = k => list(k).map((r, i) => ({ r, i }))
function road() {
  const vend = list(4).some(r => /Dipesan|Selesai/.test(r[3]))
  const own = ex().tonggak, a = (Array.isArray(own) ? own : DEFROAD(vend)).map((r, i) => ({ t: r[0], s: isDate(r[1]) ? long(r[1]) : r[2] ? 'Selesai' : '', done: !!r[2], i }))
  const past = isDate(d[0]?.[1]) && dayDiff(d[0][1]) < 0
  a.push({ t: 'Hari bahagia', s: long(d[0]?.[1]), done: past })
  const last = a.map(x => x.done).lastIndexOf(true), cur = a.findIndex((x, i) => !x.done && i > last)
  return `<ol>${a.map((x, i) => `<li class="${x.done ? 'done' : i === cur ? 'now' : ''}"><i>${x.done ? ic('check', 14) : ''}</i><strong>${esc(x.t)}</strong><span>${x.s || (i === cur ? 'Langkah berikutnya' : i < cur ? 'Belum ditandai' : 'Menanti')}</span></li>`).join('')}</ol>`
}
const DEFROAD = v => [['Lamaran', '', false], ['Tentukan tanggal', '', isDate(d[0]?.[1])], ['Pilih vendor', '', !!v], ['Sebar undangan', '', false]]
function partnerNote() {
  const c = ex().catatan || {}, o = Object.entries(c).filter(([, n]) => n?.t).sort((a, b) => b[1].pada - a[1].pada), pickd = o.find(([u]) => u !== uid) || o[0]
  if (!pickd) return `<figure><blockquote>Tinggalkan catatan kecil untuk pasanganmu.</blockquote><button class="btn" style="margin-top:16px" data-a="note">${ic('pencil', 17)}Tulis catatan</button></figure>`
  const [u, n] = pickd
  return `<figure><blockquote>“${esc(n.t)}”</blockquote><figcaption>Catatan kecil dari ${u === uid ? 'kamu' : esc(nameOf(u) || 'pasanganmu')}, ${ago(n.pada)}</figcaption><button class="lnk" data-a="note">${u === uid ? 'Ubah catatan' : 'Balas dengan catatan'}</button></figure>`
}
const photo = () => /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(ex().foto || '') ? `<div class="photo"><img src="${ex().foto}" alt="Foto kalian berdua"></div>` : ''

/* ---------- halaman ---------- */
function home() {
  const [name, w] = d[0] || [], x = ex(), h = new Date().getHours(), greet = 'Selamat ' + (h < 11 ? 'pagi' : h < 15 ? 'siang' : h < 18 ? 'sore' : 'malam')
  const t = list(1), done = t.filter(r => r[3]).length, open = order(withIndex(1).filter(o => !o.r[3])), near = open.filter(o => isDate(o.r[1]) && dayDiff(o.r[1]) <= 7).length
  const p = people(), title = p.length === 2 ? `${esc(p[0])} <i>&amp;</i> ${esc(p[1])}` : esc(name || 'Menuju hari bahagia')
  const b = budget(), ev = events().filter(e => dayDiff(e.date) >= 0), soon = ev.filter(e => e.type !== 'hari').slice(0, 3).concat(ev.filter(e => e.type === 'hari'))
  const live = target() > Date.now(), days = isDate(w) ? dayDiff(w) : null
  const [qt, qa] = QUOTES[Math.floor(Date.parse(iso(new Date())) / 864e5) % QUOTES.length].split('|')
  const quick = [[1, 'tugas', 'plus'], [3, 'pengeluaran', 'receipt'], [4, 'vendor', 'store'], [5, 'tamu', 'user-plus'], [2, 'agenda', 'calendar-plus']]
  return `<header class="hero"><img src="assets/img/couple.jpg" alt=""><div class="txt"><div class="hello"><span>${greet}${me() ? ', ' + esc(me()) : ''}</span>${monoHtml()}</div><h1>${title}</h1>
<div class="meta">${isDate(w) ? `<span>${fmt(w, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>` : ''}${x.lokasi ? `<span>${ic('map-pin', 17)}${esc(x.lokasi)}</span>` : ''}${isDate(w) || name ? `<button class="lnk" data-a="open" data-k="0" data-i="0">${ic('pencil', 15)}Ubah</button>` : ''}</div>
${live ? `<p class="script">Our forever starts in</p><div class="count" id="count" data-live="1" role="timer" aria-label="${Math.floor((target() - Date.now()) / 864e5)} hari lagi"><div><b></b><span>hari</span></div><div><b></b><span>jam</span></div><div><b></b><span>menit</span></div><div><b></b><span>detik</span></div></div>` : isDate(w) ? `<p class="script">${days === 0 ? 'Today is the day' : 'Happily ever after'}</p><div class="count"><div><b>${Math.abs(days)}</b><span>${days === 0 ? 'hari ini, selamat berbahagia' : 'hari bersama'}</span></div></div>` : `<div class="nodate"><p>Kapan hari bahagianya? Isi tanggal untuk memulai hitung mundur.</p><button class="btn pri" data-a="open" data-k="0" data-i="0">${ic('calendar-plus', 18)}Tentukan tanggal</button></div>`}</div></header>
<div class="home"><div class="quick">${quick.map(([k, l, i], n) => `<button class="btn ${n ? '' : 'pri'}" data-a="add" data-k="${k}">${ic(i, 18)}<span><span>Tambah </span>${l}</span></button>`).join('')}</div>
<section class="prep"><div class="l">${ring(pct(done, t.length))}<div><h2>Persiapan kita</h2><p><strong style="color:var(--ink)">${done} tugas selesai</strong>, ${t.length - done} lagi menanti.${near ? `<br>${near} di antaranya sudah dekat.` : ''}</p><button class="lnk" data-a="go" data-v="1">Lihat checklist</button></div></div><div class="r">${open.length ? `<ul class="rows">${open.slice(0, 3).map(o => taskRow(o.r, o.i, 1)).join('')}</ul>` : t.length ? empty('Semua tugas selesai', 'Nikmati harinya. Kalian sudah menyiapkan semuanya.') : empty('Checklist masih kosong', 'Mulai dari satu hal kecil.', 1, 'Tambah tugas')}</div></section>
<div class="duo"><section><div class="sec"><h2>Anggaran</h2><button class="lnk" data-a="go" data-v="3">Lihat rincian</button></div>${donut()}${b.total ? payBar(b) : ''}${over(b)}${b.cap && b.left >= 0 ? `<p class="mute num">Dari total anggaran <strong style="color:var(--ink)">${rp(b.cap)}</strong>, masih ada ruang <strong style="color:var(--ok)">${rp(b.left)}</strong>.</p>` : b.cap ? '' : `<button class="lnk" style="align-self:flex-start" data-a="open" data-k="0" data-i="0">Atur batas anggaran</button>`}</section>
<section><div class="sec"><h2>Agenda terdekat</h2><button class="lnk" data-a="go" data-v="2">Kalender</button></div>${soon.length ? timeline(soon) : empty('Belum ada agenda', 'Tambahkan jadwal survei atau pertemuan vendor.', 2, 'Tambah agenda')}</section></div>
<section class="road"><div class="sec"><h2>Perjalanan kita</h2><button class="lnk" data-a="go" data-v="6">Atur</button></div>${road()}</section>
<div class="notes">${photo()}${partnerNote()}<figure class="quote"><blockquote>${esc(qt)}</blockquote><figcaption>${qa ? esc(qa) : 'Untuk hari ini'}</figcaption></figure></div></div>`
}
function tasks() {
  const t = list(1), n = t.filter(r => r[3]).length
  return head('Checklist', `${n} dari ${t.length} tugas selesai`, 1, 'Tambah tugas', 'plus') + bar(pct(n, t.length)) + `<div class="tools">${search(1, 'Cari tugas')}${pick(1, 's', ['Semua', 'Belum selesai', 'Selesai', 'Terlambat', 'Prioritas tinggi'], 'Status')}</div><div id="list"></div>`
}
function calendar() {
  const ev = events(), y = month.getFullYear(), m = month.getMonth(), pre = iso(month).slice(0, 7), n = new Date(y, m + 1, 0).getDate(), today = iso(new Date()), of = x => ev.filter(e => e.date === x), sel = of(picked), mon = ev.filter(e => e.date.startsWith(pre))
  const day = i => { const x = pre + '-' + two(i), e = of(x), types = [...new Set(e.map(z => z.type))], big = types.includes('hari'); return `<button class="day ${x === today ? 'now' : ''} ${big ? 'big' : ''}" data-a="day" data-v="${x}" aria-pressed="${x === picked}" aria-label="${long(x)}${e.length ? ', ' + e.map(z => esc(z.t)).join(', ') : ''}">${i}<span class="dots">${big ? ic('heart', 13) : types.map(z => `<i class="dot ${z}"></i>`).join('')}</span></button>` }
  return head('Kalender', 'Agenda, tenggat tugas, dan jatuh tempo dalam satu tempat', 2, 'Tambah agenda', 'calendar-plus') + `<div class="cal"><section><div class="sec"><button class="ico" data-a="month" data-v="-1" aria-label="Bulan sebelumnya">${ic('chevron-left')}</button><h2 aria-live="polite">${month.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}</h2><button class="ico" data-a="month" data-v="1" aria-label="Bulan berikutnya">${ic('chevron-right')}</button></div><div class="month">${['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(x => `<span>${x}</span>`).join('')}${'<div></div>'.repeat((month.getDay() + 6) % 7)}${Array.from({ length: n }, (_, i) => day(i + 1)).join('')}</div><div class="key"><span><i class="dot agenda"></i>Agenda</span><span><i class="dot tugas"></i>Tenggat tugas</span><span><i class="dot bayar"></i>Jatuh tempo</span><span>${ic('heart', 14)}Hari pernikahan</span></div></section>
<section><h2>${fmt(picked, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>${sel.length ? timeline(sel) : '<p class="mute">Tidak ada jadwal pada tanggal ini.</p>'}<div><button class="btn" data-a="add" data-k="2" data-v="${picked}">${ic('plus', 18)}Agenda di tanggal ini</button></div><h2 style="margin-top:22px">Sepanjang bulan</h2>${mon.length ? timeline(mon) : '<p class="mute">Belum ada jadwal bulan ini.</p>'}</section></div>`
}
function money() {
  const b = budget(), c = { 'Belum dibayar': [0, 0], DP: [0, 0], Cicilan: [0, 0], Lunas: [0, 0] }
  list(3).forEach(r => { const s = c[payState(r[1], r[2], r[6])]; s[0]++; s[1] += Math.max(0, num(r[1]) - num(r[2])) })
  return head('Anggaran', b.cap ? `Batas anggaran <span class="num">${rp(b.cap)}</span> <button class="lnk" data-a="open" data-k="0" data-i="0">Ubah</button>` : '<button class="lnk" data-a="open" data-k="0" data-i="0">Atur batas anggaran</button>', 3, 'Tambah pengeluaran', 'receipt') + over(b) + `<div class="figs"><div><span>Estimasi biaya</span><b>${rp(b.total)}</b></div><div><span>Sudah dibayar</span><b>${rp(b.paid)}</b></div><div><span>Sisa tagihan</span><b>${rp(b.due)}</b></div><div><span>${b.cap && b.left < 0 ? 'Melebihi anggaran' : 'Sisa anggaran'}</span><b class="${b.cap ? b.left < 0 ? 'bad' : 'ok' : ''}">${b.cap ? rp(Math.abs(b.left)) : 'Belum diatur'}</b></div></div>
${b.total ? `<div class="duo"><section>${donut()}</section><section><h2>Pembayaran</h2>${payBar(b)}<ul class="rows">${Object.entries(c).map(([s, v]) => `<li class="row" style="min-height:50px">${payTag(s)}<span style="flex:1">${v[0]} pos</span><span class="num mute">${v[1] ? 'sisa ' + rp(v[1]) : ''}</span></li>`).join('')}</ul></section></div>` : ''}
<div class="tools">${search(3, 'Cari pengeluaran')}${pick(3, 's', ['Semua', 'Belum dibayar', 'DP', 'Cicilan', 'Lunas'], 'Status')}</div><div id="list"></div>`
}
function vendors() {
  const v = list(4), cats = [...new Set(v.map(r => r[1]).filter(Boolean))].sort()
  if (ui[4].c !== 'Semua' && !cats.includes(ui[4].c)) ui[4].c = 'Semua'
  return head('Vendor', `${v.length} vendor, ${v.filter(r => /Dipesan|Selesai/.test(r[3])).length} sudah dipesan`, 4, 'Tambah vendor', 'store') + `<div class="tools">${search(4, 'Cari vendor')}${pick(4, 's', ['Semua', ...VSTAT], 'Status')}${pick(4, 'c', ['Semua', ...cats], 'Kategori')}</div><div id="list"></div>`
}
function guests() {
  const g = list(5), by = s => sum(g.filter(r => (r[2] || RSVP[0]) === s), r => r[1])
  return head('Daftar Tamu', 'Undangan dan konfirmasi kehadiran', 5, 'Tambah tamu', 'user-plus') + `<div class="figs"><div><span>Total undangan</span><b>${g.length}</b>${g.length ? `<span>${[...INVITE, UNSET].map(z => [g.filter(r => invite(r) === z).length, z.toLowerCase()]).filter(z => z[0] || z[1] !== UNSET.toLowerCase()).map(z => z.join(' ')).join(' · ')}</span>` : ''}</div><div><span>Estimasi hadir</span><b>${by('Hadir') + by('Belum menjawab')} orang</b></div><div><span>Sudah konfirmasi hadir</span><b class="ok">${by('Hadir')} orang</b></div><div><span>Belum menjawab</span><b>${by('Belum menjawab')} orang</b></div></div><div class="tools">${search(5, 'Cari tamu')}${pick(5, 's', ['Semua', ...RSVP], 'RSVP')}${pick(5, 'c', ['Semua', ...GROUPS], 'Kategori')}${pick(5, 'u', ['Semua', ...INVITE, UNSET], 'Undangan')}</div><div id="list"></div>`
}
function drawList() {
  const u = ui[page], el = $('#list'), none = `<div class="empty"><b>Tidak ada yang cocok</b>Coba kata kunci atau filter lain.<br><button class="btn" data-a="clear">Hapus filter</button></div>`
  let a = withIndex(page)
  if (page === 1) {
    if (!a.length) return el.innerHTML = empty('Checklist masih kosong', 'Mulai dari satu hal kecil.', 1, 'Tambah tugas')
    const late = r => !r[3] && isDate(r[1]) && dayDiff(r[1]) < 0, f = { Semua: () => 1, 'Belum selesai': r => !r[3], Selesai: r => r[3], Terlambat: late, 'Prioritas tinggi': r => r[5] === 'Tinggi' }[u.s]
    a = a.filter(o => f(o.r) && has(u.q, o.r[0], o.r[2], o.r[6], o.r[8], ...picks(o.r).map(z => z[0]), ...subs(o.r).map(z => z[0]), taskCat(o.r)))
    if (!a.length) return el.innerHTML = none
    const cats = [...CATS, ...new Set(a.map(o => taskCat(o.r)).filter(c => !CATS.includes(c)))]
    el.innerHTML = cats.map(c => { const g = order(a.filter(o => taskCat(o.r) === c)); if (!g.length) return ''; const all = list(1).filter(r => taskCat(r) === c), n = all.filter(r => r[3]).length; return `<details class="group" data-c="${esc(c)}" ${u.shut[c] && !u.q ? '' : 'open'}><summary><h3>${esc(c)}</h3>${bar(pct(n, all.length), 'thin')}<span class="mute num">${n} dari ${all.length}</span>${ic('chevron-down')}</summary>${[...new Set(g.map(o => o.i).sort((p, q) => p - q).map(j => list(1)[j][8] || ''))].map(s => { const h = all.filter(r => (r[8] || '') === s); return `${s ? `<h4>${esc(s)}<span>${h.filter(r => r[3]).length} dari ${h.length}</span></h4>` : ''}<ul class="rows">${g.filter(o => (o.r[8] || '') === s).map(o => taskRow(o.r, o.i)).join('')}</ul>` }).join('')}</details>` }).join('')
    loadPics()
    $$('.group').forEach(g => g.addEventListener('toggle', () => { u.shut[g.dataset.c] = !g.open }))
  }
  if (page === 3) {
    if (!a.length) return el.innerHTML = empty('Belum ada pengeluaran', 'Catat estimasi dulu. Pembayarannya bisa menyusul.', 3, 'Tambah pengeluaran')
    a = a.filter(o => (u.s === 'Semua' || payState(o.r[1], o.r[2], o.r[6]) === u.s) && has(u.q, o.r[0], o.r[3], costCat(o.r)))
    el.innerHTML = a.length ? `<table><thead><tr><th>Pengeluaran</th><th class="n">Biaya</th><th class="n">Dibayar</th><th class="n">Sisa</th><th>Jatuh tempo</th><th>Status</th></tr></thead><tbody class="num">${a.map(({ r, i }) => { const s = payState(r[1], r[2], r[6]), [due, near] = dueText(r[5]); return `<tr><td class="k"><button class="t" data-a="open" data-k="3" data-i="${i}"><strong>${esc(r[0])}</strong><span>${[costCat(r), r[3]].filter(Boolean).map(esc).join(' · ')}</span></button></td><td class="n" data-l="Biaya">${rp(r[1])}</td><td class="n" data-l="Dibayar">${rp(r[2])}</td><td class="n" data-l="Sisa">${rp(Math.max(0, num(r[1]) - num(r[2])))}</td><td data-l="Jatuh tempo"><span class="due ${near && s !== 'Lunas' ? 'near' : ''}">${s === 'Lunas' ? 'Selesai' : due || 'Belum diisi'}</span></td><td data-l="Status">${payTag(s)}</td></tr>` }).join('')}</tbody></table>` : none
  }
  if (page === 4) {
    if (!a.length) return el.innerHTML = empty('Belum ada vendor', 'Simpan kandidat, kontak, dan harganya di sini supaya mudah dibandingkan.', 4, 'Tambah vendor')
    a = a.filter(o => (u.s === 'Semua' || (o.r[3] || 'Survei') === u.s) && (u.c === 'Semua' || o.r[1] === u.c) && has(u.q, o.r[0], o.r[1], o.r[2], o.r[4]))
    el.innerHTML = a.length ? `<div class="cards">${a.map(({ r, i }) => { const wa = waNumber(r), st = r[3] || 'Survei'; return `<article class="card"><div class="sec"><div><h3>${esc(r[0])}</h3><span class="mute">${esc(r[1] || 'Tanpa kategori')}</span></div><span class="tag ${/Dipesan|Selesai/.test(st) ? 'ok' : st === 'Negosiasi' ? 'mid' : ''}">${esc(st)}</span></div><dl class="num">${r[2] ? `<dt>Kontak</dt><dd>${esc(r[2])}</dd>` : ''}${num(r[5]) ? `<dt>Harga</dt><dd><strong>${rp(r[5])}</strong></dd><dt>Pembayaran</dt><dd>${payState(r[5], r[6])}</dd>` : ''}</dl>${r[4] ? `<p class="mute">${esc(r[4])}</p>` : ''}<div class="ft">${wa ? `<a class="btn" href="https://wa.me/${wa}" target="_blank" rel="noopener noreferrer">${ic('message-circle', 17)}WhatsApp</a>` : ''}<button class="btn" data-a="open" data-k="4" data-i="${i}">${ic('pencil', 16)}Ubah</button></div></article>` }).join('')}</div>` : none
  }
  if (page === 5) {
    if (!a.length) return el.innerHTML = empty('Belum ada tamu', 'Mulai dari keluarga terdekat, lalu teman.', 5, 'Tambah tamu')
    a = a.filter(o => (u.s === 'Semua' || (o.r[2] || RSVP[0]) === u.s) && (u.c === 'Semua' || guestCat(o.r) === u.c) && (u.u === 'Semua' || invite(o.r) === u.u) && has(u.q, o.r[0], o.r[3], guestCat(o.r)))
    el.innerHTML = a.length ? `<ul class="rows">${a.map(({ r, i }) => { const s = r[2] || RSVP[0]; return `<li class="row guest"><button class="t" data-a="open" data-k="5" data-i="${i}"><strong>${esc(r[0])}</strong><span class="num">${[num(r[1]) + ' orang', guestCat(r), r[3] !== guestCat(r) && r[3]].filter(Boolean).map(esc).join(' · ')}</span></button><span class="tag ${{ Hadir: 'ok', 'Tidak hadir': 'bad' }[s] || ''}" style="display:block">${esc(s)}</span><div class="seg" role="group" aria-label="Undangan untuk ${esc(r[0])}">${INVITE.map(z => `<button data-a="invite" data-i="${i}" data-v="${z}" aria-pressed="${r[5] === z}">${z}</button>`).join('')}</div></li>` }).join('')}</ul>` : none
  }
}
function settings() {
  const x = ex(), own = Array.isArray(x.tonggak) ? x.tonggak : DEFROAD(list(4).some(r => /Dipesan|Selesai/.test(r[3]))), b = (a, i, l, v = '') => `<button class="btn" data-a="${a}" data-v="${v}">${ic(i, 17)}${l}</button>`
  return head('Pengaturan', 'Berlaku untuk kalian berdua') + `<div class="sets">
<section><h2>Pernikahan</h2><p>${esc(d[0]?.[0] || 'Nama belum diisi')}${isDate(d[0]?.[1]) ? ', ' + long(d[0][1]) : ''}${x.lokasi ? ', ' + esc(x.lokasi) : ''}</p><div class="acts"><button class="btn" data-a="open" data-k="0" data-i="0">${ic('pencil', 17)}Ubah detail</button></div></section>
<section><h2>Sapaan dan monogram</h2><p class="mute">Kamu disapa ${me() ? '“' + esc(me()) + '”' : 'tanpa nama'}. Monogram kalian ${mono().map(esc).join(' &amp; ')}.</p><div class="acts">${b('me', 'pencil', 'Ubah')}</div></section>
<section><h2>Warna tema</h2><div class="swatches">${THEMES.map(t => `<button data-a="theme" data-v="${t[0]}" aria-pressed="${(x.tema || '') === t[0]}"><i style="background:${t[2]}"></i>${t[1]}</button>`).join('')}</div></section>
<section><h2>Foto berdua</h2>${photo() || '<p class="mute">Foto tampil di Beranda dan hanya terlihat setelah masuk.</p>'}<div class="acts"><label class="btn file">${ic('image', 17)}${photo() ? 'Ganti foto' : 'Pilih foto'}<input type="file" accept="image/*" data-a="photo"></label>${photo() ? b('unphoto', 'trash-2', 'Hapus foto') : ''}</div></section>
<section><h2>Catatan untuk pasangan</h2><p class="mute">${x.catatan?.[uid]?.t ? '“' + esc(x.catatan[uid].t) + '”' : 'Belum ada catatan darimu.'}</p><div class="acts">${b('note', 'pencil', 'Tulis catatan')}</div></section>
<section><h2>Perjalanan kita</h2><ul class="rows">${own.map((r, i) => `<li class="row"><button class="t" data-a="road" data-v="${i}"><strong>${esc(r[0])}</strong><span>${[long(r[1]), r[2] ? 'Selesai' : 'Belum selesai'].filter(Boolean).join(' · ')}</span></button>${ic('pencil', 16)}</li>`).join('')}</ul><div class="acts">${b('road', 'plus', 'Tambah momen', -1)}</div></section>
<section><h2>Cadangan dan sinkronisasi</h2><p class="mute">${lastChange()} Cadangan berisi seluruh data kalian, kecuali foto moodboard dan file lampiran tugas. Simpan di tempat pribadi.</p><div class="acts">${b('backup', 'download', 'Unduh cadangan')}${b('refresh', 'refresh-cw', 'Perbarui data')}</div></section>
<section><h2>Akun</h2><div class="acts">${b('logout', 'log-out', 'Keluar')}</div></section></div>`
}

/* ---------- formulir ---------- */
const who = () => ['', ...people(), 'Berdua']
/* [kolom, label, jenis, pilihan, atribut tambahan, keterangan] */
const FORMS = {
  0: ['Detail pernikahan', () => [[0, 'Nama pasangan', 'text', 0, 'required placeholder="Nama & Nama"'], [1, 'Tanggal pernikahan', 'date'], ['jam', 'Jam mulai', 'time'], ['lokasi', 'Lokasi', 'text', 0, 'w'], [2, 'Batas anggaran', 'rp', 0, 'w']], 'detail pernikahan'],
  1: ['Tugas', () => [[0, 'Judul tugas', 'text', 0, 'required'], [2, 'Catatan', 'area'], ['isi', '', 'extra'], [4, 'Kategori', 'select', CATS], [1, 'Tenggat', 'date'], [5, 'Prioritas', 'select', ['Normal', 'Tinggi', 'Rendah']], [6, 'Penanggung jawab', 'select', who()], [8, 'Kelompok', 'text', 0, 'w placeholder="Misalnya Makeup"', 'Opsional, untuk mengelompokkan tugas dalam satu kategori.']], 'checklist'],
  2: ['Agenda', () => [[0, 'Nama agenda', 'text', 0, 'required'], [1, 'Tanggal', 'date', 0, 'required'], [3, 'Jam', 'time'], [4, 'Jenis', 'select', ['Survei', 'Pertemuan vendor', 'Fitting', 'Keluarga', 'Acara', 'Lainnya'], 'w'], [2, 'Lokasi atau catatan', 'area']], 'kalender'],
  3: ['Pengeluaran', () => [[0, 'Nama pengeluaran', 'text', 0, 'required'], [4, 'Kategori', 'select', CATS], [5, 'Jatuh tempo', 'date'], [1, 'Biaya', 'rp', 0, 'required'], [2, 'Sudah dibayar', 'rp'], [6, 'Cara bayar bertahap', 'select', ['DP', 'Cicilan'], 'w', 'Status menjadi Lunas saat pembayaran sama dengan biaya.'], [3, 'Vendor atau catatan', 'area']], 'anggaran'],
  4: ['Vendor', () => [[0, 'Nama vendor', 'text', 0, 'required'], [1, 'Kategori', 'select', CATS], [3, 'Status kerja sama', 'select', VSTAT], [2, 'Nama kontak', 'text'], [7, 'WhatsApp', 'tel', 0, 'placeholder="08…"'], [5, 'Harga', 'rp'], [6, 'Sudah dibayar', 'rp'], [4, 'Catatan', 'area']], 'vendor'],
  5: ['Tamu', () => [[0, 'Nama tamu', 'text', 0, 'required'], [1, 'Jumlah orang', 'int', 0, 'required'], [2, 'Konfirmasi', 'select', RSVP], [4, 'Kategori', 'select', GROUPS], [5, 'Undangan', 'select', ['', ...INVITE]], [3, 'Kontak atau keterangan', 'text', 0, 'w']], 'daftar tamu']
}
function sheet(title, fields, val, onSave, onDelete, extra) {
  box.innerHTML = `<form class="sheet" novalidate><div class="sec"><h2 id="boxTitle">${esc(title)}</h2><button type="button" class="ico" data-a="close" aria-label="Tutup">${ic('x')}</button></div><div class="grid">${fields.map(([k, l, t, o, attr = '', hint], n) => {
    if (t === 'extra') return extra.html
    const v = val(k), wide = t === 'area' || n === 0 || /\bw\b/.test(attr), at = attr.replace(/\bw\b/, ''), id = `name="f${n}"`
    const c = t === 'select' ? `<select ${id}>${(v && !o.includes(v) ? [...o, v] : o).map(z => `<option value="${esc(z)}"${z === v ? ' selected' : ''}>${esc(z || 'Belum ditentukan')}</option>`).join('')}</select>` : t === 'area' ? `<textarea ${id}>${esc(v)}</textarea>` : t === 'rp' ? `<input ${id} type="text" inputmode="numeric" data-rp placeholder="Rp 0" autocomplete="off" value="${num(v) ? rp(v) : ''}" ${at}>` : t === 'int' ? `<input ${id} type="text" inputmode="numeric" autocomplete="off" value="${esc(v || 1)}" ${at}>` : `<input ${id} type="${t}" autocomplete="off" value="${esc(v)}" ${at}>`
    return `<label class="${wide ? 'w' : ''}">${l}${c}${hint ? `<small>${hint}</small>` : ''}</label>`
  }).join('')}</div><p class="err" role="alert" hidden></p><div class="ft"><button class="btn pri">Simpan</button>${onDelete ? `<button type="button" class="btn bad" data-del>${ic('trash-2', 17)}<span>Hapus</span></button>` : ''}</div></form>`
  const f = box.firstChild, err = f.querySelector('.err'), fail = t => { err.textContent = t; err.hidden = false; err.scrollIntoView({ block: 'nearest' }) }
  const run = async (job, text) => { const bs = [...f.querySelectorAll('.ft .btn')]; bs.forEach(b => b.disabled = true); err.hidden = true; const r = await job(); bs.forEach(b => b.disabled = false); if (r === 'ok') { box.close(); say(text); render(); return } if (r === 'conflict' || r === 'gone') render(); fail(PROBLEM[r] || r || PROBLEM.offline) }
  f.addEventListener('submit', e => {
    e.preventDefault(); if (f.querySelector('.pri').disabled) return
    const out = fields.map(([k, l, t], n) => { if (t === 'extra') return null; const v = f.elements['f' + n].value.trim(); return [k, t === 'rp' ? num(v.replace(/\D/g, '')) : t === 'int' ? Math.max(1, num(v.replace(/\D/g, ''))) : v] }).filter(Boolean)
    const miss = fields.findIndex(([, , , , a = ''], n) => /required/.test(a) && !f.elements['f' + n].value.trim())
    if (miss >= 0) { fail(`${fields[miss][1]} perlu diisi.`); f.elements['f' + miss].focus(); return }
    run(() => onSave(out), 'Tersimpan.')
  })
  f.addEventListener('input', e => { if ('rp' in e.target.dataset) { const n = num(e.target.value.replace(/\D/g, '')); e.target.value = n ? rp(n) : '' } })
  if (extra) extra.bind(f, fail)
  const del = f.querySelector('[data-del]')
  if (del) del.onclick = () => { if (!del.dataset.sure) { del.dataset.sure = 1; del.querySelector('span').textContent = 'Yakin hapus?'; setTimeout(() => { delete del.dataset.sure; if (del.isConnected) del.querySelector('span').textContent = 'Hapus' }, 4000); return } run(onDelete, 'Entri dihapus.') }
  if (!box.open) box.showModal()
}
/* Isi tugas dan lampiran di dalam formulir tugas. Berkas baru diunggah saat Simpan ditekan. */
function taskExtra(o) {
  const items = subs(o || []).map(z => [...z]), files = (o ? picks(o) : []).map(z => ({ n: z[0] || '', u: z[1] || '', ref: z[2] || '', size: z[3] || 0, link: !z[2] })), made = new Set()
  let f, fail, saved = false
  const html = `<fieldset class="w extra"><legend>Isi tugas</legend><ul data-items></ul><button type="button" class="btn sm" data-x="item">${ic('plus', 17)}Tambah isi</button></fieldset>
<fieldset class="w extra"><legend>Lampiran</legend><ul data-files></ul><div class="acts"><button type="button" class="btn sm" data-x="link">${ic('link', 17)}Tautan</button><label class="btn sm file">${ic('image', 17)}Gambar<input type="file" accept="image/*" multiple aria-label="Tambah gambar"></label><label class="btn sm file">${ic('paperclip', 17)}File<input type="file" accept=".${Object.keys(MIME).join(',.')}" multiple aria-label="Tambah file"></label></div><small>Maksimal 10 MB per file. Hanya kalian berdua yang bisa membukanya.</small></fieldset>`
  const drop = (kind, n, l) => `<button type="button" class="ico" data-x="${kind}" data-v="${n}" aria-label="Hapus ${esc(l || 'baris ini')}">${ic('trash-2', 17)}</button>`
  const draw = () => {
    f.querySelector('[data-items]').innerHTML = items.map((z, n) => `<li><input type="text" data-t="${n}" value="${esc(z[0])}" placeholder="Misalnya bandingkan harga" aria-label="Isi ${n + 1}">${drop('noitem', n, z[0])}</li>`).join('')
    f.querySelector('[data-files]').innerHTML = files.map((z, n) => `<li>${z.link ? `<span class="kind">${ic('link')}</span>` : z.view || isPic(z.ref) ? `<span class="kind"><img ${z.view ? `src="${z.view}"` : `data-pic="${esc(z.ref)}"`} alt=""></span>` : `<span class="kind">${ic('file-text')}</span>`}<div><input type="text" data-n="${n}" value="${esc(z.n)}" placeholder="Nama lampiran" aria-label="Nama lampiran ${n + 1}">${z.link || z.u ? `<input type="text" inputmode="url" autocapitalize="none" data-u="${n}" value="${esc(z.u)}" placeholder="https://…" aria-label="Tautan ${n + 1}">` : `<small>${[(extOf(z.ref) || extOf(z.file?.name)).toUpperCase(), sizeText(z.size)].filter(Boolean).join(' · ')}</small>`}</div>${drop('nofile', n, z.n)}</li>`).join('')
    f.querySelectorAll('[data-files] img[data-pic]').forEach(async m => { const u = await pic(m.dataset.pic); if (u) m.src = u })
  }
  return {
    html,
    bind(form, no) {
      f = form; fail = no; draw()
      const add = () => { items.push(['', false]); draw(); f.querySelector(`[data-t="${items.length - 1}"]`).focus() }
      f.addEventListener('input', e => { const q = e.target.dataset; if (q.t) items[q.t][0] = e.target.value; if (q.n) files[q.n].n = e.target.value; if (q.u) files[q.u].u = e.target.value })
      f.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.t) { e.preventDefault(); if (e.target.value.trim()) add() } })
      f.addEventListener('click', e => {
        const b = e.target.closest('[data-x]'); if (!b) return
        const v = +b.dataset.v
        if (b.dataset.x === 'item') add()
        if (b.dataset.x === 'noitem') { items.splice(v, 1); draw() }
        if (b.dataset.x === 'nofile') { files.splice(v, 1); draw() }
        if (b.dataset.x === 'link') { files.push({ n: '', u: '', ref: '', link: true }); draw(); f.querySelector(`[data-u="${files.length - 1}"]`).focus() }
      })
      f.addEventListener('change', async e => {
        if (e.target.type !== 'file') return
        const chosen = [...e.target.files]; e.target.value = ''
        for (const raw of chosen) {
          const file = await shrink(raw)
          if (!MIME[extOf(file.name)]) { fail(`Format ${raw.name} belum didukung. Gunakan gambar, PDF, dokumen Office, TXT, CSV, atau ZIP.`); continue }
          if (file.size > MAXFILE) { fail(`${raw.name} lebih dari 10 MB.`); continue }
          files.push({ n: raw.name.replace(/\.[^.]+$/, ''), u: '', ref: '', size: file.size, file, view: isPic('00000000-0000-0000-0000-000000000000.' + extOf(file.name)) ? URL.createObjectURL(file) : '' })
        }
        if (f.isConnected) draw()
      })
      box.addEventListener('close', () => { files.forEach(z => z.view && URL.revokeObjectURL(z.view)); if (!saved && made.size) sweep([...made]) }, { once: true })
    },
    async collect() {
      for (const z of files) if (z.link || z.u) { z.u = z.u.trim(); if (z.u && !/^[a-z]+:/i.test(z.u)) z.u = 'https://' + z.u; if (!safeUrl(z.u)) return { error: 'Ada tautan yang kosong atau belum benar. Contoh: https://shopee.co.id/…' } }
      for (const z of files) if (z.file && !z.ref) try { z.ref = await upload(z.file); made.add(z.ref) } catch { return { error: `${z.n || 'Lampiran'} belum terunggah. Isianmu masih ada. Periksa koneksi, lalu tekan Simpan lagi.` } }
      const host = u => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return 'Tautan' } }
      return { isi: items.map(z => [z[0].trim(), !!z[1]]).filter(z => z[0]), lampiran: files.map(z => [z.n.trim() || (z.u ? host(z.u) : 'Lampiran'), z.u, z.ref, ...(z.size ? [z.size] : [])]) }
    },
    done() { saved = true; sweep([...made, ...(o ? picks(o).map(z => z[2]) : [])]) }
  }
}
function entry(k, i = -1, day = '') {
  const [title, fields, what] = FORMS[k], fs = fields()
  if (!k) { const o = d[0] || []; return sheet(title, fs, c => typeof c === 'string' ? ex()[c] || '' : o[c] ?? '', out => mutate(n => { const r = [...(n[0] || [])]; out.forEach(([c, v]) => typeof c === 'string' ? n[6][c] = v : r[c] = v); n[0] = r }, what)) }
  const o = i >= 0 ? list(k)[i] : null; if (i >= 0 && !o) return
  const orig = o && structuredClone(o)
  const val = c => { const v = o?.[c]; if (v !== undefined && v !== '' && v !== null) return v; if (!o) return { '2:1': day, '4:3': 'Survei', '1:4': 'Lainnya', '3:4': 'Lainnya', '5:4': 'Teman' }[k + ':' + c] ?? ''; return { '1:4': taskCat(o), '3:4': costCat(o), '5:4': guestCat(o), '4:7': waNumber(o) }[k + ':' + c] ?? '' }
  const extra = k === 1 ? taskExtra(orig) : null
  const save = async out => {
    const add = extra ? await extra.collect() : {}; if (add.error) return add.error
    const res = await mutate(n => {
      let j = -1; if (orig) { j = find(n[k], i, orig); if (j < 0) return false }
      const r = orig ? [...orig] : []; out.forEach(([c, v]) => { r[c] = v })
      if (k === 1) { r[3] = !!r[3]; r[7] = add.lampiran; r[9] = add.isi }
      for (let z = 0; z < r.length; z++) if (r[z] === undefined) r[z] = ''
      if (j < 0) n[k].push(r); else n[k][j] = r
    }, what)
    if (res === 'ok' && extra) extra.done()
    return res
  }
  const remove = async () => { const res = await mutate(n => { const j = find(n[k], i, orig); if (j < 0) return false; n[k].splice(j, 1) }, what); if (res === 'ok' && extra) extra.done(); return res }
  sheet((i < 0 ? 'Tambah ' : k === 1 ? 'Edit ' : '') + (i < 0 || k === 1 ? title.toLowerCase() : title), fs, val, save, orig && remove, extra)
}
const noteForm = () => sheet('Catatan untuk pasangan', [['t', 'Catatan kecil', 'area', 0, '', 'Kosongkan lalu simpan untuk menghapus catatan.']], () => ex().catatan?.[uid]?.t || '', out => mutate(n => { const t = out[0][1].slice(0, 280); n[6].catatan = { ...n[6].catatan }; if (t) n[6].catatan[uid] = { t, pada: Date.now() }; else delete n[6].catatan[uid] }, 'catatan'))
const meForm = () => sheet('Sapaan dan monogram', [['nama', 'Nama panggilanmu', 'text'], ['mono', 'Monogram', 'text', 0, 'w placeholder="A & B"', 'Dua huruf yang dipisah tanda &. Halaman login memakai monogram terpisah.']], k => k === 'nama' ? me() : mono().join(' & '), out => mutate(n => { n[6].orang = { ...n[6].orang, [uid]: out[0][1].slice(0, 40) }; const m = out[1][1].split('&').map(x => x.trim().slice(0, 2)).filter(Boolean); n[6].monogram = m.length === 2 ? m.join(' & ') : '' }, 'pengaturan'))
function roadForm(i) {
  const base = () => DEFROAD(list(4).some(r => /Dipesan|Selesai/.test(r[3]))), all = Array.isArray(ex().tonggak) ? ex().tonggak : base(), o = i >= 0 ? structuredClone(all[i]) : null, rows = n => Array.isArray(n[6].tonggak) ? n[6].tonggak : (n[6].tonggak = structuredClone(base()))
  sheet(o ? 'Momen' : 'Tambah momen', [[0, 'Nama momen', 'text', 0, 'required'], [1, 'Tanggal', 'date'], [2, 'Status', 'select', ['Belum selesai', 'Selesai']]], c => c === 2 ? o?.[2] ? 'Selesai' : 'Belum selesai' : o?.[c] ?? '', out => mutate(n => { const a = rows(n), r = [out[0][1], out[1][1], out[2][1] === 'Selesai']; if (!o) { a.push(r); return } const j = find(a, i, o); if (j < 0) return false; a[j] = r }, 'perjalanan'), o && (() => mutate(n => { const a = rows(n), j = find(a, i, o); if (j < 0) return false; a.splice(j, 1) }, 'perjalanan')))
}
function more() {
  box.innerHTML = `<div class="sheet"><div class="sec"><h2 id="boxTitle">Lainnya</h2><button class="ico" data-a="close" aria-label="Tutup">${ic('x')}</button></div><div class="more">${MORE.map(i => `<button data-a="go" data-v="${i}">${ic(NAV[i][1])}${NAV[i][0]}</button>`).join('')}<button data-a="refresh">${ic('refresh-cw')}Perbarui data</button><button data-a="logout">${ic('log-out')}Keluar</button></div><p class="mute" style="font-size:14px">${lastChange()}</p></div>`
  box.showModal()
}
async function setPhoto(file) {
  if (!file) return
  try {
    const b = await createImageBitmap(file), s = Math.min(1, 800 / Math.min(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * s); c.height = Math.round(b.height * s)
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height)
    let q = .8, u; do { u = c.toDataURL('image/jpeg', q); q -= .15 } while (u.length > 280000 && q > .3)
    await quiet(n => { n[6].foto = u }, 'foto', 'Foto tersimpan.')
  } catch { say('Foto ini tidak dapat dibaca. Coba format JPG atau PNG.') }
}
function confetti() {
  if (calm.matches) return
  const c = document.createElement('div'); c.className = 'confetti'; c.setAttribute('aria-hidden', 'true')
  c.innerHTML = Array.from({ length: 44 }, (_, i) => `<i style="left:${Math.random() * 100}%;background:${['#8FAFC9', '#C5A66A', '#DCE8F2', '#DDE9E0', '#F3E3E3', '#345B82'][i % 6]};animation-delay:${Math.random() * .7}s;--dx:${Math.random() * 160 - 80}px;--r:${Math.random() * 720 - 360}deg"></i>`).join('')
  document.body.append(c); setTimeout(() => c.remove(), 3400)
}
async function setSub(input) {
  const i = +input.dataset.i, n = +input.dataset.v, o = structuredClone(list(1)[i]), v = input.checked
  await quiet(m => { const same = r => r && r[0] === o[0] && r[1] === o[1], j = same(m[1][i]) ? i : m[1].findIndex(same), z = j < 0 ? null : subs(m[1][j]).find((q, p) => p === n && q[0] === o[9][n][0]) || subs(m[1][j]).find(q => q[0] === o[9][n][0]); if (!z) return false; z[1] = v }, 'checklist')
}
/* Menekan pilihan yang sudah aktif mengembalikannya ke belum ditentukan. */
async function setInvite(e) {
  const i = +e.dataset.i, o = structuredClone(list(5)[i]), v = o[5] === e.dataset.v ? '' : e.dataset.v
  await quiet(n => { const same = r => r && r[0] === o[0] && r[1] === o[1] && r[3] === o[3], j = same(n[5][i]) ? i : n[5].findIndex(same); if (j < 0) return false; const r = n[5][j]; while (r.length < 5) r.push(''); r[5] = v }, 'daftar tamu')
  $(`[data-a=invite][data-i="${i}"][data-v="${e.dataset.v}"]`)?.focus()
}
async function setDone(input) {
  const i = +input.dataset.i, o = structuredClone(list(1)[i]), v = input.checked
  input.closest('.row').classList.toggle('done', v)
  const ok = await quiet(n => { const same = r => r && r[0] === o[0] && r[1] === o[1], j = same(n[1][i]) ? i : n[1].findIndex(same); if (j < 0) return false; n[1][j][3] = v }, 'checklist')
  if (ok && v && list(1).every(r => r[3])) { confetti(); say('Semua tugas selesai. Selamat, kalian hebat!', 5200) }
}
function backup() {
  const a = document.createElement('a'), u = URL.createObjectURL(new Blob([JSON.stringify({ rev, dibuat: new Date().toISOString(), data: d }, null, 1)], { type: 'application/json' }))
  a.href = u; a.download = `wedding-plan-${iso(new Date())}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000)
}

/* ---------- interaksi ---------- */
const ACTS = {
  go: (e) => { if (box.open) box.close(); go(+e.dataset.v) }, add: e => entry(+e.dataset.k, -1, e.dataset.v || ''), open: e => entry(+e.dataset.k, +e.dataset.i),
  close: () => box.close(), more, zoom, getFile, invite: setInvite, note: noteForm, me: meForm, road: e => roadForm(+e.dataset.v), backup,
  refresh: () => { if (box.open) box.close(); refresh(true) }, retry: () => open(),
  logout: async () => { await db.auth.signOut({ scope: 'local' }); location.replace(location.pathname) },
  theme: e => quiet(n => { n[6].tema = e.dataset.v }, 'tema'), unphoto: () => quiet(n => { delete n[6].foto }, 'foto', 'Foto dihapus.'),
  day: e => { picked = e.dataset.v; render(); $(`[data-a=day][data-v="${picked}"]`)?.focus() },
  month: e => { month.setMonth(month.getMonth() + +e.dataset.v); const t = iso(new Date()); picked = t.startsWith(iso(month).slice(0, 7)) ? t : iso(month); render(); $(`[data-a=month][data-v="${e.dataset.v}"]`)?.focus() },
  mini: () => { const m = $('.shell').classList.toggle('mini'); try { localStorage.setItem('wedding-mini', m ? '1' : '0') } catch {} miniIcon() },
  ...MOOD,
  clear: () => { unfilter(ui[page]); render() },
  mode: e => loginView(e.dataset.v),
  eye: e => { const i = e.parentNode.querySelector('input'), show = i.type === 'password'; i.type = show ? 'text' : 'password'; e.innerHTML = ic(show ? 'eye-off' : 'eye'); e.setAttribute('aria-label', show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi') }
}
document.addEventListener('click', e => {
  if (e.target === box) { const r = box.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) box.close(); return }
  const b = e.target.closest('[data-a]'); if (b && b.tagName !== 'INPUT' && ACTS[b.dataset.a]) ACTS[b.dataset.a](b)
})
document.addEventListener('change', e => { const t = e.target; if (t.dataset.a === 'done') setDone(t); else if (t.dataset.a === 'sub') setSub(t); else if (t.dataset.a === 'photo') setPhoto(t.files[0]); else if (t.dataset.f && ui[page]) { ui[page][t.dataset.f] = t.value; drawList() } })
document.addEventListener('input', e => { if (e.target.dataset.f === 'q' && ui[page]) { ui[page].q = e.target.value; drawList() } })
document.addEventListener('submit', e => { if (e.target.id === 'login') submitLogin(e) })

/* ---------- mulai ---------- */
;(async () => {
  if (!window.supabase) { root.innerHTML = '<p class="boot">Koneksi gagal. Muat ulang halaman.</p>'; return }
  const recovery = /type=recovery/.test(location.hash), failed = /error_code=/.test(location.hash)
  db = supabase.createClient(CONFIG.url, CONFIG.key, { auth: { storage: sessionStorage, storageKey: 'wedding-plan-session' } })
  db.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT' && ready) setTimeout(() => { if (box.open) box.close(); loginView('in', 'Sesi berakhir. Silakan masuk lagi.') }) })
  try {
    const { data: { session } } = await db.auth.getSession()
    if (session && recovery) loginView('reset', 'Akunmu sudah terverifikasi. Buat kata sandi baru.')
    else if (session) await open()
    else loginView('in', failed ? 'Tautan sudah tidak berlaku. Minta tautan baru.' : '')
  } catch { loginView() }
})()
