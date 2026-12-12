import { db, DEMO } from "./data.js";
import { icon, hydrateIcons } from "./icons.js";

const CFG = window.RICETTARIO_CONFIG || {};
const NOME_SITO = CFG.titolo || "Ricettario";

// Categorie fisse (dal numero iniziale del nome file PDF). Sono normali tag.
const CATEGORIE = [
  { tag: "Torte", icon: "torta" },
  { tag: "Dolcetti", icon: "pasticcino" },
  { tag: "Basi", icon: "base" },
  { tag: "Farce", icon: "farcitura" },
  { tag: "Toppings", icon: "copertura" },
];
const CAT_SET = new Set(CATEGORIE.map((c) => c.tag.toLowerCase()));

const app = document.getElementById("app");
const stato = { ricette: [], caricato: false, errore: null, utente: null, editor: false };
let editorSporco = false;
let ultimoHash = location.hash;
let ignoraProssimo = false;

// ------------------------------------------------------------ utilità
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
// Link leggibili e stabili: "#/r/biscotti-al-burro-12" (nome + numero univoco).
// Conta solo il numero finale: se il nome cambia, i link vecchi funzionano ancora.
const slug = (s) => norm(s).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "ricetta";
const chiave = (r) => (r.numero != null ? `${slug(r.titolo)}-${r.numero}` : encodeURIComponent(r.id));
const linkRicetta = (r) => `#/r/${chiave(r)}`;
const linkModifica = (r) => `#/modifica/${chiave(r)}`;
function trovaRicetta(param) {
  const p = decodeURIComponent(param || "");
  const m = p.match(/(?:^|-)(\d+)$/);
  return (m && stato.ricette.find((x) => String(x.numero) === m[1]))
    || stato.ricette.find((x) => String(x.id) === p) || null;
}
const iconaRicetta = (r) => (CATEGORIE.find((c) => r.tags.some((t) => norm(t) === norm(c.tag))) || {}).icon || "ciambella";

function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove("show"), 2600);
}

function vai(hash) {
  if (location.hash === hash) route(); else location.hash = hash;
}

function parseHash() {
  const h = location.hash.replace(/^#/, "") || "/";
  const [path, qs] = h.split("?");
  return { parti: path.split("/").filter(Boolean), params: new URLSearchParams(qs || "") };
}

function tuttiTag() {
  const conta = new Map();
  for (const r of stato.ricette) for (const t of r.tags) {
    const k = norm(t);
    const e = conta.get(k) || { tag: t, n: 0 };
    e.n++;
    conta.set(k, e);
  }
  return conta;
}

function formatData(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });
}

// ------------------------------------------------------------ porzioni
const NUM = /(\d+(?:[.,]\d+)?)/;
function leggiPorzioni(s) {
  const m = String(s || "").match(NUM);
  if (!m) return null;
  const n = parseFloat(m[1].replace(",", "."));
  if (!n) return null;
  const cm = /^\s*cm\b/i.test(s.slice(m.index + m[1].length)); // es. "stampo da 24 cm"
  return {
    n, cm,
    prima: s.slice(0, m.index),
    dopo: s.slice(m.index + m[1].length),
    passo: cm ? 2 : n >= 50 ? 10 : n >= 20 ? 5 : 1,
  };
}
function fmt(v) {
  const r = v >= 20 ? Math.round(v) : Math.round(v * 10) / 10;
  return r.toLocaleString("it-IT", { maximumFractionDigits: 1 });
}
function scalaQuantita(q, f) {
  if (f === 1 || !q) return q;
  return q.replace(/\d+(?:[.,]\d+)?/g, (x) => fmt(parseFloat(x.replace(",", ".")) * f));
}

// ------------------------------------------------------------ barra in alto
function aggiornaTop() {
  const nav = document.getElementById("top-actions");
  const fab = document.getElementById("fab");
  if (stato.utente) {
    nav.innerHTML = `
      ${stato.editor ? `<a class="btn-top" href="#/nuova">${icon("matita")}<span>Nuova ricetta</span></a>` : ""}
      <button class="btn-top" id="esci" title="Esci (${esc(stato.utente.email)})">${icon("esci")}<span>Esci</span></button>`;
    nav.querySelector("#esci").onclick = async () => {
      await db.esci();
      toast("Sei uscita/o dall'account.");
    };
  } else {
    nav.innerHTML = `<a class="btn-top quiet" href="#/accedi">${icon("utente")}<span>Accedi</span></a>`;
  }
  const p = parseHash().parti[0];
  fab.hidden = !(stato.editor && p !== "nuova" && p !== "modifica");
}

async function aggiornaUtente() {
  stato.utente = await db.utente();
  stato.editor = stato.utente ? await db.isEditor() : false;
  aggiornaTop();
}

// ------------------------------------------------------------ router
async function route() {
  const { parti, params } = parseHash();
  aggiornaTop();
  window.scrollTo(0, 0);
  if (!stato.caricato && !stato.errore && parti[0] !== "accedi") {
    app.innerHTML = `<p class="loading">Caricamento ricette…</p>`;
    await carica();
  }
  if (stato.errore && parti[0] !== "accedi") return vistaErrore();

  switch (parti[0]) {
    case undefined: return vistaHome(params);
    case "r": return vistaRicetta(parti[1]);
    case "nuova": return vistaEditor(null);
    case "modifica": return vistaEditor(parti[1]);
    case "accedi": return vistaAccedi(params);
    default: return vai("#/");
  }
}

async function carica() {
  try {
    stato.ricette = await db.elenco();
    stato.caricato = true;
    stato.errore = null;
  } catch (e) {
    stato.errore = e.message;
  }
}

function vistaErrore() {
  document.title = NOME_SITO;
  app.innerHTML = `<div class="card msg"><h2 class="script">Ops!</h2>
    <p>Non riesco a caricare le ricette: ${esc(stato.errore)}</p>
    <button class="btn" id="riprova">Riprova</button></div>`;
  app.querySelector("#riprova").onclick = () => { stato.errore = null; route(); };
}

// ------------------------------------------------------------ HOME
function vistaHome(params) {
  document.title = NOME_SITO;
  const selez = new Set((params.get("t") || "").split(",").filter(Boolean).map(norm));
  let testo = params.get("q") || "";
  const tags = tuttiTag();
  const altri = [...tags.entries()].filter(([k]) => !CAT_SET.has(k))
    .sort((a, b) => a[1].tag.localeCompare(b[1].tag, "it"));

  app.innerHTML = `
    <section class="home">
      <h1 class="script home-title">ChocoCip</h1>
      <label class="search">
        ${icon("cerca")}
        <input type="search" id="q" value="${esc(testo)}" placeholder="Cerca per nome, ingrediente o tag" autocomplete="off" enterkeyhint="search">
      </label>
      <div class="cats" role="group" aria-label="Categorie">
        <button class="cat" data-tutte aria-pressed="false">${icon("ciambella")}<span>Tutte</span><small>${stato.ricette.length}</small></button>
        ${CATEGORIE.map((c) => `
          <button class="cat" data-tag="${esc(c.tag)}" aria-pressed="false">
            ${icon(c.icon)}<span>${esc(c.tag)}</span><small>${tags.get(norm(c.tag))?.n || 0}</small>
          </button>`).join("")}
      </div>
      ${altri.length ? `
        <div class="tagcloud" role="group" aria-label="Altri tag">
          <span class="lbl">Tag</span>
          ${altri.map(([, v]) => `<button class="chip" data-tag="${esc(v.tag)}" aria-pressed="false">${esc(v.tag)} <small>${v.n}</small></button>`).join("")}
        </div>` : ""}
      <p class="count" id="count"></p>
      <div class="grid" id="grid"></div>
    </section>`;

  const qIn = app.querySelector("#q");

  const aggiornaUrl = () => {
    const p = new URLSearchParams();
    if (selez.size) p.set("t", [...selez].map((k) => tags.get(k)?.tag || k).join(","));
    if (testo) p.set("q", testo);
    const h = "#/" + (p.toString() ? "?" + p : "");
    history.replaceState(null, "", h);
    ultimoHash = h;
  };

  const disegna = () => {
    app.querySelectorAll("[data-tag]").forEach((b) => b.setAttribute("aria-pressed", selez.has(norm(b.dataset.tag))));
    app.querySelector("[data-tutte]").setAttribute("aria-pressed", selez.size === 0);
    const q = norm(testo);
    const lista = stato.ricette.filter((r) => {
      const rt = new Set(r.tags.map(norm));
      for (const s of selez) if (!rt.has(s)) return false;
      if (!q) return true;
      const hay = norm([r.titolo, r.tags.join(" "), r.ingredienti.map((i) => i.nome).join(" ")].join(" "));
      return q.split(/\s+/).every((w) => hay.includes(w));
    });
    app.querySelector("#count").textContent =
      lista.length === 1 ? "1 ricetta" : `${lista.length} ricette`;
    app.querySelector("#grid").innerHTML = lista.length ? lista.map((r) => `
      <a class="mini" href="${linkRicetta(r)}">
        ${icon(iconaRicetta(r), "mini-ic")}
        <span class="mini-body">
          <span class="mini-title">${esc(r.titolo)}</span>
          <span class="mini-meta">${r.porzioni ? esc(r.porzioni) + " · " : ""}${r.ingredienti.length} ingredienti</span>
          <span class="mini-tags">${r.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</span>
        </span>
      </a>`).join("") : `<p class="empty">Nessuna ricetta trovata.${stato.editor ? ` <a href="#/nuova">Aggiungine una</a>` : ""}</p>`;
  };

  app.querySelectorAll("[data-tag]").forEach((b) => b.addEventListener("click", () => {
    const k = norm(b.dataset.tag);
    if (selez.has(k)) selez.delete(k);
    else {
      if (CAT_SET.has(k)) for (const c of CAT_SET) selez.delete(c); // una categoria alla volta
      selez.add(k);
    }
    aggiornaUrl(); disegna();
  }));
  app.querySelector("[data-tutte]").addEventListener("click", () => { selez.clear(); aggiornaUrl(); disegna(); });
  qIn.addEventListener("input", () => { testo = qIn.value; aggiornaUrl(); disegna(); });
  qIn.addEventListener("keydown", (e) => { if (e.key === "Enter") qIn.blur(); });

  disegna();
}

// ------------------------------------------------------------ RICETTA
function testataCard() {
  return `
    <div class="card-head" aria-hidden="true">
      <span class="fiore">✻</span><span class="ricetta-label">Ricetta</span><span class="fiore">✻</span>
    </div>`;
}

function vistaRicetta(id) {
  const r = trovaRicetta(id);
  if (!r) {
    app.innerHTML = `<div class="card msg"><h2 class="script">Ricetta non trovata</h2>
      <p><a href="#/">Torna a tutte le ricette</a></p></div>`;
    return;
  }
  document.title = `${r.titolo} · ${NOME_SITO}`;
  // indirizzo canonico (es. dopo un cambio di nome)
  if (location.hash !== linkRicetta(r)) { history.replaceState(null, "", linkRicetta(r)); ultimoHash = location.hash; }
  const P = leggiPorzioni(r.porzioni);

  app.innerHTML = `
    <div class="toolbar no-print">
      <a class="btn ghost" href="#/" id="indietro">${icon("indietro")}<span>Ricette</span></a>
      <span class="spacer"></span>
      <button class="btn ghost" id="condividi" aria-label="Condividi">${icon("condividi")}<span>Condividi</span></button>
      <button class="btn ghost" id="stampa" aria-label="Stampa">${icon("stampa")}<span>Stampa</span></button>
      ${stato.editor ? `<a class="btn" href="${linkModifica(r)}">${icon("matita")}<span>Modifica</span></a>` : ""}
    </div>
    <article class="card recipe">
      ${testataCard()}
      <span class="deco deco-tl" data-icon="biscotto"></span>
      <span class="deco deco-tr" data-icon="pasticcino"></span>
      <h1 class="titolo">${esc(r.titolo)}</h1>

      <h2 class="sez">${icon("cioccolato", "sez-ic")}<span>Ingredienti</span>${icon("cioccolato", "sez-ic")}</h2>
      <ul class="ingr" id="ingr"></ul>
      <div class="porzioni">
        <span class="lbl">Porzioni</span>
        ${P ? `
          <span class="scaler">
            <button type="button" class="sc-btn no-print" data-d="-1" aria-label="Diminuisci">${icon("meno")}</button>
            <span class="sc-val">${esc(P.prima)}<input id="porz" type="number" inputmode="decimal" min="1" step="${P.passo}" value="${P.n}" aria-label="Porzioni"><span id="porz-dopo">${esc(P.dopo)}</span></span>
            <button type="button" class="sc-btn no-print" data-d="1" aria-label="Aumenta">${icon("piu")}</button>
            <button type="button" class="sc-reset no-print" id="reset" hidden>ripristina</button>
          </span>` : `<span class="riga">${esc(r.porzioni) || "&nbsp;"}</span>`}
      </div>
      <p class="sc-hint no-print" id="sc-hint" hidden></p>

      <h2 class="sez">${icon("posate", "sez-ic")}<span>Preparazione</span>${icon("posate", "sez-ic")}</h2>
      <ol class="passi">
        ${r.passi.map((p) => `<li>${esc(p)}</li>`).join("")}
      </ol>

      <div class="note">
        <span class="lbl">Note</span>
        <p class="riga">${esc(r.note) || "&nbsp;"}</p>
      </div>
      <span class="deco deco-bl" data-icon="ciambella"></span>
    </article>
    ${r.tags.length ? `<div class="recipe-tags no-print">${r.tags.map((t) =>
      `<a class="chip" href="#/?t=${encodeURIComponent(t)}">${esc(t)}</a>`).join("")}</div>` : ""}
    ${r.modificata_il ? `<p class="meta no-print">Ultima modifica: ${formatData(r.modificata_il)}${r.modificata_da ? " · " + esc(r.modificata_da) : ""}</p>` : ""}`;
  hydrateIcons(app);

  const ul = app.querySelector("#ingr");
  const disegnaIngr = (f) => {
    ul.innerHTML = r.ingredienti.map((i) => {
      if (!i.quantita && /:\s*$/.test(i.nome)) return `<li class="sotto">${esc(i.nome)}</li>`;
      const q = scalaQuantita(i.quantita, f);
      return `<li><span>${esc(i.nome)}${q ? ` – <b class="${f !== 1 ? "scaled" : ""}">${esc(q)}</b>` : ""}</span></li>`;
    }).join("");
  };
  disegnaIngr(1);

  if (P) {
    const inp = app.querySelector("#porz");
    const reset = app.querySelector("#reset");
    const hint = app.querySelector("#sc-hint");
    const MIN = 1;
    const meno = app.querySelector('.sc-btn[data-d="-1"]');
    const applica = () => {
      const v = parseFloat(String(inp.value).replace(",", "."));
      if (!(v > 0)) return;
      const f = P.cm ? (v / P.n) ** 2 : v / P.n;
      disegnaIngr(f);
      // scala gli altri numeri ("o 12 monoporzioni") ma non le misure dello stampo ("da 21 cm")
      app.querySelector("#porz-dopo").textContent = P.cm ? P.dopo
        : P.dopo.replace(/\d+(?:[.,]\d+)?(?!\s*cm\b)(?![\d.,])/gi, (x) => fmt(parseFloat(x.replace(",", ".")) * f));
      reset.hidden = f === 1;
      meno.disabled = v <= MIN;  // minimo: 1
      hint.hidden = f === 1;
      hint.textContent = P.cm
        ? `Dosi ricalcolate per uno stampo da ${fmt(v)} cm (in base alla superficie, ×${fmt(f)}). Tempi di cottura da verificare.`
        : `Dosi ricalcolate ×${fmt(f)}.`;
      inp.style.width = `${Math.max(2, String(inp.value).length + 0.5)}ch`;
    };
    app.querySelectorAll(".sc-btn").forEach((b) => b.onclick = () => {
      const v = parseFloat(inp.value) || P.n;
      inp.value = Math.max(MIN, v + Number(b.dataset.d) * P.passo);
      applica();
    });
    inp.addEventListener("input", applica);
    reset.onclick = () => { inp.value = P.n; applica(); };
    applica();
  }

  app.querySelector("#stampa").onclick = () => window.print();
  app.querySelector("#condividi").onclick = async () => {
    const url = location.href.split("#")[0] + linkRicetta(r);
    if (navigator.share) {
      try { await navigator.share({ title: r.titolo, text: `${r.titolo} · ${NOME_SITO}`, url }); } catch { /* annullato */ }
      return;
    }
    try { await navigator.clipboard.writeText(url); toast("Link copiato!"); }
    catch { prompt("Copia il link della ricetta:", url); }
  };
  app.querySelector("#indietro").onclick = (e) => {
    if (sessionStorage.getItem("ricettario-nav")) { // torna alla lista con i filtri di prima
      e.preventDefault(); history.back();
    }
  };
}

// ------------------------------------------------------------ ACCEDI
function vistaAccedi(params) {
  document.title = `Accedi · ${NOME_SITO}`;
  const ritorno = params.get("ritorno") || "#/";
  if (stato.utente && stato.editor) return vai(ritorno);
  app.innerHTML = `
    <form class="card login" id="f" novalidate>
      ${testataCard()}
      <h1 class="titolo">Accedi</h1>
      <p class="hint">Serve solo per aggiungere o modificare le ricette.${DEMO ? " <br><b>Modalità demo:</b> qualsiasi email e password vanno bene." : ""}</p>
      ${stato.utente && !stato.editor ? `<p class="errore">L'account ${esc(stato.utente.email)} non è abilitato a modificare le ricette.</p>` : ""}
      <label class="campo"><span class="lbl">Email</span>
        <input type="email" name="email" autocomplete="username" required inputmode="email"></label>
      <label class="campo"><span class="lbl">Password</span>
        <input type="password" name="password" autocomplete="current-password" required></label>
      <p class="errore" id="err" hidden></p>
      <div class="actions"><button class="btn" type="submit">Accedi</button>
        <a class="btn ghost" href="#/">Annulla</a></div>
    </form>`;
  const f = app.querySelector("#f");
  f.onsubmit = async (e) => {
    e.preventDefault();
    const err = f.querySelector("#err");
    const btn = f.querySelector("button[type=submit]");
    err.hidden = true; btn.disabled = true; btn.textContent = "Accesso…";
    try {
      await db.accedi(f.email.value.trim(), f.password.value);
      await aggiornaUtente();
      if (!stato.editor) throw new Error("Questo account non è abilitato a modificare le ricette.");
      toast("Benvenuta/o!");
      vai(ritorno);
    } catch (ex) {
      err.textContent = ex.message; err.hidden = false;
      btn.disabled = false; btn.textContent = "Accedi";
    }
  };
  f.email.focus();
}

// ------------------------------------------------------------ EDITOR
function vistaEditor(id) {
  if (!stato.editor) return vai(`#/accedi?ritorno=${encodeURIComponent(location.hash)}`);
  const orig = id ? trovaRicetta(id) : null;
  if (id && !orig) return vai("#/");
  document.title = `${orig ? "Modifica" : "Nuova ricetta"} · ${NOME_SITO}`;

  const b = orig ? structuredClone(orig) : { titolo: "", tags: [], porzioni: "", ingredienti: [], passi: [], note: "" };
  if (!b.ingredienti.length) b.ingredienti.push({ nome: "", quantita: "" });
  if (!b.passi.length) b.passi.push("");
  editorSporco = false;
  const sporca = () => { editorSporco = true; };
  const esistenti = tuttiTag();

  app.innerHTML = `
    <form class="card editor" id="f" novalidate>
      ${testataCard()}
      <input class="titolo titolo-in" name="titolo" value="${esc(b.titolo)}" placeholder="Nome della ricetta" required aria-label="Nome della ricetta">

      <div class="ed-blocco">
        <span class="lbl">Categoria</span>
        <div class="cats small" id="ed-cats">
          ${CATEGORIE.map((c) => `<button type="button" class="cat" data-cat="${esc(c.tag)}">${icon(c.icon)}<span>${esc(c.tag)}</span></button>`).join("")}
        </div>
        <span class="lbl">Altri tag</span>
        <div class="tag-input" id="tag-box">
          <span id="tag-chips"></span>
          <input id="tag-in" list="tag-list" placeholder="aggiungi tag…" enterkeyhint="done" autocomplete="off">
        </div>
        <datalist id="tag-list">
          ${[...esistenti.values()].filter((v) => !CAT_SET.has(norm(v.tag))).map((v) => `<option value="${esc(v.tag)}">`).join("")}
        </datalist>
      </div>

      <h2 class="sez">${icon("cioccolato", "sez-ic")}<span>Ingredienti</span>${icon("cioccolato", "sez-ic")}</h2>
      <div id="ed-ingr" class="ed-righe"></div>
      <button type="button" class="btn ghost add" id="add-ingr">+ Ingrediente</button>
      <p class="hint">Puoi scrivere «Farina – 100 g» nel nome: verrà diviso da solo.</p>

      <div class="porzioni">
        <label class="lbl" for="porzioni">Porzioni</label>
        <input id="porzioni" class="riga-in" name="porzioni" value="${esc(b.porzioni)}" placeholder="es. 15 pancakes, stampo da 24 cm">
      </div>

      <h2 class="sez">${icon("posate", "sez-ic")}<span>Preparazione</span>${icon("posate", "sez-ic")}</h2>
      <div id="ed-passi" class="ed-righe"></div>
      <button type="button" class="btn ghost add" id="add-passo">+ Passaggio</button>

      <div class="note">
        <label class="lbl" for="note">Note</label>
        <textarea id="note" class="riga-in" name="note" rows="2" placeholder="Consigli, varianti…">${esc(b.note)}</textarea>
      </div>

      <p class="errore" id="err" hidden></p>
      <div class="actions">
        <button class="btn" type="submit" id="salva">Salva</button>
        <a class="btn ghost" href="${orig ? linkRicetta(orig) : "#/"}">Annulla</a>
        ${orig ? `<span class="spacer"></span><button type="button" class="btn danger" id="elimina">Elimina</button>` : ""}
      </div>
    </form>`;

  const f = app.querySelector("#f");
  const autoAltezza = (ta) => { ta.style.height = "auto"; ta.style.height = ta.scrollHeight + "px"; };

  // --- tag
  const tagChips = app.querySelector("#tag-chips");
  const tagIn = app.querySelector("#tag-in");
  const haTag = (t) => b.tags.some((x) => norm(x) === norm(t));
  const disegnaTag = () => {
    app.querySelectorAll("[data-cat]").forEach((el) => el.setAttribute("aria-pressed", haTag(el.dataset.cat)));
    tagChips.innerHTML = b.tags.filter((t) => !CAT_SET.has(norm(t))).map((t) =>
      `<span class="chip on">${esc(t)}<button type="button" data-rm="${esc(t)}" aria-label="Rimuovi ${esc(t)}">${icon("x")}</button></span>`).join("");
    tagChips.querySelectorAll("[data-rm]").forEach((x) => x.onclick = () => {
      b.tags = b.tags.filter((t) => norm(t) !== norm(x.dataset.rm)); sporca(); disegnaTag();
    });
  };
  const aggiungiTag = (raw) => {
    for (let t of raw.split(",")) {
      t = t.replace(/\s+/g, " ").trim();
      if (!t || haTag(t)) continue;
      t = esistenti.get(norm(t))?.tag || CATEGORIE.find((c) => norm(c.tag) === norm(t))?.tag || t;
      b.tags.push(t); sporca();
    }
    disegnaTag();
  };
  app.querySelectorAll("[data-cat]").forEach((el) => el.onclick = () => {
    const t = el.dataset.cat;
    if (haTag(t)) b.tags = b.tags.filter((x) => norm(x) !== norm(t)); else b.tags.unshift(t);
    sporca(); disegnaTag();
  });
  tagIn.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === ",") { e.preventDefault(); aggiungiTag(tagIn.value); tagIn.value = ""; }
    else if (e.key === "Backspace" && !tagIn.value) {
      const altri = b.tags.filter((t) => !CAT_SET.has(norm(t)));
      if (altri.length) { b.tags = b.tags.filter((t) => t !== altri[altri.length - 1]); sporca(); disegnaTag(); }
    }
  });
  tagIn.addEventListener("change", () => { if (tagIn.value.trim()) { aggiungiTag(tagIn.value); tagIn.value = ""; } });
  tagIn.addEventListener("blur", () => { if (tagIn.value.trim()) { aggiungiTag(tagIn.value); tagIn.value = ""; } });
  app.querySelector("#tag-box").onclick = (e) => { if (e.target.id === "tag-box") tagIn.focus(); };

  // --- righe ingredienti
  const boxI = app.querySelector("#ed-ingr");
  const disegnaIngr = (focusIdx) => {
    boxI.innerHTML = b.ingredienti.map((i, k) => `
      <div class="ed-riga ingr-riga" data-k="${k}">
        <input class="riga-in nome" value="${esc(i.nome)}" placeholder="Ingrediente" aria-label="Ingrediente ${k + 1}">
        <input class="riga-in qta" value="${esc(i.quantita)}" placeholder="Quantità" aria-label="Quantità ${k + 1}">
        ${bottoniRiga(k, b.ingredienti.length)}
      </div>`).join("");
    boxI.querySelectorAll(".ed-riga").forEach((row) => {
      const k = +row.dataset.k;
      const [nome, qta] = row.querySelectorAll("input");
      nome.oninput = () => { b.ingredienti[k].nome = nome.value; sporca(); };
      qta.oninput = () => { b.ingredienti[k].quantita = qta.value; sporca(); };
      nome.onblur = () => {
        const m = nome.value.split(/\s*[–—]\s*|\s+-\s+/);
        if (m.length >= 2 && !qta.value.trim()) {
          b.ingredienti[k] = { nome: m[0].trim(), quantita: m.slice(1).join(" – ").trim() };
          nome.value = b.ingredienti[k].nome; qta.value = b.ingredienti[k].quantita;
        }
      };
      qta.onkeydown = (e) => {
        if (e.key === "Enter") { e.preventDefault(); b.ingredienti.splice(k + 1, 0, { nome: "", quantita: "" }); disegnaIngr(k + 1); }
      };
      collegaBottoni(row, b.ingredienti, k, disegnaIngr);
    });
    if (focusIdx != null) boxI.querySelectorAll(".nome")[focusIdx]?.focus();
  };

  // --- righe passaggi
  const boxP = app.querySelector("#ed-passi");
  const disegnaPassi = (focusIdx) => {
    boxP.innerHTML = b.passi.map((p, k) => `
      <div class="ed-riga passo-riga" data-k="${k}">
        <span class="num">${k + 1}.</span>
        <textarea class="riga-in" rows="1" placeholder="Descrivi il passaggio" aria-label="Passaggio ${k + 1}">${esc(p)}</textarea>
        ${bottoniRiga(k, b.passi.length)}
      </div>`).join("");
    boxP.querySelectorAll(".ed-riga").forEach((row) => {
      const k = +row.dataset.k;
      const ta = row.querySelector("textarea");
      autoAltezza(ta);
      ta.oninput = () => { b.passi[k] = ta.value; sporca(); autoAltezza(ta); };
      collegaBottoni(row, b.passi, k, disegnaPassi);
    });
    if (focusIdx != null) boxP.querySelectorAll("textarea")[focusIdx]?.focus();
  };

  function bottoniRiga(k, n) {
    return `<span class="riga-btns">
      <button type="button" data-a="su" ${k === 0 ? "disabled" : ""} aria-label="Sposta su">${icon("su")}</button>
      <button type="button" data-a="giu" ${k === n - 1 ? "disabled" : ""} aria-label="Sposta giù">${icon("giu")}</button>
      <button type="button" data-a="rm" aria-label="Rimuovi">${icon("x")}</button></span>`;
  }
  function collegaBottoni(row, arr, k, ridisegna) {
    row.querySelectorAll("[data-a]").forEach((btn) => btn.onclick = () => {
      const a = btn.dataset.a;
      if (a === "su" && k > 0) [arr[k - 1], arr[k]] = [arr[k], arr[k - 1]];
      else if (a === "giu" && k < arr.length - 1) [arr[k + 1], arr[k]] = [arr[k], arr[k + 1]];
      else if (a === "rm") arr.splice(k, 1);
      sporca(); ridisegna();
    });
  }

  app.querySelector("#add-ingr").onclick = () => { b.ingredienti.push({ nome: "", quantita: "" }); disegnaIngr(b.ingredienti.length - 1); };
  app.querySelector("#add-passo").onclick = () => { b.passi.push(""); disegnaPassi(b.passi.length - 1); };

  f.titolo.oninput = () => { b.titolo = f.titolo.value; sporca(); };
  f.porzioni.oninput = () => { b.porzioni = f.porzioni.value; sporca(); };
  const note = f.querySelector("#note");
  note.oninput = () => { b.note = note.value; sporca(); autoAltezza(note); };

  disegnaTag(); disegnaIngr(); disegnaPassi(); autoAltezza(note);

  // --- salva
  f.onsubmit = async (e) => {
    e.preventDefault();
    if (tagIn.value.trim()) { aggiungiTag(tagIn.value); tagIn.value = ""; }
    const err = app.querySelector("#err");
    const dati = {
      id: orig?.id,
      titolo: b.titolo.trim(),
      tags: b.tags,
      porzioni: b.porzioni.trim(),
      ingredienti: b.ingredienti.map((i) => ({ nome: i.nome.trim(), quantita: i.quantita.trim() })).filter((i) => i.nome || i.quantita),
      passi: b.passi.map((p) => p.trim()).filter(Boolean),
      note: b.note.trim(),
    };
    if (!dati.titolo) { err.textContent = "Inserisci il nome della ricetta."; err.hidden = false; f.titolo.focus(); return; }
    const btn = app.querySelector("#salva");
    btn.disabled = true; btn.textContent = "Salvataggio…"; err.hidden = true;
    try {
      const salvata = await db.salva(dati);
      const i = stato.ricette.findIndex((x) => x.id === salvata.id);
      if (i >= 0) stato.ricette[i] = salvata; else stato.ricette.push(salvata);
      stato.ricette.sort((a, z) => a.titolo.localeCompare(z.titolo, "it"));
      editorSporco = false;
      toast(orig ? "Ricetta aggiornata." : "Ricetta aggiunta.");
      vai(linkRicetta(salvata));
    } catch (ex) {
      err.textContent = ex.message; err.hidden = false;
      btn.disabled = false; btn.textContent = "Salva";
    }
  };

  const del = app.querySelector("#elimina");
  if (del) del.onclick = async () => {
    if (!confirm(`Eliminare definitivamente «${orig.titolo}»? L'operazione non si può annullare.`)) return;
    try {
      await db.elimina(orig.id);
      stato.ricette = stato.ricette.filter((x) => x.id !== orig.id);
      editorSporco = false;
      toast("Ricetta eliminata.");
      vai("#/");
    } catch (ex) {
      const err = app.querySelector("#err"); err.textContent = ex.message; err.hidden = false;
    }
  };

  if (!orig) f.titolo.focus();
}

// ------------------------------------------------------------ avvio
window.addEventListener("hashchange", () => {
  if (ignoraProssimo) { ignoraProssimo = false; return; }
  if (editorSporco && !confirm("Ci sono modifiche non salvate. Uscire comunque?")) {
    ignoraProssimo = true;
    location.hash = ultimoHash;
    return;
  }
  editorSporco = false;
  sessionStorage.setItem("ricettario-nav", "1");
  ultimoHash = location.hash;
  route();
});
window.addEventListener("beforeunload", (e) => { if (editorSporco) { e.preventDefault(); e.returnValue = ""; } });

document.getElementById("brand-name").textContent = NOME_SITO;

// Scroll massimo per la barra fissata su iOS (vedi "top-pin" in style.css).
{
  const top = document.querySelector(".top");
  const root = document.documentElement;
  let ultimo = -1;
  const misura = () => {
    const fine = Math.max(0, root.scrollHeight - root.clientHeight);
    if (fine !== ultimo) { ultimo = fine; top.style.setProperty("--pin-end", fine + "px"); }
  };
  misura();
  addEventListener("resize", misura);
  addEventListener("load", misura);
  if (window.ResizeObserver) new ResizeObserver(misura).observe(document.body);
}
document.getElementById("demo-banner").hidden = !DEMO;
hydrateIcons(document);
let avviato = false;
db.onAuth(async () => {
  if (!avviato) return;
  const prima = `${stato.utente?.email}|${stato.editor}`;
  await aggiornaUtente();
  if (prima === `${stato.utente?.email}|${stato.editor}`) return;
  const p = parseHash().parti[0];
  if (!stato.editor && (p === "nuova" || p === "modifica")) vai("#/");
  else if (p === "r" || p === undefined) route();
});
await aggiornaUtente();
avviato = true;
route();
