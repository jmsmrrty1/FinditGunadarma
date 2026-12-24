/* Dashboard admin FindIt Gunadarma - terhubung ke Backend NestJS + Supabase */
(() => {
  const { $, $$, esc, fmtDate, fmtShort, fmtDateTime, rel, badge, typePill, catIcon, place, toast, debounce, fillSelect, sensitive, safePhoto, busy } = FI;
  const A = API.admin, S = API.S, CS = API.CS;
  const sess = A.session();
  if (!sess) { location.replace("/admin/login"); return; }

  const NAV = [
    ["Pantau", [["dashboard", "Ringkasan", "fa-gauge-high"], ["laporan", "Daftar laporan", "fa-list-ul"]]],
    ["Antrean kerja", [["moderasi", "Moderasi", "fa-clipboard-check", "mod"], ["klaim", "Klaim", "fa-hand", "klaim"]]],
    ["Sistem", [["pengaturan", "Pengaturan", "fa-sliders"]]],
  ];
  const adminHref = (k) => (k === "dashboard" ? "/admin" : "/admin/" + k);
  const TITLE = {
    dashboard: "Ringkasan",
    laporan: "Daftar laporan",
    moderasi: "Moderasi laporan",
    klaim: "Klaim kepemilikan",
    pengaturan: "Pengaturan",
  };
  const PER = 10;
  const ORDER = [S.MOD, S.ACTIVE, S.DONE, S.ARCH];
  let _proofBlobUrl = null;
  const HIGH = ["Kartu identitas", "Dompet", "Handphone", "Elektronik"];

  /* ---------- shell ---------- */
  $("#app").innerHTML = `
    <div class="a-shell">
      <aside class="a-side" id="side" aria-label="Menu admin">
        <div class="a-brand"><div class="logo-badge" style="box-shadow:none;padding:0;background:transparent"><img src="/asset/logo-icon.png" alt="" class="logo-icon" /><span class="logo-text"><span class="brand-find">Find</span><span class="brand-it">It</span></span></div><small>Panel admin</small></div>
        ${NAV.map(([g, items]) => `<div><p class="a-group">${g}</p><nav class="a-nav">${items.map(([k, t, ic, c]) => `<a href="${adminHref(k)}" data-k="${k}"><i class="fa-solid ${ic}"></i>${t}${c ? `<span class="cnt hide" data-cnt="${c}">0</span>` : ""}</a>`).join("")}</nav></div>`).join("")}
        <div class="a-side-foot"><a href="/" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-arrow-up-right-from-square"></i>Lihat website publik</a><a href="#" id="out"><i class="fa-solid fa-right-from-bracket"></i>Keluar</a></div>
      </aside>
      <div>
        <header class="a-top"><button class="a-burger" id="burger" aria-label="Buka menu" type="button"><i class="fa-solid fa-bars"></i></button><h1 id="title"></h1>
          <div class="a-user"><span class="av">${esc(sess.name.slice(0, 1))}</span><div><b>${esc(sess.name)}</b><small>${esc(sess.role)}</small></div></div></header>
        <main class="a-main" id="view"></main>
      </div>
    </div>
    <div class="scrim" id="scrim"></div>
    <aside class="slide" id="slide" role="dialog" aria-modal="true" aria-label="Detail" aria-hidden="true"></aside>
    <dialog id="dlg"></dialog>`;

  $("#burger").onclick = () => $("#side").classList.toggle("open");
  $("#out").onclick = (e) => { e.preventDefault(); A.logout(); location.href = "/admin/login"; };
  addEventListener("keydown", (e) => { if (e.key === "Escape") closeSlide(); });
  $("#scrim").onclick = () => { closeSlide(); $("#side").classList.remove("open"); };

  /* ---------- util ---------- */
  const view = () => $("#view");
  const loading = () => (view().innerHTML = '<div class="a-skel-grid"><div class="a-skel"></div><div class="a-skel" style="height:220px"></div></div>');
  const setCounts = (modCount, klaimCount) => {
    const map = { mod: modCount, klaim: klaimCount };
    $$("[data-cnt]").forEach((el) => {
      const v = map[el.dataset.cnt] || 0;
      el.textContent = v;
      el.classList.toggle("hide", !v);
    });
  };
  const pager = (total, page) => {
    const from = total ? (page - 1) * PER + 1 : 0, to = Math.min(total, page * PER);
    return `<div class="pager"><span>Menampilkan ${from}–${to} dari ${total}</span><div><button class="btn sm" data-p="-1" ${page <= 1 ? "disabled" : ""}>Sebelumnya</button><button class="btn sm" data-p="1" ${to >= total ? "disabled" : ""}>Berikutnya</button></div></div>`;
  };
  const slice = (arr, page) => arr.slice((page - 1) * PER, page * PER);
  async function act(fn, msg, btn = null) {
    if (btn) busy(btn, true, "Menyimpan");
    try { await fn(); toast(msg); return true; }
    catch (e) { toast(e.message, "bad"); return false; }
    finally { if (btn) busy(btn, false); }
  }

  function ask({ title, text = "", fields = "", ok = "Simpan", danger = false, run, msg }) {
    return new Promise((res) => {
      const d = $("#dlg");
      d.innerHTML = `<form method="dialog" novalidate><h2>${esc(title)}</h2>${text ? `<p>${text}</p>` : ""}${fields}<p class="notice bad hide" role="alert" data-err></p><div class="acts"><button type="button" class="btn" data-x>Batal</button><button class="btn ${danger ? "danger" : "p"}" type="submit">${ok}</button></div></form>`;
      const f = $("form", d);
      let done = false;
      const close = (v) => { if (done) return; done = true; if (d.open) d.close(); res(v); };
      $("[data-x]", d).onclick = () => close(null);
      d.oncancel = () => close(null);
      f.onsubmit = async (e) => {
        e.preventDefault();
        if (!f.checkValidity()) { f.reportValidity(); return; }
        const v = Object.fromEntries(new FormData(f));
        if (!run) return close(v);
        const btn = $("button[type=submit]", f);
        busy(btn, true, "Memproses");
        try { await run(v); if (msg) toast(msg); close(true); }
        catch (err) { const n = $("[data-err]", d); n.textContent = err.message; n.classList.remove("hide"); busy(btn, false); }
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
    if (_proofBlobUrl) { URL.revokeObjectURL(_proofBlobUrl); _proofBlobUrl = null; }
    if (_trapCleanup) { _trapCleanup(); _trapCleanup = null; }
    lastFocus?.focus?.();
  }
  const sHead = (r, extra = "") => `<div class="slide-h"><div>${typePill(r.type)} <span class="tag-id">${esc(r.id)}</span> ${extra}<h2>${esc(r.item_name)}</h2></div><button class="x" aria-label="Tutup" type="button"><i class="fa-solid fa-xmark"></i></button></div>`;

  /* ---------- drawer: laporan ---------- */
  async function showReport(id, after) {
    openSlide('<div class="slide-h"><div><h2>Memuat detail...</h2></div><button class="x" aria-label="Tutup" type="button"><i class="fa-solid fa-xmark"></i></button></div><div class="slide-b"><div class="a-skel" style="height:180px"></div></div>');
    const d = await A.report(id);
    if (!d) { closeSlide(); return toast("Laporan tidak ditemukan.", "bad"); }
    const r = d.report;
    const flags = sensitive(r.description_public);
    const photoUrl = safePhoto(r.photo);
    const foot = ([S.MOD, S.ARCH].includes(r.status) ? `<button class="btn p" data-to="${esc(S.ACTIVE)}">${r.status === S.ARCH ? "Aktifkan kembali" : "Setujui dan tampilkan"}</button>` : "")
      + (r.status === S.ACTIVE ? `<button class="btn" data-to="${esc(S.DONE)}">Tandai selesai</button><button class="btn" data-to="${esc(S.ARCH)}">Arsipkan</button>` : "")
      + `<button class="btn danger" data-to="${esc(S.HIDDEN)}">${r.status === S.MOD ? "Tolak & hapus" : "Hapus laporan"}</button>`;
    openSlide(`${sHead(r, badge(r.status))}<div class="slide-b">
      ${flags.length ? `<div class="notice bad"><i class="fa-solid fa-triangle-exclamation"></i><span>Deskripsi publik terdeteksi memuat ${flags.join(", ")}. Sebaiknya tolak/hapus laporan ini.</span></div>` : ""}
      ${photoUrl ? `<img class="photo-l" src="${photoUrl}" alt="Foto laporan">` : ""}
      <div><h3>Informasi publik</h3><dl class="kv"><dt>Kategori</dt><dd>${esc(r.category)}</dd><dt>Lokasi</dt><dd>${esc(place(r))}</dd><dt>Tanggal</dt><dd>${fmtDate(r.event_date)}${r.event_time ? ", " + esc(r.event_time) : ""}</dd>
        <dt>Dikirim</dt><dd>${fmtDateTime(r.created_at)}</dd>${r.handed_over_at ? `<dt>Diserahkan</dt><dd>${fmtDateTime(r.handed_over_at)}</dd>` : ""}${r.archived_at ? `<dt>Diarsipkan</dt><dd>${fmtDateTime(r.archived_at)}</dd>` : ""}<dt>Deskripsi</dt><dd>${esc(r.description_public) || "-"}</dd></dl></div>
      <div><h3>Kontak privat</h3><div class="maskrow"><span>${esc(d.contactMethod)}: <b id="cv">${esc(d.contactMasked)}</b></span>${d.hasContact ? '<button class="btn sm" id="rev" type="button">Tampilkan</button>' : ""}</div></div>
      ${d.claims.length ? `<div><h3>Klaim terkait</h3>${d.claims.map((c) => `<div class="maskrow" style="margin-bottom:6px"><span><b>#${esc(c.id)}</b> · ${esc(c.claimant_name)}</span><span>${badge(c.status)} <a class="link" href="/admin/klaim?open=${esc(c.id)}">Buka</a></span></div>`).join("")}</div>` : ""}
    </div>`, foot);
    const sl = $("#slide");
    if ($("#rev", sl)) {
      $("#rev", sl).onclick = async (e) => {
        const b = e.currentTarget;
        busy(b, true, "Memuat");
        try {
          const c = await A.revealContact(id);
          $("#cv", sl).textContent = `${c.name !== "-" ? c.name + " · " : ""}${c.value}`;
          b.remove();
        } catch (err) { toast(err.message, "bad"); busy(b, false); }
      };
    }
    $$("[data-to]", sl).forEach((b) => (b.onclick = async () => {
      const t = b.dataset.to;
      const isDel = t === S.HIDDEN;
      const msgMap = {
        [S.HIDDEN]: "Laporan dihapus",
        [S.ACTIVE]: "Laporan disetujui dan tampil di publik",
        [S.DONE]: "Laporan ditandai sudah diserahkan",
        [S.ARCH]: "Laporan dipindahkan ke arsip",
      };
      const v = await ask({
        title: b.textContent,
        text: isDel ? "Laporan dan foto terkait akan dihapus permanen dari database." : "Status laporan akan diperbarui di database.",
        ok: b.textContent,
        danger: isDel,
        run: () => A.changeStatus(id, t),
        msg: msgMap[t] || "Status laporan diperbarui",
      });
      if (v) { closeSlide(); await (after || route)(); }
    }));
  }

  /* ---------- drawer: klaim ---------- */
  async function showClaim(id, rowsCache, after) {
    const c = (rowsCache || await A.claims()).find((x) => String(x.id) === String(id));
    if (!c) return toast("Klaim tidak ditemukan.", "bad");
    const r = c.report || { id: c.report_id, item_name: "Laporan " + c.report_id, category: "Lainnya", campus: "-", building: "-" };
    let foot = "";
    if (c.status === CS.WAIT) {
      foot = '<button class="btn p" data-d="setuju">Setujui klaim</button><button class="btn danger" data-d="tolak">Tolak klaim</button>';
    } else if (c.status === CS.OK) {
      foot = '<button class="btn p" data-d="handover">Konfirmasi serah terima</button>';
    }
    openSlide(`<div class="slide-h"><div><span class="tag-id">#${esc(c.id)}</span> ${badge(c.status)}<h2>Klaim untuk ${esc(r.item_name)}</h2></div><button class="x" aria-label="Tutup" type="button"><i class="fa-solid fa-xmark"></i></button></div><div class="slide-b">
      ${HIGH.includes(r.category) ? '<div class="notice warn"><i class="fa-solid fa-triangle-exclamation"></i><span>Barang bernilai tinggi atau dokumen penting. Pastikan kecocokan bukti sebelum menyetujui.</span></div>' : ""}
      <div><h3>Barang yang diklaim</h3><dl class="kv"><dt>Laporan</dt><dd><a class="link" href="/admin/laporan?open=${esc(r.id)}">${esc(r.id)}</a></dd><dt>Kategori</dt><dd>${esc(r.category)}</dd><dt>Lokasi</dt><dd>${esc(place(r))}</dd></dl></div>
      <div><h3>Pengklaim</h3><dl class="kv"><dt>Nama</dt><dd>${esc(c.claimant_name)}</dd><dt>NPM</dt><dd>${esc(c.student_number) || "Tidak diisi"}</dd><dt>Kontak</dt><dd>${esc(c.contact_private) || "-"}</dd><dt>Dikirim</dt><dd>${fmtDateTime(c.created_at)}</dd></dl></div>
      <div><h3>Bukti dari pengklaim</h3><div class="quote">${esc(c.claim_details) || "-"}</div></div>
      ${c.has_proof && c.proof_url ? `<div><h3>Foto bukti privat</h3><div id="claimProofBox"><small class="muted">Memuat foto bukti privat...</small></div></div>` : ""}
      ${c.reviewed_at || c.handed_over_at ? `<div><h3>Hasil pemeriksaan</h3><dl class="kv">${c.reviewed_at ? `<dt>Diputuskan</dt><dd>${fmtDateTime(c.reviewed_at)}</dd>` : ""}${c.rejection_reason ? `<dt>Catatan</dt><dd>${esc(c.rejection_reason)}</dd>` : ""}${c.handed_over_at ? `<dt>Serah terima</dt><dd>${fmtDateTime(c.handed_over_at)}</dd>` : ""}</dl></div>` : ""}
    </div>`, foot);
    const sl = $("#slide");
    if (c.has_proof && c.proof_url && $("#claimProofBox", sl)) {
      A.fetchProtectedPhoto(c.proof_url)
        .then((blobUrl) => {
          _proofBlobUrl = blobUrl;
          const box = $("#claimProofBox", sl);
          if (box) box.innerHTML = `<img class="photo-l" src="${blobUrl}" alt="Foto bukti kepemilikan pengklaim">`;
        })
        .catch(() => {
          const box = $("#claimProofBox", sl);
          if (box) box.innerHTML = '<small class="muted">Foto bukti gagal dimuat.</small>';
        });
    }
    $$("[data-d]", sl).forEach((b) => (b.onclick = async () => {
      const actType = b.dataset.d;
      if (actType === "handover") {
        const v = await ask({
          title: "Konfirmasi serah terima barang?",
          text: "Status klaim dan laporan akan diubah menjadi Selesai (Sudah diserahkan ke pemilik).",
          fields: '<label class="field">Kode serah terima (opsional bagi admin)<input name="code" placeholder="HO-XXXXXX" autocomplete="off" maxlength="32"></label>',
          ok: "Konfirmasi serah terima",
          run: (vals) => A.confirmHandover(id, vals.code || ""),
          msg: "Serah terima dikonfirmasi",
        });
        if (v) { closeSlide(); await (after || route)(); }
        return;
      }
      const ok = actType === "setuju";
      let handoverCode = "";
      const v = await ask({
        title: ok ? "Setujui klaim?" : "Tolak klaim?",
        text: ok ? "Setelah disetujui, kode serah terima sekali tampil akan dibuat untuk memverifikasi penyerahan barang." : "Status klaim akan diubah menjadi Ditolak.",
        fields: ok ? "" : reasonField("Alasan penolakan (opsional)", false, "Mis. ciri belum cukup spesifik"),
        ok: ok ? "Ya, setujui" : "Tolak klaim",
        danger: !ok,
        run: async (vals) => {
          handoverCode = await A.decideClaim(id, actType, vals.note || "");
        },
        msg: ok ? "Klaim disetujui" : "Klaim ditolak",
      });
      if (v) {
        closeSlide();
        if (ok && handoverCode) {
          await ask({
            title: "Kode Serah Terima Dibuat",
            text: "Simpan dan sampaikan kode ini hanya kepada pemilik & penemu saat serah terima berlangsung.",
            fields: `<div class="maskrow" style="margin:6px 0"><code style="font-size:1.15rem;font-weight:700">${esc(handoverCode)}</code></div>`,
            ok: "Selesai",
          });
        }
        await (after || route)();
      }
    }));
  }

  /* ---------- hitungan di sidebar (ringan) ---------- */
  async function refreshCounts() {
    try {
      const [reports, claims] = await Promise.all([A.reports(), A.claims().catch(() => [])]);
      setCounts(
        reports.filter((r) => r.status === S.MOD).length,
        claims.filter((c) => c.status === CS.WAIT).length
      );
    } catch { /* abaikan */ }
  }

  /* ================= VIEWS ================= */
  const state = { laporan: { page: 1, f: {} }, klaim: { page: 1, status: "", q: "" } };

  const V = {
    /* ---------- ringkasan (1x fetch) ---------- */
    async dashboard() {
      const [reports, claims] = await Promise.all([A.reports(), A.claims().catch(() => [])]);
      const mods = reports.filter((r) => r.status === S.MOD);
      const aktif = reports.filter((r) => r.status === S.ACTIVE);
      const done = reports.filter((r) => r.status === S.DONE);
      const arch = reports.filter((r) => r.status === S.ARCH);
      const waitClaims = claims.filter((c) => c.status === CS.WAIT);
      setCounts(mods.length, waitClaims.length);

      const by = (key) => {
        const m = {};
        reports.forEach((r) => { const k = typeof key === "function" ? key(r) : r[key]; m[k] = (m[k] || 0) + 1; });
        return Object.entries(m).sort((a, b) => b[1] - a[1]);
      };
      const categories = by("category").slice(0, 5);
      const places = by((r) => `${r.campus} · ${r.building}`).slice(0, 5);
      const max = Math.max(1, ...categories.map((x) => x[1]), ...places.map((x) => x[1]));

      const work = [
        ...mods.map((r) => ({ t: r.created_at, ic: "fa-clipboard-check", c: "m", h: `Moderasi · ${r.item_name}`, s: `${r.type === "temu" ? "Penemuan" : "Kehilangan"} · ${place(r)} · ${rel(r.created_at)}`, to: "/admin/moderasi", b: "Tinjau" })),
        ...waitClaims.map((c) => ({ t: c.created_at, ic: "fa-hand", c: "k", h: `Klaim #${c.id} · ${c.report?.item_name || c.report_id}`, s: `Oleh ${c.claimant_name} · ${rel(c.created_at)}`, to: "/admin/klaim?open=" + c.id, b: "Periksa" })),
      ].sort((a, b) => a.t.localeCompare(b.t)).slice(0, 8);

      const statusCounts = {
        [S.MOD]: mods.length,
        [S.ACTIVE]: aktif.length,
        [S.DONE]: done.length,
        [S.ARCH]: arch.length,
      };
      view().innerHTML = `
        <p class="lede">Ringkasan laporan dan klaim langsung dari database Supabase.</p>
        <div class="panel" style="margin-bottom:20px"><div class="panel-b"><div class="pipe" role="img" aria-label="Distribusi status laporan">${ORDER.map((s, i) => statusCounts[s] ? `<i class="c${i}" style="flex:${statusCounts[s]}" title="${esc(s)}: ${statusCounts[s]}"></i>` : "").join("")}</div>
          <div class="legend">${ORDER.map((s, i) => `<a href="/admin/laporan?status=${encodeURIComponent(s)}"><span class="dot c${i}"></span>${esc(s)} <b>${statusCounts[s]}</b></a>`).join("")}</div></div></div>
        <div class="kpis" style="grid-template-columns:repeat(3,minmax(0,1fr))">
          <a class="kpi ${mods.length ? "hot" : ""}" href="/admin/moderasi"><b>${mods.length}</b><span>Menunggu moderasi</span></a>
          <a class="kpi ${waitClaims.length ? "hot" : ""}" href="/admin/klaim"><b>${waitClaims.length}</b><span>Klaim menunggu pemeriksaan</span></a>
          <a class="kpi" href="/admin/laporan"><b>${aktif.length}</b><span>Laporan aktif di publik</span></a>
        </div>
        <div class="cols">
          <section class="panel"><div class="panel-h"><div><h2>Perlu tindakan</h2><small>Diurutkan dari yang paling lama menunggu</small></div></div>
            ${work.length ? `<ul class="work">${work.map((w) => `<li><span class="wi ${w.c}"><i class="fa-solid ${w.ic}"></i></span><div class="wt"><b>${esc(w.h)}</b><small>${esc(w.s)}</small></div><a class="btn sm" href="${w.to}">${w.b}</a></li>`).join("")}</ul>` : '<div class="tbl-empty"><i class="fa-regular fa-circle-check"></i> Tidak ada antrean. Semua sudah ditangani.</div>'}</section>
          <div class="stack">
            <section class="panel"><div class="panel-h"><h2>Kategori terbanyak</h2></div><div class="panel-b">${categories.map(([k, v]) => `<div class="hbar"><span>${esc(k)}</span><i style="--w:${(v / max) * 100}%"></i><b>${v}</b></div>`).join("") || '<span class="muted">Belum ada data</span>'}</div></section>
            <section class="panel"><div class="panel-h"><h2>Lokasi terbanyak</h2></div><div class="panel-b">${places.map(([k, v]) => `<div class="hbar"><span>${esc(k)}</span><i style="--w:${(v / max) * 100}%"></i><b>${v}</b></div>`).join("") || '<span class="muted">Belum ada data</span>'}</div></section>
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
          <button class="btn sm" id="arch" type="button"><i class="fa-solid fa-box-archive"></i> Arsipkan &gt; 30 hari</button>
          <button class="btn sm" id="csv" type="button"><i class="fa-solid fa-file-csv"></i> Ekspor CSV</button>
        </div><div id="tb"></div></section>`;
      fillSelect($("#fk"), meta.categories, "Semua");
      $("#ft").value = f.type || ""; $("#fs").value = f.status || ""; $("#fk").value = f.category || "";
      const paint = () => {
        const list = slice(rows, s.page);
        $("#tb").innerHTML = `<div class="tbl-wrap"><table><thead><tr><th>ID</th><th>Barang</th><th>Jenis</th><th>Tanggal</th><th>Status</th><th>Diperbarui</th></tr></thead><tbody>${list.map((r) => `<tr data-id="${esc(r.id)}"><td><span class="tag-id">${esc(r.id)}</span></td><td><div class="nm">${catIcon(r.category)}<div>${esc(r.item_name)}<span class="sm">${esc(r.category)} · ${esc(r.campus)}, ${esc(r.building)}</span></div></div></td><td>${typePill(r.type)}</td><td>${fmtShort(r.event_date)}</td><td>${badge(r.status)}</td><td>${rel(r.updated_at)}</td></tr>`).join("")}</tbody></table>${list.length ? "" : '<div class="tbl-empty">Tidak ada laporan yang cocok dengan filter.</div>'}</div>${pager(rows.length, s.page)}`;
      };
      const load = async () => {
        $("#tb").innerHTML = '<div style="padding:20px"><div class="a-skel" style="height:180px"></div></div>';
        rows = await A.reports(f);
        if ((s.page - 1) * PER >= rows.length) s.page = 1;
        paint();
      };
      const set = () => { Object.assign(f, { q: $("#fq").value, type: $("#ft").value, status: $("#fs").value, category: $("#fk").value, from: $("#fd").value, to: $("#fe").value }); s.page = 1; load(); };
      $("#fq").oninput = debounce(set, 250);
      ["#ft", "#fs", "#fk", "#fd", "#fe"].forEach((i) => ($(i).onchange = set));
      $("#rs").onclick = () => { s.f = {}; V.laporan(new URLSearchParams()); };
      $("#arch").onclick = async () => {
        const cands = await A.archiveCandidates().catch(() => []);
        if (!cands.length) return toast("Tidak ada laporan aktif yang melewati 30 hari.");
        const v = await ask({
          title: `Arsipkan ${cands.length} laporan?`,
          text: `Laporan aktif yang sudah berumur lebih dari 30 hari akan dipindahkan ke arsip.`,
          ok: "Arsipkan sekarang",
          run: () => A.bulkArchive(cands.map((c) => c.id)),
          msg: `${cands.length} laporan diarsipkan`,
        });
        if (v) { await load(); refreshCounts(); }
      };
      $("#csv").onclick = () => {
        const head = ["ID", "Jenis", "Barang", "Kategori", "Kampus", "Gedung", "Tanggal", "Status"];
        const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
        const csv = [head, ...rows.map((r) => [r.id, r.type, r.item_name, r.category, r.campus, r.building, r.event_date, r.status])].map((l) => l.map(q).join(",")).join("\r\n");
        const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv" })), download: "laporan-findit.csv" });
        a.click(); URL.revokeObjectURL(a.href);
      };
      view().onclick = (e) => {
        const pg = e.target.closest("[data-p]"); if (pg) { s.page += +pg.dataset.p; paint(); return; }
        const tr = e.target.closest("tr[data-id]"); if (tr) showReport(tr.dataset.id, () => { load(); refreshCounts(); });
      };
      await load();
      if (p.get("open")) showReport(p.get("open"), () => { load(); refreshCounts(); });
    },

    /* ---------- moderasi (1x fetch, smooth update) ---------- */
    async moderasi() {
      const all = await A.reports();
      let q = all.filter((r) => r.status === S.MOD).sort((a, b) => a.created_at.localeCompare(b.created_at));
      setCounts(q.length, Number($('[data-cnt="klaim"]')?.textContent || 0));
      const dup = (r) => all.filter((x) => x.id !== r.id && x.type === r.type && x.category === r.category && x.campus === r.campus && x.event_date === r.event_date).length;
      const renderEmpty = () => {
        $("#q").innerHTML = '<div class="panel"><div class="tbl-empty"><i class="fa-regular fa-circle-check"></i><br>Antrean moderasi kosong.</div></div>';
      };
      view().innerHTML = `<p class="lede">Laporan baru tidak tampil di publik sebelum disetujui. Periksa deskripsi, foto, dan kategori sebelum menyetujui.</p>
        <div class="queue" id="q">${q.length ? q.map((r) => {
          const fl = sensitive(r.description_public), d = dup(r), photoUrl = safePhoto(r.photo);
          return `<article class="panel qcard" data-id="${esc(r.id)}"><div class="qimg">${photoUrl ? `<img src="${photoUrl}" alt="Foto ${esc(r.item_name)}">` : catIcon(r.category)}</div>
            <div>${typePill(r.type)} <span class="tag-id">${esc(r.id)}</span> <small class="muted">${rel(r.created_at)}</small>
              <h3>${esc(r.item_name)}</h3><small class="muted">${esc(r.category)} · ${esc(place(r))} · ${fmtDate(r.event_date)}</small>
              <div class="pub">${esc(r.description_public) || "<i>Tanpa deskripsi</i>"}</div>
              ${d ? `<p class="note"><i class="fa-solid fa-clone"></i> Ada ${d} laporan lain dengan jenis, kategori, kampus, dan tanggal yang sama. Cek kemungkinan duplikat.</p>` : ""}</div>
            <div><div class="checks"><span class="ck-auto ${fl.length ? "bad" : "ok"}"><i class="fa-solid ${fl.length ? "fa-circle-xmark" : "fa-circle-check"}"></i>${fl.length ? "Deskripsi memuat " + fl.join(", ") : "Deskripsi bebas data pribadi"}</span>
              ${photoUrl ? '<label class="choice"><input type="checkbox" class="mk"> Foto tidak memperlihatkan nama atau nomor</label>' : ""}
              ${r.type === "temu" ? '<label class="choice"><input type="checkbox" class="mk"> Tidak membuka seluruh ciri khusus barang</label>' : ""}
              <label class="choice"><input type="checkbox" class="mk"> Kategori dan lokasi sudah sesuai</label></div>
              <div class="q-acts"><button class="btn p" data-a="ok" ${fl.length ? "disabled" : ""}>Setujui dan tampilkan</button><button class="btn danger" data-a="no">Tolak &amp; hapus</button></div></div></article>`;
        }).join("") : '<div class="panel"><div class="tbl-empty"><i class="fa-regular fa-circle-check"></i><br>Antrean moderasi kosong.</div></div>'}</div>`;

      const gate = (card) => {
        const b = $('[data-a="ok"]', card);
        const boxes = $$(".mk", card);
        b.disabled = boxes.some((x) => !x.checked) || b.dataset.locked === "1";
      };
      $$(".qcard").forEach((c) => {
        const b = $('[data-a="ok"]', c);
        if (b.disabled) b.dataset.locked = "1";
        gate(c);
        $$(".mk", c).forEach((x) => (x.onchange = () => gate(c)));
      });
      $("#q").onclick = async (e) => {
        const b = e.target.closest("[data-a]");
        if (!b || b.disabled) return;
        const card = b.closest(".qcard");
        const id = card.dataset.id;
        const removeCard = () => {
          card.classList.add("removing");
          q = q.filter((x) => x.id !== id);
          setCounts(q.length, Number($('[data-cnt="klaim"]')?.textContent || 0));
          setTimeout(() => { card.remove(); if (!q.length) renderEmpty(); }, 200);
        };
        if (b.dataset.a === "ok") {
          if (await act(() => A.changeStatus(id, S.ACTIVE), "Laporan disetujui dan tampil di publik", b)) removeCard();
        }
        if (b.dataset.a === "no") {
          const ok = await ask({
            title: "Tolak dan hapus laporan?",
            text: "Laporan dan foto terkait akan dihapus permanen dari database.",
            ok: "Tolak & hapus",
            danger: true,
            run: () => A.changeStatus(id, S.HIDDEN),
            msg: "Laporan ditolak dan dihapus",
          });
          if (ok) removeCard();
        }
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
        $("#tb").innerHTML = `<div class="tbl-wrap"><table><thead><tr><th>ID klaim</th><th>Barang</th><th>Pengklaim</th><th>Dikirim</th><th>Status</th></tr></thead><tbody>${list.map((c) => {
          const rep = c.report || { id: c.report_id, item_name: "Laporan " + c.report_id, category: "Lainnya" };
          return `<tr data-id="${esc(c.id)}"><td><span class="tag-id">#${esc(c.id)}</span></td><td><div class="nm">${catIcon(rep.category)}<div>${esc(rep.item_name)}<span class="sm">${esc(rep.id)}</span></div></div></td><td>${esc(c.claimant_name)}</td><td>${rel(c.created_at)}</td><td>${badge(c.status)}</td></tr>`;
        }).join("")}</tbody></table>${list.length ? "" : '<div class="tbl-empty">Belum ada klaim di kategori ini.</div>'}</div>${pager(rows.length, s.page)}`;
      };
      const load = async () => {
        $("#tb").innerHTML = '<div style="padding:20px"><div class="a-skel" style="height:180px"></div></div>';
        rows = await A.claims({ status: s.status, q: s.q });
        if ((s.page - 1) * PER >= rows.length) s.page = 1;
        paint();
      };
      $("#tabs").onclick = (e) => { const b = e.target.closest("[data-t]"); if (!b) return; s.status = b.dataset.t; s.page = 1; $$("#tabs button").forEach((x) => x.setAttribute("aria-pressed", x === b)); load(); };
      $("#kq").oninput = debounce(() => { s.q = $("#kq").value; s.page = 1; load(); }, 250);
      view().onclick = (e) => {
        const pg = e.target.closest("[data-p]"); if (pg) { s.page += +pg.dataset.p; paint(); return; }
        const tr = e.target.closest("tr[data-id]"); if (tr) showClaim(tr.dataset.id, rows, () => { load(); refreshCounts(); });
      };
      await load();
      if (p.get("open")) showClaim(p.get("open"), rows, () => { load(); refreshCounts(); });
    },

    /* ---------- pengaturan ---------- */
    async pengaturan() {
      const d = await A.settings();
      const campuses = [...new Set(d.locations.map((l) => l.campus))];
      view().innerHTML = `<div class="stack" style="max-width:860px">
        <section class="panel"><div class="panel-h"><div><h2>Kategori barang</h2><small>Tersimpan di Supabase. Kategori yang masih dipakai laporan tidak bisa dihapus.</small></div></div><div class="panel-b"><div class="tags">${d.categories.map((c) => `<span class="tag">${esc(c.name)}<button data-dc="${c.id}" aria-label="Hapus ${esc(c.name)}"><i class="fa-solid fa-xmark"></i></button></span>`).join("")}</div>
          <form class="inline-add" id="fc"><input name="n" placeholder="Kategori baru" maxlength="30" required aria-label="Kategori baru"><button class="btn sm" type="submit">Tambah</button></form></div></section>
        <section class="panel"><div class="panel-h"><div><h2>Kampus dan lokasi</h2><small>Tersimpan di Supabase dan tampil pada dropdown lokasi laporan &amp; pencarian.</small></div></div><div class="panel-b">
          ${campuses.map((c) => `<p style="font-weight:600;font-size:.85rem;margin-bottom:6px">${esc(c)}</p><div class="tags">${d.locations.filter((l) => l.campus === c).map((l) => `<span class="tag">${esc(l.building)}<button data-dl="${l.id}" aria-label="Hapus ${esc(l.building)}"><i class="fa-solid fa-xmark"></i></button></span>`).join("")}</div>`).join("")}
          <form class="inline-add" id="fl"><input name="c" list="cl" placeholder="Kampus" required aria-label="Kampus" maxlength="30"><datalist id="cl">${campuses.map((c) => `<option>${esc(c)}</option>`).join("")}</datalist><input name="b" placeholder="Gedung atau area" required aria-label="Gedung atau area" maxlength="40"><button class="btn sm" type="submit">Tambah</button></form></div></section></div>`;
      $("#fc").onsubmit = async (e) => { e.preventDefault(); const btn = $("button", e.target); if (await act(() => A.addCategory(e.target.n.value), "Kategori ditambahkan", btn)) V.pengaturan(); };
      $("#fl").onsubmit = async (e) => { e.preventDefault(); const btn = $("button", e.target); if (await act(() => A.addLocation(e.target.c.value, e.target.b.value), "Lokasi ditambahkan", btn)) V.pengaturan(); };
      view().onclick = async (e) => {
        const dc = e.target.closest("[data-dc]"), dl = e.target.closest("[data-dl]");
        if (dc && await act(() => A.removeCategory(+dc.dataset.dc), "Kategori dihapus")) V.pengaturan();
        if (dl && await act(() => A.removeLocation(+dl.dataset.dl), "Lokasi dihapus")) V.pengaturan();
      };
    },
  };

  /* ---------- router ---------- */
  function parseLocation() {
    if (location.hash && location.hash.length > 1) {
      const [hp, hq] = location.hash.slice(1).split("?");
      const cleanPath = adminHref(V[hp] ? hp : "dashboard") + (hq ? "?" + hq : "");
      history.replaceState(null, "", cleanPath);
    }
    const seg = location.pathname.replace(/^\/admin\/?/, "").replace(/\/+$/, "");
    const key = V[seg] ? seg : "dashboard";
    return { key, params: new URLSearchParams(location.search) };
  }

  async function route() {
    const { key, params } = parseLocation();
    closeSlide();
    $("#side").classList.remove("open");
    $$(".a-nav a").forEach((a) => { a.classList.toggle("on", a.dataset.k === key); if (a.dataset.k === key) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    $("#title").textContent = TITLE[key];
    document.title = TITLE[key] + " | Admin FindIt";
    view().onclick = null;
    loading();
    try { await V[key](params); }
    catch (e) {
      if (/Sesi|Token|Unauthorized/i.test(e.message)) return location.replace("/admin/login");
      view().innerHTML = `<div class="notice bad"><i class="fa-solid fa-circle-exclamation"></i><span>${esc(e.message)}</span></div>`;
    }
    scrollTo(0, 0);
  }

  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="/admin"]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === "_blank") return;
    const url = new URL(a.href, location.origin);
    if (url.pathname === "/admin/login") return;
    e.preventDefault();
    if (url.pathname + url.search !== location.pathname + location.search) {
      history.pushState(null, "", url.pathname + url.search);
    }
    route();
  });

  addEventListener("popstate", route);
  const { key: initKey } = parseLocation();
  route();
  if (initKey !== "dashboard") refreshCounts();
})();
