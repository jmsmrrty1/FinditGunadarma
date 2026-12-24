/* Dashboard admin FindIt Gunadarma. Satu halaman dengan hash routing.
   Catatan: pembatasan akses sesungguhnya harus dilakukan backend. Pengecekan sesi di sini hanya untuk tampilan. */
(() => {
  const { $, $$, esc, fmtDate, fmtShort, fmtDateTime, rel, badge, typePill, catIcon, toast, debounce, fillSelect, sensitive, copy, safePhoto } = FI;
  const A = API.admin, S = API.S, CS = API.CS;
  const sess = A.session();
  if (!sess) { location.replace("login.html"); return; }

  const NAV = [
    ["Pantau", [["dashboard", "Ringkasan", "fa-gauge-high"], ["laporan", "Daftar laporan", "fa-list-ul"]]],
    ["Antrean kerja", [["moderasi", "Moderasi", "fa-clipboard-check", "mod"], ["klaim", "Klaim", "fa-hand", "klaim"], ["serah", "Serah terima", "fa-handshake", "hand"], ["arsip", "Arsip", "fa-box-archive", "arsip"]]],
    ["Sistem", [["riwayat", "Riwayat dan audit", "fa-clock-rotate-left"], ["pengaturan", "Pengaturan", "fa-sliders"]]],
  ];
  const TITLE = { dashboard: "Ringkasan", laporan: "Daftar laporan", moderasi: "Moderasi laporan", klaim: "Klaim kepemilikan", serah: "Serah terima", arsip: "Arsip laporan", riwayat: "Riwayat dan audit", pengaturan: "Pengaturan" };
  const PER = 10;
  const ORDER = [S.MOD, S.ACTIVE, S.CLAIM, S.HAND, S.DONE, S.ARCH, S.HIDDEN];
  const place = (r) => `${r.campus} · ${r.building}${r.area_name ? ", " + r.area_name : ""}`;
  const HIGH = ["Kartu identitas", "Dompet", "Handphone", "Elektronik"];

  /* ---------- shell ---------- */
  $("#app").innerHTML = `
    <div class="a-shell">
      <aside class="a-side" id="side" aria-label="Menu admin">
        <div class="a-brand"><div class="logo-badge" style="box-shadow:none;padding:0;background:transparent"><img src="../asset/logo-icon.png" alt="" class="logo-icon" /><span class="logo-text"><span class="brand-find">Find</span><span class="brand-it">It</span></span></div><small>Panel admin</small></div>
        ${NAV.map(([g, items]) => `<div><p class="a-group">${g}</p><nav class="a-nav">${items.map(([k, t, ic, c]) => `<a href="#${k}" data-k="${k}"><i class="fa-solid ${ic}"></i>${t}${c ? `<span class="cnt hide" data-cnt="${c}">0</span>` : ""}</a>`).join("")}</nav></div>`).join("")}
        <div class="a-side-foot"><a href="/" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-arrow-up-right-from-square"></i>Lihat website publik</a><a href="#" id="out"><i class="fa-solid fa-right-from-bracket"></i>Keluar</a></div>
      </aside>
      <div>
        <header class="a-top"><button class="a-burger" id="burger" aria-label="Buka menu" type="button"><i class="fa-solid fa-bars"></i></button><h1 id="title"></h1>
          ${sess.demo ? '<span class="demo-tag" title="Tanpa backend. Login dan data hanya contoh di browser ini.">Mode demo</span>' : ""}
          <div class="a-user"><span class="av">${esc(sess.name.slice(0, 1))}</span><div><b>${esc(sess.name)}</b><small>${esc(sess.role)}</small></div></div></header>
        <main class="a-main" id="view"></main>
      </div>
    </div>
    <div class="scrim" id="scrim"></div>
    <aside class="slide" id="slide" role="dialog" aria-modal="true" aria-label="Detail" aria-hidden="true"></aside>
    <dialog id="dlg"></dialog>`;

  $("#burger").onclick = () => $("#side").classList.toggle("open");
  $("#out").onclick = (e) => { e.preventDefault(); A.logout(); location.href = "login.html"; };
  addEventListener("keydown", (e) => { if (e.key === "Escape") closeSlide(); });
  $("#scrim").onclick = () => { closeSlide(); $("#side").classList.remove("open"); };

  /* ---------- util ---------- */
  const view = () => $("#view");
  const loading = () => (view().innerHTML = '<div class="panel"><div class="tbl-empty"><i class="fa-solid fa-spinner fa-spin"></i> Memuat data</div></div>');
  const pager = (total, page) => {
    const from = total ? (page - 1) * PER + 1 : 0, to = Math.min(total, page * PER);
    return `<div class="pager"><span>Menampilkan ${from}–${to} dari ${total}</span><div><button class="btn sm" data-p="-1" ${page <= 1 ? "disabled" : ""}>Sebelumnya</button><button class="btn sm" data-p="1" ${to >= total ? "disabled" : ""}>Berikutnya</button></div></div>`;
  };
  const slice = (arr, page) => arr.slice((page - 1) * PER, page * PER);
  async function act(fn, msg) { try { await fn(); toast(msg); return true; } catch (e) { toast(e.message, "bad"); return false; } }

  // Jika `run` diberikan, aksi dijalankan di dalam dialog. Bila gagal, dialog tetap terbuka dan menampilkan error.
  function ask({ title, text = "", fields = "", ok = "Simpan", danger = false, run, msg }) {
    return new Promise((res) => {
      const d = $("#dlg");
      d.innerHTML = `<form method="dialog" novalidate><h2>${esc(title)}</h2>${text ? `<p>${text}</p>` : ""}${fields}<p class="notice bad hide" role="alert" data-err></p><div class="acts"><button type="button" class="btn" data-x>Batal</button><button class="btn ${danger ? "danger" : "p"}" type="submit">${ok}</button></div></form>`;
      const f = $("form", d);
      let done = false;
      const close = (v) => { if (done) return; done = true; if (d.open) d.close(); res(v); if (pendingSync && !$("#slide").classList.contains("open")) { pendingSync = false; route(); } };
      $("[data-x]", d).onclick = () => close(null);
      d.oncancel = () => close(null);
      f.onsubmit = async (e) => {
        e.preventDefault();
        if (!f.checkValidity()) { f.reportValidity(); return; }
        const v = Object.fromEntries(new FormData(f));
        if (!run) return close(v);
        const btn = $("button[type=submit]", f);
        btn.disabled = true;
        try { await run(v); if (msg) toast(msg); close(true); }
        catch (err) { const n = $("[data-err]", d); n.textContent = err.message; n.classList.remove("hide"); btn.disabled = false; }
      };
      d.showModal();
      $("input, textarea, select", d)?.focus();
    });
  }
  const reasonField = (label, req = true, ph = "") => `<label class="field">${label}<textarea name="note" rows="3" maxlength="240" ${req ? "required" : ""} placeholder="${ph}"></textarea></label>`;

  /* ---------- drawer ---------- */
  let lastFocus = null, _trapCleanup = null;
  function trapFocus(container) {
    const sel = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
    const focusables = [...container.querySelectorAll(sel)].filter((el) => !el.disabled);
    if (!focusables.length) return () => {};
    const first = focusables[0], last = focusables[focusables.length - 1];
    const handler = (e) => {
      if (e.key !== "Tab") return;
      if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
      else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
    };
    container.addEventListener("keydown", handler);
    return () => container.removeEventListener("keydown", handler);
  }
  function openSlide(html, foot = "") {
    const sl = $("#slide");
    sl.innerHTML = html + (foot ? `<div class="slide-f">${foot}</div>` : "");
    lastFocus = document.activeElement;
    sl.classList.add("open"); $("#scrim").classList.add("open"); sl.setAttribute("aria-hidden", "false");
    $(".x", sl).onclick = () => closeSlide();
    $(".x", sl).focus();
    if (_trapCleanup) _trapCleanup();
    _trapCleanup = trapFocus(sl);
  }
  function closeSlide() {
    const sl = $("#slide");
    if (!sl.classList.contains("open")) return;
    sl.classList.remove("open"); $("#scrim").classList.remove("open"); sl.setAttribute("aria-hidden", "true");
    if (_trapCleanup) { _trapCleanup(); _trapCleanup = null; }
    lastFocus?.focus?.();
    if (pendingSync && !$("#dlg")?.open) { pendingSync = false; route(); }
  }
  const sHead = (r, extra = "") => `<div class="slide-h"><div>${typePill(r.type)} <span class="tag-id">${esc(r.id)}</span> ${extra}<h2>${esc(r.item_name)}</h2></div><button class="x" aria-label="Tutup" type="button"><i class="fa-solid fa-xmark"></i></button></div>`;
  const tl = (items) => `<ul class="timeline">${items.map((h) => `<li><b>${esc(h.title)}</b>${h.note ? `<br>${esc(h.note)}` : ""}<small>${esc(h.by || "")}${h.by ? " · " : ""}${fmtDateTime(h.at)}</small></li>`).join("")}</ul>`;

  /* ---------- drawer: laporan ---------- */
  async function showReport(id, after) {
    const d = await A.report(id);
    if (!d) return toast("Laporan tidak ditemukan.", "bad");
    const r = d.report;
    const flags = sensitive(r.description_public);
    const manual = [S.ACTIVE, S.HIDDEN, S.ARCH, S.DONE];
    const to = (API.NEXT[r.status] || []).filter((t) => manual.includes(t) && ![S.CLAIM, S.HAND].includes(r.status));
    const LBL = { [S.ACTIVE]: r.status === S.MOD ? "Setujui dan tampilkan" : "Aktifkan kembali", [S.HIDDEN]: r.status === S.MOD ? "Tolak laporan" : "Sembunyikan", [S.ARCH]: "Arsipkan", [S.DONE]: "Tandai selesai" };
    const foot = to.map((t) => `<button class="btn ${t === S.ACTIVE ? "p" : t === S.HIDDEN ? "danger" : ""}" data-to="${esc(t)}">${LBL[t]}</button>`).join("") + (r.status === S.MOD ? '<button class="btn" data-fix>Minta perbaikan</button>' : "")
      + ([S.CLAIM, S.HAND].includes(r.status) ? `<a class="btn p" href="#${r.status === S.CLAIM ? "klaim" : "serah"}">Lanjut ke ${r.status === S.CLAIM ? "pemeriksaan klaim" : "serah terima"}</a>` : "");
    openSlide(`${sHead(r, badge(r.status))}<div class="slide-b">
      ${r.needs_fix ? `<div class="notice warn"><i class="fa-solid fa-pen-to-square"></i><span>Menunggu perbaikan dari pelapor: ${esc(r.mod_note)}</span></div>` : ""}
      ${flags.length ? `<div class="notice bad"><i class="fa-solid fa-triangle-exclamation"></i><span>Deskripsi publik terdeteksi memuat ${flags.join(", ")}. Jangan setujui sebelum dibersihkan.</span></div>` : ""}
      ${r.photo ? `<img class="photo-l" src="${safePhoto(r.photo)}" alt="Foto laporan">` : ""}
      <div><h3>Informasi publik</h3><dl class="kv"><dt>Kategori</dt><dd>${esc(r.category)}</dd><dt>Lokasi</dt><dd>${esc(place(r))}</dd><dt>Tanggal</dt><dd>${fmtDate(r.event_date)}${r.event_time ? ", " + esc(r.event_time) : ""}</dd>
        <dt>Penanganan</dt><dd>${r.type === "temu" ? (r.handling === "titip" ? esc(r.custody_place) : "Disimpan penemu") : "-"}</dd><dt>Dikirim</dt><dd>${fmtDateTime(r.created_at)}</dd><dt>Deskripsi</dt><dd>${esc(r.description_public) || "-"}</dd></dl></div>
      <div><h3>Kontak privat</h3><div class="maskrow"><span>${esc(d.contactMethod)}: <b id="cv">${esc(d.contactMasked)}</b></span><button class="btn sm" id="rev" type="button">Tampilkan</button></div><small class="muted">Setiap kali ditampilkan, tindakan dicatat di log audit.</small></div>
      ${d.claims.length ? `<div><h3>Klaim terkait</h3>${d.claims.map((c) => `<div class="maskrow" style="margin-bottom:6px"><span><b>${esc(c.id)}</b> · ${esc(c.claimant_name)}</span><span>${badge(c.status)} <a class="link" href="#klaim?open=${esc(c.id)}">Buka</a></span></div>`).join("")}</div>` : ""}
      <div><h3>Riwayat status</h3>${tl(d.history.slice().reverse().map((h) => ({ title: h.old_status && h.old_status !== h.new_status ? `${h.old_status} → ${h.new_status}` : h.new_status, note: h.note, by: h.changed_by, at: h.changed_at })))}</div>
    </div>`, foot);
    const sl = $("#slide");
    $("#rev", sl).onclick = async (e) => { const c = await A.revealContact(id); $("#cv", sl).textContent = c.value; e.target.remove(); };
    const done = async () => { closeSlide(); await (after || route)(); refreshCounts(); };
    $$("[data-to]", sl).forEach((b) => (b.onclick = async () => {
      const t = b.dataset.to;
      const needNote = t === S.HIDDEN;
      const v = await ask({ title: b.textContent, text: needNote ? "Alasan akan dicatat di riwayat dan dilihat pelapor." : "", fields: needNote ? reasonField("Alasan", true, "Mis. deskripsi memuat nomor telepon pribadi") : reasonField("Catatan (opsional)", false), ok: b.textContent, danger: t === S.HIDDEN, run: (v) => A.changeStatus(id, t, v.note), msg: "Status diubah menjadi " + t });
      if (v) done();
    }));
    const fx = $("[data-fix]", sl);
    if (fx) fx.onclick = async () => { const v = await ask({ title: "Minta perbaikan", text: "Pelapor melihat catatan ini di halaman Kelola Laporan dan bisa memperbaikinya.", fields: reasonField("Bagian yang perlu diperbaiki", true, "Mis. hapus nomor telepon dari deskripsi"), ok: "Kirim permintaan", run: (v) => A.requestFix(id, v.note), msg: "Permintaan perbaikan dikirim" }); if (v) done(); };
  }

  /* ---------- drawer: klaim ---------- */
  async function showClaim(id, after) {
    const c = (await A.claims()).find((x) => x.id === id);
    if (!c) return toast("Klaim tidak ditemukan.", "bad");
    const r = c.report;
    const foot = c.status === CS.WAIT ? '<button class="btn p" data-d="setuju">Setujui klaim</button><button class="btn danger" data-d="tolak">Tolak klaim</button>' : c.status === CS.OK ? '<a class="btn p" href="#serah">Lanjut ke serah terima</a>' : "";
    openSlide(`<div class="slide-h"><div><span class="tag-id">${esc(c.id)}</span> ${badge(c.status)}<h2>Klaim untuk ${esc(r.item_name)}</h2></div><button class="x" aria-label="Tutup" type="button"><i class="fa-solid fa-xmark"></i></button></div><div class="slide-b">
      ${HIGH.includes(r.category) ? '<div class="notice warn"><i class="fa-solid fa-triangle-exclamation"></i><span>Barang bernilai tinggi atau dokumen penting. Minta bukti tambahan seperti isi dompet, nomor seri, atau foto kepemilikan sebelum menyetujui.</span></div>' : ""}
      <div><h3>Barang yang diklaim</h3><dl class="kv"><dt>Laporan</dt><dd><a class="link" href="#laporan?open=${esc(r.id)}">${esc(r.id)}</a></dd><dt>Kategori</dt><dd>${esc(r.category)}</dd><dt>Lokasi</dt><dd>${esc(place(r))}</dd><dt>Penanganan</dt><dd>${r.handling === "titip" ? esc(r.custody_place) : "Disimpan penemu"}</dd></dl></div>
      <div><h3>Pengklaim</h3><dl class="kv"><dt>Nama</dt><dd>${esc(c.claimant_name)}</dd><dt>NPM</dt><dd>${esc(c.student_number) || "Tidak diisi"}</dd><dt>Kontak</dt><dd>${esc(c.contact_private)}</dd><dt>Dikirim</dt><dd>${fmtDateTime(c.created_at)}</dd></dl>
        <small class="muted">Nama dan NPM membantu administrasi, tetapi tidak cukup sebagai bukti tunggal.</small></div>
      <div><h3>Bukti dari pengklaim</h3><div class="quote">${esc(c.claim_details)}</div>${c.proof_photo ? `<img class="photo-l" style="margin-top:10px" src="${safePhoto(c.proof_photo)}" alt="Foto bukti">` : ""}
        <small class="muted">Cocokkan dengan ciri yang tidak ditampilkan di halaman publik.</small></div>
      ${c.reviewed_at ? `<div><h3>Hasil pemeriksaan</h3><dl class="kv"><dt>Diputuskan</dt><dd>${fmtDateTime(c.reviewed_at)} oleh ${esc(c.reviewed_by)}</dd>${c.reason ? `<dt>Alasan</dt><dd>${esc(c.reason)}</dd>` : ""}</dl></div>` : ""}
      ${c.status === CS.OK ? '<div class="maskrow"><span>Kode serah terima: <b id="hc">••••••</b></span><button class="btn sm" id="hrev" type="button">Tampilkan</button></div>' : ""}
    </div>`, foot);
    const sl = $("#slide");
    if ($("#hrev", sl)) $("#hrev", sl).onclick = async (e) => { $("#hc", sl).textContent = await A.handoverCode(id); e.target.remove(); };
    $$("[data-d]", sl).forEach((b) => (b.onclick = async () => {
      const ok = b.dataset.d === "setuju";
      const v = await ask({ title: ok ? "Setujui klaim?" : "Tolak klaim", text: ok ? "Sistem membuat kode serah terima privat dan laporan berstatus Menunggu Serah Terima." : "Tulis alasan yang aman. Jangan menyebut ciri khusus barang.", fields: ok ? "" : reasonField("Alasan untuk pengklaim", true, "Mis. ciri yang disebutkan belum cukup"), ok: ok ? "Ya, setujui" : "Tolak klaim", danger: !ok, run: (v) => A.decideClaim(id, b.dataset.d, v.note), msg: ok ? "Klaim disetujui" : "Klaim ditolak" });
      if (v) { closeSlide(); await (after || route)(); refreshCounts(); }
    }));
  }

  /* ---------- hitungan di sidebar ---------- */
  async function refreshCounts() {
    try {
      const [st, h, c] = await Promise.all([A.stats(), A.handovers(), A.archiveCandidates()]);
      const n = { mod: st.status[S.MOD], klaim: st.claimWaiting, hand: h.filter((x) => x.handover_status === "Menunggu").length, arsip: c.length };
      $$("[data-cnt]").forEach((el) => { const v = n[el.dataset.cnt]; el.textContent = v; el.classList.toggle("hide", !v); });
    } catch (e) { /* abaikan */ }
  }

  /* ================= VIEWS ================= */
  const state = { laporan: { page: 1, f: {} }, klaim: { page: 1, status: "", q: "" }, serah: { page: 1 }, riwayat: { tab: "status", page: 1, q: "" } };

  const V = {
    /* ---------- ringkasan ---------- */
    async dashboard() {
      const [st, mods, claims, hands, cands] = await Promise.all([A.stats(), A.reports({ status: S.MOD }), A.claims({ status: CS.WAIT }), A.handovers(), A.archiveCandidates()]);
      const total = st.total || 1;
      const work = [
        ...mods.map((r) => ({ t: r.created_at, ic: "fa-clipboard-check", c: "m", h: `Moderasi · ${r.item_name}`, s: `${r.type === "temu" ? "Penemuan" : "Kehilangan"} · ${place(r)} · ${rel(r.created_at)}`, to: "#moderasi", b: "Tinjau" })),
        ...claims.map((c) => ({ t: c.created_at, ic: "fa-hand", c: "k", h: `Klaim ${c.id} · ${c.report.item_name}`, s: `Oleh ${c.claimant_name} · ${rel(c.created_at)}`, to: "#klaim?open=" + c.id, b: "Periksa" })),
        ...hands.filter((h) => h.handover_status === "Menunggu").map((h) => ({ t: h.report.created_at, ic: "fa-handshake", c: "h", h: `Serah terima · ${h.report.item_name}`, s: `Untuk ${h.claimant_name} · ${h.report.handling === "titip" ? h.report.custody_place : "dipegang penemu"}`, to: "#serah", b: "Catat" })),
        ...cands.slice(0, 3).map((r) => ({ t: r.created_at, ic: "fa-box-archive", c: "", h: `Lewat ${r.age} hari · ${r.item_name}`, s: `${place(r)} · perlu ditinjau untuk arsip`, to: "#arsip", b: "Tinjau" })),
      ].sort((a, b) => a.t.localeCompare(b.t)).slice(0, 8);
      const max = Math.max(1, ...st.categories.map((x) => x[1]), ...st.places.map((x) => x[1]));
      view().innerHTML = `
        <p class="lede">Posisi laporan hari ini. Angka di bawah dihitung dari semua laporan yang masuk.</p>
        <div class="panel" style="margin-bottom:20px"><div class="panel-b"><div class="pipe" role="img" aria-label="Distribusi status laporan">${ORDER.map((s, i) => st.status[s] ? `<i class="c${i}" style="flex:${st.status[s]}" title="${esc(s)}: ${st.status[s]}"></i>` : "").join("")}</div>
          <div class="legend">${ORDER.map((s, i) => `<a href="#laporan?status=${encodeURIComponent(s)}"><span class="dot c${i}"></span>${esc(s === S.HIDDEN ? "Ditolak / Disembunyikan" : s)} <b>${st.status[s]}</b></a>`).join("")}</div></div></div>
        <div class="kpis">
          <a class="kpi ${st.status[S.MOD] ? "hot" : ""}" href="#moderasi"><b>${st.status[S.MOD]}</b><span>Menunggu moderasi</span></a>
          <a class="kpi ${st.claimWaiting ? "hot" : ""}" href="#klaim"><b>${st.claimWaiting}</b><span>Klaim menunggu pemeriksaan</span></a>
          <a class="kpi ${hands.some((h) => h.handover_status === "Menunggu") ? "hot" : ""}" href="#serah"><b>${hands.filter((h) => h.handover_status === "Menunggu").length}</b><span>Menunggu serah terima</span></a>
          <a class="kpi" href="#arsip"><b>${st.doneMonth}</b><span>Selesai bulan ini · ${cands.length} perlu ditinjau</span></a>
        </div>
        <div class="cols">
          <div class="stack">
            <section class="panel"><div class="panel-h"><div><h2>Perlu tindakan</h2><small>Diurutkan dari yang paling lama menunggu</small></div></div>
              ${work.length ? `<ul class="work">${work.map((w) => `<li><span class="wi ${w.c}"><i class="fa-solid ${w.ic}"></i></span><div class="wt"><b>${esc(w.h)}</b><small>${esc(w.s)}</small></div><a class="btn sm" href="${w.to}">${w.b}</a></li>`).join("")}</ul>` : '<div class="tbl-empty"><i class="fa-regular fa-circle-check"></i> Tidak ada yang menunggu. Semua antrean sudah ditangani.</div>'}</section>
            <section class="panel"><div class="panel-h"><div><h2>Laporan masuk 14 hari terakhir</h2><small>Per hari, menurut jenis laporan</small></div></div><div class="panel-b">${trend(st.trend)}</div></section>
          </div>
          <div class="stack">
            <section class="panel"><div class="panel-h"><h2>Kategori paling sering</h2></div><div class="panel-b">${st.categories.map(([k, v]) => `<div class="hbar"><span>${esc(k)}</span><i style="--w:${(v / max) * 100}%"></i><b>${v}</b></div>`).join("") || "-"}</div></section>
            <section class="panel"><div class="panel-h"><h2>Lokasi paling sering</h2></div><div class="panel-b">${st.places.map(([k, v]) => `<div class="hbar"><span>${esc(k)}</span><i style="--w:${(v / max) * 100}%"></i><b>${v}</b></div>`).join("") || "-"}</div></section>
            <section class="panel"><div class="panel-h"><h2>Aktivitas terbaru</h2><a class="link" href="#riwayat">Semua</a></div><div class="panel-b">${tl(st.recent.map((h) => ({ title: `${h.report_id}: ${h.old_status && h.old_status !== h.new_status ? h.old_status + " → " : ""}${h.new_status}`, note: h.note, by: h.changed_by, at: h.changed_at })))}</div></section>
          </div>
        </div>`;
    },

    /* ---------- daftar laporan ---------- */
    async laporan(p) {
      const meta = await API.meta();
      const s = state.laporan;
      ["status", "type"].forEach((k) => { if (p.get(k)) { s.f[k] = p.get(k); s.page = 1; } });
      let rows = [];
      const f = s.f;
      view().innerHTML = `<section class="panel">
        <div class="toolbar">
          <label class="grow">Cari<input id="fq" type="search" placeholder="ID, nama barang, gedung" value="${esc(f.q || "")}"></label>
          <label>Jenis<select id="ft"><option value="">Semua</option><option value="hilang">Hilang</option><option value="temu">Ditemukan</option></select></label>
          <label>Status<select id="fs"><option value="">Semua</option>${ORDER.map((x) => `<option>${esc(x)}</option>`).join("")}</select></label>
          <label>Kategori<select id="fk"></select></label>
          <label>Dari<input id="fd" type="date" value="${f.from || ""}"></label>
          <label>Sampai<input id="fe" type="date" value="${f.to || ""}"></label>
          <button class="btn sm" id="rs" type="button">Reset</button>
          <button class="btn sm" id="csv" type="button"><i class="fa-solid fa-file-csv"></i> Ekspor CSV</button>
        </div><div id="tb"></div></section>`;
      fillSelect($("#fk"), meta.categories, "Semua");
      $("#ft").value = f.type || ""; $("#fs").value = f.status || ""; $("#fk").value = f.category || "";
      const paint = () => {
        const list = slice(rows, s.page);
        $("#tb").innerHTML = `<div class="tbl-wrap"><table>${"<thead><tr><th>ID</th><th>Barang</th><th>Jenis</th><th>Tanggal</th><th>Status</th><th>Diperbarui</th></tr></thead>"}<tbody>${list.map((r) => `<tr data-id="${esc(r.id)}"><td><span class="tag-id">${esc(r.id)}</span></td><td><div class="nm">${catIcon(r.category)}<div>${esc(r.item_name)}<span class="sm">${esc(r.category)} · ${esc(r.campus)}, ${esc(r.building)}</span></div></div></td><td>${typePill(r.type)}</td><td>${fmtShort(r.event_date)}</td><td>${badge(r.status)}</td><td>${rel(r.updated_at)}</td></tr>`).join("")}</tbody></table>${list.length ? "" : '<div class="tbl-empty">Tidak ada laporan yang cocok dengan filter.</div>'}</div>${pager(rows.length, s.page)}`;
      };
      const load = async () => { rows = await A.reports(f); if ((s.page - 1) * PER >= rows.length) s.page = 1; paint(); };
      const set = () => { Object.assign(f, { q: $("#fq").value, type: $("#ft").value, status: $("#fs").value, category: $("#fk").value, from: $("#fd").value, to: $("#fe").value }); s.page = 1; load(); };
      $("#fq").oninput = debounce(set, 250);
      ["#ft", "#fs", "#fk", "#fd", "#fe"].forEach((i) => ($(i).onchange = set));
      $("#rs").onclick = () => { s.f = {}; V.laporan(new URLSearchParams()); };
      $("#csv").onclick = () => {
        const head = ["ID", "Jenis", "Barang", "Kategori", "Kampus", "Gedung", "Tanggal", "Status"];
        const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
        const csv = [head, ...rows.map((r) => [r.id, r.type, r.item_name, r.category, r.campus, r.building, r.event_date, r.status])].map((l) => l.map(q).join(",")).join("\r\n");
        const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv" })), download: "laporan-findit.csv" });
        a.click(); URL.revokeObjectURL(a.href);
      };
      view().onclick = (e) => {
        const pg = e.target.closest("[data-p]"); if (pg) { s.page += +pg.dataset.p; paint(); return; }
        const tr = e.target.closest("tr[data-id]"); if (tr) showReport(tr.dataset.id, () => load());
      };
      await load();
      if (p.get("open")) showReport(p.get("open"), () => load());
    },

    /* ---------- moderasi ---------- */
    async moderasi() {
      const [list, meta, all] = await Promise.all([A.reports({ status: S.MOD }), API.meta(), A.reports()]);
      const q = list.slice().sort((a, b) => a.created_at.localeCompare(b.created_at));
      const dup = (r) => all.filter((x) => x.id !== r.id && x.type === r.type && x.category === r.category && x.campus === r.campus && x.event_date === r.event_date && x.status !== S.HIDDEN).length;
      view().innerHTML = `<p class="lede">Laporan baru tidak tampil di publik sebelum disetujui. Periksa data pribadi, foto, dan ciri khusus sebelum menyetujui.</p>
        ${meta.settings.moderation ? "" : '<div class="notice warn" style="margin-bottom:16px"><i class="fa-solid fa-circle-info"></i><span>Moderasi sedang dimatikan di Pengaturan. Laporan baru langsung tampil. Antrean di bawah adalah laporan yang masuk sebelumnya.</span></div>'}
        <div class="queue" id="q">${q.length ? q.map((r) => {
          const fl = sensitive(r.description_public), d = dup(r);
          return `<article class="panel qcard" data-id="${esc(r.id)}"><div class="qimg">${safePhoto(r.photo) ? `<img src="${safePhoto(r.photo)}" alt="Foto laporan">` : catIcon(r.category)}</div>
            <div>${typePill(r.type)} <span class="tag-id">${esc(r.id)}</span> <small class="muted">${rel(r.created_at)}</small>${r.needs_fix ? ' <span class="badge warn">Menunggu perbaikan pelapor</span>' : ""}
              <h3>${esc(r.item_name)}</h3><small class="muted">${esc(r.category)} · ${esc(place(r))} · ${fmtDate(r.event_date)}</small>
              <div class="pub">${esc(r.description_public) || "<i>Tanpa deskripsi</i>"}</div>
              ${d ? `<p class="note"><i class="fa-solid fa-clone"></i> Ada ${d} laporan lain dengan jenis, kategori, kampus, dan tanggal yang sama. Cek kemungkinan duplikat.</p>` : ""}</div>
            <div><div class="checks"><span class="ck-auto ${fl.length ? "bad" : "ok"}"><i class="fa-solid ${fl.length ? "fa-circle-xmark" : "fa-circle-check"}"></i>${fl.length ? "Deskripsi memuat " + fl.join(", ") : "Deskripsi bebas data pribadi"}</span>
              ${r.photo ? '<label class="choice"><input type="checkbox" class="mk"> Foto tidak memperlihatkan nama atau nomor</label>' : ""}
              ${r.type === "temu" ? '<label class="choice"><input type="checkbox" class="mk"> Tidak membuka seluruh ciri khusus barang</label>' : ""}
              <label class="choice"><input type="checkbox" class="mk"> Kategori dan lokasi sudah sesuai</label></div>
              <div class="q-acts"><button class="btn p" data-a="ok" ${fl.length ? "disabled" : ""}>Setujui dan tampilkan</button><button class="btn" data-a="fix">Minta perbaikan</button><button class="btn danger" data-a="no">Tolak laporan</button></div></div></article>`;
        }).join("") : '<div class="panel"><div class="tbl-empty"><i class="fa-regular fa-circle-check"></i><br>Antrean moderasi kosong.</div></div>'}</div>`;
      const gate = (card) => { const b = $('[data-a="ok"]', card); const boxes = $$(".mk", card); b.disabled = boxes.some((x) => !x.checked) || b.dataset.locked === "1"; };
      $$(".qcard").forEach((c) => { const b = $('[data-a="ok"]', c); if (b.disabled) b.dataset.locked = "1"; gate(c); $$(".mk", c).forEach((x) => (x.onchange = () => gate(c))); });
      $("#q").onclick = async (e) => {
        const b = e.target.closest("[data-a]"); if (!b) return;
        const id = b.closest(".qcard").dataset.id;
        const go = () => { refreshCounts(); V.moderasi(); };
        if (b.dataset.a === "ok" && await act(() => A.changeStatus(id, S.ACTIVE, "Lolos moderasi"), "Laporan disetujui dan tampil di publik")) go();
        if (b.dataset.a === "fix" && await ask({ title: "Minta perbaikan", fields: reasonField("Bagian yang perlu diperbaiki", true), ok: "Kirim permintaan", run: (v) => A.requestFix(id, v.note), msg: "Permintaan perbaikan dikirim" })) go();
        if (b.dataset.a === "no" && await ask({ title: "Tolak laporan", text: "Alasan dicatat di riwayat dan terlihat oleh pelapor.", fields: reasonField("Alasan penolakan", true), ok: "Tolak laporan", danger: true, run: (v) => A.changeStatus(id, S.HIDDEN, v.note), msg: "Laporan ditolak" })) go();
      };
    },

    /* ---------- klaim ---------- */
    async klaim(p) {
      const s = state.klaim;
      const TABS = ["", CS.WAIT, CS.OK, CS.DONE, CS.NO];
      let rows = [];
      view().innerHTML = `<section class="panel"><div class="seg-tabs" id="tabs">${TABS.map((t) => `<button type="button" data-t="${esc(t)}" aria-pressed="${s.status === t}">${t || "Semua"}</button>`).join("")}</div>
        <div class="toolbar"><label class="grow">Cari<input id="kq" type="search" placeholder="ID klaim, ID laporan, nama pengklaim" value="${esc(s.q)}"></label></div><div id="tb"></div></section>`;
      const paint = () => {
        const list = slice(rows, s.page);
        $("#tb").innerHTML = `<div class="tbl-wrap"><table><thead><tr><th>ID klaim</th><th>Barang</th><th>Pengklaim</th><th>Dikirim</th><th>Status</th></tr></thead><tbody>${list.map((c) => `<tr data-id="${esc(c.id)}"><td><span class="tag-id">${esc(c.id)}</span></td><td><div class="nm">${catIcon(c.report.category)}<div>${esc(c.report.item_name)}<span class="sm">${esc(c.report.id)}</span></div></div></td><td>${esc(c.claimant_name)}</td><td>${rel(c.created_at)}</td><td>${badge(c.status)}</td></tr>`).join("")}</tbody></table>${list.length ? "" : '<div class="tbl-empty">Belum ada klaim di kategori ini.</div>'}</div>${pager(rows.length, s.page)}`;
      };
      const load = async () => { rows = await A.claims({ status: s.status, q: s.q }); if ((s.page - 1) * PER >= rows.length) s.page = 1; paint(); };
      $("#tabs").onclick = (e) => { const b = e.target.closest("[data-t]"); if (!b) return; s.status = b.dataset.t; s.page = 1; $$("#tabs button").forEach((x) => x.setAttribute("aria-pressed", x === b)); load(); };
      $("#kq").oninput = debounce(() => { s.q = $("#kq").value; s.page = 1; load(); }, 250);
      view().onclick = (e) => {
        const pg = e.target.closest("[data-p]"); if (pg) { s.page += +pg.dataset.p; paint(); return; }
        const tr = e.target.closest("tr[data-id]"); if (tr) showClaim(tr.dataset.id, () => load());
      };
      await load();
      if (p.get("open")) showClaim(p.get("open"), () => load());
    },

    /* ---------- serah terima ---------- */
    async serah() {
      const s = state.serah;
      const rows = await A.handovers();
      const wait = rows.filter((h) => h.handover_status === "Menunggu");
      view().innerHTML = `<p class="lede">Barang dianggap selesai setelah penyerahan benar-benar terjadi dan kode serah terima dari pemilik cocok. Kode tidak ditampilkan di halaman publik.</p>
        <div class="kpis" style="grid-template-columns:repeat(2,minmax(0,260px))"><div class="kpi ${wait.length ? "hot" : ""}"><b>${wait.length}</b><span>Menunggu penyerahan</span></div><div class="kpi"><b>${rows.length - wait.length}</b><span>Sudah terkonfirmasi</span></div></div>
        <section class="panel"><div class="tbl-wrap" id="tb"></div><div id="pg"></div></section>`;
      const paint = () => {
        const list = slice(rows, s.page);
        $("#tb").innerHTML = `<table><thead><tr><th>Barang</th><th>Pemilik</th><th>Penanganan</th><th>Status</th><th></th></tr></thead><tbody>${list.map((h) => `<tr style="cursor:default"><td><div class="nm">${catIcon(h.report.category)}<div>${esc(h.report.item_name)}<span class="sm">${esc(h.report.id)} · ${esc(h.claim_id)}</span></div></div></td><td>${esc(h.claimant_name)}<span class="sm">${esc(h.contact_private)}</span></td><td>${h.report.handling === "titip" ? esc(h.report.custody_place) : "Dipegang penemu"}</td>
          <td>${badge(h.handover_status)}${h.confirmed_at ? `<span class="sm">${fmtDateTime(h.confirmed_at)} · ${esc(h.handled_by)}</span>` : ""}</td>
          <td style="text-align:right">${h.handover_status === "Menunggu" ? `<button class="btn p sm" data-c="${esc(h.claim_id)}">Catat serah terima</button>` : ""}</td></tr>`).join("")}</tbody></table>${list.length ? "" : '<div class="tbl-empty">Belum ada serah terima. Muncul setelah klaim disetujui.</div>'}`;
        $("#pg").innerHTML = pager(rows.length, s.page);
      };
      paint();
      view().onclick = async (e) => {
        const pg = e.target.closest("[data-p]"); if (pg) { s.page += +pg.dataset.p; paint(); return; }
        const b = e.target.closest("[data-c]"); if (!b) return;
        const v = await ask({ title: "Catat serah terima", text: "Minta pemilik menunjukkan kode serah terima dari halaman Status Klaim, lalu masukkan di sini setelah barang benar-benar diserahkan.", fields: `<label class="field">Kode serah terima<input name="code" required autocomplete="off" placeholder="XXXX-XX"></label>${reasonField("Catatan (opsional)", false, "Mis. diserahkan di pos keamanan")}`, ok: "Konfirmasi dan selesaikan", run: (v) => A.confirmHandover(b.dataset.c, v.code, v.note), msg: "Serah terima tercatat. Laporan selesai." });
        if (v) { refreshCounts(); V.serah(); }
      };
    },

    /* ---------- arsip ---------- */
    async arsip() {
      const [cands, archived, set] = await Promise.all([A.archiveCandidates(), A.reports({ status: S.ARCH }), A.settings()]);
      const { archiveDays, archiveBasis } = set.settings;
      view().innerHTML = `<p class="lede">Laporan penemuan yang aktif lebih dari ${archiveDays} hari (dihitung sejak ${archiveBasis === "event" ? "tanggal ditemukan" : "laporan dibuat"}) ditandai untuk ditinjau. Mengarsipkan hanya mengubah status dan tampilan. Barang tidak otomatis dianggap tidak punya pemilik, dan nasib fisik barang mengikuti aturan kampus. Aturan dapat diubah di <a class="link" href="#pengaturan">Pengaturan</a>.</p>
        <section class="panel" style="margin-bottom:20px"><div class="panel-h"><div><h2>Perlu ditinjau</h2><small>${cands.length} laporan melewati masa aktif</small></div><button class="btn p sm" id="ba" ${cands.length ? "" : "disabled"}>Arsipkan terpilih</button></div>
          <div class="tbl-wrap"><table><thead><tr><th style="width:36px"><input class="ck" type="checkbox" id="all" aria-label="Pilih semua"></th><th>Barang</th><th>Lokasi</th><th>Umur</th><th>Penanganan</th></tr></thead><tbody>${cands.map((r) => `<tr style="cursor:default"><td><input class="ck pick" type="checkbox" value="${esc(r.id)}" aria-label="Pilih ${esc(r.item_name)}"></td><td><div class="nm">${catIcon(r.category)}<div>${esc(r.item_name)}<span class="sm">${esc(r.id)}</span></div></div></td><td>${esc(place(r))}</td><td><span class="badge warn plain">${r.age} hari</span></td><td>${r.handling === "titip" ? esc(r.custody_place) : "Dipegang penemu"}</td></tr>`).join("")}</tbody></table>${cands.length ? "" : '<div class="tbl-empty">Tidak ada laporan yang melewati masa aktif.</div>'}</div></section>
        <section class="panel"><div class="panel-h"><div><h2>Sudah diarsipkan</h2><small>${archived.length} laporan. Bisa diaktifkan kembali jika ada informasi baru.</small></div></div>
          <div class="tbl-wrap"><table><thead><tr><th>Barang</th><th>Lokasi</th><th>Diarsipkan</th><th></th></tr></thead><tbody>${archived.map((r) => `<tr data-id="${esc(r.id)}"><td><div class="nm">${catIcon(r.category)}<div>${esc(r.item_name)}<span class="sm">${esc(r.id)} · ${r.type === "temu" ? "Ditemukan" : "Hilang"}</span></div></div></td><td>${esc(place(r))}</td><td>${rel(r.updated_at)}</td><td style="text-align:right"><button class="btn sm" data-re="${esc(r.id)}">Aktifkan kembali</button></td></tr>`).join("")}</tbody></table>${archived.length ? "" : '<div class="tbl-empty">Arsip masih kosong.</div>'}</div></section>`;
      const sync = () => { const n = $$(".pick:checked").length; $("#ba").textContent = n ? `Arsipkan ${n} terpilih` : "Arsipkan terpilih"; $("#ba").disabled = !n; };
      if ($("#all")) $("#all").onchange = (e) => { $$(".pick").forEach((c) => (c.checked = e.target.checked)); sync(); };
      $$(".pick").forEach((c) => (c.onchange = sync)); sync();
      $("#ba").onclick = async () => {
        const ids = $$(".pick:checked").map((c) => c.value);
        const v = await ask({ title: `Arsipkan ${ids.length} laporan?`, text: "Laporan dipindah ke Arsip Barang Belum Diklaim. Penemu sebaiknya diberi tahu terlebih dahulu bila memungkinkan.", ok: "Arsipkan", run: () => A.bulkArchive(ids), msg: ids.length + " laporan diarsipkan" });
        if (v) { refreshCounts(); V.arsip(); }
      };
      view().onclick = async (e) => {
        const b = e.target.closest("[data-re]"); if (!b) return;
        const v = await ask({ title: "Aktifkan kembali", fields: reasonField("Alasan", false, "Mis. pemilik menghubungi admin"), ok: "Aktifkan", run: (v) => A.changeStatus(b.dataset.re, S.ACTIVE, v.note || "Diaktifkan kembali dari arsip"), msg: "Laporan aktif kembali" });
        if (v) { refreshCounts(); V.arsip(); }
      };
    },

    /* ---------- riwayat dan audit ---------- */
    async riwayat() {
      const s = state.riwayat;
      const [hist, aud] = await Promise.all([A.history(), A.audit()]);
      view().innerHTML = `<section class="panel"><div class="seg-tabs" id="tabs"><button data-t="status" aria-pressed="${s.tab === "status"}">Riwayat status laporan</button><button data-t="audit" aria-pressed="${s.tab === "audit"}">Log tindakan admin</button></div>
        <div class="toolbar"><label class="grow">Cari<input id="rq" type="search" value="${esc(s.q)}" placeholder="ID laporan, nama admin, atau kata kunci"></label></div><div id="tb"></div></section>`;
      const paint = () => {
        const q = s.q.toLowerCase().trim();
        const src = s.tab === "status" ? hist : aud;
        const rows = src.filter((r) => !q || JSON.stringify(Object.values(r)).toLowerCase().includes(q));
        if ((s.page - 1) * PER >= rows.length) s.page = 1;
        const list = slice(rows, s.page);
        $("#tb").innerHTML = (s.tab === "status"
          ? `<div class="tbl-wrap"><table><thead><tr><th>Waktu</th><th>Laporan</th><th>Perubahan</th><th>Oleh</th><th>Catatan</th></tr></thead><tbody>${list.map((h) => `<tr style="cursor:default"><td>${fmtDateTime(h.changed_at)}</td><td><a class="link" href="#laporan?open=${esc(h.report_id)}">${esc(h.report_id)}</a></td><td>${h.old_status && h.old_status !== h.new_status ? badge(h.old_status) + " → " : ""}${badge(h.new_status)}</td><td>${esc(h.changed_by)}</td><td>${esc(h.note) || "-"}</td></tr>`).join("")}</tbody></table></div>`
          : `<div class="tbl-wrap"><table><thead><tr><th>Waktu</th><th>Pelaku</th><th>Tindakan</th><th>Target</th><th>Detail</th></tr></thead><tbody>${list.map((a) => `<tr style="cursor:default"><td>${fmtDateTime(a.at)}</td><td>${esc(a.actor)}</td><td>${esc(a.action)}</td><td>${esc(a.target)}</td><td>${esc(a.detail) || "-"}</td></tr>`).join("")}</tbody></table></div>`)
          + (list.length ? "" : '<div class="tbl-empty">Tidak ada catatan.</div>') + pager(rows.length, s.page);
      };
      $("#tabs").onclick = (e) => { const b = e.target.closest("[data-t]"); if (!b) return; s.tab = b.dataset.t; s.page = 1; $$("#tabs button").forEach((x) => x.setAttribute("aria-pressed", x === b)); paint(); };
      $("#rq").oninput = debounce(() => { s.q = $("#rq").value; s.page = 1; paint(); }, 200);
      view().onclick = (e) => { const pg = e.target.closest("[data-p]"); if (pg) { s.page += +pg.dataset.p; paint(); } };
      paint();
    },

    /* ---------- pengaturan ---------- */
    async pengaturan() {
      const d = await A.settings();
      const { settings: st } = d;
      const campuses = [...new Set(d.locations.map((l) => l.campus))];
      view().innerHTML = `<div class="stack" style="max-width:860px">
        <section class="panel"><div class="panel-h"><h2>Aturan sistem</h2></div><div class="panel-b">
          <div class="setting"><div><b>Moderasi laporan baru</b><p>Jika aktif, laporan berstatus Menunggu Moderasi dan tidak tampil sampai disetujui admin.</p></div><label class="switch"><input type="checkbox" id="mod" ${st.moderation ? "checked" : ""} aria-label="Moderasi laporan baru"><span></span></label></div>
          <div class="setting"><div><b>Masa aktif laporan temuan</b><p>Setelah melewati batas ini, laporan masuk daftar tinjauan arsip. Laporan hilang dan ditemukan boleh memakai aturan berbeda, saat ini aturan ini hanya untuk laporan temuan.</p></div><div style="display:flex;gap:8px;align-items:center"><input type="number" id="days" min="1" max="365" value="${st.archiveDays}" style="width:90px"><span class="muted">hari</span></div></div>
          <div class="setting"><div><b>Hitung masa aktif sejak</b><p>Pilih satu aturan dan pakai secara konsisten.</p></div><select id="basis" style="width:auto"><option value="created" ${st.archiveBasis === "created" ? "selected" : ""}>Laporan dibuat</option><option value="event" ${st.archiveBasis === "event" ? "selected" : ""}>Tanggal ditemukan</option></select></div>
          <div class="acts" style="margin-top:8px"><button class="btn p" id="sv">Simpan aturan</button></div></div></section>
        <section class="panel"><div class="panel-h"><div><h2>Kategori barang</h2><small>Kategori yang dipakai laporan tidak bisa dihapus</small></div></div><div class="panel-b"><div class="tags">${d.categories.map((c) => `<span class="tag">${esc(c.name)}<button data-dc="${c.id}" aria-label="Hapus ${esc(c.name)}"><i class="fa-solid fa-xmark"></i></button></span>`).join("")}</div>
          <form class="inline-add" id="fc"><input name="n" placeholder="Kategori baru" maxlength="30" required aria-label="Kategori baru"><button class="btn sm">Tambah</button></form></div></section>
        <section class="panel"><div class="panel-h"><div><h2>Kampus dan lokasi</h2><small>Daftar ini muncul di formulir laporan dan filter pencarian. Pastikan sesuai kondisi kampus.</small></div></div><div class="panel-b">
          ${campuses.map((c) => `<p style="font-weight:600;font-size:.85rem;margin-bottom:6px">${esc(c)}</p><div class="tags">${d.locations.filter((l) => l.campus === c).map((l) => `<span class="tag">${esc(l.building)}<button data-dl="${l.id}" aria-label="Hapus ${esc(l.building)}"><i class="fa-solid fa-xmark"></i></button></span>`).join("")}</div>`).join("")}
          <form class="inline-add" id="fl"><input name="c" list="cl" placeholder="Kampus" required aria-label="Kampus" maxlength="30"><datalist id="cl">${campuses.map((c) => `<option>${esc(c)}</option>`).join("")}</datalist><input name="b" placeholder="Gedung atau area" required aria-label="Gedung atau area" maxlength="40"><button class="btn sm">Tambah</button></form></div></section>
        <section class="panel"><div class="panel-h"><div><h2>Data demo</h2><small>Hanya untuk mode tanpa backend</small></div></div><div class="panel-b"><button class="btn danger" id="rst">Reset ke data contoh</button></div></section></div>`;
      $("#sv").onclick = async () => { const n = +$("#days").value; if (!(n >= 1 && n <= 365)) return toast("Masa aktif harus 1 sampai 365 hari.", "bad"); await act(() => A.saveSettings({ moderation: $("#mod").checked, archiveDays: n, archiveBasis: $("#basis").value }), "Aturan disimpan"); refreshCounts(); };
      $("#fc").onsubmit = async (e) => { e.preventDefault(); if (await act(() => A.addCategory(e.target.n.value), "Kategori ditambahkan")) V.pengaturan(); };
      $("#fl").onsubmit = async (e) => { e.preventDefault(); if (await act(() => A.addLocation(e.target.c.value, e.target.b.value), "Lokasi ditambahkan")) V.pengaturan(); };
      view().onclick = async (e) => {
        const dc = e.target.closest("[data-dc]"), dl = e.target.closest("[data-dl]");
        if (dc && await act(() => A.removeCategory(+dc.dataset.dc), "Kategori dihapus")) V.pengaturan();
        if (dl && await act(() => A.removeLocation(+dl.dataset.dl), "Lokasi dihapus")) V.pengaturan();
        if (e.target.closest("#rst")) { const v = await ask({ title: "Reset data demo?", text: "Semua laporan, klaim, dan riwayat di browser ini dikembalikan ke data contoh.", ok: "Reset", danger: true, run: () => A.resetDemo(), msg: "Data contoh dikembalikan." }); if (v) route(); }
      };
    },
  };

  function trend(tr) {
    const W = 560, H = 160, pad = 22, base = H - 22, max = Math.max(2, ...tr.map((t) => Math.max(t.hilang, t.temu)));
    const bw = (W - pad * 2) / tr.length, hh = (v) => (v / max) * (base - 14);
    return `<svg class="trend" viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik laporan masuk per hari" width="100%"><line x1="${pad}" x2="${W - pad}" y1="${base}" y2="${base}" stroke="#e5dfe8"/>
      ${tr.map((t, i) => { const x = pad + i * bw; return `<rect x="${x + bw * 0.1}" y="${base - hh(t.hilang)}" width="${bw * 0.36}" height="${hh(t.hilang)}" rx="2" fill="#3e3447"><title>${t.day}: ${t.hilang} hilang</title></rect><rect x="${x + bw * 0.52}" y="${base - hh(t.temu)}" width="${bw * 0.36}" height="${hh(t.temu)}" rx="2" fill="#ff943c"><title>${t.day}: ${t.temu} ditemukan</title></rect>${i % 2 === 0 ? `<text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle">${+t.day.slice(8)}</text>` : ""}`; }).join("")}</svg>
      <div class="key"><span style="--k:#3e3447">Hilang</span><span style="--k:#ff943c">Ditemukan</span></div>`;
  }

  /* ---------- router ---------- */
  async function route() {
    const [path, q] = location.hash.slice(1).split("?");
    const key = V[path] ? path : "dashboard";
    closeSlide();
    $("#side").classList.remove("open");
    $$(".a-nav a").forEach((a) => { a.classList.toggle("on", a.dataset.k === key); if (a.dataset.k === key) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    $("#title").textContent = TITLE[key];
    document.title = TITLE[key] + " | Admin FindIt";
    view().onclick = null;
    loading();
    try { await V[key](new URLSearchParams(q || "")); }
    catch (e) {
      if (/Sesi/.test(e.message)) return location.replace("login.html");
      view().innerHTML = `<div class="notice bad"><i class="fa-solid fa-circle-exclamation"></i><span>${esc(e.message)}</span></div>`;
    }
    scrollTo(0, 0);
  }
  let pendingSync = false;
  addEventListener("hashchange", route);
  const syncLive = () => {
    refreshCounts();
    if (!$("#slide").classList.contains("open") && !$("#dlg")?.open) { pendingSync = false; route(); }
    else pendingSync = true;
  };
  addEventListener("storage", (e) => { if (e.key === "findit.db.v1") syncLive(); });
  addEventListener("pageshow", (e) => { if (e.persisted) syncLive(); });
  route();
  refreshCounts();
})();
