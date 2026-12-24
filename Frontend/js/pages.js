/* FindIt Gunadarma - logika halaman publik. Dipilih lewat <body data-page="..."> */
(() => {
  const { $, $$, esc, fmtDate, fmtShort, fmtDateTime, rel, today, debounce, badge, typePill, catIcon, place, toast, copy, fillSelect, bindLocation, checkForm, liveClear, counter, validContact, sensitive, watchSensitive, bindPhoto, safePhoto, spamGuard, markSent, busy } = FI;
  const qs = new URLSearchParams(location.search);
  const WA = "https://wa.me/62859106743454";
  const flash = (k, v) => sessionStorage.setItem("findit." + k, JSON.stringify(v));
  const takeFlash = (k) => { try { return JSON.parse(sessionStorage.getItem("findit." + k)); } catch { return null; } };
  const capFirst = (s) => {
    const t = String(s || "").trim();
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : "";
  };
  const prefersReduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const setMetaTag = (selector, value) => {
    const el = document.querySelector(selector);
    if (el && value) el.setAttribute("content", value);
  };

  const applyFewGrid = (el, count) => {
    if (!el) return;
    el.classList.toggle("few-1", count === 1);
    el.classList.toggle("few-2", count === 2);
  };

  const thumb = (r, lazy = true) => {
    const src = safePhoto(r.photo);
    if (src) return `<img src="${src}" alt="Foto ${esc(r.item_name)}"${lazy ? ' loading="lazy"' : ""}>`;
    return `<div class="no-photo">${catIcon(r.category)}<span>Tidak ada foto</span></div>`;
  };

  const card = (r) => `<a class="item" href="/barang?id=${esc(r.id)}">
    <div class="ic">${thumb(r, true)}${badge(r.status)}</div>
    <div class="tx"><b>${esc(capFirst(r.item_name))}</b><span>${esc(place(r))}</span><span>${fmtDate(r.event_date)}</span>
    <div class="meta-line"><span class="tag-id">${esc(r.id)}</span><span>${esc(r.category)}</span></div></div></a>`;

  const skeleton = (n = 6) => Array(n).fill('<div class="skel" aria-hidden="true"></div>').join("");
  const empty = (t, s = "") => `<div class="empty"><i class="fa-regular fa-folder-open" aria-hidden="true"></i><b>${t}</b><p>${s}</p></div>`;
  const errorBox = (msg, retryId = "retryBtn") => `<div class="notice bad" role="alert" style="align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
    <div style="display:flex;gap:10px;align-items:center"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i><span>${esc(msg || "Gagal memuat data dari server. Coba beberapa saat lagi.")}</span></div>
    <button class="btn sm p" type="button" id="${esc(retryId)}"><i class="fa-solid fa-rotate-right" aria-hidden="true"></i> Coba lagi</button>
  </div>`;
  const timeline = (items) => `<ul class="timeline">${items.map((h) => `<li><b>${esc(h.title)}</b>${h.note ? `<br>${esc(h.note)}` : ""}<small>${fmtDateTime(h.at)}</small></li>`).join("")}</ul>`;

  const bindContactField = (f) => {
    if (!f || !f.method || !f.value) return;
    const lbl = $("[data-contact-label]", f);
    const update = () => {
      const m = f.method.value;
      if (m === "Email") {
        if (lbl) lbl.textContent = "Alamat Email";
        f.value.placeholder = "nama@email.com";
        f.value.type = "email";
        f.value.inputMode = "email";
        f.value.autocomplete = "email";
      } else if (m === "Telepon") {
        if (lbl) lbl.textContent = "Nomor Telepon";
        f.value.placeholder = "0812xxxxxxxx";
        f.value.type = "tel";
        f.value.inputMode = "tel";
        f.value.autocomplete = "tel";
      } else {
        if (lbl) lbl.textContent = "Nomor WhatsApp";
        f.value.placeholder = "0812xxxxxxxx";
        f.value.type = "tel";
        f.value.inputMode = "tel";
        f.value.autocomplete = "tel";
      }
    };
    if (!f.method._fiContactBound) {
      f.method._fiContactBound = true;
      f.method.addEventListener("change", update);
    }
    update();
  };

  const PAGES = {
    /* ================= BERANDA ================= */
    async home() {
      const latestEl = $("#latest");
      const statsWrap = $(".stats");
      const statusEl = $("#homeStatus");
      if (latestEl) {
        latestEl.setAttribute("aria-busy", "true");
        latestEl.classList.remove("few-1", "few-2");
        latestEl.innerHTML = skeleton(4);
      }
      if (statsWrap) statsWrap.setAttribute("aria-busy", "true");
      if (statusEl) statusEl.textContent = "Memuat laporan terbaru dan statistik...";

      const setStat = (el, target) => {
        if (el) el.textContent = String(target);
      };

      try {
        const [st, list, meta] = await Promise.all([API.stats(), API.publicReports({ type: "temu" }), API.meta()]);
        if (statsWrap) statsWrap.setAttribute("aria-busy", "false");
        setStat($("#s-hilang"), st.hilang);
        setStat($("#s-temu"), st.temu);
        setStat($("#s-selesai"), st.selesai);

        $("#chips").innerHTML = meta.categories.slice(0, 6).map((c) => `<a class="chip" href="/cari?kategori=${encodeURIComponent(c)}">${esc(c)}</a>`).join("");

        const top = list[0];
        if (top) {
          $("#tag").classList.remove("hide");
          $("#tag").innerHTML = `<span>Baru ditemukan</span><b>${esc(capFirst(top.item_name))}</b><span>${esc(place(top))}</span><span class="tag-id">${esc(top.id)}</span>`;
        } else {
          $("#tag").classList.add("hide");
        }

        const shown = list.slice(0, 8);
        if (latestEl) {
          latestEl.setAttribute("aria-busy", "false");
          applyFewGrid(latestEl, shown.length);
          latestEl.innerHTML = shown.length ? shown.map(card).join("") : empty("Belum ada barang yang ditemukan", "Laporan baru akan muncul di sini setelah disetujui admin.");
        }
        if (statusEl) statusEl.textContent = shown.length ? `Menampilkan ${shown.length} laporan terbaru.` : "Belum ada barang yang ditemukan.";
      } catch (err) {
        if (statsWrap) statsWrap.setAttribute("aria-busy", "false");
        ["#s-hilang", "#s-temu", "#s-selesai"].forEach((id) => { const el = $(id); if (el) el.textContent = "—"; });
        if (latestEl) {
          latestEl.setAttribute("aria-busy", "false");
          latestEl.classList.remove("few-1", "few-2");
          latestEl.innerHTML = errorBox(err.message || "Gagal memuat data beranda.", "retryHome");
          const btn = $("#retryHome");
          if (btn) btn.onclick = () => PAGES.home();
        }
        if (statusEl) statusEl.textContent = "Gagal memuat laporan dari server.";
      }
    },

    /* ================= CARI ================= */
    async cari() {
      const PAGE = 12;
      const s = { type: qs.get("jenis") === "hilang" ? "hilang" : "temu", q: qs.get("q") || "", category: qs.get("kategori") || "", campus: qs.get("kampus") || "", building: qs.get("gedung") || "", from: qs.get("dari") || "", to: qs.get("sampai") || "", sort: qs.get("urut") || "new", n: PAGE };
      const listEl = $("#list");
      const jmlEl = $("#jml");
      listEl.setAttribute("aria-busy", "true");
      listEl.innerHTML = skeleton();
      jmlEl.textContent = "Memuat laporan...";

      let meta;
      const initMeta = async () => {
        meta = await API.meta();
        fillSelect($("#fk"), meta.categories, "Semua kategori");
        bindLocation($("#fc"), $("#fb"), meta.locations, { allLabel: true, hintEl: $("#fbHint") });
        $("#fk").value = s.category;
        $("#fc").value = s.campus;
        $("#fc").dispatchEvent(new Event("change"));
        $("#fb").value = s.building;
        $("#q").value = s.q;
        $("#fd").value = s.from;
        $("#ft").value = s.to;
        $("#srt").value = s.sort;
        if (s.category || s.campus || s.from || s.to) {
          $("#panel").classList.add("open");
          $("#tf").setAttribute("aria-expanded", "true");
        }
      };

      let all = [];
      const sync = () => {
        const p = new URLSearchParams();
        if (s.type === "hilang") p.set("jenis", "hilang");
        [["q", s.q], ["kategori", s.category], ["kampus", s.campus], ["gedung", s.building], ["dari", s.from], ["sampai", s.to], ["urut", s.sort !== "new" ? s.sort : ""]].forEach(([k, v]) => v && p.set(k, v));
        history.replaceState(null, "", p.toString() ? "?" + p : location.pathname);
      };
      const chips = () => {
        const c = [["category", s.category], ["campus", s.campus], ["building", s.building], ["from", s.from && "Mulai " + fmtShort(s.from)], ["to", s.to && "Sampai " + fmtShort(s.to)]].filter((x) => x[1]);
        $("#af").innerHTML = c.map(([k, v]) => `<button type="button" data-k="${k}">${esc(v)} <i class="fa-solid fa-xmark" aria-hidden="true"></i></button>`).join("") + (c.length ? '<button type="button" data-k="all">Reset semua</button>' : "");
      };
      const draw = () => {
        const shown = all.slice(0, s.n);
        jmlEl.textContent = `${all.length} laporan ${s.type === "temu" ? "barang ditemukan" : "barang hilang"}`;
        applyFewGrid(listEl, shown.length);
        listEl.innerHTML = shown.length ? shown.map(card).join("") : empty("Belum ada laporan yang cocok", s.type === "temu" ? 'Coba kata kunci yang lebih umum, atau <a class="link" href="/lapor-hilang">laporkan kehilangan</a> agar penemu bisa menghubungi.' : "Coba ubah filter yang dipakai.");
        $("#more").classList.toggle("hide", all.length <= s.n);
        chips();
      };
      const load = async () => {
        sync();
        listEl.setAttribute("aria-busy", "true");
        listEl.classList.remove("few-1", "few-2");
        listEl.innerHTML = skeleton();
        jmlEl.textContent = "Memuat laporan...";
        $("#more").classList.add("hide");
        try {
          if (!meta) await initMeta();
          all = await API.publicReports({ type: s.type, q: s.q, category: s.category, campus: s.campus, building: s.building, from: s.from, to: s.to, sort: s.sort });
          listEl.setAttribute("aria-busy", "false");
          draw();
        } catch (err) {
          listEl.setAttribute("aria-busy", "false");
          jmlEl.textContent = "Gagal memuat laporan";
          listEl.innerHTML = errorBox(err.message || "Gagal memuat daftar barang.", "retryCari");
          const btn = $("#retryCari");
          if (btn) btn.onclick = () => load();
        }
      };

      $$("#tabs button").forEach((b) => {
        b.setAttribute("aria-selected", b.dataset.type === s.type);
        b.onclick = () => { s.type = b.dataset.type; s.n = PAGE; $$("#tabs button").forEach((x) => x.setAttribute("aria-selected", x === b)); load(); };
      });
      $("#sf").onsubmit = (e) => { e.preventDefault(); s.q = $("#q").value.trim(); s.n = PAGE; load(); };
      $("#tf").onclick = () => { const o = $("#panel").classList.toggle("open"); $("#tf").setAttribute("aria-expanded", o); };
      const pick = () => { s.category = $("#fk").value; s.campus = $("#fc").value; s.building = $("#fb").value; s.from = $("#fd").value; s.to = $("#ft").value; s.sort = $("#srt").value; s.n = PAGE; load(); };
      ["#fk", "#fc", "#fb", "#fd", "#ft", "#srt"].forEach((id) => $(id).addEventListener("change", pick));
      $("#q").addEventListener("input", debounce(() => { s.q = $("#q").value.trim(); s.n = PAGE; load(); }, 350));
      $("#af").onclick = (e) => {
        const k = e.target.closest("button")?.dataset.k;
        if (!k) return;
        const clear = { category: "#fk", campus: "#fc", building: "#fb", from: "#fd", to: "#ft" };
        (k === "all" ? Object.values(clear) : [clear[k]]).forEach((id) => { $(id).value = ""; if (id === "#fc") $(id).dispatchEvent(new Event("change")); });
        pick();
      };
      $("#more").onclick = () => { s.n += PAGE; draw(); };
      refreshView = load;
      load();
    },

    /* ================= DETAIL BARANG ================= */
    async barang() {
      const id = (qs.get("id") || "").trim();
      const loadingEl = $("#loading");
      const adaEl = $("#ada");
      const tidakEl = $("#tidak");
      const errEl = $("#errBox");

      const showOnly = (target) => {
        [loadingEl, adaEl, tidakEl, errEl].forEach((el) => el && el.classList.toggle("hide", el !== target));
      };

      if (!id) { showOnly(tidakEl); return; }

      showOnly(loadingEl);
      let r;
      try {
        r = await API.publicReport(id);
      } catch (err) {
        showOnly(errEl);
        if (errEl) {
          errEl.innerHTML = errorBox(err.message || "Gagal memuat detail barang.", "retryBarang");
          const btn = $("#retryBarang");
          if (btn) btn.onclick = () => PAGES.barang();
        }
        return;
      }

      if (!r) { showOnly(tidakEl); return; }
      showOnly(adaEl);

      const cleanName = capFirst(r.item_name);
      const locText = place(r);
      const kindLabel = r.type === "temu" ? "Barang ditemukan" : "Barang hilang";
      const pageTitle = `${cleanName} (${r.type === "temu" ? "Ditemukan" : "Hilang"}) | FindIt Gunadarma`;
      const pageDesc = `${kindLabel}: ${cleanName} di ${locText} (${fmtDate(r.event_date)}). ID laporan ${r.id}.`;
      document.title = pageTitle;
      setMetaTag('meta[name="description"]', pageDesc);
      setMetaTag('meta[property="og:title"]', pageTitle);
      setMetaTag('meta[property="og:description"]', pageDesc);
      setMetaTag('meta[name="twitter:title"]', pageTitle);
      setMetaTag('meta[name="twitter:description"]', pageDesc);

      $("#dIc").innerHTML = safePhoto(r.photo)
        ? `<img src="${safePhoto(r.photo)}" alt="Foto ${esc(cleanName)}">`
        : `<div class="no-photo">${catIcon(r.category)}<span>Tidak ada foto</span></div>`;
      $("#dTop").innerHTML = typePill(r.type) + " " + badge(r.status);
      $("#dNama").textContent = cleanName;
      const finderContact = r.finder_contact?.value
        ? `${r.finder_contact.method ? esc(r.finder_contact.method) + ": " : ""}${esc(r.finder_contact.value)}${r.finder_contact.name ? " (" + esc(r.finder_contact.name) + ")" : ""}`
        : "Tidak dicantumkan";
      $("#dMeta").innerHTML = [
        ["ID laporan", `<span class="tag-id">${esc(r.id)}</span>`],
        ["Kategori", esc(r.category)],
        ["Lokasi", esc(locText)],
        [r.type === "temu" ? "Tanggal ditemukan" : "Tanggal hilang", fmtDate(r.event_date) + (r.event_time ? ", " + esc(r.event_time) : "")],
        ...(r.type === "temu" ? [["Penanganan", r.handling === "titip" ? esc(r.custody_place || "Dititipkan ke pihak kampus") : "Masih disimpan penemu"], ["Kontak penemu", finderContact]] : [])
      ].map(([a, b]) => `<li><span>${a}</span><b>${b}</b></li>`).join("");
      $("#dDesk").textContent = r.description_public ? capFirst(r.description_public) : "Tidak ada deskripsi tambahan.";

      const box = $("#dAct");
      if (r.type === "temu") {
        $("#sug").classList.add("hide");
        $("#dNote").innerHTML = '<i class="fa-solid fa-shield-halved" aria-hidden="true"></i><span>Ciri khusus barang sengaja tidak ditampilkan. Pemilik diminta menyebutkannya saat klaim. ID laporan bukan bukti kepemilikan.</span>';
        if ([API.S.ACTIVE, API.S.CLAIM].includes(r.status)) {
          box.innerHTML = `<a class="btn p block" href="/klaim?id=${esc(r.id)}"><i class="fa-solid fa-hand" aria-hidden="true"></i> Ajukan klaim</a>` + (r.status === API.S.CLAIM ? '<p class="note">Sudah ada klaim yang sedang diperiksa. Kamu tetap bisa mengajukan klaim.</p>' : "");
        } else {
          const msg = { [API.S.HAND]: "Klaim sudah disetujui dan serah terima sedang diatur.", [API.S.DONE]: "Barang ini sudah diserahkan kepada pemiliknya.", [API.S.ARCH]: "Laporan ini sudah diarsipkan. Jika ini barangmu, hubungi admin." }[r.status];
          box.innerHTML = `<div class="notice warn"><i class="fa-solid fa-circle-info" aria-hidden="true"></i><span>${msg}</span></div>` + (r.status === API.S.ARCH ? `<a class="btn block" href="${WA}?text=${encodeURIComponent("Halo admin FindIt, saya ingin menanyakan laporan " + r.id)}">Hubungi admin</a>` : "");
        }
      } else {
        $("#dNote").innerHTML = '<i class="fa-solid fa-lock" aria-hidden="true"></i><span>Kontak pelapor bersifat privat dan tidak ditampilkan di sini.</span>';
        box.innerHTML = '<a class="btn p block" href="/lapor-temu"><i class="fa-solid fa-box-open" aria-hidden="true"></i> Laporkan temuan</a><p class="note">Setelah laporan temuan disetujui admin, pemilik akan bisa mengajukan klaim.</p>';
        try {
          const sug = await API.suggestions(r);
          if (sug.length) {
            $("#sug").classList.remove("hide");
            $("#sugList").innerHTML = sug.map(sugCard).join("");
          } else {
            $("#sug").classList.add("hide");
          }
        } catch {
          $("#sug").classList.add("hide");
        }
      }
    },

    /* ================= KLAIM ================= */
    async klaim() {
      const id = (qs.get("id") || "").trim();
      const adaEl = $("#ada");
      const tidakEl = $("#tidak");
      const errEl = $("#errBox");
      const infoEl = $("#info");
      const f = $("#f");

      if (!id) {
        adaEl.classList.add("hide");
        tidakEl.classList.remove("hide");
        return;
      }

      adaEl.classList.remove("hide");
      tidakEl.classList.add("hide");
      if (errEl) errEl.classList.add("hide");
      adaEl.setAttribute("aria-busy", "true");
      infoEl.innerHTML = `<span class="tag-id">${esc(id)}</span> <span class="stat-skel" style="width:160px;height:14px;display:inline-block;vertical-align:middle" aria-hidden="true"></span> <small class="muted">Memuat detail barang…</small>`;
      $$("[data-back]").forEach((a) => (a.href = "/barang?id=" + encodeURIComponent(id)));

      let proof;
      if (f) {
        liveClear(f);
        counter(f.claim_details, 1000);
        bindContactField(f);
        proof = bindPhoto(f.proof);
        $$("input, select, textarea, button", f).forEach((el) => { el.disabled = true; });
      }

      let r;
      try {
        r = await API.publicReport(id);
      } catch (err) {
        adaEl.setAttribute("aria-busy", "false");
        adaEl.classList.add("hide");
        if (errEl) {
          errEl.classList.remove("hide");
          errEl.innerHTML = errorBox(err.message || "Gagal memuat detail barang untuk klaim.", "retryKlaim");
          const btn = $("#retryKlaim");
          if (btn) btn.onclick = () => PAGES.klaim();
        }
        return;
      }

      adaEl.setAttribute("aria-busy", "false");
      const ok = r && r.type === "temu" && [API.S.ACTIVE, API.S.CLAIM].includes(r.status);
      if (!ok) {
        adaEl.classList.add("hide");
        tidakEl.classList.remove("hide");
        return;
      }

      infoEl.innerHTML = `<b>${esc(capFirst(r.item_name))}</b> · ${esc(place(r))} · <span class="tag-id">${esc(r.id)}</span>`;
      $$("[data-back]").forEach((a) => (a.href = "/barang?id=" + encodeURIComponent(r.id)));
      $$("input, select, textarea, button", f).forEach((el) => { el.disabled = false; });
      // Ganti node <select> agar AXTree Chromium membangun ulang AXMenuList tanpa status disabled lama pada <option>
      $$("select", f).forEach((sel) => {
        const val = sel.value;
        const fresh = sel.cloneNode(true);
        fresh.disabled = false;
        fresh.removeAttribute("disabled");
        [...fresh.options].forEach((o) => {
          o.disabled = false;
          o.removeAttribute("disabled");
        });
        fresh.value = val;
        sel.replaceWith(fresh);
      });
      bindContactField(f);
      const guard = spamGuard(f, "klaim");
      const btnClaim = $("button[type=submit]", f);
      if (f.consent && btnClaim) {
        const syncClaim = () => { btnClaim.disabled = !f.consent.checked; };
        f.consent.addEventListener("change", syncClaim);
        syncClaim();
      }
      f.onsubmit = async (e) => {
        e.preventDefault();
        if (f.consent && !f.consent.checked) {
          checkForm(f);
          return toast("Centang kotak persetujuan terlebih dahulu.", "bad");
        }
        if (!checkForm(f, {
          value: (v) => validContact(f.method.value, v),
          student_number: (v) => (v && !/^\d{6,10}$/.test(v) ? "NPM berisi 6–10 angka." : ""),
          claim_details: (v) => {
            const len = v.trim().length;
            if (len < 20) return "Ciri khusus barang minimal 20 karakter.";
            if (len > 1000) return "Ciri khusus barang maksimal 1000 karakter.";
            return "";
          },
        })) return;
        const sp = guard(); if (sp) return toast(sp, "bad");
        const btn = $("button.p", f); busy(btn, true, "Mengirim");
        try {
          const res = await API.createClaim(r.id, { claimant_name: f.claimant_name.value.trim(), student_number: f.student_number.value.trim(), contact_private: f.method.value + ": " + f.value.value.trim(), claim_details: f.claim_details.value.trim(), proof_photo: proof.data });
          markSent("klaim");
          flash("last", { kind: "klaim", ...res, item: r.item_name });
          location.href = "/klaim-sukses";
        } catch (err) { toast(err.message, "bad"); busy(btn, false); }
      };
    },

    klaimSukses() {
      const l = takeFlash("last");
      if (!l || l.kind !== "klaim") { $("#hasil").classList.add("hide"); $("#kosong").classList.remove("hide"); return; }
      $("#kid").textContent = l.id;
      $("#kitem").textContent = l.item;
      $("#cp1").onclick = (e) => copy(l.id, "ID klaim tersalin", e.currentTarget);
    },

    /* ================= STATUS KLAIM ================= */
    statusKlaim() {
      const f = $("#f"); liveClear(f);
      if (qs.get("id")) f.id.value = qs.get("id");
      let lastQuery = null;
      const renderStatus = async (id, code) => {
        const out = $("#out");
        out.setAttribute("aria-busy", "true");
        out.innerHTML = '<div class="skel" style="margin-top:20px" aria-hidden="true"></div>';
        try {
          const r = await API.claimStatus(id, code);
          out.setAttribute("aria-busy", "false");
          if (!r) { out.innerHTML = '<div class="notice bad" role="alert"><i class="fa-solid fa-circle-exclamation"></i><span>ID klaim atau kode cek tidak cocok. Periksa lagi tanpa spasi tambahan.</span></div>'; return; }
          lastQuery = { id, code };
          const steps = [{ title: "Klaim dikirim", at: r.created_at, note: "Menunggu diperiksa penemu atau admin." }];
          if (r.reviewed_at) steps.unshift({ title: r.status === "Ditolak" ? "Klaim ditolak" : "Klaim diterima", at: r.reviewed_at });
          out.innerHTML = `<div class="card" style="margin-top:20px"><div class="top" style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><div><b>${esc(r.report.item_name)}</b><br><small class="muted">${esc(place(r.report))} · ${esc(r.report.id)}</small></div>${badge(r.status)}</div>
            ${r.status === "Menunggu Pemeriksaan" ? '<div class="notice" style="margin-top:14px"><i class="fa-solid fa-hourglass-half"></i><span>Klaimmu sedang diperiksa. Siapkan ciri khusus barang jika diminta bukti tambahan.</span></div>' : ""}
            ${r.status === "Diterima" ? `<div class="notice ok" style="margin-top:14px"><i class="fa-solid fa-circle-check"></i><span>Klaimmu diterima. Atur waktu dan tempat serah terima dengan pihak yang memegang barang${r.report.handling === "titip" ? ` (${esc(r.report.custody_place)})` : ""}.</span></div>` : ""}
            ${r.status === "Ditolak" ? `<div class="notice bad" style="margin-top:14px"><i class="fa-solid fa-circle-xmark"></i><span>${esc(r.reason || "Bukti kepemilikan belum cukup.")}</span></div><p class="note">Kamu bisa mengajukan klaim baru dengan bukti tambahan jika yakin ini barangmu.</p>` : ""}
            ${r.status === "Selesai" ? '<div class="notice ok" style="margin-top:14px"><i class="fa-solid fa-circle-check"></i><span>Barang sudah diserahkan. Terima kasih sudah memakai FindIt.</span></div>' : ""}
            <h3 style="margin-top:18px;font-size:1rem">Riwayat</h3>${timeline(steps)}</div>`;
        } catch (err) {
          out.setAttribute("aria-busy", "false");
          out.innerHTML = errorBox(err.message || "Gagal memeriksa status klaim.", "retryStatusKlaim");
          const btn = $("#retryStatusKlaim");
          if (btn) btn.onclick = () => renderStatus(id, code);
        }
      };
      f.onsubmit = async (e) => {
        e.preventDefault();
        if (!checkForm(f)) return;
        const btn = $("button.p", f); busy(btn, true, "Mencari");
        lastQuery = null;
        await renderStatus(f.id.value, f.code.value);
        busy(btn, false);
      };
      refreshView = () => { if (lastQuery) renderStatus(lastQuery.id, lastQuery.code); };
      if (qs.get("id")) f.code.focus();
    },

    /* ================= LAPOR ================= */
    async lapor() {
      const type = document.body.dataset.type;
      const f = $("#f");
      const metaErr = $("#metaErr");
      liveClear(f);
      f.event_date.max = today();
      f.event_date.value = today();
      counter(f.item_name, 80);
      counter(f.description_public, 400);
      counter(f.area_name, 60);
      watchSensitive(f.description_public);
      bindContactField(f);
      const photo = bindPhoto(f.photo);
      const guard = spamGuard(f, "lapor");

      const loadMeta = async () => {
        if (metaErr) metaErr.classList.add("hide");
        const meta = await API.meta();
        fillSelect(f.category, meta.categories, "Pilih kategori");
        bindLocation(f.campus, f.building, meta.locations, { hintEl: $("#fbHint") });
        if (type === "temu") {
          fillSelect(f.custody_place, meta.custody, "Pilih tempat penitipan");
          $$("input[name=st]", f).forEach((r) => (r.onchange = () => { const t = f.st.value === "titip"; $("#titip").classList.toggle("hide", !t); f.custody_place.required = t; }));
        }
        return meta;
      };

      let meta;
      try {
        meta = await loadMeta();
      } catch (err) {
        if (metaErr) {
          metaErr.classList.remove("hide");
          metaErr.innerHTML = errorBox(err.message || "Gagal memuat pilihan kategori dan lokasi.", "retryMeta");
          const btn = $("#retryMeta");
          if (btn) btn.onclick = () => PAGES.lapor();
        }
      }

      const btnLapor = $("button[type=submit]", f);
      if (f.consent && btnLapor) {
        const syncLapor = () => { btnLapor.disabled = !f.consent.checked; };
        f.consent.addEventListener("change", syncLapor);
        syncLapor();
      }

      refreshView = async () => {
        try {
          const fresh = await API.meta();
          const prevCat = f.category.value, prevCam = f.campus.value, prevBld = f.building.value;
          fillSelect(f.category, fresh.categories, "Pilih kategori");
          if ([...f.category.options].some((o) => o.value === prevCat)) f.category.value = prevCat;
          if (!meta) meta = fresh;
          meta.locations.length = 0; meta.locations.push(...fresh.locations);
          fillSelect(f.campus, [...new Set(meta.locations.map((l) => l.campus))], "Pilih kampus");
          if ([...f.campus.options].some((o) => o.value === prevCam)) f.campus.value = prevCam;
          f.campus.dispatchEvent(new Event("change"));
          if ([...f.building.options].some((o) => o.value === prevBld)) f.building.value = prevBld;
          if (type === "temu") {
            const prevCus = f.custody_place.value;
            fillSelect(f.custody_place, fresh.custody, "Pilih tempat penitipan");
            if ([...f.custody_place.options].some((o) => o.value === prevCus)) f.custody_place.value = prevCus;
          }
        } catch {}
      };

      f.onsubmit = async (e) => {
        e.preventDefault();
        if (f.consent && !f.consent.checked) {
          checkForm(f);
          return toast("Centang kotak persetujuan terlebih dahulu.", "bad");
        }
        const ok = checkForm(f, {
          value: (v) => validContact(f.method.value, v),
          item_name: (v) => {
            if (v.trim().length < 3) return "Tulis nama barang minimal 3 huruf.";
            if (sensitive(v).length) return "Nama barang tidak boleh memuat nomor telepon, email, atau NPM.";
            return "";
          },
          area_name: (v) => (sensitive(v).length ? "Detail lokasi tidak boleh memuat nomor telepon, email, atau NPM." : ""),
          description_public: (v) => (sensitive(v).length ? "Hapus nomor telepon, email, atau NPM dari deskripsi publik." : ""),
        });
        if (!ok) return;
        const sp = guard(); if (sp) return toast(sp, "bad");
        const btn = $("button.p", f); busy(btn, true, "Mengirim");
        try {
          const res = await API.createReport({
            type, item_name: f.item_name.value.trim(), category: f.category.value, description_public: f.description_public.value.trim(),
            campus: f.campus.value, building: f.building.value, area_name: f.area_name.value.trim(), event_date: f.event_date.value, event_time: f.event_time.value,
            photo: photo.data, handling: type === "temu" ? f.st.value : "simpan", custody_place: type === "temu" && f.st.value === "titip" ? f.custody_place.value : "",
            contact: { name: f.cname.value.trim(), method: f.method.value, value: f.value.value.trim() },
          });
          markSent("lapor");
          res.report.photo = "";
          flash("last", { kind: "laporan", type, ...res });
          location.href = "/lapor-sukses";
        } catch (err) { toast(err.message, "bad"); busy(btn, false); }
      };
    },

    async laporSukses() {
      const l = takeFlash("last");
      if (!l || l.kind !== "laporan") { $("#hasil").classList.add("hide"); $("#kosong").classList.remove("hide"); return; }
      $("#idLap").textContent = l.id; $("#mcode").textContent = l.manage_code;
      $("#stat").innerHTML = badge(l.status);
      $("#note").textContent = l.status === API.S.MOD ? "Laporanmu tampil di publik setelah disetujui admin." : "Laporanmu sudah tampil di publik.";
      $("#cp1").onclick = (e) => copy(l.id, "ID laporan tersalin", e.currentTarget); $("#cp2").onclick = (e) => copy(l.manage_code, "Kode pengelolaan tersalin", e.currentTarget);
      $("#dl").onclick = () => {
        const blob = new Blob([`FindIt Gunadarma\nID laporan: ${l.id}\nKode pengelolaan (rahasia): ${l.manage_code}\nKelola di: ${location.origin}/kelola\n`], { type: "text/plain" });
        const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `findit-${l.id}.txt` }); a.click(); URL.revokeObjectURL(a.href);
      };
      $(l.type === "hilang" ? "#next-hilang" : "#next-temu").classList.remove("hide");
      if (l.type === "hilang") {
        try {
          const sug = await API.suggestions(l.report);
          $("#sugList").innerHTML = sug.length ? sug.map(sugCard).join("") : '<p class="note">Belum ada laporan temuan yang mirip. Kami menyarankan cek lagi di <a class="link" href="/cari">Cari Barang</a> dalam beberapa hari.</p>';
        } catch {
          $("#sugList").innerHTML = '<p class="note">Cek laporan temuan di <a class="link" href="/cari">Cari Barang</a>.</p>';
        }
      }
    },

    /* ================= KELOLA LAPORAN ================= */
    kelola() {
      const f = $("#f"); liveClear(f);
      if (qs.get("id")) f.id.value = qs.get("id");
      let cur = null;
      const errEl = $("#err");
      const showError = (msg) => {
        if (!errEl) return;
        errEl.innerHTML = `<i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i><span>${esc(msg)}</span>`;
        errEl.classList.remove("hide");
      };

      const show = async () => {
        const panelEl = $("#panel");
        if (panelEl) panelEl.setAttribute("aria-busy", "true");
        let r;
        try {
          r = await API.manageLookup(cur.id, cur.code);
        } catch (err) {
          if (panelEl) panelEl.setAttribute("aria-busy", "false");
          toast(err.message || "Gagal memuat detail laporan.", "bad");
          return;
        }
        if (panelEl) panelEl.setAttribute("aria-busy", "false");
        if (!r) return;
        const rep = r.report;
        const own = rep.type === "temu";
        $("#lookup").classList.add("hide"); panelEl.classList.remove("hide");
        $("#rHead").innerHTML = `<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:start"><div>${typePill(rep.type)} <span class="tag-id">${esc(rep.id)}</span><h1 style="font-size:1.4rem;margin-top:6px">${esc(capFirst(rep.item_name))}</h1><p class="muted">${esc(place(rep))} · ${fmtDate(rep.event_date)}</p></div>${badge(rep.status)}</div>`;
        $("#rFix").innerHTML = rep.needs_fix ? `<div class="notice warn"><i class="fa-solid fa-pen-to-square"></i><span><b>Admin meminta perbaikan:</b> ${esc(rep.mod_note)}</span></div>` : rep.status === API.S.HIDDEN ? `<div class="notice bad"><i class="fa-solid fa-eye-slash"></i><span>Laporan tidak ditampilkan. Alasan: ${esc(rep.mod_note || "-")}</span></div>` : "";
        $("#editBox").classList.toggle("hide", !rep.needs_fix);
        if (rep.needs_fix) { const e = $("#ef"); e.item_name.value = rep.item_name; e.description_public.value = rep.description_public; e.area_name.value = rep.area_name; }
        $("#rHist").innerHTML = timeline(r.history.slice().reverse().map((h) => ({ title: h.new_status, note: h.note, at: h.changed_at })));
        const cl = $("#rClaims");
        if (!own) cl.innerHTML = '<p class="note">Ini laporan kehilangan. Jika ada penemu yang menghubungi, pastikan barangnya cocok sebelum bertemu di tempat ramai di kampus.</p>';
        else cl.innerHTML = r.claims.length ? r.claims.map((c) => `<div class="claim-box" data-c="${esc(c.id)}"><div class="top"><b>${esc(c.id)}</b>${badge(c.status)}</div><small class="muted">Masuk ${rel(c.created_at)}</small>
          <div class="quote">${esc(c.claim_details)}</div>
          ${c.status === "Menunggu Pemeriksaan" ? `<p class="note" style="margin:0">Cocokkan dengan ciri yang hanya kamu ketahui. Jangan membocorkan ciri itu kepada pengklaim.</p><div class="acts"><button class="btn p sm" data-act="ok">Terima klaim</button><button class="btn danger sm" data-act="no">Tolak klaim</button></div><div class="hide" data-rej><label class="field"><span>Alasan penolakan (tanpa membuka ciri barang)</span><textarea rows="2" maxlength="200"></textarea></label><button class="btn danger sm" data-act="no2" style="margin-top:8px">Kirim penolakan</button></div>` : ""}
          ${c.status === "Diterima" ? `<div class="notice ok"><i class="fa-solid fa-handshake"></i><span>Hubungi ${esc(c.claimant_name)} (${esc(c.contact_private)}) untuk atur serah terima. Minta pemilik menunjukkan bukti atau konfirmasi di bawah.</span></div>
            <form class="acts" data-hand><input name="hc" placeholder="Kode serah terima" aria-label="Kode serah terima" style="flex:1;min-width:160px" autocomplete="off"><button class="btn dark sm">Konfirmasi serah terima</button></form>` : ""}
          ${c.status === "Ditolak" ? `<small class="muted">Alasan: ${esc(c.reason)}</small>` : ""}</div>`).join("") : '<p class="note">Belum ada klaim masuk. Barang tetap disimpan dengan aman sampai ada arahan admin.</p>';
        $("#wd").classList.toggle("hide", [API.S.DONE, API.S.ARCH].includes(rep.status));
      };

      f.onsubmit = async (e) => {
        e.preventDefault();
        if (!checkForm(f)) return;
        const btn = $("button.p", f); busy(btn, true, "Mencari");
        if (errEl) errEl.classList.add("hide");
        try {
          const r = await API.manageLookup(f.id.value, f.code.value);
          busy(btn, false);
          if (!r) return showError("ID laporan atau kode pengelolaan tidak cocok. Periksa kembali tanpa spasi tambahan.");
          cur = { id: r.report.id, code: f.code.value };
          show();
        } catch (err) {
          busy(btn, false);
          showError(err.message || "Gagal menghubungi server. Coba beberapa saat lagi.");
        }
      };

      $("#rClaims").addEventListener("click", async (e) => {
        const b = e.target.closest("button[data-act]");
        if (!b) return;
        const box = b.closest(".claim-box"), id = box.dataset.c;
        try {
          if (b.dataset.act === "ok") {
            if (!confirm("Terima klaim ini? Status laporan menjadi Menunggu Serah Terima.")) return;
            busy(b, true, "Memproses");
            try { await API.finderDecision(cur.id, cur.code, id, "setuju"); toast("Klaim diterima."); show(); }
            catch (err) { toast(err.message, "bad"); }
            finally { busy(b, false); }
            return;
          }
          if (b.dataset.act === "no") { $("[data-rej]", box).classList.remove("hide"); b.classList.add("hide"); return; }
          if (b.dataset.act === "no2") {
            busy(b, true, "Memproses");
            try { await API.finderDecision(cur.id, cur.code, id, "tolak", $("textarea", box).value); toast("Klaim ditolak."); show(); }
            catch (err) { toast(err.message, "bad"); }
            finally { busy(b, false); }
          }
        } catch (err) { toast(err.message, "bad"); }
      });
      $("#rClaims").addEventListener("submit", async (e) => {
        e.preventDefault();
        try { await API.finderConfirmHandover(cur.id, cur.code, e.target.hc.value); toast("Serah terima dikonfirmasi. Laporan selesai."); show(); } catch (err) { toast(err.message, "bad"); }
      });
      $("#ef").onsubmit = async (e) => {
        e.preventDefault();
        const ef = e.target;
        if (sensitive(ef.description_public.value).length) return toast("Hapus nomor telepon, email, atau NPM dari deskripsi.", "bad");
        try { await API.updateReport(cur.id, cur.code, { item_name: ef.item_name.value.trim(), description_public: ef.description_public.value.trim(), area_name: ef.area_name.value.trim() }); toast("Perbaikan dikirim ke admin."); show(); } catch (err) { toast(err.message, "bad"); }
      };
      $("#wd").onclick = async () => {
        if (!confirm("Tarik laporan ini? Laporan dipindah ke arsip dan tidak tampil lagi.")) return;
        try { await API.withdrawReport(cur.id, cur.code); toast("Laporan ditarik."); show(); } catch (err) { toast(err.message, "bad"); }
      };
      $("#back").onclick = () => { $("#panel").classList.add("hide"); $("#lookup").classList.remove("hide"); };
      refreshView = () => {
        if (cur && !$("#panel").classList.contains("hide") && !$("#ef").contains(document.activeElement) && !$("[data-rej]:not(.hide)", $("#rClaims"))) show();
      };
    },

    /* ================= ARSIP ================= */
    async arsip() {
      const listEl = $("#list");
      const jmlEl = $("#jml");
      listEl.setAttribute("aria-busy", "true");
      listEl.innerHTML = skeleton();
      jmlEl.textContent = "Memuat arsip...";

      let all = [];
      const draw = () => {
        const q = $("#q").value.toLowerCase().trim();
        const l = all.filter((r) => !q || (r.item_name + r.category + r.building + r.campus).toLowerCase().includes(q));
        jmlEl.textContent = l.length + " laporan di arsip";
        applyFewGrid(listEl, l.length);
        listEl.innerHTML = l.length ? l.map(card).join("") : empty("Arsip masih kosong", "Laporan yang melewati masa aktif atau sudah selesai akan dipindahkan ke arsip oleh admin.");
      };
      const load = async () => {
        listEl.setAttribute("aria-busy", "true");
        listEl.classList.remove("few-1", "few-2");
        listEl.innerHTML = skeleton();
        jmlEl.textContent = "Memuat arsip...";
        try {
          all = await API.publicReports({ type: "temu", statuses: [API.S.ARCH] });
          listEl.setAttribute("aria-busy", "false");
          draw();
        } catch (err) {
          listEl.setAttribute("aria-busy", "false");
          jmlEl.textContent = "Gagal memuat arsip";
          listEl.innerHTML = errorBox(err.message || "Gagal memuat data arsip.", "retryArsip");
          const btn = $("#retryArsip");
          if (btn) btn.onclick = () => load();
        }
      };

      $("#q").addEventListener("input", debounce(draw, 200));
      refreshView = load;
      load();
    },
  };

  function sugCard(m) {
    return `<a class="match" href="/barang?id=${esc(m.id)}"><span class="mi">${catIcon(m.category)}</span><span><b>${esc(capFirst(m.item_name))}</b><small>${esc(place(m))} · ${fmtShort(m.event_date)}</small><br><small>Alasan: ${esc(m.why.join(", "))}</small></span><span class="badge plain" style="margin-left:auto">${m.score >= 70 ? "Mirip" : "Mungkin"}</span></a>`;
  }

  let refreshView = null;
  const pageName = document.body.dataset.page;
  const run = PAGES[pageName];
  if (run) {
    if (["home", "barang"].includes(pageName)) refreshView = run;
    run();
  }
  addEventListener("storage", (e) => { if (e.key === "findit.db.v1" && refreshView) refreshView(); });
  addEventListener("pageshow", (e) => { if (e.persisted && refreshView) refreshView(); });
})();
