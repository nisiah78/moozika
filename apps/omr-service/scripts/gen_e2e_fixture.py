"""Génère, pour un nom de fixture donné, le JSON `{header, voices, warnings}`
attendu par le frontend (même forme que `POST /musicxml/parse`, cf. `app/main.py`)
— sans passer par FastAPI/HTTP (`app.solfa` est stdlib pure, aucune dépendance
à installer). Sert uniquement à générer les fixtures e2e Playwright du
frontend (`apps/frontend/e2e/fixtures/*.json`), jamais appelé en test/CI.

Usage (depuis apps/omr-service) :
    PYTHONPATH=. python3 scripts/gen_e2e_fixture.py <nom-fixture> > /tmp/out.json
"""

import json
import sys

from app.solfa import parse_solfa, to_musicxml_multi
from app.solfa.to_solfa import to_solfa

FIXTURES = {
    # SATB simple, 2 mesures 4/4 — sert de fixture d'écran de base pour les
    # deux modes de rendu (mode=solfa -> SolfaScore, mode=score -> StaffEditor,
    # ScoreViewer consomme le même ScoreResult dans les deux cas).
    "basic-satb": {
        "title": "Fixture SATB de base",
        "tonic": "C",
        "voices": [
            {"part_name": "Soprano", "notation": "d : r : m : f | s : l : t : d'"},
            {"part_name": "Alto", "notation": "l, : t, : d : r | m : f : s : l"},
            {"part_name": "Tenor", "notation": "f, : s, : l, : t, | d : r : m : f"},
            {"part_name": "Bass", "notation": "d, : d, : d, : d, | d, : d, : d, : d,"},
        ],
    },
    # Régression : mesure dense (dernier temps subdivisé en 4) + long mot de
    # paroles sur ce même temps — reproduit le bug corrigé (retour à la ligne
    # interdit dans .solfa-note-input/.solfa-lyric-input à l'impression,
    # cf. docs/error.pdf et globals.css @media print).
    "dense-lyrics-print-overflow": {
        "title": "Régression — mesure dense + parole longue",
        "tonic": "C",
        "voices": [
            {
                "part_name": "Soprano",
                "notation": "d : d : s : m,.f,.s,.l, | l : l : s : -",
                "lyrics": "Re- : gi- : na : supercalifragilisticexpialidocieusement | coe- : li, : lae- : tare",
            },
        ],
    },
}


def build_fixture(name: str) -> dict:
    spec = FIXTURES[name]
    models = [
        parse_solfa(
            v["notation"],
            tonic=spec["tonic"],
            part_name=v["part_name"],
            lyrics=v.get("lyrics"),
        )
        for v in spec["voices"]
    ]
    first = models[0]
    header = {
        "title": spec["title"],
        "composer": "",
        "work": "",
        "tonic": first.tonic,
        "mode": first.mode,
        "fifths": first.fifths,
        "beats": first.beats,
        "beatType": first.beat_type,
        "tempo": first.tempo,
    }
    voices = [
        {"name": m.part_name, "notation": to_solfa(m), "model": m.to_dict()}
        for m in models
    ]
    musicxml = to_musicxml_multi(models, title=spec["title"])
    return {"header": header, "voices": voices, "warnings": [], "musicxml": musicxml}


def main() -> None:
    if len(sys.argv) != 2 or sys.argv[1] not in FIXTURES:
        names = ", ".join(FIXTURES)
        print(f"usage: gen_e2e_fixture.py <{names}>", file=sys.stderr)
        raise SystemExit(1)
    json.dump(build_fixture(sys.argv[1]), sys.stdout, ensure_ascii=False, indent=2)
    sys.stdout.write("\n")


if __name__ == "__main__":
    main()
