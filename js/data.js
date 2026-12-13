// Accesso ai dati: Supabase se configurato, altrimenti modalità demo (localStorage).
const CFG = window.RICETTARIO_CONFIG || {};
export const DEMO = !(CFG.supabaseUrl && CFG.supabaseKey);

const CAMPI = "id,numero,titolo,categoria_id,porzioni,ingredienti,passi,note,file_origine,creata_il,modificata_il,modificata_da";

// Categorie iniziali (id = numero iniziale dei file PDF). Usate dalla demo;
// su Supabase sono nella tabella "categories".
export const CATEGORIE_BASE = [
  { id: 1, nome: "Torte", icona: "torta", ordine: 1 },
  { id: 2, nome: "Dolcetti", icona: "pasticcino", ordine: 2 },
  { id: 3, nome: "Basi", icona: "base", ordine: 3 },
  { id: 4, nome: "Farce", icona: "farcitura", ordine: 4 },
  { id: 5, nome: "Toppings", icona: "copertura", ordine: 5 },
];
const ordinaCat = (a, b) => (a.ordine - b.ordine) || (a.id - b.id);

function normalizza(r) {
  return {
    id: r.id,
    numero: r.numero ?? null,
    titolo: r.titolo || "",
    categoria_id: r.categoria_id ?? null,
    porzioni: r.porzioni || "",
    ingredienti: Array.isArray(r.ingredienti) ? r.ingredienti : [],
    passi: Array.isArray(r.passi) ? r.passi : [],
    note: r.note || "",
    file_origine: r.file_origine || null,
    creata_il: r.creata_il || null,
    modificata_il: r.modificata_il || null,
    modificata_da: r.modificata_da || null,
  };
}

// ---------------------------------------------------------------- Supabase
async function creaSupabase() {
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
  const sb = createClient(CFG.supabaseUrl, CFG.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true },
  });
  const err = (e) => { if (e) throw new Error(traduciErrore(e.message)); };

  return {
    async elenco() {
      const { data, error } = await sb.from("recipes").select(CAMPI).order("titolo");
      err(error);
      return data.map(normalizza);
    },
    async salva(r) {
      const payload = {
        titolo: r.titolo, categoria_id: r.categoria_id, porzioni: r.porzioni,
        ingredienti: r.ingredienti, passi: r.passi, note: r.note,
      };
      const q = r.id
        ? sb.from("recipes").update(payload).eq("id", r.id).select(CAMPI).single()
        : sb.from("recipes").insert(payload).select(CAMPI).single();
      const { data, error } = await q;
      err(error);
      return normalizza(data);
    },
    async categorie() {
      const { data, error } = await sb.from("categories").select("id,nome,icona,ordine").order("ordine").order("id");
      err(error);
      return data;
    },
    async eliminaCategoria(id) {
      const { error, count } = await sb.from("categories").delete({ count: "exact" }).eq("id", id);
      err(error);
      if (count === 0) throw new Error("Impossibile eliminare: la categoria contiene ancora ricette.");
    },
    async aggiungiCategoria({ nome, icona }) {
      const { data, error } = await sb.from("categories").insert({ nome, icona }).select("id,nome,icona,ordine").single();
      if (error && /duplicate|unique/i.test(error.message)) throw new Error("Esiste già una categoria con questo nome.");
      err(error);
      return data;
    },
    async elimina(id) {
      const { error, count } = await sb.from("recipes").delete({ count: "exact" }).eq("id", id);
      err(error);
      if (count === 0) throw new Error("Non hai i permessi per eliminare questa ricetta.");
    },
    async utente() {
      const { data } = await sb.auth.getSession();
      return data.session?.user || null;
    },
    async isEditor() {
      const { data, error } = await sb.rpc("is_editor");
      return !error && data === true;
    },
    async accedi(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      err(error);
    },
    async esci() { await sb.auth.signOut(); },
    onAuth(cb) { sb.auth.onAuthStateChange(() => cb()); },
  };
}

function traduciErrore(msg = "") {
  const m = msg.toLowerCase();
  if (m.includes("invalid login")) return "Email o password non corretti.";
  if (m.includes("email not confirmed")) return "L'email non è ancora stata confermata.";
  if (m.includes("row-level security") || m.includes("permission") ||
      m.includes("cannot coerce") || m.includes("(or no) rows"))
    return "Non hai i permessi per salvare ricette (o la ricetta non esiste più).";
  if (m.includes("failed to fetch") || m.includes("network")) return "Connessione assente. Riprova.";
  return msg || "Si è verificato un errore.";
}

// ---------------------------------------------------------------- Demo
function creaDemo() {
  const KEY = "ricettario-demo-v4";
  const KEY_C = "ricettario-demo-categorie-v1";
  const KEY_U = "ricettario-demo-utente";
  let listeners = [];
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
  const leggi = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
  const scrivi = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* ignora */ } };
  let memoria = null;

  async function tutte() {
    if (memoria) return memoria;
    memoria = leggi();
    if (!memoria) {
      const res = await fetch("demo/ricette-demo.json");
      const base = res.ok ? await res.json() : [];
      memoria = base.map((r, i) => normalizza({ ...r, id: uid(), numero: r.numero ?? i + 1, creata_il: new Date().toISOString() }));
      scrivi(memoria);
    }
    return memoria;
  }
  let utente = (() => { try { return JSON.parse(localStorage.getItem(KEY_U)); } catch { return null; } })();

  return {
    async elenco() {
      return [...(await tutte())].sort((a, b) => a.titolo.localeCompare(b.titolo, "it"));
    },
    async salva(r) {
      const all = await tutte();
      const now = new Date().toISOString();
      let out;
      if (r.id) {
        const i = all.findIndex((x) => x.id === r.id);
        out = normalizza({ ...all[i], ...r, modificata_il: now, modificata_da: utente?.email });
        all[i] = out;
      } else {
        const numero = Math.max(0, ...all.map((x) => x.numero || 0)) + 1;
        out = normalizza({ ...r, id: uid(), numero, creata_il: now, modificata_il: now, modificata_da: utente?.email });
        all.push(out);
      }
      scrivi(all);
      return out;
    },
    async categorie() {
      let c = null;
      try { c = JSON.parse(localStorage.getItem(KEY_C)); } catch { /* ignora */ }
      return [...(c || CATEGORIE_BASE)].sort(ordinaCat);
    },
    async eliminaCategoria(id) {
      if ((await tutte()).some((r) => r.categoria_id === id)) throw new Error("Impossibile eliminare: la categoria contiene ancora ricette.");
      const c = (await this.categorie()).filter((x) => x.id !== id);
      try { localStorage.setItem(KEY_C, JSON.stringify(c)); } catch { /* ignora */ }
    },
    async aggiungiCategoria({ nome, icona }) {
      const c = await this.categorie();
      if (c.some((x) => x.nome.toLowerCase() === nome.toLowerCase())) throw new Error("Esiste già una categoria con questo nome.");
      const nuova = { id: Math.max(0, ...c.map((x) => x.id)) + 1, nome, icona, ordine: 100 };
      c.push(nuova);
      try { localStorage.setItem(KEY_C, JSON.stringify(c)); } catch { /* ignora */ }
      return nuova;
    },
    async elimina(id) {
      memoria = (await tutte()).filter((x) => x.id !== id);
      scrivi(memoria);
    },
    async utente() { return utente; },
    async isEditor() { return !!utente; },
    async accedi(email, password) {
      if (!email || !password) throw new Error("Inserisci email e password.");
      utente = { email };
      try { localStorage.setItem(KEY_U, JSON.stringify(utente)); } catch { /* ignora */ }
      listeners.forEach((f) => f());
    },
    async esci() {
      utente = null;
      try { localStorage.removeItem(KEY_U); } catch { /* ignora */ }
      listeners.forEach((f) => f());
    },
    onAuth(cb) { listeners.push(cb); },
  };
}

export const db = DEMO ? creaDemo() : await creaSupabase();
