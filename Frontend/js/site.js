/* FindIt Gunadarma - util bersama untuk semua halaman */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const fmtDate = (d) => (d ? new Date(d.length === 10 ? d + "T00:00:00" : d).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }) : "-");
  const fmtShort = (d) => (d ? new Date(d.length === 10 ? d + "T00:00:00" : d).toLocaleDateString("id-ID", { day: "numeric", month: "short" }) : "-");
  const fmtDateTime = (d) => (d ? new Date(d).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "-");
  const rel = (d) => {
    const m = Math.round((Date.now() - new Date(d)) / 6e4);
    if (m < 1) return "baru saja";
    if (m < 60) return m + " menit lalu";
    if (m < 1440) return Math.round(m / 60) + " jam lalu";
    const dd = Math.round(m / 1440);
    return dd < 30 ? dd + " hari lalu" : fmtShort(d);
  };
  const today = () => { const z = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4); return z.toISOString().slice(0, 10); };
  const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  const STATUS_CLASS = {
    "Menunggu Moderasi": "warn", Aktif: "ok", "Dalam Proses Klaim": "info", "Menunggu Serah Terima": "info",
    Selesai: "plain", "Ditolak/Disembunyikan": "bad", Diarsipkan: "plain",
    "Menunggu Pemeriksaan": "warn", Diterima: "ok", Ditolak: "bad", Menunggu: "warn", Terkonfirmasi: "ok",
  };
  const badge = (s) => `<span class="badge ${STATUS_CLASS[s] || ""}">${esc(s === "Ditolak/Disembunyikan" ? "Ditolak / Disembunyikan" : s)}</span>`;
  const typePill = (t) => {
    const k = t === "hilang" ? "hilang" : "temu";
    return `<span class="type-pill ${k}">${k === "hilang" ? "Hilang" : "Ditemukan"}</span>`;
  };
  const API_ORIGIN = String(
    window.FINDIT_API_URL || "https://findit-gunadarma-2fwd.vercel.app"
  ).replace(/\/+$/, "");
  const safePhoto = (url) => {
    if (!url || typeof url !== "string") return "";
    const s = url.trim();
    if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s)) return s;
    if (/^\/uploads\/reports\/[0-9a-f-]{36}\.(jpe?g|png|webp)$/i.test(s)) {
      return esc(API_ORIGIN + s);
    }
    if (/^(asset\/|https:\/\/)[a-zA-Z0-9_\-./:]+\.(jpe?g|png|webp)$/i.test(s)) return esc(s);
    return "";
  };

  const ICONS = {
    "Kartu identitas": "fa-id-card", Dompet: "fa-wallet", Handphone: "fa-mobile-screen", Elektronik: "fa-plug",
    Aksesori: "fa-glasses", Tas: "fa-bag-shopping", "Alat tulis": "fa-pen", "Buku & dokumen": "fa-book",
    Kunci: "fa-key", "Botol minum": "fa-bottle-water", Lainnya: "fa-box-open",
  };
  const catIcon = (c) => `<i class="fa-solid ${ICONS[c] || "fa-box-open"}" aria-hidden="true"></i>`;
  const place = (r) => {
    const campus = String(r.campus || "").trim();
    const building = String(r.building || "").trim();
    const area = String(r.area_name || "").trim();
    const parts = [];
    if (campus) parts.push(campus);
    if (building && building.toLowerCase() !== campus.toLowerCase()) parts.push(building);
    const isGenericArea =
      !area ||
      area.toLowerCase() === "area umum" ||
      area.toLowerCase() === building.toLowerCase() ||
      area.toLowerCase() === ("area " + building).toLowerCase();
    if (!isGenericArea) parts.push(area);
    return parts.join(" · ") || "-";
  };

  /* ---------- toast ---------- */
  function toast(msg, kind = "ok") {
    let box = $(".toasts");
    if (!box) { box = document.createElement("div"); box.className = "toasts"; box.setAttribute("role", "status"); box.setAttribute("aria-live", "polite"); document.body.append(box); }
    const t = document.createElement("div");
    t.className = "toast " + kind;
    t.innerHTML = `<i class="fa-solid ${kind === "bad" ? "fa-circle-exclamation" : "fa-circle-check"}"></i><span>${esc(msg)}</span>`;
    box.append(t);
    setTimeout(() => {
      t.classList.add("toast-out");
      setTimeout(() => t.remove(), 260);
    }, 3500);
  }
  async function copy(text, label = "Tersalin", btn = null) {
    try {
      await navigator.clipboard.writeText(text);
      toast(label);
      if (btn) {
        const prev = btn.innerHTML;
        btn.classList.add("btn-copied");
        btn.innerHTML = '<i class="fa-solid fa-check"></i> Tersalin';
        setTimeout(() => {
          btn.innerHTML = prev;
          btn.classList.remove("btn-copied");
        }, 1800);
      }
    } catch (e) { toast("Salin manual: " + text, "bad"); }
  }

  /* ---------- select ---------- */
  function fillSelect(sel, items, placeholder) {
    sel.innerHTML = (placeholder ? `<option value="">${esc(placeholder)}</option>` : "") + items.map((i) => `<option>${esc(i)}</option>`).join("");
  }
  // kampus -> gedung/area bertingkat (dikelompokkan agar rapi)
  function fillLocationBuildings(sel, items, placeholder) {
    const buildings = items.filter((b) => /^Gedung\s+/i.test(b));
    const others = items.filter((b) => !/^Gedung\s+/i.test(b));
    let html = placeholder ? `<option value="">${esc(placeholder)}</option>` : "";
    if (buildings.length && others.length) {
      html += `<optgroup label="Gedung">${buildings.map((i) => `<option>${esc(i)}</option>`).join("")}</optgroup>`;
      html += `<optgroup label="Area &amp; Fasilitas">${others.map((i) => `<option>${esc(i)}</option>`).join("")}</optgroup>`;
    } else {
      html += items.map((i) => `<option>${esc(i)}</option>`).join("");
    }
    sel.innerHTML = html;
  }
  function bindLocation(campusSel, buildSel, locations, { allLabel, hintEl } = {}) {
    const campuses = [...new Set(locations.map((l) => l.campus))];
    fillSelect(campusSel, campuses, allLabel ? "Semua kampus" : "Pilih kampus");
    const upd = () => {
      const hasCampus = Boolean(campusSel.value);
      const b = locations.filter((l) => l.campus === campusSel.value).map((l) => l.building);
      fillLocationBuildings(
        buildSel,
        b,
        hasCampus
          ? (allLabel ? "Semua gedung" : "Pilih gedung atau area")
          : "Pilih gedung"
      );
      buildSel.disabled = !hasCampus;
      if (hintEl) {
        hintEl.classList.toggle("hide", hasCampus);
        if (!hasCampus && hintEl.id) buildSel.setAttribute("aria-describedby", hintEl.id);
        else buildSel.removeAttribute("aria-describedby");
      }
    };
    campusSel.addEventListener("change", upd);
    upd();
  }

  /* ---------- validasi form ---------- */
  const MSG = {
    valueMissing: "Wajib diisi.", typeMismatch: "Format tidak valid.", tooLong: "Terlalu panjang.",
    rangeOverflow: "Tanggal tidak boleh di masa depan.", tooShort: "Terlalu pendek.",
  };
  function setErr(el, msg) {
    const f = el.closest(".field");
    if (!f) return;
    f.classList.toggle("err", !!msg);
    let m = $(".errmsg", f);
    if (!m) { m = document.createElement("span"); m.className = "errmsg"; m.setAttribute("role", "alert"); f.append(m); }
    const errId = "err-" + (el.name || el.id || Math.random().toString(36).slice(2, 6));
    m.id = errId;
    m.textContent = msg || "";
    el.setAttribute("aria-invalid", msg ? "true" : "false");
    if (msg) el.setAttribute("aria-describedby", errId);
    else el.removeAttribute("aria-describedby");
  }
  function checkForm(form, extra = {}) {
    let first = null;
    $$("input, select, textarea", form).forEach((el) => {
      if (el.type === "hidden" || el.closest(".hp") || el.closest(".hide") || el.type === "radio" || el.type === "file") return;
      let msg = "";
      if (el.type === "checkbox") {
        if (el.required && !el.checked) msg = "Centang persetujuan terlebih dahulu.";
      } else if (!el.checkValidity()) {
        const v = el.validity;
        msg = v.valueMissing ? MSG.valueMissing : v.typeMismatch ? (el.type === "email" ? "Format email tidak valid." : MSG.typeMismatch) : v.rangeOverflow ? MSG.rangeOverflow : v.tooShort ? `Minimal ${el.minLength} karakter.` : el.validationMessage;
      }
      if (!msg && extra[el.name]) msg = extra[el.name](el.value, el) || "";
      setErr(el, msg);
      if (msg && !first) first = el;
    });
    if (first) { first.focus(); first.scrollIntoView({ block: "center", behavior: "smooth" }); toast("Periksa lagi isian yang ditandai merah.", "bad"); }
    return !first;
  }
  function liveClear(form) {
    form.noValidate = true;
    const clear = (e) => { if (e.target.closest(".field.err")) setErr(e.target, ""); };
    form.addEventListener("input", clear);
    form.addEventListener("change", clear);
  }
  function counter(el, max) {
    el.maxLength = max;
    const field = el.closest(".field");
    if ($(".counter", field)) return;
    const c = document.createElement("div");
    c.className = "counter";
    field.append(c);
    const u = () => (c.textContent = `${el.value.length}/${max}`);
    el.addEventListener("input", u); u();
  }

  const validContact = (method, v) => {
    const s = v.replace(/[\s-]/g, "");
    if (method === "Email") return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) ? "" : "Masukkan email yang valid.";
    return /^(\+62|62|0)8\d{7,12}$/.test(s) ? "" : "Masukkan nomor Indonesia yang valid, mis. 0812xxxxxxxx.";
  };
  // deteksi data pribadi pada teks yang akan tampil publik
  function sensitive(text) {
    const out = [], t = String(text || "");
    if (/(\+?62|0)8[\d\s-]{8,}/.test(t)) out.push("nomor telepon");
    if (/[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(t)) out.push("alamat email");
    if (/\bnpm\b/i.test(t) || /\b\d{7,}\b/.test(t)) out.push("NPM atau nomor panjang");
    return [...new Set(out)];
  }
  function watchSensitive(el, label = "Deskripsi") {
    const note = document.createElement("div");
    note.className = "notice warn hide";
    note.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i><span></span>';
    el.closest(".field").after(note);
    el.addEventListener("input", () => {
      const s = sensitive(el.value);
      note.classList.toggle("hide", !s.length);
      if (s.length) $("span", note).textContent = `${label} ini tampil ke publik dan terdeteksi memuat ${s.join(", ")}. Hapus bagian itu. Kontak diisi di kolom khusus yang privat.`;
    });
  }

  /* ---------- foto ---------- */
  const OKTYPE = ["image/jpeg", "image/png", "image/webp"];
  async function readPhoto(file, max = 900) {
    if (!file) return "";
    if (file.size === 0) throw new Error("File foto kosong atau rusak.");
    if (!OKTYPE.includes(file.type) || !/^[\w\-. ()]+\.(jpe?g|png|webp)$/i.test(file.name) || /\.(php|js|exe|html?|svg)\./i.test(file.name))
      throw new Error("Foto harus berformat JPG, PNG, atau WebP dengan nama file biasa.");
    if (file.size > 3 * 1024 * 1024) throw new Error("Ukuran foto maksimal 3 MB.");
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("File bukan gambar yang valid.")); i.src = url; });
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL("image/jpeg", 0.78); // metadata EXIF ikut terhapus
    } finally { URL.revokeObjectURL(url); }
  }
  function bindPhoto(input) {
    if (input._fiPhotoState) return input._fiPhotoState;
    const state = { data: "" };
    input._fiPhotoState = state;
    const field = input.closest(".field");
    input.hidden = true;
    input.classList.add("hide");
    input.setAttribute("aria-hidden", "true");
    input.tabIndex = -1;

    const baseId = (input.name || "photo").replace(/[^a-z0-9_-]/gi, "");
    const wrap = document.createElement("div");
    wrap.className = "file-ui";
    const pickBtn = document.createElement("button");
    pickBtn.type = "button";
    pickBtn.className = "btn sm";
    pickBtn.id = baseId + "PickBtn";
    pickBtn.innerHTML = '<i class="fa-solid fa-image" aria-hidden="true"></i> Pilih foto';

    const lbl = field ? $("label", field) : null;
    if (lbl && !lbl.contains(pickBtn)) lbl.setAttribute("for", pickBtn.id);

    const nameEl = document.createElement("span");
    nameEl.className = "file-name";
    nameEl.id = baseId + "FileName";
    nameEl.setAttribute("aria-live", "polite");
    nameEl.setAttribute("aria-atomic", "true");
    nameEl.textContent = "Belum ada foto dipilih";

    const helpEl = field ? $("small", field) : null;
    if (helpEl && !helpEl.id) helpEl.id = baseId + "Help";
    pickBtn.setAttribute("aria-describedby", [nameEl.id, helpEl?.id].filter(Boolean).join(" "));

    wrap.append(pickBtn, nameEl);
    input.after(wrap);

    pickBtn.onclick = () => input.click();

    const box = document.createElement("div");
    field.append(box);
    input.addEventListener("change", async () => {
      box.innerHTML = "";
      state.data = "";
      setErr(input, "");
      const file = input.files?.[0];
      if (!file) {
        nameEl.textContent = "Belum ada foto dipilih";
        return;
      }
      try {
        state.data = await readPhoto(file);
        if (state.data) {
          nameEl.textContent = `${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`;
          box.innerHTML = `<div class="photo-prev"><img src="${state.data}" alt="Pratinjau foto barang"><button type="button" aria-label="Hapus foto">&times;</button></div>`;
          $("button", box).onclick = () => {
            input.value = "";
            box.innerHTML = "";
            state.data = "";
            nameEl.textContent = "Belum ada foto dipilih";
          };
        }
      } catch (e) {
        input.value = "";
        nameEl.textContent = "Belum ada foto dipilih";
        setErr(input, e.message);
      }
    });
    return state;
  }

  // pencegahan spam sisi klien: honeypot, jeda minimal, dan cooldown. Server tetap wajib memvalidasi ulang.
  function spamGuard(form, key) {
    const born = Date.now();
    let hp = $(".hp", form);
    if (!hp) {
      hp = document.createElement("div");
      hp.className = "hp"; hp.setAttribute("aria-hidden", "true");
      hp.innerHTML = '<input name="_gotcha_hp" aria-hidden="true" aria-label="Kosongkan" tabindex="-1" autocomplete="new-password">';
      form.append(hp);
    }
    return () => {
      if ($("input", hp).value) return "Terdeteksi sebagai spam.";
      if (Date.now() - born < 2500) return "Terlalu cepat. Tunggu sebentar lalu kirim lagi.";
      const last = +localStorage.getItem("findit.cd." + key) || 0;
      if (Date.now() - last < 20000) return "Tunggu beberapa detik sebelum mengirim lagi.";
      return "";
    };
  }
  const markSent = (key) => localStorage.setItem("findit.cd." + key, Date.now());

  function busy(btn, on, text) {
    if (on) {
      btn.dataset.t = btn.innerHTML;
      btn.disabled = true;
      btn.classList.add("is-busy");
      btn.innerHTML = `<span class="fi-ring" aria-hidden="true"></span> ${esc(text || "Memproses")}...`;
    } else {
      btn.disabled = false;
      btn.classList.remove("is-busy");
      btn.innerHTML = btn.dataset.t || btn.innerHTML;
    }
  }

  /* ---------- layout publik ---------- */
  const NAV = [["/", "Beranda", "home"], ["/cari", "Cari Barang", "cari"], ["/lapor", "Laporkan Barang", "lapor"], ["/tentang", "Tentang", "tentang"]];
  function layout() {
    const page = document.body.dataset.nav;
    const skip = document.createElement("a");
    skip.className = "skip-link"; skip.href = "#main"; skip.textContent = "Lewati ke konten utama";

    const nav = document.createElement("header");
    nav.className = "nav";
    nav.innerHTML = `<a href="/" class="logo" aria-label="FindIt">
      <div class="logo-badge">
        <img src="/asset/logo-icon.png" alt="" class="logo-icon" />
        <span class="logo-text"><span class="brand-find">Find</span><span class="brand-it">It</span></span>
      </div>
    </a>
      <ul>${NAV.map(([h, t, k]) => `<li><a href="${h}" ${k === page ? 'class="on" aria-current="page"' : ""}>${t}</a></li>`).join("")}</ul>
      <button class="menu-btn" aria-label="Buka menu" aria-expanded="false"><i class="fa-solid fa-bars"></i></button>`;

    const drawer = document.createElement("nav");
    drawer.className = "drawer"; drawer.setAttribute("aria-label", "Menu utama");
    drawer.setAttribute("aria-hidden", "true");
    drawer.inert = true;
    drawer.innerHTML = NAV.map(([h, t, k]) => `<a href="${h}" ${k === page ? 'class="on"' : ""}>${t}</a>`).join("");

    const scrim = document.createElement("div");
    scrim.className = "drawer-scrim"; scrim.setAttribute("aria-hidden", "true");

    document.body.prepend(skip, scrim, drawer, nav);

    const btn = $(".menu-btn", nav);
    const closeDrawer = () => {
      drawer.classList.remove("open");
      drawer.setAttribute("aria-hidden", "true");
      drawer.inert = true;
      scrim.classList.remove("open");
      document.body.style.overflow = "";
      btn.setAttribute("aria-expanded", "false");
      $("i", btn).className = "fa-solid fa-bars";
    };
    btn.onclick = () => {
      const o = drawer.classList.toggle("open");
      drawer.setAttribute("aria-hidden", String(!o));
      drawer.inert = !o;
      scrim.classList.toggle("open", o);
      document.body.style.overflow = o ? "hidden" : "";
      btn.setAttribute("aria-expanded", o);
      $("i", btn).className = "fa-solid " + (o ? "fa-xmark" : "fa-bars");
    };
    scrim.onclick = closeDrawer;
    addEventListener("keydown", (e) => { if (e.key === "Escape" && drawer.classList.contains("open")) closeDrawer(); });
    addEventListener("scroll", () => nav.classList.toggle("scrolled", scrollY > 10), { passive: true });

    const f = document.createElement("footer");
    f.className = "site-footer";
    f.innerHTML = `<div class="footer-in"><div class="footer-top">
      <div class="footer-brand"><h3>FindIt Gunadarma</h3><p>Satu tempat untuk mencari barang yang hilang, melaporkan barang yang ditemukan, dan mengajukan klaim dengan aman. Website ini hanya media informasi, bukan tempat penyimpanan barang.</p></div>
      <div class="footer-col"><h4>Halaman</h4><a href="/">Beranda</a><a href="/cari">Cari Barang</a><a href="/lapor">Laporkan Barang</a><a href="/arsip">Arsip Barang</a></div>
      <div class="footer-col"><h4>Bantuan &amp; Kebijakan</h4><a href="/kelola">Kelola Laporan</a><a href="/tentang">Tentang &amp; Cakupan</a><a href="/privasi">Kebijakan Privasi</a><a href="/admin/login">Masuk Admin</a></div>
      <div class="footer-col"><h4>Kontak Pengelola</h4><a href="https://wa.me/6282288924090" target="_blank" rel="noopener noreferrer">WhatsApp Pengelola</a><a href="mailto:findit@gunadarma.ac.id">findit@gunadarma.ac.id</a><span>Dikelola Tim FindIt Gunadarma · Kampus D, E &amp; G</span></div>
    </div><div class="footer-bottom"><p>&copy; 2026 FindIt Gunadarma. Media informasi barang hilang &amp; ditemukan.</p>
      <div class="footer-socials"><a href="https://www.instagram.com/kedai_seandainya/" target="_blank" rel="noopener noreferrer" aria-label="Instagram FindIt Gunadarma"><i class="fa-brands fa-instagram"></i></a><a href="mailto:findit@gunadarma.ac.id" aria-label="Email pengelola"><i class="fa-regular fa-envelope"></i></a></div></div></div>`;
    document.body.append(f);
  }
  if ("nav" in document.body.dataset) layout();

  window.FI = { $, $$, esc, fmtDate, fmtShort, fmtDateTime, rel, today, debounce, badge, typePill, catIcon, place, toast, copy, fillSelect, bindLocation, checkForm, liveClear, setErr, counter, validContact, sensitive, watchSensitive, readPhoto, bindPhoto, safePhoto, spamGuard, markSent, busy };
})();
