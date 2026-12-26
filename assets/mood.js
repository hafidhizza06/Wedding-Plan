'use strict'
/* Moodboard. Data ada di d[6].papan, daftar berisi:
   {id, p: papan, j: foto|catatan|warna|lagu, t: judul atau isi, u: tautan, r: gambar, k: tinggi dibagi lebar,
    h: warna, a: penyanyi, m: momen, s: {idAkun: 1} yang menyukai, x, y, z: posisi di layar lebar}
   `r` adalah berkas di bucket `lampiran` atau 'mb:nama' untuk gambar di assets/mb.
   Urutan daftar dipakai di ponsel; x, y, z hanya dipakai di layar lebar. */
const BOARDS = [['konsep', 'Konsep besar'], ['acara', 'Acara'], ['dekorasi', 'Dekorasi'], ['attire', 'Attire'], ['playlist', 'Playlist']]
const MOMENTS = ['Prosesi akad', 'Masuk pelaminan', 'Jamuan tamu', 'Foto bersama', 'Penutup acara']
const HINT = {
  konsep: ['Seperti apa rasanya nanti?', 'Mulai dari satu foto, satu warna, atau satu kalimat tentang suasana yang kalian mau.'],
  acara: ['Di mana ceritanya berlangsung?', 'Tempel tempat akad, resepsi, dan tata acara yang kalian suka.'],
  dekorasi: ['Apa yang menyambut tamu?', 'Pelaminan, bunga, meja, dan cahaya bisa dikumpulkan di sini.'],
  attire: ['Kalian ingin tampil seperti apa?', 'Bandingkan kebaya, beskap, gaun, jas, sampai seragam keluarga.'],
  playlist: ['Lagu apa yang paling kalian?', 'Tambahkan lagu untuk tiap momen, lengkap dengan tautan Spotify atau YouTube.']
}
const TONES = [['Navy', '#24364B'], ['Biru tua', '#345B82'], ['Dusty blue', '#7F9DB9'], ['Kabut', '#DCE8F2'], ['Hijau daun', '#5F8070'], ['Sage', '#9DB5A3'], ['Marun', '#7A3B45'], ['Dusty rose', '#D3A5A5'], ['Terakota', '#B8734F'], ['Emas pudar', '#C5A66A'], ['Champagne', '#E7D3B1'], ['Gading', '#F6EFDF']]
const DRESS = [['kebaya', 'Kebaya'], ['beskap', 'Beskap'], ['gaun', 'Gaun'], ['jas', 'Jas'], ['keluarga', 'Seragam keluarga']], CLOTH = ['biru', 'sage', 'marun']
/* papan: [nama berkas, judul, tinggi dibagi lebar] */
const IDEAS = {
  konsep: [['couple', 'Tepi danau', .56], ['floral', 'Bunga biru', .56], ['still', 'Meja yang tenang', .56], ['rings', 'Cincin', .73]],
  acara: [['taman', 'Akad di taman', 1], ['gebyok', 'Akad dengan gebyok', 1], ['ballroom', 'Resepsi di ballroom', 1], ['makan', 'Makan malam di bawah lampu', 1]],
  dekorasi: [['pelaminan', 'Pelaminan melengkung', 1], ['lilin', 'Lilin dan gelas biru', 1], ['floral', 'Rangkaian bunga biru', .56], ['still', 'Bunga putih', .56]],
  attire: CLOTH.flatMap(c => DRESS.filter(z => z[0] !== 'gaun' || c === 'biru').map(([n, t]) => [n + '-' + c, n === 'gaun' ? 'Gaun gading' : t + (n === 'jas' ? ' ' : ' kain ') + c, 1.4])),
  playlist: []
}
const IDEA = new Map(Object.values(IDEAS).flat().map(z => ['mb:' + z[0], z]))
const wide = matchMedia('(min-width:1024px)')
let board = 'konsep', drag = null
const shown = new Map()
const dragging = () => !!drag

const pins = (n = d) => { const a = n[6] && !Array.isArray(n[6]) ? n[6].papan : null; return Array.isArray(a) ? a.filter(z => z && typeof z === 'object' && z.id) : [] }
const pinOf = (id, n) => pins(n).find(z => z.id === id)
const onBoard = b => pins().filter(z => z.p === b)
const hex = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#7F9DB9'
const ink = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex(c).slice(i, i + 2), 16)); return r * .299 + g * .587 + b * .114 > 150 ? '#24364B' : '#fff' }
const hash = s => [...String(s)].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7)
const ratio = z => Math.min(1.6, Math.max(.5, num(z.k) || 1))
const mine = z => !!z.s?.[uid], theirs = z => Object.keys(z.s || {}).filter(k => k !== uid && z.s[k])
const partner = z => nameOf(theirs(z)[0]) || 'Pasanganmu'
const loveText = z => mine(z) ? theirs(z).length ? 'Berdua suka' : 'Kamu suka' : theirs(z).length ? partner(z) + ' suka' : ''
const site = u => /spotify/i.test(u) ? 'Spotify' : /youtu/i.test(u) ? 'YouTube' : /pinterest|pin\.it/i.test(u) ? 'Pinterest' : /instagram/i.test(u) ? 'Instagram' : /tiktok/i.test(u) ? 'TikTok' : 'tautan'

/* ---------- menyimpan ---------- */
/* Setiap perubahan menyasar id, jadi aman diulang pada versi terbaru bila pasangan menyimpan lebih dulu. */
async function commit(fn) {
  const job = n => { if (!Array.isArray(n[6].papan)) n[6].papan = []; return fn(n[6].papan, n) }
  let r; for (let i = 0; i < 4; i++) { r = await mutate(job, 'moodboard'); if (r !== 'conflict') break }
  return r
}
/* Untuk ketukan dan geseran: tampil dulu, simpan menyusul, dan dikembalikan bila gagal. */
async function swift(fn, redraw = true) {
  const old = d, n = structuredClone(d); if (!n[6] || Array.isArray(n[6])) n[6] = {}
  if (!Array.isArray(n[6].papan)) n[6].papan = []
  if (fn(n[6].papan) === false) return
  d = n; if (redraw) drawMood()
  const start = rev, r = await commit(fn)
  if (r === 'ok') { if (rev !== start + 1 && !drag) drawMood(); return }
  if (d === n) d = old
  if (page === 7) drawMood()
  say(r === 'gone' ? 'Tempelan ini sudah dihapus pasanganmu.' : PROBLEM.offline)
}
const blank = o => ({ id: crypto.randomUUID().slice(0, 13), p: board, s: {}, ...o })
const web = u => { u = u.trim(); if (u && !/^[a-z]+:/i.test(u)) u = 'https://' + u; return u }

/* ---------- tampilan ---------- */
const disc = z => { const h = hash(z.id), c = [['#345B82', '#DCE8F2'], ['#C5A66A', '#F3E9D3'], ['#5F8070', '#E0EAE2'], ['#8E5560', '#F3E3E3']][h % 4]; return `<svg class="disc" viewBox="0 0 100 100" aria-hidden="true" style="background:${c[1]}"><circle cx="50" cy="50" r="42" fill="#1F2B3A"/><g fill="none" stroke="#fff" stroke-opacity=".16" stroke-width=".7"><circle cx="50" cy="50" r="37"/><circle cx="50" cy="50" r="32"/><circle cx="50" cy="50" r="27"/><circle cx="50" cy="50" r="22"/></g><path d="M50 50 22 19a42 42 0 0 1 13-8Zm0 0 28 31a42 42 0 0 1-13 8Z" fill="#fff" opacity=".1"/><circle cx="50" cy="50" r="15" fill="${c[0]}"/><circle cx="50" cy="50" r="2.500" fill="${c[1]}"/></svg>` }
function picture(z, cls = '') {
  const m = IDEA.get(z.r), src = m ? `assets/mb/${m[0]}.${m[2] === 1.4 ? 'svg' : 'jpg'}` : shown.get(z.r)
  return `<span class="im ${cls}" style="aspect-ratio:1/${ratio(z)}">${src ? `<img src="${esc(src)}" alt="" draggable="false">` : isPic(z.r) ? `<img data-mood="${esc(z.r)}" alt="" draggable="false">` : ''}</span>`
}
const heart = z => `<button class="hb" data-a="moodLove" data-v="${esc(z.id)}" aria-pressed="${mine(z)}" aria-label="Suka ${esc(z.t || 'tempelan ini')}">${ic('heart', 21)}</button>`
const named = z => z.t || { foto: 'Foto', warna: hex(z.h).toUpperCase(), lagu: 'Lagu', catatan: 'Catatan' }[z.j]
function pinHtml(z) {
  const love = loveText(z), foot = (t, s) => `<div class="cap"><div>${t ? `<b>${esc(t)}</b>` : ''}${s ? `<small>${esc(s)}</small>` : ''}${love ? `<small class="lv">${esc(love)}</small>` : ''}</div>${heart(z)}</div>`
  const body = {
    foto: () => picture(z) + foot(z.t),
    warna: () => `<span class="im tone" style="background:${hex(z.h)}"></span>` + foot(z.t || hex(z.h).toUpperCase()),
    lagu: () => disc(z) + foot(z.t, z.a) + (safeUrl(z.u) ? `<a class="play" href="${esc(safeUrl(z.u))}" target="_blank" rel="noopener noreferrer" aria-label="Putar ${esc(z.t)} di ${site(z.u)}">${ic('play', 17)}</a>` : ''),
    catatan: () => `<p>${esc(z.t)}</p>` + foot('')
  }[z.j]
  return body ? `<article class="pin ${esc(z.j)}" data-id="${esc(z.id)}" style="--r:${(hash(z.id) % 9 - 4) / 2.200}deg"><button class="hit" data-a="moodView" data-v="${esc(z.id)}" aria-label="Buka ${esc(named(z))}"></button>${body()}</article>` : ''
}
const photoBtn = (cls, l) => `<label class="${cls}">${ic('image', 18)}${l}<input type="file" accept="image/*" multiple data-a="moodPhoto" aria-label="${l}"></label>`
function moodPage() {
  return `<div class="head"><div><h1>Moodboard</h1><p class="on-wide">Tempel semua yang kalian suka, lalu geser sampai terasa pas.</p><p class="on-hand">Ketuk untuk membuka. Tahan, lalu geser untuk memindahkan.</p></div><div class="acts mb-acts"></div></div>
<div class="mb-tabs" role="group" aria-label="Papan">${BOARDS.map(b => `<button data-a="moodTab" data-v="${b[0]}">${b[1]}<i></i></button>`).join('')}</div>
<div id="mood"></div><button class="fab" data-a="moodAdd">${ic('plus', 22)}Tempel</button>`
}
function drawMood() {
  const el = $('#mood'); if (!el || page !== 7) return
  const a = onBoard(board), music = board === 'playlist'
  $$('.mb-tabs button').forEach(b => { const on = b.dataset.v === board; b.setAttribute('aria-pressed', on); b.lastChild.textContent = onBoard(b.dataset.v).length || ''; if (on) { const p = b.parentNode; p.scrollLeft = b.offsetLeft - p.offsetLeft - (p.clientWidth - b.offsetWidth) / 2 } })
  const btn = (n, i, l, c = '') => `<button class="btn ${c}" data-a="${n}">${ic(i, 18)}${l}</button>`
  $('.mb-acts').innerHTML = btn('moodNote', 'sticky-note', 'Catatan') + (music ? btn('moodSong', 'music', 'Tambah lagu', 'pri') : btn('moodTone', 'swatch-book', 'Warna') + btn('moodIdeas', 'sparkles', 'Galeri ide') + photoBtn('btn pri file', 'Foto'))
  if (!a.length) { el.className = ''; el.innerHTML = `<div class="empty"><b>${HINT[board][0]}</b>${HINT[board][1]}<br>${music ? btn('moodSong', 'music', 'Tambah lagu') : btn('moodIdeas', 'sparkles', 'Lihat galeri ide')}</div>`; return }
  if (wide.matches) free(el, a); else columns(el, a)
  if (!el.dataset.on) { el.dataset.on = 1; listen(el) }
  $$('#mood img[data-mood]').forEach(async m => { const r = m.dataset.mood, u = await pic(r); if (u) { shown.set(r, u); m.src = u; m.removeAttribute('data-mood') } else m.parentNode.classList.add('lost') })
}
/* Ponsel dan tablet: kolom yang seimbang, dan lagu berupa daftar per momen. */
function columns(el, a) {
  const songs = a.filter(z => z.j === 'lagu'), rest = a.filter(z => z.j !== 'lagu'), n = el.clientWidth >= 600 ? 3 : 2
  el.className = 'cols'
  el.innerHTML = [...MOMENTS, ''].map(m => { const g = songs.filter(z => (MOMENTS.includes(z.m) ? z.m : '') === m); return g.length ? `<section class="songs"><h2>${m || 'Lagu lainnya'}</h2>${g.map(pinHtml).join('')}</section>` : '' }).join('') + (rest.length ? `<div class="stack">${'<div></div>'.repeat(n)}</div>` : '')
  if (!rest.length) return
  const cols = [...el.querySelector('.stack').children]
  cols[0].innerHTML = rest.map(pinHtml).join('')
  const items = [...cols[0].children], tall = items.map(e => e.offsetHeight), sums = cols.map(() => 0)
  items.forEach((e, i) => { const c = sums.indexOf(Math.min(...sums)); sums[c] += tall[i] + 26; cols[c].append(e) })
}
/* Layar lebar: posisi bebas. Tempelan tanpa posisi dicarikan tempat kosong pertama. */
function free(el, a) {
  el.className = 'free'; el.style.height = ''; el.innerHTML = a.map(pinHtml).join('')
  const W = el.clientWidth, put = [], cards = a.map(z => [z, el.querySelector(`[data-id="${CSS.escape(z.id)}"]`)]).filter(c => c[1])
  const place = (e, x, y) => { e.style.left = x + 'px'; e.style.top = y + 'px'; put.push([x, y, e.offsetWidth, e.offsetHeight]) }
  const has = z => typeof z.x === 'number' && typeof z.y === 'number'
  cards.filter(c => has(c[0])).forEach(([z, e]) => { e.style.zIndex = num(z.z); place(e, Math.max(0, Math.min(1, z.x)) * (W - e.offsetWidth), Math.max(0, z.y)) })
  cards.filter(c => !has(c[0])).forEach(([, e]) => {
    const w = e.offsetWidth, h = e.offsetHeight
    for (let y = 26; ; y += 22) for (let x = 22; x + w <= W - 14 || x === 22; x += 22) if (put.every(p => x >= p[0] + p[2] + 20 || x + w + 20 <= p[0] || y >= p[1] + p[3] + 26 || y + h + 26 <= p[1])) return place(e, x, y)
  })
  grow(el)
}
const grow = el => { el.style.height = Math.max(560, ...[...el.children].map(e => e.offsetTop + e.offsetHeight + 40)) + 'px' }
const spot = (el, e) => { const w = el.clientWidth - e.offsetWidth; return { x: w > 0 ? Math.round(e.offsetLeft / w * 1000) / 1000 : 0, y: Math.round(e.offsetTop) } }
/* Menyimpan posisi semua tempelan di papan ini, supaya yang lain tidak ikut bergeser. */
function savePlaces(el, id) {
  const at = new Map([...el.children].map(e => [e.dataset.id, spot(el, e)])), b = board
  return swift(p => { const top = Math.max(0, ...p.filter(z => z.p === b).map(z => num(z.z))) + 1; let ok = false; p.forEach(z => { const s = at.get(z.id); if (!s || z.p !== b) return; if (z.id === id) { Object.assign(z, s, { z: top }); ok = true } else if (typeof z.x !== 'number') Object.assign(z, s) }); return ok }, false)
}

/* ---------- menggeser ---------- */
/* Mouse langsung menggeser. Di layar sentuh, tahan sebentar dulu supaya gulir halaman tetap lancar. */
function listen(el) {
  let g = null, timer = 0, raf = 0
  const stop = () => { clearTimeout(timer); cancelAnimationFrame(raf); raf = 0; removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel) }
  const begin = () => { drag = g; g.on = true; g.e.classList.add('up'); if (g.touch) navigator.vibrate?.(12); if (g.free) g.e.style.zIndex = 9999; raf = requestAnimationFrame(edge) }
  const paint = () => {
    const dx = g.cx + scrollX - g.px, dy = g.cy + scrollY - g.py
    if (g.free) { g.e.style.left = Math.max(0, Math.min(el.clientWidth - g.e.offsetWidth, g.left + dx)) + 'px'; g.e.style.top = Math.max(0, g.top + dy) + 'px'; if (g.e.offsetTop + g.e.offsetHeight + 40 > el.clientHeight) grow(el); return }
    g.e.style.translate = `${dx}px ${dy}px`
    const t = document.elementFromPoint(g.cx, g.cy)?.closest('#mood .pin'), song = g.e.classList.contains('lagu')
    el.querySelectorAll('.to').forEach(q => q.classList.remove('to', 'aft')); g.to = null
    if (t && t !== g.e && t.classList.contains('lagu') === song) { const b = t.getBoundingClientRect(); g.after = g.cy > b.top + b.height / 2; t.classList.add('to'); t.classList.toggle('aft', g.after); g.to = t.dataset.id }
  }
  const edge = () => { const v = g.cy < 110 ? -9 : g.cy > innerHeight - 130 ? 9 : 0; if (v) { scrollBy(0, v); paint() } raf = requestAnimationFrame(edge) }
  const move = e => {
    if (e.pointerId !== g.pid) return
    g.cx = e.clientX; g.cy = e.clientY
    if (!g.on) { if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 7) return; if (g.touch) { stop(); g = null; return } begin() }
    paint()
  }
  const end = keep => {
    stop(); const q = g; g = null; drag = null; if (!q?.on) return
    q.e.classList.remove('up'); el.querySelectorAll('.to').forEach(x => x.classList.remove('to', 'aft'))
    el.dataset.drop = 1; setTimeout(() => delete el.dataset.drop, 60)
    if (q.free) { if (keep) { savePlaces(el, q.id); q.e.style.zIndex = num(pinOf(q.id)?.z); grow(el) } else drawMood(); return }
    if (!keep || !q.to) { q.e.style.translate = ''; return }
    swift(p => shift(p, q.id, q.to, q.after))
  }
  const up = e => { if (!g || e.pointerId === g.pid) end(true) }, cancel = () => end(false)
  el.addEventListener('pointerdown', e => {
    const c = e.target.closest('.pin'); if (!c || g || e.button || e.target.closest('.hb,.play')) return
    const touch = e.pointerType !== 'mouse'
    g = { e: c, id: c.dataset.id, pid: e.pointerId, touch, free: el.classList.contains('free'), sx: e.clientX, sy: e.clientY, cx: e.clientX, cy: e.clientY, px: e.clientX + scrollX, py: e.clientY + scrollY, left: c.offsetLeft, top: c.offsetTop }
    if (touch) timer = setTimeout(begin, 330)
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', cancel)
  })
  el.addEventListener('touchmove', e => { if (drag) e.preventDefault() }, { passive: false })
  el.addEventListener('contextmenu', e => { if (g?.touch || drag) e.preventDefault() })
  el.addEventListener('click', e => { if (el.dataset.drop) { e.preventDefault(); e.stopPropagation() } }, true)
  el.addEventListener('keydown', e => {
    const v = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[e.key], c = e.target.closest('.pin'); if (!v || !c || !el.classList.contains('free')) return
    e.preventDefault(); c.style.left = Math.max(0, Math.min(el.clientWidth - c.offsetWidth, c.offsetLeft + v[0])) + 'px'; c.style.top = Math.max(0, c.offsetTop + v[1]) + 'px'; grow(el)
    clearTimeout(listen.t); listen.t = setTimeout(() => { if (c.isConnected) savePlaces(el, c.dataset.id) }, 500)
  })
}
function shift(p, id, to, after) {
  const i = p.findIndex(z => z?.id === id), t = p.find(z => z?.id === to); if (i < 0 || !t) return false
  const [z] = p.splice(i, 1); if (z.j === 'lagu') z.m = t.m
  p.splice(p.indexOf(t) + (after ? 1 : 0), 0, z)
}
/* Tetangga sebelum atau sesudahnya di urutan yang sama, untuk tombol tanpa geseran. */
const beside = (id, by) => { const z = pinOf(id), a = pins().filter(q => q.p === z.p && (q.j === 'lagu') === (z.j === 'lagu') && (z.j !== 'lagu' || q.m === z.m)); return a[a.findIndex(q => q.id === id) + by] }

/* ---------- formulir ---------- */
function pinForm(j, z) {
  const [title, fields, extra] = {
    catatan: ['Catatan', [['t', 'Isi catatan', 'area', 0, 'required'], ['u', 'Tautan', 'text', 0, 'w inputmode="url" autocapitalize="none" placeholder="https://…"', 'Opsional, misalnya dari Pinterest atau Instagram.']]],
    foto: ['Foto', [['t', 'Judul', 'text', 0, 'placeholder="Misalnya Pelaminan putih"'], ['u', 'Tautan sumber', 'text', 0, 'w inputmode="url" autocapitalize="none" placeholder="https://…"']]],
    warna: ['Warna', [['h', 'Pilih warna', 'color', 0, 'w'], ['t', 'Nama warna', 'text', 0, 'w placeholder="Misalnya Dusty blue"'], ['x', '', 'extra']], {
      html: `<fieldset class="w tones"><legend>Pilihan cepat</legend>${TONES.map(c => `<button type="button" data-h="${c[1]}" style="background:${c[1]}" aria-label="${c[0]}" title="${c[0]}"></button>`).join('')}</fieldset>`,
      bind: f => f.querySelector('.tones').addEventListener('click', e => { const q = e.target.closest('[data-h]'); if (q) { f.elements.f0.value = q.dataset.h.toLowerCase(); f.elements.f1.value = q.title } })
    }],
    lagu: ['Lagu', [['t', 'Judul lagu', 'text', 0, 'required'], ['a', 'Penyanyi', 'text', 0, 'w'], ['m', 'Momen', 'select', MOMENTS, 'w'], ['u', 'Tautan Spotify atau YouTube', 'text', 0, 'w inputmode="url" autocapitalize="none" placeholder="https://…"', 'Opsional. Tekan Bagikan di aplikasi musik, lalu salin tautannya.']]]
  }[j]
  if (z && j !== 'lagu') fields.push(['p', 'Papan', 'select', BOARDS.map(x => x[1]), 'w'])
  sheet((z ? 'Ubah ' : 'Tambah ') + title.toLowerCase(), fields, k => k === 'p' ? BOARDS.find(x => x[0] === z.p)?.[1] : k === 'h' ? hex(z?.h) : z?.[k] || (k === 'm' ? MOMENTS[0] : ''), out => {
    const v = Object.fromEntries(out); if ('u' in v) { v.u = web(v.u); if (v.u && !safeUrl(v.u)) return 'Tautan belum benar. Contoh: https://open.spotify.com/…' }
    if (v.p) v.p = BOARDS.find(x => x[1] === v.p)[0]
    if (!z) { const o = blank({ j, ...v }); return commit(p => { if (!p.some(q => q?.id === o.id)) p.push(o) }) }
    return commit(p => { const o = p.find(q => q?.id === z.id); if (!o) return false; if (v.p && v.p !== o.p) ['x', 'y', 'z'].forEach(k => delete o[k]); Object.assign(o, v) })
  }, z && (async () => { const r = await commit(p => { const i = p.findIndex(q => q?.id === z.id); if (i < 0) return false; p.splice(i, 1) }); if (r === 'ok') sweep([z.r]); return r }), extra)
}
const panel = (title, html) => { box.innerHTML = `<div class="sheet"><div class="sec"><h2 id="boxTitle">${esc(title)}</h2><button class="ico" data-a="close" aria-label="Tutup">${ic('x')}</button></div>${html}</div>`; if (!box.open) box.showModal() }
function moodAdd() {
  const b = (n, i, l, s) => `<button data-a="${n}">${ic(i, 24)}<b>${l}</b><span>${s}</span></button>`, song = b('moodSong', 'music', 'Lagu', 'Masuk ke Playlist'), music = board === 'playlist'
  panel('Tempel ke ' + BOARDS.find(x => x[0] === board)[1], `<div class="adds">${music ? song : photoBtn('ph', '<b>Foto</b><span>Galeri atau kamera</span>').replace(/ aria-label="[^"]*"/, ' aria-label="Pilih foto"') + b('moodIdeas', 'sparkles', 'Galeri ide', 'Contoh siap tempel')}${b('moodNote', 'sticky-note', 'Catatan', 'Ide atau pertanyaan')}${music ? '' : b('moodTone', 'swatch-book', 'Warna', 'Palet kalian') + song}</div>`)
}
function moodIdeas() {
  const have = new Set(onBoard(board).map(z => z.r))
  panel('Galeri ide', `<p class="mute">Ketuk untuk menempel ke ${esc(BOARDS.find(x => x[0] === board)[1])}.</p><div class="ideas ${board === 'attire' ? 'three' : ''}">${IDEAS[board].map(([n, t, k]) => `<button data-a="moodPick" data-v="${n}" ${have.has('mb:' + n) ? 'disabled' : ''}>${picture({ r: 'mb:' + n, k: k === 1.4 ? 1.4 : 1 })}<span>${t}</span><i>${ic('check', 16)}</i></button>`).join('')}</div>`)
}
function moodPick(e) {
  const r = 'mb:' + e.dataset.v, m = IDEA.get(r); if (!m || e.disabled) return
  e.disabled = true
  const t = IDEAS[board].find(z => z[0] === e.dataset.v)[1], o = blank({ j: 'foto', r, t, k: m[2] }); swift(p => { if (!p.some(q => q?.id === o.id)) p.push(o) })
}
async function moodPhoto(files) {
  if (!files.length) return
  if (box.open) box.close()
  const at = board, made = []; let bad = 0
  for (const [i, raw] of files.entries()) {
    say(files.length > 1 ? `Mengunggah foto ${i + 1} dari ${files.length}…` : 'Mengunggah foto…', 60000)
    const f = await shrink(raw), e = extOf(f.name)
    if (!/^(jpg|jpeg|png|webp|gif)$/.test(e) || f.size > MAXFILE) { bad++; continue }
    try { let k = 1; try { const b = await createImageBitmap(f); k = Math.round(b.height / b.width * 100) / 100; b.close() } catch {} made.push(blank({ p: at, j: 'foto', t: '', r: await upload(f), k })) } catch { bad++ }
  }
  const r = made.length ? await commit(p => { made.forEach(o => { if (!p.some(q => q?.id === o.id)) p.push(o) }) }) : ''
  if (made.length && r !== 'ok') { say(PROBLEM.offline); return }
  render(); say(bad ? `${bad} foto belum terunggah. Gunakan JPG, PNG, atau WebP maksimal 10 MB, lalu periksa koneksi.` : made.length > 1 ? `${made.length} foto ditempel.` : 'Foto ditempel. Ketuk fotonya untuk memberi judul.', 5200)
}
function moodView(id) {
  const z = pinOf(id); if (!z) return
  const q = encodeURIComponent([z.t, z.a].filter(Boolean).join(' ')), out = (u, l, c = '') => `<a class="btn ${c}" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${ic(z.j === 'lagu' ? 'play' : 'link', 17)}${l}</a>`
  const top = { foto: () => picture(z, 'big'), warna: () => `<div class="im big tone" style="background:${hex(z.h)};color:${ink(z.h)}">${hex(z.h).toUpperCase()}</div>`, lagu: () => `<div class="song">${disc(z)}<div><b>${esc(z.a || 'Penyanyi belum diisi')}</b><span class="mute">${esc(z.m || '')}</span></div></div>`, catatan: () => `<p class="full">${esc(z.t)}</p>` }[z.j]()
  const url = safeUrl(z.u), step = (by, l) => `<button class="btn sm" data-a="moodStep" data-v="${esc(id)}" data-by="${by}" ${beside(id, by) ? '' : 'disabled'}>${l}</button>`
  panel(z.j === 'catatan' ? 'Catatan' : named(z), `${top}<div class="acts"><button class="btn love" data-a="moodLove" data-v="${esc(id)}" aria-pressed="${mine(z)}">${ic('heart', 19)}<span>${loveText(z) || 'Suka'}</span></button>${url ? out(url, (z.j === 'lagu' ? 'Putar di ' : 'Buka ') + site(url), 'pri') : z.j === 'lagu' ? out('https://open.spotify.com/search/' + q, 'Cari di Spotify') + out('https://www.youtube.com/results?search_query=' + q, 'Cari di YouTube') : ''}<button class="btn" data-a="moodEdit" data-v="${esc(id)}">${ic('pencil', 17)}Ubah</button></div>${wide.matches ? '' : `<div class="acts step"><span class="mute">Urutan</span>${step(-1, 'Lebih awal')}${step(1, 'Lebih akhir')}</div>`}`)
  $$('#box img[data-mood]').forEach(async m => { const u = await pic(m.dataset.mood); if (u) { shown.set(z.r, u); m.src = u } })
}

const MOOD = {
  moodAdd, moodIdeas, moodPick,
  moodTab: e => { board = e.dataset.v; drawMood(); const y = $('.mb-tabs').offsetTop; if (scrollY > y) scrollTo(0, y) },
  moodNote: () => pinForm('catatan'), moodTone: () => pinForm('warna'),
  moodSong: () => { board = 'playlist'; drawMood(); pinForm('lagu') },
  moodView: e => moodView(e.dataset.v), moodEdit: e => { const z = pinOf(e.dataset.v); if (z) pinForm(z.j, structuredClone(z)) },
  moodLove: async e => {
    const id = e.dataset.v, z = pinOf(id); if (!z) return
    const on = !mine(z), who = uid, job = swift(p => { const o = p.find(q => q?.id === id); if (!o) return false; o.s = { ...o.s }; if (on) o.s[who] = 1; else delete o.s[who] })
    if (box.open) moodView(id); (box.open ? $('#box .love') : $(`#mood .hb[data-v="${CSS.escape(id)}"]`))?.focus({ preventScroll: true })
    await job
  },
  moodStep: e => { const id = e.dataset.v, by = +e.dataset.by, t = beside(id, by); if (!t) return; const to = t.id; swift(p => shift(p, id, to, by > 0)); moodView(id); $(`#box [data-by="${by}"]:not(:disabled)`)?.focus() }
}
document.addEventListener('change', e => { if (e.target.dataset.a === 'moodPhoto') { const f = [...e.target.files]; e.target.value = ''; moodPhoto(f) } })
wide.addEventListener('change', () => drawMood())
let moodWidth = 0
addEventListener('resize', () => { clearTimeout(moodWidth); const w = $('#mood')?.clientWidth; moodWidth = setTimeout(() => { if (!drag && $('#mood') && $('#mood').dataset.w !== String(w)) { $('#mood').dataset.w = w; drawMood() } }, 180) })
