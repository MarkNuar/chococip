#!/usr/bin/env python3
"""
Converte le ricette PDF (stile "Ricetta / Ingredienti / Preparazione / Note")
in un file SQL da incollare nel SQL Editor di Supabase.

Uso:
    pip install pdfplumber
    python importa_pdf.py CARTELLA_PDF  [-o ricette.sql] [--json ricette.json]

La categoria si legge dal primo numero nel nome del file ed è l'id della categoria
nel database: 1 = Torte, 2 = Dolcetti, 3 = Basi, 4 = Farce, 5 = Toppings
(le categorie aggiunte dal sito hanno id 6, 7, …: si vedono in Supabase → Table Editor → categories).
Rieseguire lo script è sicuro: le ricette già importate (stesso nome file)
vengono aggiornate, non duplicate.
"""
import argparse, json, re, sys
from pathlib import Path

import pdfplumber

CATEGORIE = {1: "Torte", 2: "Dolcetti", 3: "Basi", 4: "Farce", 5: "Toppings"}  # solo per il riepilogo
HEADINGS = {"Ricetta", "Ingredienti", "Preparazione"}


def categoria_da_nome(nome: str):
    """Id categoria dal numero iniziale: "2 Pancakes.pdf", "2_Pancakes.pdf"."""
    m = re.search(r"(?:^|[-_ ])(\d+)_", nome) or re.match(r"(\d+)", nome)
    return int(m.group(1)) if m else None


def righe(words, tol=4):
    """Raggruppa le parole in righe (per coordinata verticale)."""
    out = []
    for w in sorted(words, key=lambda w: (w["top"], w["x0"])):
        if out and abs(out[-1]["top"] - w["top"]) <= tol:
            out[-1]["words"].append(w)
        else:
            out.append({"top": w["top"], "words": [w]})
    for r in out:
        r["words"].sort(key=lambda w: w["x0"])
        r["x0"] = r["words"][0]["x0"]
    return out


def testo(ws):
    s = " ".join(w["text"] for w in ws)
    s = re.sub(r"\s+’\s*", "’", s)          # d ’ olio -> d’olio
    s = re.sub(r"\s+([,.;:])", r"\1", s)
    return s.strip()


def ingrediente(s):
    parts = re.split(r"\s*[–—]\s*|\s+-\s+", s, maxsplit=1)
    if len(parts) == 2 and parts[0].strip():
        return {"nome": parts[0].strip(), "quantita": parts[1].strip()}
    m = re.match(r"^(\D+?)\s+([\d?].*)$", s.strip())   # "Caffè 4 tazzine", "Biscotti ?"
    if m:
        return {"nome": m.group(1).strip(), "quantita": m.group(2).strip()}
    return {"nome": s.strip(), "quantita": ""}


def leggi(pdf_path: Path):
    page = pdfplumber.open(pdf_path).pages[0]
    words = page.extract_words(extra_attrs=["size"])
    mid = page.width / 2

    def head(t):
        c = [w for w in words if w["text"] == t]
        return c[0]["top"] if c else None

    y_ricetta = head("Ricetta") or 0
    y_ingr = head("Ingredienti")
    y_prep = head("Preparazione")
    note_w = [w for w in words if w["text"] == "Note" and w["top"] > (y_prep or 0)]
    y_note = note_w[0]["top"] if note_w else page.height
    porz_w = [w for w in words if w["text"] == "Porzioni"]
    if not (y_ingr and y_prep):
        raise ValueError("struttura non riconosciuta (mancano Ingredienti/Preparazione)")

    corpo = [w for w in words if w["text"] not in HEADINGS and w["size"] < 30
             and w["text"] not in ("Porzioni", "Note") and w["text"] != "0"]

    # Titolo
    titolo = testo([w for w in corpo if y_ricetta < w["top"] < y_ingr - 5])

    # Ingredienti (due colonne) + porzioni
    zona = [w for w in corpo if y_ingr + 5 < w["top"] < y_prep - 5]
    porzioni = ""
    if porz_w:
        pw = porz_w[0]
        riga_p = [w for w in zona if abs(w["top"] - pw["top"]) < 5 and w["x0"] > pw["x1"]]
        porzioni = testo(riga_p)
        zona = [w for w in zona if w not in riga_p]
    sinistra = [r for r in righe([w for w in zona if w["x0"] < mid])]
    destra = [r for r in righe([w for w in zona if w["x0"] >= mid])]
    ingredienti = [ingrediente(testo(r["words"])) for r in sinistra + destra]

    # Preparazione: righe numerate, le righe senza numero continuano la precedente
    passi = []
    for r in righe([w for w in corpo if y_prep + 5 < w["top"] < y_note - 5]):
        t = testo(r["words"])
        # "3. Testo" oppure "3 Testo" (numero senza punto, seguito da maiuscola)
        m = re.match(r"^\d{1,2}[.)]\s*(.*)", t) or re.match(r"^\d{1,2}\s+([A-ZÀ-Ý(].*)", t)
        if m or not passi:
            passi.append(m.group(1) if m else t)
        else:
            passi[-1] += " " + t

    note = ""
    for r in righe([w for w in corpo if w["top"] >= y_note - 5]):
        t = testo(r["words"])
        # una riga che inizia con la maiuscola è una nuova nota, altrimenti continua la precedente
        note += ("\n" if t[:1].isupper() else " ") + t if note else t

    cat = categoria_da_nome(pdf_path.name)
    # nome file originale senza eventuale prefisso di upload
    sorgente = re.sub(r"^[0-9a-f]{8}-", "", pdf_path.name)
    return {
        "titolo": titolo,
        "categoria_id": cat,
        "porzioni": porzioni,
        "ingredienti": ingredienti,
        "passi": passi,
        "note": note,
        "file_origine": sorgente,
    }


def sql_str(s):
    return "'" + s.replace("'", "''") + "'"


def to_sql(ricette):
    out = ["-- Generato da importa_pdf.py", ""]
    for r in ricette:
        cat = str(r["categoria_id"]) if r["categoria_id"] else "null"
        passi = "ARRAY[" + ",".join(sql_str(p) for p in r["passi"]) + "]::text[]"
        out.append(
            "insert into public.recipes (titolo, categoria_id, porzioni, ingredienti, passi, note, file_origine) values ("
            f"{sql_str(r['titolo'])}, {cat}, {sql_str(r['porzioni'])}, "
            f"{sql_str(json.dumps(r['ingredienti'], ensure_ascii=False))}::jsonb, "
            f"{passi}, {sql_str(r['note'])}, {sql_str(r['file_origine'])})\n"
            "on conflict (file_origine) do update set titolo = excluded.titolo, categoria_id = excluded.categoria_id, "
            "porzioni = excluded.porzioni, ingredienti = excluded.ingredienti, passi = excluded.passi, "
            "note = excluded.note;"
        )
    return "\n".join(out) + "\n"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cartella", help="cartella (o singolo file) con i PDF")
    ap.add_argument("-o", "--out", default="ricette.sql")
    ap.add_argument("--json", help="salva anche un JSON (per la modalità demo)")
    a = ap.parse_args()
    p = Path(a.cartella)
    files = [p] if p.is_file() else sorted(p.glob("*.pdf"))
    ricette, errori = [], []
    for f in files:
        try:
            r = leggi(f)
            ricette.append(r)
            print(f"ok  {f.name}: {r['titolo']}  [{CATEGORIE.get(r['categoria_id'], r['categoria_id']) or 'senza categoria'}]  "
                  f"{len(r['ingredienti'])} ingr., {len(r['passi'])} passi")
        except Exception as e:  # noqa
            errori.append(f.name)
            print(f"ERR {f.name}: {e}", file=sys.stderr)
    for i, r in enumerate(ricette, 1):
        r["numero"] = i   # solo per la demo: su Supabase il numero lo assegna il database
    Path(a.out).write_text(to_sql(ricette), encoding="utf-8")
    if a.json:
        Path(a.json).write_text(json.dumps(ricette, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\n{len(ricette)} ricette -> {a.out}" + (f"  ({len(errori)} errori: {errori})" if errori else ""))


if __name__ == "__main__":
    main()
