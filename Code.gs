// ============================================================================
// RKAS SEKOLAH HYBRID (WEB PWA + GAS + GOOGLE SHEETS + AI STRATEGIS)
// File: Code.gs
// ============================================================================

const KONFIG = {
  NAMA_SPREADSHEET: "", // Kosongkan untuk memakai Spreadsheet aktif; isi ID jika berdiri sendiri
  KUNCI_RAHASIA_SERVER: "GANTI_KUNCI_RAHASIA_PANJANG_ANDA_2026",
  DURASI_SESI_JAM: 12,
  GEMINI_API_KEY: "", // Isi di Script Properties (GEMINI_API_KEY) agar lebih aman
  MODEL_GEMINI: "gemini-2.5-flash"
};

const DAFTAR_SHEET = {
  PENGGUNA: "Pengguna",
  SESI: "Sesi",
  SUMBER_DANA: "SumberDana",
  RENCANA_RKAS: "RencanaRKAS",
  REALISASI: "Realisasi",
  LOG_AUDIT: "LogAudit",
  KEPUTUSAN_AI: "KeputusanAI"
};

// ----------------------------------------------------------------------------
// ENTRY POINT WEB APP
// ----------------------------------------------------------------------------
function doGet(e) {
  try {
    siapkanStrukturSpreadsheet();
    const aksi = (e && e.parameter && e.parameter.aksi) ? String(e.parameter.aksi) : "info";
    if (aksi === "info") {
      return kirimRespons({
        sukses: true,
        pesan: "API RKAS Hybrid aktif.",
        waktuServer: new Date().toISOString()
      });
    }
    return kirimRespons({ sukses: false, pesan: "Aksi GET tidak dikenali." });
  } catch (err) {
    return kirimRespons({ sukses: false, pesan: "Kesalahan server: " + err.message });
  }
}

function doPost(e) {
  try {
    siapkanStrukturSpreadsheet();
    if (!e || !e.postData || !e.postData.contents) {
      return kirimRespons({ sukses: false, pesan: "Payload permintaan kosong." });
    }

    const dataMasuk = JSON.parse(e.postData.contents);
    const aksi = String(dataMasuk.aksi || "");

    if (aksi === "login") {
      return tanganiLogin(dataMasuk);
    }

    const sesi = verifikasiTokenSesi(dataMasuk.token);
    if (!sesi.valid) {
      return kirimRespons({ sukses: false, pesan: sesi.pesan, kode: "UNAUTHENTICATED" });
    }

    switch (aksi) {
      case "ambilDataAwal":
        return tanganiAmbilDataAwal(sesi.pengguna, dataMasuk);
      case "sinkronisasiBatch":
        return tanganiSinkronisasiBatch(sesi.pengguna, dataMasuk);
      case "ubahStatusRencana":
        return tanganiUbahStatusRencana(sesi.pengguna, dataMasuk);
      case "analisisStrategisAI":
        return tanganiAnalisisStrategisAI(sesi.pengguna, dataMasuk);
      case "simpanKeputusanAI":
        return tanganiSimpanKeputusanAI(sesi.pengguna, dataMasuk);
      case "logout":
        return tanganiLogout(dataMasuk.token);
      default:
        return kirimRespons({ sukses: false, pesan: "Aksi tidak dikenali: " + aksi });
    }
  } catch (err) {
    return kirimRespons({ sukses: false, pesan: "Terjadi kesalahan sistem: " + err.message });
  }
}

// ----------------------------------------------------------------------------
// INISIALISASI SPREADSHEET & KEAMANAN DASAR
// ----------------------------------------------------------------------------
function ambilSpreadsheet() {
  if (KONFIG.NAMA_SPREADSHEET) {
    return SpreadsheetApp.openById(KONFIG.NAMA_SPREADSHEET);
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

function siapkanStrukturSpreadsheet() {
  const ss = ambilSpreadsheet();
  const skema = {
    [DAFTAR_SHEET.PENGGUNA]: ["id_pengguna", "email", "nama_lengkap", "peran", "unit_kerja", "salt", "hash_sandi", "aktif"],
    [DAFTAR_SHEET.SESI]: ["token", "id_pengguna", "kedaluwarsa_iso", "dibuat_pada"],
    [DAFTAR_SHEET.SUMBER_DANA]: ["id_dana", "tahun_anggaran", "kode_dana", "nama_sumber", "pagu_total", "diperbarui_pada"],
    [DAFTAR_SHEET.RENCANA_RKAS]: [
      "id_item", "id_dana", "tahun_anggaran", "snp", "kode_rekening", "unit_kerja",
      "nama_kegiatan", "volume", "satuan", "harga_satuan", "total_rencana",
      "bulan_target", "status_persetujuan", "catatan_revisi", "versi", "diperbarui_oleh", "diperbarui_pada"
    ],
    [DAFTAR_SHEET.REALISASI]: [
      "id_realisasi", "id_item", "tanggal_transaksi", "uraian_belanja", "jumlah",
      "harga_satuan", "total_realisasi", "no_bukti", "status_verifikasi",
      "versi", "diperbarui_oleh", "diperbarui_pada"
    ],
    [DAFTAR_SHEET.LOG_AUDIT]: ["id_log", "waktu", "id_pengguna", "nama_pengguna", "peran", "aksi", "entitas", "id_entitas", "ringkasan"],
    [DAFTAR_SHEET.KEPUTUSAN_AI]: ["id_keputusan", "tanggal", "jenis_analisis", "ringkasan_rekomendasi", "keputusan_pimpinan", "diperbarui_oleh"]
  };

  Object.keys(skema).forEach(function (namaSheet) {
    let sheet = ss.getSheetByName(namaSheet);
    if (!sheet) {
      sheet = ss.insertSheet(namaSheet);
      sheet.appendRow(skema[namaSheet]);
      sheet.setFrozenRows(1);
    }
  });

  const sheetPengguna = ss.getSheetByName(DAFTAR_SHEET.PENGGUNA);
  if (sheetPengguna.getLastRow() === 1) {
    const saltAdmin = buatIdUnik("slt");
    const hashAdmin = hashSandi("AdminRKAS#2026", saltAdmin);
    sheetPengguna.appendRow([
      "USR-001", "admin@sekolah.sch.id", "Administrator RKAS",
      "admin", "Manajemen", saltAdmin, hashAdmin, "YA"
    ]);

    const saltBendahara = buatIdUnik("slt");
    const hashBendahara = hashSandi("Bendahara#2026", saltBendahara);
    sheetPengguna.appendRow([
      "USR-002", "bendahara@sekolah.sch.id", "Bendahara Sekolah",
      "bendahara", "Keuangan", saltBendahara, hashBendahara, "YA"
    ]);

    const saltKepsek = buatIdUnik("slt");
    const hashKepsek = hashSandi("Kepsek#2026", saltKepsek);
    sheetPengguna.appendRow([
      "USR-003", "kepsek@sekolah.sch.id", "Kepala Sekolah",
      "kepsek", "Pimpinan", saltKepsek, hashKepsek, "YA"
    ]);
  }
}

function hashSandi(sandi, salt) {
  const mentah = String(sandi || "") + "|" + String(salt || "") + "|" + KONFIG.KUNCI_RAHASIA_SERVER;
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, mentah, Utilities.Charset.UTF_8);
  return digest.map(function (b) {
    const v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? "0" + v : v;
  }).join("");
}

function buatTokenSesi(idPengguna) {
  const ss = ambilSpreadsheet();
  const sheetSesi = ss.getSheetByName(DAFTAR_SHEET.SESI);
  const rawToken = buatIdUnik("tok") + "_" + Utilities.getUuid().replace(/-/g, "");
  const hmacBytes = Utilities.computeHmacSha256Signature(rawToken, KONFIG.KUNCI_RAHASIA_SERVER);
  const signature = hmacBytes.map(function (b) {
    const v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? "0" + v : v;
  }).join("");
  const tokenFinal = rawToken + "." + signature;

  const sekarang = new Date();
  const kedaluwarsa = new Date(sekarang.getTime() + KONFIG.DURASI_SESI_JAM * 3600 * 1000);
  sheetSesi.appendRow([tokenFinal, idPengguna, kedaluwarsa.toISOString(), sekarang.toISOString()]);
  return tokenFinal;
}

function verifikasiTokenSesi(token) {
  if (!token || typeof token !== "string" || token.indexOf(".") === -1) {
    return { valid: false, pesan: "Sesi tidak valid. Silakan login kembali." };
  }
  const bagian = token.split(".");
  const payload = bagian[0];
  const sigDiterima = bagian[1];
  const hmacBytes = Utilities.computeHmacSha256Signature(payload, KONFIG.KUNCI_RAHASIA_SERVER);
  const sigHitung = hmacBytes.map(function (b) {
    const v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? "0" + v : v;
  }).join("");

  if (sigDiterima !== sigHitung) {
    return { valid: false, pesan: "Tanda tangan token tidak sah." };
  }

  const dataSesi = bacaTabelObjek(DAFTAR_SHEET.SESI);
  const cocok = dataSesi.find(function (row) { return row.token === token; });
  if (!cocok) {
    return { valid: false, pesan: "Sesi sudah berakhir atau tidak ditemukan." };
  }

  if (new Date(cocok.kedaluwarsa_iso).getTime() < new Date().getTime()) {
    return { valid: false, pesan: "Sesi telah kedaluwarsa. Silakan login ulang." };
  }

  const daftarPengguna = bacaTabelObjek(DAFTAR_SHEET.PENGGUNA);
  const pengguna = daftarPengguna.find(function (u) {
    return u.id_pengguna === cocok.id_pengguna && String(u.aktif).toUpperCase() === "YA";
  });

  if (!pengguna) {
    return { valid: false, pesan: "Akun pengguna tidak aktif." };
  }

  return {
    valid: true,
    pengguna: {
      id_pengguna: pengguna.id_pengguna,
      email: pengguna.email,
      nama_lengkap: pengguna.nama_lengkap,
      peran: String(pengguna.peran || "bendahara").toLowerCase(),
      unit_kerja: pengguna.unit_kerja
    }
  };
}

function bolehTulisData(peran) {
  return peran === "admin" || peran === "bendahara" || peran === "koordinator";
}

function bolehSetujui(peran) {
  return peran === "admin" || peran === "kepsek";
}

// ----------------------------------------------------------------------------
// HANDLER AKSI UTAMA
// ----------------------------------------------------------------------------
function tanganiLogin(data) {
  const email = String(data.email || "").trim().toLowerCase();
  const sandi = String(data.sandi || "");

  if (!email || !sandi) {
    return kirimRespons({ sukses: false, pesan: "Email dan kata sandi wajib diisi." });
  }

  const daftarPengguna = bacaTabelObjek(DAFTAR_SHEET.PENGGUNA);
  const pengguna = daftarPengguna.find(function (u) {
    return String(u.email || "").trim().toLowerCase() === email && String(u.aktif).toUpperCase() === "YA";
  });

  if (!pengguna) {
    return kirimRespons({ sukses: false, pesan: "Akun tidak ditemukan atau tidak aktif." });
  }

  const hashInput = hashSandi(sandi, pengguna.salt);
  if (hashInput !== String(pengguna.hash_sandi)) {
    catatAudit({
      id_pengguna: pengguna.id_pengguna,
      nama_pengguna: pengguna.nama_lengkap,
      peran: pengguna.peran,
      aksi: "GAGAL_LOGIN",
      entitas: "Pengguna",
      id_entitas: pengguna.id_pengguna,
      ringkasan: "Percobaan login gagal untuk " + email
    });
    return kirimRespons({ sukses: false, pesan: "Email atau kata sandi salah." });
  }

  const token = buatTokenSesi(pengguna.id_pengguna);
  catatAudit({
    id_pengguna: pengguna.id_pengguna,
    nama_pengguna: pengguna.nama_lengkap,
    peran: pengguna.peran,
    aksi: "LOGIN",
    entitas: "Sesi",
    id_entitas: pengguna.id_pengguna,
    ringkasan: "Login berhasil"
  });

  return kirimRespons({
    sukses: true,
    token: token,
    pengguna: {
      id_pengguna: pengguna.id_pengguna,
      nama_lengkap: pengguna.nama_lengkap,
      email: pengguna.email,
      peran: pengguna.peran,
      unit_kerja: pengguna.unit_kerja
    }
  });
}

function tanganiLogout(token) {
  const ss = ambilSpreadsheet();
  const sheet = ss.getSheetByName(DAFTAR_SHEET.SESI);
  const nilai = sheet.getDataRange().getValues();
  for (let i = nilai.length - 1; i >= 1; i--) {
    if (nilai[i][0] === token) {
      sheet.deleteRow(i + 1);
    }
  }
  return kirimRespons({ sukses: true, pesan: "Berhasil keluar dari sesi." });
}

function tanganiAmbilDataAwal(pengguna, data) {
  const tahunAnggaran = data.tahun_anggaran ? String(data.tahun_anggaran) : "";
  let sumberDana = bacaTabelObjek(DAFTAR_SHEET.SUMBER_DANA);
  let rencana = bacaTabelObjek(DAFTAR_SHEET.RENCANA_RKAS);
  let realisasi = bacaTabelObjek(DAFTAR_SHEET.REALISASI);
  let keputusanAI = bacaTabelObjek(DAFTAR_SHEET.KEPUTUSAN_AI);

  if (tahunAnggaran) {
    sumberDana = sumberDana.filter(function (r) { return String(r.tahun_anggaran) === tahunAnggaran; });
    rencana = rencana.filter(function (r) { return String(r.tahun_anggaran) === tahunAnggaran; });
  }

  if (pengguna.peran === "koordinator" && pengguna.unit_kerja) {
    rencana = rencana.filter(function (r) { return String(r.unit_kerja) === pengguna.unit_kerja; });
  }

  const logAudit = (pengguna.peran === "admin" || pengguna.peran === "auditor" || pengguna.peran === "kepsek")
    ? bacaTabelObjek(DAFTAR_SHEET.LOG_AUDIT).slice(-50).reverse()
    : [];

  return kirimRespons({
    sukses: true,
    waktuSinkron: new Date().toISOString(),
    data: {
      sumberDana: sumberDana,
      rencanaRKAS: rencana,
      realisasi: realisasi,
      keputusanAI: keputusanAI.slice(-20).reverse(),
      logAudit: logAudit
    }
  });
}

function tanganiSinkronisasiBatch(pengguna, data) {
  if (!bolehTulisData(pengguna.peran)) {
    return kirimRespons({ sukses: false, pesan: "Peran Anda tidak memiliki izin mengubah data transaksi." });
  }

  const operasiList = Array.isArray(data.operasi) ? data.operasi : [];
  const hasilItem = [];

  operasiList.forEach(function (op) {
    try {
      const tipe = String(op.tipe || "");
      const entitas = String(op.entitas || "");
      const payload = op.payload || {};

      if (entitas === "sumber_dana") {
        const res = upsertSumberDana(pengguna, payload);
        hasilItem.push({ id_lokal: op.id_lokal, sukses: true, catatan: res });
      } else if (entitas === "rencana_rkas") {
        const res = upsertRencanaRKAS(pengguna, payload, tipe === "hapus");
        hasilItem.push({ id_lokal: op.id_lokal, sukses: !res.konflik, konflik: !!res.konflik, pesan: res.pesan, data: res.data });
      } else if (entitas === "realisasi") {
        const res = upsertRealisasi(pengguna, payload, tipe === "hapus");
        hasilItem.push({ id_lokal: op.id_lokal, sukses: !res.konflik, konflik: !!res.konflik, pesan: res.pesan, data: res.data });
      } else {
        hasilItem.push({ id_lokal: op.id_lokal, sukses: false, pesan: "Entitas tidak dikenal." });
      }
    } catch (err) {
      hasilItem.push({ id_lokal: op.id_lokal, sukses: false, pesan: err.message });
    }
  });

  return kirimRespons({
    sukses: true,
    hasil: hasilItem,
    waktuSinkron: new Date().toISOString()
  });
}

function upsertSumberDana(pengguna, p) {
  const ss = ambilSpreadsheet();
  const sheet = ss.getSheetByName(DAFTAR_SHEET.SUMBER_DANA);
  const idDana = String(p.id_dana || buatIdUnik("DND"));
  const paguTotal = Number(p.pagu_total || 0);
  if (paguTotal < 0) throw new Error("Pagu sumber dana tidak boleh negatif.");

  const baris = [
    idDana,
    String(p.tahun_anggaran || new Date().getFullYear()),
    String(p.kode_dana || "BOS-REG").trim(),
    String(p.nama_sumber || "Dana Operasional").trim(),
    paguTotal,
    new Date().toISOString()
  ];

  upsertBarisBerdasarkanKolom(sheet, 1, idDana, baris);
  catatAudit({
    id_pengguna: pengguna.id_pengguna,
    nama_pengguna: pengguna.nama_lengkap,
    peran: pengguna.peran,
    aksi: "SIMPAN_SUMBER_DANA",
    entitas: "SumberDana",
    id_entitas: idDana,
    ringkasan: baris[3] + " (" + baris[1] + ") pagu Rp" + paguTotal
  });
  return { id_dana: idDana };
}

function upsertRencanaRKAS(pengguna, p, isHapus) {
  const ss = ambilSpreadsheet();
  const sheet = ss.getSheetByName(DAFTAR_SHEET.RENCANA_RKAS);
  const idItem = String(p.id_item || buatIdUnik("RKA"));
  const barisLama = cariBarisBerdasarkanKolom(sheet, 1, idItem);

  if (barisLama) {
    const statusLama = String(barisLama.nilai[12] || "draf");
    const versiLama = Number(barisLama.nilai[14] || 1);
    const versiMasuk = Number(p.versi || 1);

    if (statusLama === "disetujui" && pengguna.peran !== "admin") {
      return {
        konflik: true,
        pesan: "Item RKA sudah berstatus DISETUJUI. Ajukan revisi terlebih dahulu.",
        data: { id_item: idItem, versi_server: versiLama, status_server: statusLama }
      };
    }

    if (versiMasuk < versiLama) {
      return {
        konflik: true,
        pesan: "Konflik versi data: data di server lebih baru (v" + versiLama + ").",
        data: { id_item: idItem, versi_server: versiLama }
      };
    }
  }

  if (isHapus && barisLama) {
    sheet.deleteRow(barisLama.nomorBaris);
    catatAudit({
      id_pengguna: pengguna.id_pengguna,
      nama_pengguna: pengguna.nama_lengkap,
      peran: pengguna.peran,
      aksi: "HAPUS_RENCANA",
      entitas: "RencanaRKAS",
      id_entitas: idItem,
      ringkasan: "Menghapus item RKA " + idItem
    });
    return { konflik: false, pesan: "Item dihapus.", data: { id_item: idItem } };
  }

  const volume = Number(p.volume || 0);
  const hargaSatuan = Number(p.harga_satuan || 0);
  if (volume <= 0 || hargaSatuan < 0) {
    throw new Error("Volume harus lebih dari 0 dan harga satuan tidak boleh negatif.");
  }

  const totalRencana = volume * hargaSatuan;
  const versiBaru = barisLama ? Number(barisLama.nilai[14] || 1) + 1 : 1;
  const statusPersetujuan = barisLama ? String(barisLama.nilai[12] || "draf") : String(p.status_persetujuan || "draf");

  const barisBaru = [
    idItem,
    String(p.id_dana || ""),
    String(p.tahun_anggaran || new Date().getFullYear()),
    String(p.snp || "Standar Proses").trim(),
    String(p.kode_rekening || "5.1.02").trim(),
    String(p.unit_kerja || pengguna.unit_kerja || "Umum").trim(),
    String(p.nama_kegiatan || "").trim(),
    volume,
    String(p.satuan || "paket").trim(),
    hargaSatuan,
    totalRencana,
    String(p.bulan_target || "Januari").trim(),
    statusPersetujuan,
    String(p.catatan_revisi || ""),
    versiBaru,
    pengguna.nama_lengkap,
    new Date().toISOString()
  ];

  if (!barisBaru[6]) {
    throw new Error("Nama kegiatan RKA wajib diisi.");
  }

  upsertBarisBerdasarkanKolom(sheet, 1, idItem, barisBaru);
  catatAudit({
    id_pengguna: pengguna.id_pengguna,
    nama_pengguna: pengguna.nama_lengkap,
    peran: pengguna.peran,
    aksi: barisLama ? "UBAH_RENCANA" : "TAMBAH_RENCANA",
    entitas: "RencanaRKAS",
    id_entitas: idItem,
    ringkasan: barisBaru[6] + " (Rp" + totalRencana + ", v" + versiBaru + ")"
  });

  return { konflik: false, pesan: "Rencana RKAS tersimpan.", data: { id_item: idItem, versi: versiBaru, total_rencana: totalRencana } };
}

function upsertRealisasi(pengguna, p, isHapus) {
  const ss = ambilSpreadsheet();
  const sheetRealisasi = ss.getSheetByName(DAFTAR_SHEET.REALISASI);
  const idRealisasi = String(p.id_realisasi || buatIdUnik("REL"));
  const barisLama = cariBarisBerdasarkanKolom(sheetRealisasi, 1, idRealisasi);

  if (isHapus && barisLama) {
    sheetRealisasi.deleteRow(barisLama.nomorBaris);
    catatAudit({
      id_pengguna: pengguna.id_pengguna,
      nama_pengguna: pengguna.nama_lengkap,
      peran: pengguna.peran,
      aksi: "HAPUS_REALISASI",
      entitas: "Realisasi",
      id_entitas: idRealisasi,
      ringkasan: "Menghapus realisasi " + idRealisasi
    });
    return { konflik: false, pesan: "Realisasi dihapus.", data: { id_realisasi: idRealisasi } };
  }

  const idItem = String(p.id_item || "").trim();
  const jumlah = Number(p.jumlah || 1);
  const hargaSatuan = Number(p.harga_satuan || 0);
  if (!idItem || jumlah <= 0 || hargaSatuan < 0) {
    throw new Error("Item RKA, jumlah, dan harga satuan realisasi wajib valid.");
  }

  const totalRealisasi = jumlah * hargaSatuan;

  const rencanaList = bacaTabelObjek(DAFTAR_SHEET.RENCANA_RKAS);
  const itemRKA = rencanaList.find(function (r) { return String(r.id_item) === idItem; });
  if (!itemRKA) {
    throw new Error("Item RKA tujuan (" + idItem + ") tidak ditemukan.");
  }

  const semuaRealisasi = bacaTabelObjek(DAFTAR_SHEET.REALISASI);
  const totalTerpakaiLain = semuaRealisasi
    .filter(function (rel) { return String(rel.id_item) === idItem && String(rel.id_realisasi) !== idRealisasi; })
    .reduce(function (acc, cur) { return acc + Number(cur.total_realisasi || 0); }, 0);

  const sisaPagu = Number(itemRKA.total_rencana || 0) - totalTerpakaiLain;
  if (totalRealisasi > sisaPagu && !p.izinkan_melebihi_pagu) {
    return {
      konflik: true,
      pesan: "Nilai realisasi (Rp" + totalRealisasi + ") melebihi sisa pagu item (Rp" + sisaPagu + ").",
      data: { id_realisasi: idRealisasi, sisa_pagu: sisaPagu }
    };
  }

  const versiBaru = barisLama ? Number(barisLama.nilai[9] || 1) + 1 : 1;
  const barisBaru = [
    idRealisasi,
    idItem,
    String(p.tanggal_transaksi || new Date().toISOString().slice(0, 10)),
    String(p.uraian_belanja || itemRKA.nama_kegiatan).trim(),
    jumlah,
    hargaSatuan,
    totalRealisasi,
    String(p.no_bukti || "").trim(),
    barisLama ? String(barisLama.nilai[8] || "tercatat") : "tercatat",
    versiBaru,
    pengguna.nama_lengkap,
    new Date().toISOString()
  ];

  upsertBarisBerdasarkanKolom(sheetRealisasi, 1, idRealisasi, barisBaru);
  catatAudit({
    id_pengguna: pengguna.id_pengguna,
    nama_pengguna: pengguna.nama_lengkap,
    peran: pengguna.peran,
    aksi: barisLama ? "UBAH_REALISASI" : "TAMBAH_REALISASI",
    entitas: "Realisasi",
    id_entitas: idRealisasi,
    ringkasan: barisBaru[3] + " sebesar Rp" + totalRealisasi
  });

  return { konflik: false, pesan: "Realisasi tersimpan.", data: { id_realisasi: idRealisasi, versi: versiBaru } };
}

function tanganiUbahStatusRencana(pengguna, data) {
  if (!bolehSetujui(pengguna.peran)) {
    return kirimRespons({ sukses: false, pesan: "Hanya Kepala Sekolah atau Admin yang dapat mengubah status persetujuan." });
  }

  const idItem = String(data.id_item || "");
  const statusBaru = String(data.status_persetujuan || "");
  const catatan = String(data.catatan_revisi || "");
  const statusValid = ["draf", "diajukan", "disetujui", "revisi"];

  if (statusValid.indexOf(statusBaru) === -1) {
    return kirimRespons({ sukses: false, pesan: "Status persetujuan tidak valid." });
  }

  const ss = ambilSpreadsheet();
  const sheet = ss.getSheetByName(DAFTAR_SHEET.RENCANA_RKAS);
  const baris = cariBarisBerdasarkanKolom(sheet, 1, idItem);
  if (!baris) {
    return kirimRespons({ sukses: false, pesan: "Item RKA tidak ditemukan." });
  }

  sheet.getRange(baris.nomorBaris, 13).setValue(statusBaru);
  sheet.getRange(baris.nomorBaris, 14).setValue(catatan);
  sheet.getRange(baris.nomorBaris, 15).setValue(Number(baris.nilai[14] || 1) + 1);
  sheet.getRange(baris.nomorBaris, 16).setValue(pengguna.nama_lengkap);
  sheet.getRange(baris.nomorBaris, 17).setValue(new Date().toISOString());

  catatAudit({
    id_pengguna: pengguna.id_pengguna,
    nama_pengguna: pengguna.nama_lengkap,
    peran: pengguna.peran,
    aksi: "STATUS_" + statusBaru.toUpperCase(),
    entitas: "RencanaRKAS",
    id_entitas: idItem,
    ringkasan: "Status diubah menjadi " + statusBaru + (catatan ? " (" + catatan + ")" : "")
  });

  return kirimRespons({ sukses: true, pesan: "Status RKA diperbarui menjadi " + statusBaru + "." });
}

// ----------------------------------------------------------------------------
// ASISTEN KEPUTUSAN AI (DENGAN MASKING DATA PRIVASI & FALLBACK ANALITIK)
// ----------------------------------------------------------------------------
function tanganiAnalisisStrategisAI(pengguna, data) {
  const ringkasanAnonim = data.ringkasan_anonim || {};
  const pertanyaanFokus = String(data.fokus || "Evaluasi serapan anggaran dan prioritas realokasi");

  const analisisLokal = hitungAnalisisDeterministik(ringkasanAnonim, pertanyaanFokus);

  const apiKey = PropertiesService.getScriptProperties().getProperty("GEMINI_API_KEY") || KONFIG.GEMINI_API_KEY;
  if (!apiKey) {
    return kirimRespons({
      sukses: true,
      mode_ai: "analitik_server_lokal",
      rekomendasi: analisisLokal
    });
  }

  try {
    const prompt = [
      "Anda adalah asisten analisis anggaran pendidikan untuk pimpinan sekolah (Kepala Sekolah & Bendahara).",
      "Berikan rekomendasi strategis yang ringkas, objektif, dan terukur dalam bahasa Indonesia.",
      "Jangan menebak data yang tidak ada. Gunakan hanya data agregat berikut:",
      JSON.stringify(ringkasanAnonim),
      "Fokus analisis: " + pertanyaanFokus,
      "Format keluaran: 1) Diagnosis Risiko Serapan, 2) Opsi Realokasi/Prioritas, 3) Catatan Kehati-hatian Kepatuhan."
    ].join("\n");

    const url = "https://generativelanguage.googleapis.com/v1beta/models/" + KONFIG.MODEL_GEMINI + ":generateContent?key=" + encodeURIComponent(apiKey);
    const resp = UrlFetchApp.fetch(url, {
      method: "post",
      contentType: "application/json",
      muteHttpExceptions: true,
      payload: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }]
      })
    });

    const kodeHttp = resp.getResponseCode();
    const jsonResp = JSON.parse(resp.getContentText() || "{}");
    const teksAI = jsonResp &&
      jsonResp.candidates &&
      jsonResp.candidates[0] &&
      jsonResp.candidates[0].content &&
      jsonResp.candidates[0].content.parts &&
      jsonResp.candidates[0].content.parts[0]
      ? jsonResp.candidates[0].content.parts[0].text
      : "";

    if (kodeHttp >= 200 && kodeHttp < 300 && teksAI) {
      return kirimRespons({
        sukses: true,
        mode_ai: "gemini_cloud",
        rekomendasi: teksAI.trim()
      });
    }

    return kirimRespons({
      sukses: true,
      mode_ai: "analitik_server_lokal",
      rekomendasi: analisisLokal
    });
  } catch (err) {
    return kirimRespons({
      sukses: true,
      mode_ai: "analitik_server_lokal",
      rekomendasi: analisisLokal
    });
  }
}

function hitungAnalisisDeterministik(ringkasan, fokus) {
  const totalPagu = Number(ringkasan.total_pagu || 0);
  const totalRencana = Number(ringkasan.total_rencana || 0);
  const totalRealisasi = Number(ringkasan.total_realisasi || 0);
  const persenSerapan = totalRencana > 0 ? ((totalRealisasi / totalRencana) * 100).toFixed(1) : "0.0";
  const itemKritis = Array.isArray(ringkasan.item_serapan_rendah) ? ringkasan.item_serapan_rendah : [];

  const poin = [];
  poin.push("1. Diagnosis Serapan: Tingkat serapan terhadap rencana saat ini " + persenSerapan + "% (Realisasi Rp" + totalRealisasi.toLocaleString("id-ID") + " dari Rencana Rp" + totalRencana.toLocaleString("id-ID") + ", Pagu Rp" + totalPagu.toLocaleString("id-ID") + ").");

  if (totalRencana > totalPagu && totalPagu > 0) {
    poin.push("2. Peringatan Pagu: Total rencana melebihi pagu sumber dana sebesar Rp" + (totalRencana - totalPagu).toLocaleString("id-ID") + ". Prioritaskan penyesuaian volume atau penundaan item non-mendesak.");
  } else if (itemKritis.length > 0) {
    poin.push("2. Peluang Realokasi: Terdapat " + itemKritis.length + " kegiatan dengan serapan rendah (" + itemKritis.slice(0, 3).join(", ") + "). Evaluasi kelayakan pelaksanaan pada periode berjalan sebelum mengalihkan dananya.");
  } else {
    poin.push("2. Keseimbangan Anggaran: Rencana dan serapan berada dalam batas pagu. Pertahankan jadwal pelaksanaan per bulan target.");
  }

  poin.push("3. Tata Kelola Keputusan (" + fokus + "): Pastikan setiap perubahan rencana atau realisasi memiliki dasar kebutuhan jelas, persetujuan berwenang, dan catatan audit.");
  return poin.join("\n");
}

function tanganiSimpanKeputusanAI(pengguna, data) {
  if (!bolehSetujui(pengguna.peran) && pengguna.peran !== "bendahara") {
    return kirimRespons({ sukses: false, pesan: "Tidak memiliki izin menyimpan catatan keputusan." });
  }
  const ss = ambilSpreadsheet();
  const sheet = ss.getSheetByName(DAFTAR_SHEET.KEPUTUSAN_AI);
  const idKeputusan = buatIdUnik("KPT");
  sheet.appendRow([
    idKeputusan,
    new Date().toISOString().slice(0, 10),
    String(data.jenis_analisis || "Keputusan Strategis"),
    String(data.ringkasan_rekomendasi || ""),
    String(data.keputusan_pimpinan || "Ditinjau"),
    pengguna.nama_lengkap
  ]);

  catatAudit({
    id_pengguna: pengguna.id_pengguna,
    nama_pengguna: pengguna.nama_lengkap,
    peran: pengguna.peran,
    aksi: "CATAT_KEPUTUSAN_AI",
    entitas: "KeputusanAI",
    id_entitas: idKeputusan,
    ringkasan: "Keputusan: " + String(data.keputusan_pimpinan || "Ditinjau")
  });

  return kirimRespons({ sukses: true, id_keputusan: idKeputusan, pesan: "Catatan keputusan tersimpan." });
}

// ----------------------------------------------------------------------------
// UTILITAS HELPER
// ----------------------------------------------------------------------------
function buatIdUnik(prefix) {
  return prefix + "-" + new Date().getTime().toString(36).toUpperCase() + "-" + Math.floor(100 + Math.random() * 900);
}

function bacaTabelObjek(namaSheet) {
  const ss = ambilSpreadsheet();
  const sheet = ss.getSheetByName(namaSheet);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  const data = sheet.getDataRange().getValues();
  const header = data[0];
  const hasil = [];
  for (let i = 1; i < data.length; i++) {
    const obj = {};
    for (let j = 0; j < header.length; j++) {
      obj[header[j]] = data[i][j];
    }
    hasil.push(obj);
  }
  return hasil;
}

function cariBarisBerdasarkanKolom(sheet, nomorKolom1Based, nilaiCari) {
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][nomorKolom1Based - 1]) === String(nilaiCari)) {
      return { nomorBaris: i + 1, nilai: data[i] };
    }
  }
  return null;
}

function upsertBarisBerdasarkanKolom(sheet, nomorKolom1Based, nilaiCari, arrayBaris) {
  const ditemukan = cariBarisBerdasarkanKolom(sheet, nomorKolom1Based, nilaiCari);
  if (ditemukan) {
    sheet.getRange(ditemukan.nomorBaris, 1, 1, arrayBaris.length).setValues([arrayBaris]);
  } else {
    sheet.appendRow(arrayBaris);
  }
}

function catatAudit(info) {
  const ss = ambilSpreadsheet();
  const sheet = ss.getSheetByName(DAFTAR_SHEET.LOG_AUDIT);
  sheet.appendRow([
    buatIdUnik("AUD"),
    new Date().toISOString(),
    info.id_pengguna || "-",
    info.nama_pengguna || "-",
    info.peran || "-",
    info.aksi || "-",
    info.entitas || "-",
    info.id_entitas || "-",
    info.ringkasan || ""
  ]);
}

function kirimRespons(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
