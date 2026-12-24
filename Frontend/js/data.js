/* =====================================================================
   FindIt Gunadarma - lapisan data (terhubung ke Backend NestJS + Supabase)
   ===================================================================== */
(() => {
  const SESSION = "findit.admin.session";
  const API_BASE = String(
    window.FINDIT_API_URL || "https://findit-gunadarma-2fwd.vercel.app"
  ).replace(/\/+$/, "");

  const S = {
    MOD: "Menunggu Moderasi",
    ACTIVE: "Aktif",
    CLAIM: "Dalam Proses Klaim",
    HAND: "Menunggu Serah Terima",
    DONE: "Selesai",
    HIDDEN: "Ditolak/Disembunyikan",
    ARCH: "Diarsipkan",
  };
  const CS = {
    WAIT: "Menunggu Pemeriksaan",
    OK: "Diterima",
    NO: "Ditolak",
    DONE: "Selesai",
  };

  const NEXT = {
    [S.MOD]: [S.ACTIVE, S.HIDDEN],
    [S.ACTIVE]: [S.CLAIM, S.DONE, S.HIDDEN, S.ARCH],
    [S.CLAIM]: [S.ACTIVE, S.HAND, S.DONE],
    [S.HAND]: [S.DONE, S.ACTIVE],
    [S.DONE]: [S.ARCH],
    [S.HIDDEN]: [S.ACTIVE, S.ARCH],
    [S.ARCH]: [S.ACTIVE],
  };
  const LISTED = [S.ACTIVE, S.CLAIM];
  const VIEWABLE = [S.ACTIVE, S.CLAIM, S.HAND, S.DONE, S.ARCH];

  const CUSTODY = [
    "Pos keamanan Kampus D",
    "Pos keamanan Kampus E",
    "Pos keamanan Kampus G",
  ];

  const clone = (x) => JSON.parse(JSON.stringify(x));
  const normCode = (c) => String(c || "").trim();

  let cachedMeta = null;

  async function apiFetch(path, options = {}, attempt = 0) {
    const headers = new Headers(options.headers || {});
    if (options.token) {
      headers.set("Authorization", "Bearer " + options.token);
    }
    if (
      options.body &&
      !(options.body instanceof FormData) &&
      !headers.has("Content-Type")
    ) {
      headers.set("Content-Type", "application/json");
    }

    const method = (options.method || "GET").toUpperCase();
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 30000);
    let res;
    try {
      res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers,
        signal: ctl.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      const isAbort = err?.name === "AbortError" || /abort/i.test(String(err?.message));
      if (isAbort && method === "GET" && attempt < 1) {
        return apiFetch(path, options, attempt + 1);
      }
      if (isAbort) {
        throw new Error("Koneksi ke server melebihi batas waktu. Coba muat ulang halaman.");
      }
      throw new Error("Tidak dapat terhubung ke server. Periksa koneksi internetmu.");
    } finally {
      clearTimeout(timer);
    }

    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }

    if (!res.ok) {
      if (res.status === 401 && options.token) {
        sessionStorage.removeItem(SESSION);
      }
      const msg =
        (Array.isArray(json?.message)
          ? json.message.join(", ")
          : json?.message) ||
        json?.error ||
        `Permintaan gagal (${res.status})`;
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }

    return json;
  }

  function mapStatus(backendStatus) {
    if (backendStatus === "handed_over") return S.DONE;
    if (backendStatus === "archived") return S.ARCH;
    if (backendStatus === "lost" || backendStatus === "found") return S.ACTIVE;
    return S.MOD;
  }

  function mapClaimStatus(backendStatus) {
    if (backendStatus === "handed_over") return CS.DONE;
    if (backendStatus === "approved") return CS.OK;
    if (backendStatus === "rejected") return CS.NO;
    return CS.WAIT;
  }

  function mapReport(r) {
    if (!r) return null;
    const type = r.report_type === "lost" ? "hilang" : "temu";
    const status = mapStatus(r.status);
    return {
      id: r.id,
      type,
      item_name: r.item_name,
      category: r.categories?.name || "Lainnya",
      description_public: r.description_public || "",
      campus: r.locations?.campus || "",
      building: r.locations?.building || "",
      area_name: r.locations?.area_name || "",
      event_date: String(r.event_date || "").slice(0, 10),
      event_time: r.event_time_optional || "",
      photo: r.photo_url_optional || "",
      status,
      handling: "simpan",
      custody_place: "",
      handed_over_at: r.handedOverAt || r.handed_over_at || null,
      archived_at: r.archivedAt || r.archived_at || null,
      archive_reason: r.archiveReason || r.archive_reason || null,
      created_at: r.createdAt || r.created_at || new Date().toISOString(),
      updated_at: r.updatedAt || r.updated_at || new Date().toISOString(),
    };
  }

  const tokens = (s) => String(s).toLowerCase().match(/[a-z0-9]{3,}/g) || [];
  const STOP = new Set([
    "yang",
    "dan",
    "dengan",
    "untuk",
    "di",
    "ke",
    "dari",
    "ini",
    "itu",
    "warna",
    "ukuran",
    "ada",
    "pada",
    "saya",
  ]);

  function matchScore(lost, found) {
    let score = 0;
    const why = [];
    if (lost.category === found.category) {
      score += 40;
      why.push("kategori sama");
    }
    const a = new Set(
      tokens(lost.item_name + " " + lost.description_public).filter(
        (t) => !STOP.has(t)
      )
    );
    const shared = tokens(
      found.item_name + " " + found.description_public
    ).filter((t) => a.has(t) && !STOP.has(t));
    const uniq = [...new Set(shared)];
    if (uniq.length) {
      score += Math.min(30, uniq.length * 12);
      why.push("kata kunci: " + uniq.slice(0, 3).join(", "));
    }
    if (lost.campus === found.campus) {
      score += 15;
      why.push("kampus sama");
      if (lost.building === found.building) {
        score += 5;
        why.push("gedung sama");
      }
    }
    const gap =
      (new Date(found.event_date) - new Date(lost.event_date)) / 864e5;
    if (gap >= -1 && gap <= 7) {
      score += 10;
      why.push("tanggal berdekatan");
    }
    return { score, why };
  }

  function dataUrlToBlob(dataUrl) {
    const [header, base64] = dataUrl.split(",");
    const mimeMatch = header.match(/data:([^;]+);/);
    const mime = mimeMatch ? mimeMatch[1] : "image/jpeg";
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
    return { blob: new Blob([bytes], { type: mime }), filename: `upload.${ext}` };
  }

  const needAdmin = () => {
    const s = API.admin.session();
    if (!s || !s.token) {
      throw new Error("Sesi admin tidak ditemukan. Silakan login lagi.");
    }
    return s;
  };

  async function fetchAllReports(params = {}, token = "") {
    const qs = new URLSearchParams({ limit: "50", ...params });
    const path = token ? `/admin/reports/findAll?${qs.toString()}` : `/reports/findAll?${qs.toString()}`;
    const res = await apiFetch(path, token ? { token } : {});
    const rows = Array.isArray(res?.data) ? res.data : [];
    return rows.map(mapReport).filter(Boolean);
  }

  /* ---------- API publik ---------- */
  const API = {
    S,
    CS,
    NEXT,
    LISTED,
    VIEWABLE,

    async meta(force = false) {
      if (cachedMeta && !force) return clone(cachedMeta);
      const [catRes, locRes] = await Promise.all([
        apiFetch("/categories/findAll"),
        apiFetch("/locations/findAll"),
      ]);
      const categoryRows = Array.isArray(catRes?.data) ? catRes.data : [];
      const locationRows = Array.isArray(locRes?.data) ? locRes.data : [];
      cachedMeta = {
        categories: categoryRows.map((c) => c.name),
        categoryRows,
        locations: locationRows,
        custody: [...CUSTODY],
        settings: { moderation: true, archiveDays: 30, archiveBasis: "created" },
      };
      return clone(cachedMeta);
    },

    async stats() {
      const res = await apiFetch("/reports/stats");
      const d = res?.data;
      return {
        hilang: Number(d?.hilang || 0),
        temu: Number(d?.temu || 0),
        selesai: Number(d?.selesai || 0),
        diarsipkan: Number(d?.diarsipkan || 0),
      };
    },

    async publicReports(q = {}) {
      const params = {
        order: q.sort === "old" ? "ASC" : "DESC",
        sort_by: "event_date",
      };
      if (q.type === "hilang") params.report_type = "lost";
      if (q.type === "temu") params.report_type = "found";
      if (Array.isArray(q.statuses) && q.statuses.includes(S.ARCH) && q.statuses.length === 1) {
        params.status = "archived";
      }
      if (q.q) params.search = q.q;
      if (q.from) params.date_from = q.from;
      if (q.to) params.date_to = q.to;

      const list = await fetchAllReports(params);
      const allowedStatuses = q.statuses || LISTED;
      return list.filter((r) => {
        if (!allowedStatuses.includes(r.status)) return false;
        if (q.category && r.category !== q.category) return false;
        if (q.campus && r.campus !== q.campus) return false;
        if (q.building && r.building !== q.building) return false;
        return true;
      });
    },

    async publicReport(id) {
      if (!id) return null;
      try {
        const res = await apiFetch(`/reports/findOne/${encodeURIComponent(id)}`);
        const r = mapReport(res?.data);
        if (!r || !VIEWABLE.includes(r.status)) return null;
        return r;
      } catch (err) {
        if (err?.status === 404 || err?.status === 400) return null;
        throw err;
      }
    },

    async suggestions(report) {
      const list = await fetchAllReports({ report_type: "found" });
      return list
        .filter((r) => r.status === S.ACTIVE && r.id !== report.id)
        .map((r) => ({ ...r, ...matchScore(report, r) }))
        .filter((x) => x.score >= 45)
        .sort((a, b) => b.score - a.score)
        .slice(0, 3);
    },

    async createReport(p) {
      const meta = await this.meta();
      const cat = meta.categoryRows.find((c) => c.name === p.category);
      const loc = meta.locations.find(
        (l) => l.campus === p.campus && l.building === p.building
      );
      if (!cat) throw new Error("Kategori tidak valid.");
      if (!loc) throw new Error("Lokasi kampus/gedung tidak valid.");

      const form = new FormData();
      form.append("report_type", p.type === "hilang" ? "lost" : "found");
      form.append("item_name", p.item_name);
      form.append(
        "description_public",
        p.description_public || p.item_name
      );
      form.append("categoryId", String(cat.id));
      form.append("locationId", String(loc.id));
      form.append("event_date", p.event_date);
      if (p.event_time) form.append("event_time_optional", p.event_time);
      if (p.photo && String(p.photo).startsWith("data:image/")) {
        const { blob, filename } = dataUrlToBlob(p.photo);
        form.append("photo", blob, filename);
      }

      const res = await apiFetch("/reports/create", {
        method: "POST",
        body: form,
      });
      const created = res?.data;
      if (!created?.id) throw new Error("Gagal menyimpan laporan.");

      if (p.contact?.value && created.manage_code) {
        await apiFetch("/private-contacts/create", {
          method: "POST",
          body: JSON.stringify({
            reportId: created.id,
            manage_code: created.manage_code,
            contact_name: p.contact.name || "Pelapor",
            contact_method: p.contact.method || "WhatsApp",
            contact_value: p.contact.value,
          }),
        }).catch(() => {});
      }

      return {
        id: created.id,
        manage_code: created.manage_code || "-",
        status: mapStatus(created.status),
        report: mapReport(created),
      };
    },

    async manageLookup(id, code) {
      if (!id || !code) return null;
      try {
        const res = await apiFetch(
          `/reports/manage-lookup/${encodeURIComponent(id.trim())}`,
          {
            method: "POST",
            body: JSON.stringify({ manage_code: normCode(code) }),
          }
        );
        const rep = mapReport(res?.data);
        if (!rep) return null;
        return {
          report: { ...rep, needs_fix: false, mod_note: "" },
          history: [
            {
              new_status: rep.status,
              note: "Tersimpan di database",
              changed_at: rep.created_at,
            },
          ],
          claims: [],
        };
      } catch {
        return null;
      }
    },

    async finderDecision() {
      throw new Error("Persetujuan klaim dilakukan oleh admin melalui dashboard admin.");
    },

    async finderConfirmHandover() {
      throw new Error("Konfirmasi serah terima tersedia pada mode admin.");
    },

    async updateReport(id, code, patch) {
      await apiFetch(`/reports/update/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: JSON.stringify({
          manage_code: normCode(code),
          ...(patch.item_name ? { item_name: patch.item_name } : {}),
          ...(patch.description_public
            ? { description_public: patch.description_public }
            : {}),
        }),
      });
    },

    async withdrawReport(id, code) {
      await apiFetch(`/reports/withdraw/${encodeURIComponent(id)}`, {
        method: "POST",
        body: JSON.stringify({ manage_code: normCode(code) }),
      });
    },

    async createClaim(reportId, p) {
      const form = new FormData();
      form.append("reportId", reportId);
      form.append("claimant_name", p.claimant_name);
      if (p.student_number) {
        form.append("student_number_optional", p.student_number);
      }
      form.append("contact_private", p.contact_private);
      form.append("claim_details_private", p.claim_details);
      if (p.proof_photo && String(p.proof_photo).startsWith("data:image/")) {
        const { blob, filename } = dataUrlToBlob(p.proof_photo);
        form.append("proof", blob, filename);
      }

      const res = await apiFetch("/claims/create", {
        method: "POST",
        body: form,
      });
      const created = res?.data;
      return {
        id: String(created?.id || "-"),
        has_proof: Boolean(created?.has_proof),
        check_code: "Tersimpan (diproses admin)",
      };
    },

    async claimStatus() {
      return null;
    },

    /* ---------- API admin ---------- */
    admin: {
      session() {
        try {
          return JSON.parse(sessionStorage.getItem(SESSION));
        } catch {
          return null;
        }
      },

      async login(username, password) {
        const res = await apiFetch("/admin/auth/login", {
          method: "POST",
          body: JSON.stringify({
            username_or_email: username,
            password,
          }),
        });
        const adm = res.admin || res;
        const s = {
          username,
          name: adm.username_or_email || adm.name || username,
          role: adm.role || "admin",
          token: res.access_token || "",
          demo: false,
          at: Date.now(),
        };
        sessionStorage.setItem(SESSION, JSON.stringify(s));
        return s;
      },

      logout() {
        const s = this.session();
        if (s?.token) {
          apiFetch("/admin/auth/logout", {
            method: "POST",
            token: s.token,
          }).catch(() => {});
        }
        sessionStorage.removeItem(SESSION);
      },

      async reports(f = {}) {
        const s = needAdmin();
        const list = await fetchAllReports({}, s.token);
        const q = String(f.q || "").toLowerCase().trim();
        return list.filter(
          (r) =>
            (!f.type || r.type === f.type) &&
            (!f.status || r.status === f.status) &&
            (!f.category || r.category === f.category) &&
            (!f.from || r.event_date >= f.from) &&
            (!f.to || r.event_date <= f.to) &&
            (!q ||
              (r.id + " " + r.item_name + " " + r.building + " " + r.campus)
                .toLowerCase()
                .includes(q))
        );
      },

      async report(id) {
        const s = needAdmin();
        const [res, contactRes, claimsRes] = await Promise.all([
          apiFetch(`/admin/reports/findOne/${encodeURIComponent(id)}`, {
            token: s.token,
          }),
          apiFetch(`/admin/private-contacts/find/${encodeURIComponent(id)}`, {
            token: s.token,
          }).catch(() => null),
          apiFetch(
            `/admin/claims/find?limit=50&report_id=${encodeURIComponent(id)}`,
            { token: s.token }
          ).catch(() => null),
        ]);
        const r = mapReport(res?.data);
        if (!r) return null;
        const contact = contactRes?.data || null;
        const rawClaims = Array.isArray(claimsRes?.data) ? claimsRes.data : [];
        const maskedVal = contact?.contact_value
          ? String(contact.contact_value).replace(/.(?=.{3})/g, "•")
          : "Tidak dicantumkan";
        return {
          report: r,
          history: [
            {
              old_status: null,
              new_status: r.status,
              changed_by: "Sistem",
              note: "Laporan dibuat",
              changed_at: r.created_at,
            },
          ],
          claims: rawClaims.map((c) => ({
            id: c.id,
            claimant_name: c.claimant_name,
            status: mapClaimStatus(c.status),
          })),
          handover: null,
          contactMasked: maskedVal,
          contactMethod: contact?.contact_method || "Kontak",
          hasContact: Boolean(contact?.contact_value),
        };
      },

      async revealContact(id) {
        const s = needAdmin();
        const res = await apiFetch(
          `/admin/private-contacts/find/${encodeURIComponent(id)}`,
          { token: s.token }
        );
        const c = res?.data;
        return {
          name: c?.contact_name || "-",
          method: c?.contact_method || "-",
          value: c?.contact_value || "-",
        };
      },

      async changeStatus(id, to) {
        const s = needAdmin();
        if (to === S.HIDDEN) {
          await apiFetch(`/admin/reports/delete/${encodeURIComponent(id)}`, {
            method: "DELETE",
            token: s.token,
          });
          return;
        }
        let targetStatus;
        if (to === S.DONE) targetStatus = "handed_over";
        else if (to === S.ARCH) targetStatus = "archived";
        else if (to === S.ACTIVE) {
          const detail = await apiFetch(`/admin/reports/findOne/${encodeURIComponent(id)}`, {
            token: s.token,
          });
          const raw = detail?.data;
          if (!raw) throw new Error("Laporan tidak ditemukan.");
          targetStatus = raw.report_type === "lost" ? "lost" : "found";
        } else {
          throw new Error("Status tujuan tidak valid.");
        }
        await apiFetch(`/admin/reports/updateStatus/${encodeURIComponent(id)}`, {
          method: "PUT",
          token: s.token,
          body: JSON.stringify({ status: targetStatus }),
        });
      },

      async requestFix() {
        throw new Error("Fitur minta perbaikan belum tersedia di Backend.");
      },

      async claims(f = {}) {
        const s = needAdmin();
        const qs = new URLSearchParams({ limit: "50" });
        const res = await apiFetch(`/admin/claims/find?${qs.toString()}`, {
          token: s.token,
        });
        const rows = Array.isArray(res?.data) ? res.data : [];
        const q = String(f.q || "").toLowerCase().trim();
        return rows
          .map((c) => ({
            id: c.id,
            report_id: c.report?.id || "-",
            claimant_name: c.claimant_name,
            student_number: c.student_number_optional || "",
            contact_private: c.contact_private || "",
            claim_details: c.claim_details_private || "",
            has_proof: Boolean(c.has_proof),
            proof_url: c.proof_url || null,
            rejection_reason: c.rejection_reason || "",
            status: mapClaimStatus(c.status),
            created_at: c.createdAt || c.created_at,
            reviewed_at: c.reviewedAt || c.reviewed_at || "",
            handed_over_at: c.handedOverAt || c.handed_over_at || "",
            report: mapReport(c.report),
          }))
          .filter(
            (c) =>
              (!f.status || c.status === f.status) &&
              (!q ||
                (String(c.id) + c.report_id + c.claimant_name)
                  .toLowerCase()
                  .includes(q))
          );
      },

      async fetchProtectedPhoto(path) {
        const s = needAdmin();
        const res = await fetch(`${API_BASE}${path}`, {
          headers: { Authorization: "Bearer " + s.token },
        });
        if (!res.ok) throw new Error("Gagal memuat foto bukti.");
        const blob = await res.blob();
        return URL.createObjectURL(blob);
      },

      async decideClaim(claimId, decision, reason = "") {
        const s = needAdmin();
        const status = decision === "setuju" ? "approved" : "rejected";
        const res = await apiFetch(
          `/admin/claims/perbaruiStatus/${encodeURIComponent(claimId)}`,
          {
            method: "PUT",
            token: s.token,
            body: JSON.stringify({
              status,
              ...(reason ? { rejection_reason: reason.trim() } : {}),
            }),
          }
        );
        return res?.data?.handover_code || "";
      },

      async handovers() {
        const claims = await this.claims({ status: CS.OK });
        return claims;
      },

      async confirmHandover(claimId, handoverCode = "") {
        const s = needAdmin();
        await apiFetch(
          `/admin/claims/${encodeURIComponent(claimId)}/handover`,
          {
            method: "POST",
            token: s.token,
            body: JSON.stringify(
              handoverCode ? { handover_code: handoverCode.trim() } : {}
            ),
          }
        );
      },

      async handoverCode() {
        return "-";
      },

      async history() {
        needAdmin();
        return [];
      },

      async audit() {
        needAdmin();
        return [];
      },

      async archiveCandidates() {
        const s = needAdmin();
        const res = await apiFetch("/admin/reports/archive-candidates", {
          token: s.token,
        });
        const rows = Array.isArray(res?.data) ? res.data : [];
        return rows.map(mapReport).filter(Boolean);
      },

      async bulkArchive(ids = []) {
        const s = needAdmin();
        const res = await apiFetch("/admin/reports/archive-expired", {
          method: "POST",
          token: s.token,
          body: JSON.stringify(ids?.length ? { ids } : {}),
        });
        return res?.data || { archivedCount: 0, archiveDays: 30 };
      },

      async stats() {
        const s = needAdmin();
        const [reports, claims] = await Promise.all([
          fetchAllReports({}, s.token),
          this.claims().catch(() => []),
        ]);
        const by = (key) => {
          const m = {};
          reports.forEach((r) => {
            const k = typeof key === "function" ? key(r) : r[key];
            m[k] = (m[k] || 0) + 1;
          });
          return Object.entries(m).sort((a, b) => b[1] - a[1]);
        };
        return {
          total: reports.length,
          status: Object.fromEntries(
            Object.values(S).map((st) => [
              st,
              reports.filter((r) => r.status === st).length,
            ])
          ),
          claimWaiting: claims.filter((c) => c.status === CS.WAIT).length,
          claims: claims.length,
          doneMonth: reports.filter((r) => r.status === S.DONE).length,
          categories: by("category").slice(0, 5),
          places: by((r) => r.campus + " · " + r.building).slice(0, 5),
          trend: [],
          recent: [],
        };
      },

      async settings() {
        needAdmin();
        const m = await API.meta(true);
        return {
          settings: m.settings,
          categories: m.categoryRows,
          locations: m.locations,
          custody: m.custody,
        };
      },

      async saveSettings() {},

      async addCategory(name) {
        const s = needAdmin();
        await apiFetch("/categories/create", {
          method: "POST",
          token: s.token,
          body: JSON.stringify({ name: name.trim() }),
        });
        cachedMeta = null;
      },

      async removeCategory(id) {
        const s = needAdmin();
        await apiFetch(`/categories/delete/${encodeURIComponent(id)}`, {
          method: "DELETE",
          token: s.token,
        });
        cachedMeta = null;
      },

      async addLocation(campus, building) {
        const s = needAdmin();
        await apiFetch("/locations/create", {
          method: "POST",
          token: s.token,
          body: JSON.stringify({
            campus: campus.trim(),
            building: building.trim(),
            area_name: "Area Umum",
          }),
        });
        cachedMeta = null;
      },

      async removeLocation(id) {
        const s = needAdmin();
        await apiFetch(`/locations/delete/${encodeURIComponent(id)}`, {
          method: "DELETE",
          token: s.token,
        });
        cachedMeta = null;
      },

      async resetDemo() {
        cachedMeta = null;
      },
    },
  };

  window.API = API;
})();
