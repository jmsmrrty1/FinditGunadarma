/* =====================================================================
   FindIt Gunadarma - lapisan data (frontend only)
   Semua halaman memanggil objek API di bawah. Saat backend Node.js + MySQL
   siap, cukup ganti isi tiap fungsi dengan fetch('/api/...').
   Data demo disimpan di localStorage agar alur bisa dicoba tanpa server.
   Nama field mengikuti rancangan tabel di dokumen (bagian 11).
   ===================================================================== */
(() => {
  const KEY = "findit.db.v1";
  const SESSION = "findit.admin.session";
  const API_BASE = String(window.FINDIT_API_URL || "http://localhost:3000").replace(/\/+$/, "");

  const S = {
    MOD: "Menunggu Moderasi",
    ACTIVE: "Aktif",
    CLAIM: "Dalam Proses Klaim",
    HAND: "Menunggu Serah Terima",
    DONE: "Selesai",
    HIDDEN: "Ditolak/Disembunyikan",
    ARCH: "Diarsipkan",
  };
  const CS = { WAIT: "Menunggu Pemeriksaan", OK: "Diterima", NO: "Ditolak", DONE: "Selesai" };

  // perpindahan status yang diizinkan (dipakai dashboard admin)
  const NEXT = {
    [S.MOD]: [S.ACTIVE, S.HIDDEN],
    [S.ACTIVE]: [S.CLAIM, S.DONE, S.HIDDEN, S.ARCH],
    [S.CLAIM]: [S.ACTIVE, S.HAND, S.DONE],
    [S.HAND]: [S.DONE, S.ACTIVE],
    [S.DONE]: [S.ARCH],
    [S.HIDDEN]: [S.ACTIVE, S.ARCH],
    [S.ARCH]: [S.ACTIVE],
  };
  const LISTED = [S.ACTIVE, S.CLAIM]; // tampil di Cari Barang & Beranda (tidak termasuk yang sudah Diterima/Serah Terima, Selesai, atau Arsip)
  const VIEWABLE = [S.ACTIVE, S.CLAIM, S.HAND, S.DONE, S.ARCH]; // detail publik boleh dibuka

  const CATEGORIES = [
    "Kartu identitas", "Dompet", "Handphone", "Elektronik", "Aksesori", "Tas",
    "Alat tulis", "Buku & dokumen", "Kunci", "Botol minum", "Lainnya",
  ];
  // contoh data: tim perlu memastikan daftar kampus, gedung, dan lokasi yang didukung
  const LOCATIONS = [
    ["Kampus D", ["Gedung 1", "Gedung 2", "Gedung 3", "Gedung 4", "Gedung 5", "Gedung 6", "Gedung 7", "Gedung 8", "Masjid", "Parkir", "Lainnya"]],
    ["Kampus E", ["Gedung 1", "Gedung 2", "Gedung 3", "Gedung 4", "Gedung 5", "Ilong", "Masjid", "Parkir", "Lainnya"]],
    ["Kampus G", ["Gedung 1", "Gedung 2", "Gedung 3", "Gedung 4", "Parkir", "Musholla", "Lainnya"]],
  ];
  const CUSTODY = ["Pos keamanan Kampus D", "Pos keamanan Kampus E", "Pos keamanan Kampus G"];

  /* ---------- util ---------- */
  const pad = (n, l = 3) => String(n).padStart(l, "0");
  const isoDay = (d) => {
    const z = new Date(d.getTime() - d.getTimezoneOffset() * 6e4);
    return z.toISOString().slice(0, 10);
  };
  const ago = (days, hours = 0) => new Date(Date.now() - days * 864e5 - hours * 36e5).toISOString();
  const dayAgo = (days) => isoDay(new Date(Date.now() - days * 864e5));
  const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const rnd = (n) => {
    const a = new Uint32Array(n);
    crypto.getRandomValues(a);
    return [...a].map((x) => ALPHA[x % ALPHA.length]).join("");
  };
  const normCode = (c) => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const fmtCode = (c) => c.slice(0, 4) + "-" + c.slice(4);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const delay = (ms = 120) => new Promise((r) => setTimeout(r, ms));

  function buildLocationsList() {
    const list = [];
    let lid = 1;
    LOCATIONS.forEach(([campus, items]) => items.forEach((b) => list.push({ id: lid++, campus, building: b })));
    return list;
  }

  /* ---------- seed ---------- */
  function seed() {
    const db = {
      v: 2,
      seq: { report: 0, claim: 0, hand: 0, hist: 0, audit: 0 },
      settings: { moderation: true, archiveDays: 15, archiveBasis: "created" },
      categories: CATEGORIES.map((name, i) => ({ id: i + 1, name })),
      locations: buildLocationsList(),
      custody: [...CUSTODY],
      reports: [], claims: [], handovers: [], history: [], audit: [],
    };

    return db;
  }

  /* ---------- storage ---------- */
  function load() {
    let db = null;
    try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* abaikan */ }
    if (!db || !db.v) { db = seed(); save(db); }
    else if (db.v < 2) { db.locations = buildLocationsList(); db.v = 2; save(db); }
    return db;
  }
  function save(db) {
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch (e) { throw new Error("Penyimpanan browser penuh. Coba foto dengan ukuran lebih kecil."); }
  }

  const hist = (db, r, to, by, note) => {
    db.seq.hist++;
    db.history.push({ id: db.seq.hist, report_id: r.id, old_status: r.status, new_status: to, changed_by: by, note: note || "", changed_at: new Date().toISOString() });
    r.status = to;
    r.updated_at = new Date().toISOString();
  };
  const audit = (db, actor, action, target, detail = "") => {
    db.seq.audit++;
    db.audit.push({ id: db.seq.audit, at: new Date().toISOString(), actor, action, target, detail });
  };

  // hanya field aman untuk publik. Kontak, kode, dan catatan internal tidak ikut.
  const pub = (r) => ({
    id: r.id, type: r.type, item_name: r.item_name, category: r.category,
    description_public: r.description_public, campus: r.campus, building: r.building,
    area_name: r.area_name, event_date: r.event_date, event_time: r.event_time,
    photo: r.photo, status: r.status, handling: r.handling,
    custody_place: r.handling === "titip" ? r.custody_place : "", created_at: r.created_at,
  });
  const tokens = (s) => (String(s).toLowerCase().match(/[a-z0-9]{3,}/g) || []);
  const STOP = new Set(["yang", "dan", "dengan", "untuk", "di", "ke", "dari", "ini", "itu", "warna", "ukuran", "ada", "pada", "saya"]);

  function matchScore(lost, found) {
    let score = 0; const why = [];
    if (lost.category === found.category) { score += 40; why.push("kategori sama"); }
    const a = new Set(tokens(lost.item_name + " " + lost.description_public).filter((t) => !STOP.has(t)));
    const shared = tokens(found.item_name + " " + found.description_public).filter((t) => a.has(t) && !STOP.has(t));
    const uniq = [...new Set(shared)];
    if (uniq.length) { score += Math.min(30, uniq.length * 12); why.push("kata kunci: " + uniq.slice(0, 3).join(", ")); }
    if (lost.campus === found.campus) { score += 15; why.push("kampus sama"); if (lost.building === found.building) { score += 5; why.push("gedung sama"); } }
    const gap = (new Date(found.event_date) - new Date(lost.event_date)) / 864e5;
    if (gap >= -1 && gap <= 7) { score += 10; why.push("tanggal berdekatan"); }
    return { score, why };
  }

  const needAdmin = () => {
    const s = API.admin.session();
    if (!s) throw new Error("Sesi admin tidak ditemukan. Silakan login lagi.");
    return s;
  };

  /* ---------- API publik ---------- */
  const API = {
    S, CS, NEXT, LISTED, VIEWABLE,

    async meta() {
      const d = load();
      return clone({ categories: d.categories.map((c) => c.name), locations: d.locations, custody: d.custody, settings: d.settings });
    },

    async stats() {
      const d = load();
      const f = d.reports.filter((r) => r.type === "temu" && r.status !== S.MOD && r.status !== S.HIDDEN);
      return {
        hilang: d.reports.filter((r) => r.type === "hilang" && VIEWABLE.includes(r.status)).length,
        temu: f.length,
        selesai: d.reports.filter((r) => r.status === S.DONE).length,
      };
    },

    async publicReports(q = {}) {
      await delay(80);
      const d = load();
      const words = tokens(q.q || "");
      let list = d.reports.filter((r) => {
        if (q.type && r.type !== q.type) return false;
        if (!(q.statuses || LISTED).includes(r.status)) return false;
        if (q.category && r.category !== q.category) return false;
        if (q.campus && r.campus !== q.campus) return false;
        if (q.building && r.building !== q.building) return false;
        if (q.from && r.event_date < q.from) return false;
        if (q.to && r.event_date > q.to) return false;
        if (words.length) {
          const hay = (r.item_name + " " + r.description_public + " " + r.category + " " + r.building).toLowerCase();
          if (!words.every((w) => hay.includes(w))) return false;
        }
        return true;
      });
      list.sort((a, b) => (q.sort === "old" ? a.event_date.localeCompare(b.event_date) : b.event_date.localeCompare(a.event_date) || b.created_at.localeCompare(a.created_at)));
      return list.map(pub);
    },

    async publicReport(id) {
      await delay(60);
      const r = load().reports.find((x) => x.id === String(id).toUpperCase());
      if (!r || !VIEWABLE.includes(r.status)) return null;
      const out = pub(r);
      if (r.type === "temu" && r.contact) {
        out.finder_contact = { method: r.contact.method || "", value: r.contact.value || "", name: r.contact.name || "" };
      }
      return out;
    },

    // saran pencocokan sederhana. Hanya saran, bukan kesimpulan.
    async suggestions(report) {
      const d = load();
      return d.reports
        .filter((r) => r.type === "temu" && r.status === S.ACTIVE && r.id !== report.id)
        .map((r) => ({ ...pub(r), ...matchScore(report, r) }))
        .filter((x) => x.score >= 45)
        .sort((a, b) => b.score - a.score)
        .slice(0, 3);
    },

    async createReport(p) {
      await delay(300);
      const d = load();
      d.seq.report++;
      const code = rnd(8);
      const r = {
        id: "FIND-" + String(new Date().getFullYear()).slice(2) + pad(d.seq.report),
        type: p.type, item_name: p.item_name, category: p.category,
        description_public: p.description_public || "", campus: p.campus, building: p.building,
        area_name: p.area_name || "", event_date: p.event_date, event_time: p.event_time || "",
        photo: p.photo || "", status: d.settings.moderation ? S.MOD : S.ACTIVE,
        handling: p.handling || "simpan", custody_place: p.custody_place || "",
        manage_code: code, mod_note: "", needs_fix: false, contact: p.contact,
        created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      };
      d.reports.push(r);
      d.seq.hist++;
      d.history.push({ id: d.seq.hist, report_id: r.id, old_status: null, new_status: r.status, changed_by: "Sistem", note: "Laporan dikirim", changed_at: r.created_at });
      save(d);
      return { id: r.id, manage_code: fmtCode(code), status: r.status, report: pub(r) };
    },

    // untuk pelapor tanpa akun: ID laporan + kode pengelolaan privat
    async manageLookup(id, code) {
      await delay(250);
      const d = load();
      const r = d.reports.find((x) => x.id === String(id).trim().toUpperCase());
      if (!r || normCode(r.manage_code) !== normCode(code)) return null;
      const claims = d.claims.filter((c) => c.report_id === r.id).map((c) => ({
        id: c.id, status: c.status, created_at: c.created_at, claim_details: c.claim_details,
        claimant_name: c.status === CS.OK || c.status === CS.DONE ? c.claimant_name : "",
        contact_private: c.status === CS.OK ? c.contact_private : "", reason: c.reason,
        handover_code_ready: !!c.handover_code && c.status === CS.OK,
      }));
      return {
        report: { ...pub(r), needs_fix: r.needs_fix, mod_note: r.needs_fix || r.status === S.HIDDEN ? r.mod_note : "" },
        history: d.history.filter((h) => h.report_id === r.id).map((h) => ({ new_status: h.new_status, note: h.note, changed_at: h.changed_at })),
        claims: r.type === "temu" ? claims : [],
      };
    },

    async finderDecision(id, code, claimId, decision, reason) {
      await delay(250);
      const d = load();
      const r = d.reports.find((x) => x.id === id);
      if (!r || normCode(r.manage_code) !== normCode(code)) throw new Error("Kode pengelolaan tidak cocok.");
      decide(d, claimId, decision, reason, "Penemu");
      save(d);
    },

    async finderConfirmHandover(id, code, handoverCode) {
      await delay(250);
      const d = load();
      const r = d.reports.find((x) => x.id === id);
      if (!r || normCode(r.manage_code) !== normCode(code)) throw new Error("Kode pengelolaan tidak cocok.");
      const c = d.claims.find((x) => x.report_id === id && x.status === CS.OK);
      if (!c || normCode(c.handover_code) !== normCode(handoverCode)) throw new Error("Kode serah terima tidak cocok. Minta pemilik membuka kodenya di halaman Status Klaim.");
      finishHandover(d, c, "Penemu", "Dikonfirmasi penemu");
      save(d);
    },

    // pelapor memperbaiki laporan setelah admin meminta perbaikan
    async updateReport(id, code, patch) {
      await delay(250);
      const d = load();
      const r = d.reports.find((x) => x.id === id);
      if (!r || normCode(r.manage_code) !== normCode(code)) throw new Error("Kode pengelolaan tidak cocok.");
      if (!r.needs_fix) throw new Error("Laporan ini tidak sedang diminta perbaikan.");
      ["item_name", "description_public", "area_name"].forEach((k) => { if (k in patch) r[k] = patch[k]; });
      r.needs_fix = false; r.updated_at = new Date().toISOString();
      d.seq.hist++;
      d.history.push({ id: d.seq.hist, report_id: id, old_status: r.status, new_status: r.status, changed_by: "Pelapor", note: "Laporan diperbaiki dan dikirim ulang", changed_at: r.updated_at });
      save(d);
    },

    async withdrawReport(id, code) {
      const d = load();
      const r = d.reports.find((x) => x.id === id);
      if (!r || normCode(r.manage_code) !== normCode(code)) throw new Error("Kode pengelolaan tidak cocok.");
      if (d.claims.some((c) => c.report_id === id && [CS.WAIT, CS.OK].includes(c.status))) throw new Error("Masih ada klaim berjalan. Selesaikan atau tolak klaim dahulu.");
      hist(d, r, S.ARCH, "Pelapor", "Laporan ditarik oleh pelapor");
      save(d);
    },

    async createClaim(reportId, p) {
      await delay(300);
      const d = load();
      const r = d.reports.find((x) => x.id === reportId);
      if (!r || r.type !== "temu" || ![S.ACTIVE, S.CLAIM].includes(r.status)) throw new Error("Barang ini tidak bisa diklaim saat ini.");
      d.seq.claim++;
      const c = {
        id: "CLM-" + String(new Date().getFullYear()).slice(2) + pad(d.seq.claim), report_id: r.id,
        claimant_name: p.claimant_name, student_number: p.student_number || "", contact_private: p.contact_private,
        claim_details: p.claim_details, proof_photo: p.proof_photo || "", status: CS.WAIT, reason: "", reviewed_by: "",
        check_code: rnd(8), handover_code: "", created_at: new Date().toISOString(), reviewed_at: "",
      };
      d.claims.push(c);
      if (r.status === S.ACTIVE) hist(d, r, S.CLAIM, "Sistem", "Klaim baru masuk");
      save(d);
      return { id: c.id, check_code: fmtCode(c.check_code) };
    },

    async claimStatus(id, code) {
      await delay(250);
      const d = load();
      const c = d.claims.find((x) => x.id === String(id).trim().toUpperCase());
      if (!c || normCode(c.check_code) !== normCode(code)) return null;
      const r = d.reports.find((x) => x.id === c.report_id);
      return {
        id: c.id, status: c.status, created_at: c.created_at, reviewed_at: c.reviewed_at,
        reason: c.status === CS.NO ? c.reason : "",
        handover_code: c.status === CS.OK ? fmtCode(c.handover_code) : "",
        report: pub(r),
      };
    },

    /* ---------- API admin ---------- */
    admin: {
      session() {
        try { return JSON.parse(sessionStorage.getItem(SESSION)); } catch (e) { return null; }
      },
      async login(username, password) {
        // Backend asli: POST http://localhost:3000/admin/auth/login. Tanpa server, mode demo menerima username min 3 karakter + sandi minimal 8 karakter.
        // Tidak ada kredensial yang ditulis di kode ini.
        let server = null;
        try {
          const ctl = new AbortController();
          const t = setTimeout(() => ctl.abort(), 1500);
          const res = await fetch(`${API_BASE}/admin/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username_or_email: username, password }), signal: ctl.signal });
          clearTimeout(t);
          if (res.status === 401) throw new Error("Username atau kata sandi salah.");
          if (res.ok) server = await res.json();
        } catch (e) {
          if (e.message.startsWith("Username atau")) throw e;
        }
        if (!server) {
          await delay(350);
          if (!username || username.length < 3 || password.length < 8) throw new Error("Username atau kata sandi salah.");
          server = { name: username, role: "Admin", demo: true };
        }
        const adm = server.admin || server;
        const s = { username, name: adm.username_or_email || adm.name || username, role: adm.role || "Admin", token: server.access_token || "", demo: !!server.demo, at: Date.now() };
        sessionStorage.setItem(SESSION, JSON.stringify(s));
        const d = load(); audit(d, s.name, "Login", "-", s.demo ? "mode demo" : ""); save(d);
        return s;
      },
      logout() {
        const s = this.session();
        if (s) {
          const d = load(); audit(d, s.name, "Logout", "-"); save(d);
          if (s.token && !s.demo) {
            fetch(`${API_BASE}/admin/auth/logout`, { method: "POST", headers: { Authorization: "Bearer " + s.token } }).catch(() => {});
          }
        }
        sessionStorage.removeItem(SESSION);
      },

      async reports(f = {}) {
        needAdmin();
        const d = load();
        const q = String(f.q || "").toLowerCase().trim();
        return d.reports
          .filter((r) => (!f.type || r.type === f.type) && (!f.status || r.status === f.status) && (!f.category || r.category === f.category)
            && (!f.from || r.event_date >= f.from) && (!f.to || r.event_date <= f.to)
            && (!q || (r.id + " " + r.item_name + " " + r.building + " " + r.campus).toLowerCase().includes(q)))
          .map((r) => { const { contact, manage_code, ...rest } = r; return rest; })
          .sort((a, b) => b.created_at.localeCompare(a.created_at));
      },

      async report(id) {
        needAdmin();
        const d = load();
        const r = d.reports.find((x) => x.id === id);
        if (!r) return null;
        const { contact, manage_code, ...rest } = r;
        return {
          report: rest,
          history: d.history.filter((h) => h.report_id === id).sort((a, b) => a.changed_at.localeCompare(b.changed_at)),
          claims: d.claims.filter((c) => c.report_id === id).map(({ check_code, ...c }) => c),
          handover: d.handovers.find((h) => h.report_id === id && h.handover_status !== "Dibatalkan") || null,
          contactMasked: (contact.value || "").replace(/.(?=.{3})/g, "*"),
          contactMethod: contact.method,
        };
      },

      // melihat kontak privat dicatat di log audit
      async revealContact(id) {
        const s = needAdmin();
        const d = load();
        const r = d.reports.find((x) => x.id === id);
        audit(d, s.name, "Lihat kontak privat", id);
        save(d);
        return clone(r.contact);
      },

      async changeStatus(id, to, note) {
        const s = needAdmin();
        const d = load();
        const r = d.reports.find((x) => x.id === id);
        if (!r) throw new Error("Laporan tidak ditemukan.");
        if (!NEXT[r.status].includes(to)) throw new Error(`Status "${r.status}" tidak bisa langsung menjadi "${to}".`);
        if ([S.HIDDEN].includes(to) && !String(note || "").trim()) throw new Error("Alasan wajib diisi.");
        if (to === S.ACTIVE) { r.needs_fix = false; if (r.status === S.HIDDEN) r.mod_note = ""; }
        if (to === S.HIDDEN) r.mod_note = note;
        hist(d, r, to, s.name, note);
        save(d);
      },

      async requestFix(id, note) {
        const s = needAdmin();
        const d = load();
        const r = d.reports.find((x) => x.id === id);
        if (!String(note || "").trim()) throw new Error("Tulis bagian yang perlu diperbaiki.");
        r.needs_fix = true; r.mod_note = note;
        d.seq.hist++;
        d.history.push({ id: d.seq.hist, report_id: id, old_status: r.status, new_status: r.status, changed_by: s.name, note: "Diminta perbaikan: " + note, changed_at: new Date().toISOString() });
        save(d);
      },

      async claims(f = {}) {
        needAdmin();
        const d = load();
        const q = String(f.q || "").toLowerCase().trim();
        return d.claims
          .filter((c) => (!f.status || c.status === f.status) && (!q || (c.id + c.report_id + c.claimant_name).toLowerCase().includes(q)))
          .map(({ check_code, ...c }) => ({ ...c, report: pub(d.reports.find((r) => r.id === c.report_id)) }))
          .sort((a, b) => b.created_at.localeCompare(a.created_at));
      },

      async decideClaim(claimId, decision, reason) {
        const s = needAdmin();
        const d = load();
        decide(d, claimId, decision, reason, s.name);
        audit(d, s.name, decision === "setuju" ? "Setujui klaim" : "Tolak klaim", claimId);
        save(d);
      },

      async handovers() {
        needAdmin();
        const d = load();
        return d.handovers.map((h) => {
          const c = d.claims.find((x) => x.id === h.claim_id);
          return { ...h, report: pub(d.reports.find((r) => r.id === h.report_id)), claimant_name: c.claimant_name, contact_private: c.contact_private };
        }).sort((a, b) => b.id - a.id);
      },

      async confirmHandover(claimId, code, note) {
        const s = needAdmin();
        const d = load();
        const c = d.claims.find((x) => x.id === claimId);
        if (!c || c.status !== CS.OK) throw new Error("Klaim ini belum disetujui.");
        if (normCode(c.handover_code) !== normCode(code)) throw new Error("Kode serah terima tidak cocok.");
        finishHandover(d, c, s.name, note || "Serah terima dikonfirmasi admin");
        audit(d, s.name, "Konfirmasi serah terima", c.report_id);
        save(d);
      },

      async handoverCode(claimId) {
        const s = needAdmin();
        const d = load();
        audit(d, s.name, "Lihat kode serah terima", claimId); save(d);
        return fmtCode(d.claims.find((c) => c.id === claimId).handover_code);
      },

      async history() { needAdmin(); const d = load(); return clone(d.history).sort((a, b) => b.id - a.id); },
      async audit() { needAdmin(); const d = load(); return clone(d.audit).sort((a, b) => b.id - a.id); },

      async archiveCandidates() {
        needAdmin();
        const d = load();
        const { archiveDays, archiveBasis } = d.settings;
        return d.reports
          .filter((r) => r.type === "temu" && r.status === S.ACTIVE)
          .map((r) => ({ ...pub(r), age: Math.floor((Date.now() - new Date(archiveBasis === "event" ? r.event_date : r.created_at)) / 864e5) }))
          .filter((r) => r.age > archiveDays)
          .sort((a, b) => b.age - a.age);
      },

      async bulkArchive(ids) {
        const s = needAdmin();
        const d = load();
        ids.forEach((id) => {
          const r = d.reports.find((x) => x.id === id);
          if (r && NEXT[r.status].includes(S.ARCH)) hist(d, r, S.ARCH, s.name, `Lewat ${d.settings.archiveDays} hari, dipindah ke Arsip Barang Belum Diklaim`);
        });
        audit(d, s.name, "Arsipkan massal", ids.length + " laporan");
        save(d);
      },

      async stats() {
        needAdmin();
        const d = load();
        const by = (key) => {
          const m = {};
          d.reports.forEach((r) => { const k = typeof key === "function" ? key(r) : r[key]; m[k] = (m[k] || 0) + 1; });
          return Object.entries(m).sort((a, b) => b[1] - a[1]);
        };
        const days = [...Array(14)].map((_, i) => dayAgo(13 - i));
        const trend = days.map((day) => ({
          day,
          hilang: d.reports.filter((r) => r.type === "hilang" && r.created_at.slice(0, 10) === day).length,
          temu: d.reports.filter((r) => r.type === "temu" && r.created_at.slice(0, 10) === day).length,
        }));
        const month = new Date().toISOString().slice(0, 7);
        return {
          total: d.reports.length,
          status: Object.fromEntries(Object.values(S).map((s) => [s, d.reports.filter((r) => r.status === s).length])),
          claimWaiting: d.claims.filter((c) => c.status === CS.WAIT).length,
          claims: d.claims.length,
          doneMonth: d.handovers.filter((h) => h.confirmed_at && h.confirmed_at.slice(0, 7) === month).length,
          categories: by("category").slice(0, 5),
          places: by((r) => r.campus + " · " + r.building).slice(0, 5),
          trend,
          recent: clone(d.history).sort((a, b) => b.id - a.id).slice(0, 7),
        };
      },

      async settings() { needAdmin(); const d = load(); return clone({ settings: d.settings, categories: d.categories, locations: d.locations, custody: d.custody }); },
      async saveSettings(p) {
        const s = needAdmin();
        const d = load();
        Object.assign(d.settings, p);
        audit(d, s.name, "Ubah pengaturan", "-", JSON.stringify(p));
        save(d);
      },
      async addCategory(name) {
        needAdmin(); const d = load();
        if (!name.trim() || d.categories.some((c) => c.name.toLowerCase() === name.trim().toLowerCase())) throw new Error("Nama kategori kosong atau sudah ada.");
        d.categories.push({ id: Math.max(0, ...d.categories.map((c) => c.id)) + 1, name: name.trim() });
        save(d);
      },
      async removeCategory(id) {
        needAdmin(); const d = load();
        const c = d.categories.find((x) => x.id === id);
        if (d.reports.some((r) => r.category === c.name)) throw new Error("Kategori ini dipakai laporan, jadi tidak bisa dihapus.");
        d.categories = d.categories.filter((x) => x.id !== id);
        save(d);
      },
      async addLocation(campus, building) {
        needAdmin(); const d = load();
        if (!campus.trim() || !building.trim() || d.locations.some((l) => l.campus === campus.trim() && l.building.toLowerCase() === building.trim().toLowerCase())) throw new Error("Lokasi kosong atau sudah ada.");
        d.locations.push({ id: Math.max(0, ...d.locations.map((l) => l.id)) + 1, campus: campus.trim(), building: building.trim() });
        save(d);
      },
      async removeLocation(id) {
        needAdmin(); const d = load();
        const l = d.locations.find((x) => x.id === id);
        if (d.reports.some((r) => r.campus === l.campus && r.building === l.building)) throw new Error("Lokasi ini dipakai laporan, jadi tidak bisa dihapus.");
        d.locations = d.locations.filter((x) => x.id !== id);
        save(d);
      },
      async resetDemo() { needAdmin(); localStorage.removeItem(KEY); load(); },
    },
  };

  /* ---------- logika klaim bersama (penemu dan admin) ---------- */
  function decide(d, claimId, decision, reason, by) {
    const c = d.claims.find((x) => x.id === claimId);
    if (!c || c.status !== CS.WAIT) throw new Error("Klaim ini sudah diproses.");
    const r = d.reports.find((x) => x.id === c.report_id);
    c.reviewed_by = by; c.reviewed_at = new Date().toISOString();
    if (decision === "setuju") {
      c.status = CS.OK; c.handover_code = rnd(6);
      d.seq.hand++;
      d.handovers.push({ id: d.seq.hand, report_id: r.id, claim_id: c.id, handover_status: "Menunggu", confirmed_at: "", handled_by: "" });
      hist(d, r, S.HAND, by, "Klaim " + c.id + " disetujui");
    } else {
      if (!String(reason || "").trim()) throw new Error("Alasan penolakan wajib diisi (tanpa membuka ciri sensitif).");
      c.status = CS.NO; c.reason = reason;
      const open = d.claims.some((x) => x.report_id === r.id && x.id !== c.id && [CS.WAIT, CS.OK].includes(x.status));
      if (!open && r.status === S.CLAIM) hist(d, r, S.ACTIVE, by, "Klaim " + c.id + " ditolak, laporan aktif kembali");
    }
  }
  function finishHandover(d, c, by, note) {
    c.status = CS.DONE;
    const h = d.handovers.find((x) => x.claim_id === c.id);
    h.handover_status = "Terkonfirmasi"; h.confirmed_at = new Date().toISOString(); h.handled_by = by;
    // klaim lain yang masih menunggu ditutup agar tidak menggantung
    d.claims.filter((x) => x.report_id === c.report_id && x.status === CS.WAIT).forEach((x) => {
      x.status = CS.NO; x.reason = "Barang sudah diserahkan kepada pemilik yang terverifikasi."; x.reviewed_at = new Date().toISOString(); x.reviewed_by = "Sistem";
    });
    hist(d, d.reports.find((r) => r.id === c.report_id), S.DONE, by, note);
  }

  window.API = API;
})();
