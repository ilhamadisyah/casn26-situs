/// <reference lib="webworker" />
// Web Worker indeks beranda (situs statis, K-094). Unduhan, pembacaan JSON (bagian terberat di HP), dan kueri berjalan di
// sini, jadi halaman tetap responsif. Indeks disimpan di worker; utas utama hanya menerima hasil yang sudah jadi.
import { bukaIndeks, cariLokasiKlien, cariProdiKlien, kueriBerandaKlien, namaDariSlugKlien, type IndeksBeranda, type IndeksKemas, type ParameterBeranda } from "@casn/kueri";

export type TugasPekerja =
  | { jenis: "muat" }
  | { jenis: "beranda"; p: ParameterBeranda }
  | { jenis: "prodi"; q: string }
  | { jenis: "lokasi"; q: string; lembaga: string[] };

export interface PesanKePekerja {
  id: number;
  url: string;
  tugas: TugasPekerja;
}

export type PesanDariPekerja = { id: number; hasil: unknown } | { id: number; galat: string };

let indeks: Promise<IndeksBeranda> | null = null;

async function muat(url: string): Promise<IndeksBeranda> {
  indeks ??= fetch(url)
    .then((r) => (r.ok ? (r.json() as Promise<IndeksKemas>) : Promise.reject(new Error(`${url}: ${r.status}`))))
    .then(bukaIndeks);
  try {
    return await indeks;
  } catch (galat) {
    // Gagal sekali tidak boleh membuat permintaan berikutnya ikut gagal.
    indeks = null;
    throw galat;
  }
}

function kerjakan(ix: IndeksBeranda, tugas: TugasPekerja): unknown {
  switch (tugas.jenis) {
    case "muat":
      return true;
    case "beranda":
      return {
        hasil: kueriBerandaKlien(ix, tugas.p),
        prodi: [...namaDariSlugKlien(ix, "prodi", tugas.p.prodi)],
        lokasi: [...namaDariSlugKlien(ix, "lokasi", tugas.p.lokasi)],
      };
    case "prodi":
      return { prodi: cariProdiKlien(ix, tugas.q, null) };
    case "lokasi":
      return cariLokasiKlien(ix, tugas.q, tugas.lembaga);
  }
}

self.onmessage = async (e: MessageEvent<PesanKePekerja>) => {
  const { id, url, tugas } = e.data;
  try {
    const hasil = kerjakan(await muat(url), tugas);
    self.postMessage({ id, hasil } satisfies PesanDariPekerja);
  } catch (galat) {
    self.postMessage({ id, galat: galat instanceof Error ? galat.message : String(galat) } satisfies PesanDariPekerja);
  }
};
