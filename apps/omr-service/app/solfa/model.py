"""Modèle de domaine : la représentation intermédiaire « facile à interpréter ».

C'est le pivot interne entre le sol-fa lu et n'importe quelle sortie
(MusicXML, affichage portée, playback...). Un `ScoreModel` sérialisé en JSON
est directement consommable par le frontend.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import List, Optional, Tuple


@dataclass
class Pitch:
    """Hauteur absolue, épelée correctement (step + altération + octave)."""
    step: str          # A..G (lettre anglo-saxonne, exigée par MusicXML)
    alter: int         # -1 bémol, 0 naturel, +1 dièse, ...
    octave: int        # octave scientifique (C4 = do central)
    syllable: str      # syllabe sol-fa d'origine (d, r, m, fe, s', ...)

    def to_dict(self) -> dict:
        return {
            "step": self.step,
            "alter": self.alter,
            "octave": self.octave,
            "syllable": self.syllable,
        }

    @classmethod
    def from_dict(cls, d: dict) -> "Pitch":
        return cls(
            step=str(d["step"]),
            alter=int(d.get("alter", 0)),
            octave=int(d["octave"]),
            syllable=str(d.get("syllable", "")),
        )


@dataclass
class NoteEl:
    """Une note ou un silence notés (durée exprimée en `divisions`)."""
    is_rest: bool
    duration: int          # en divisions (voir ScoreModel.divisions)
    note_type: str         # 'whole' | 'half' | 'quarter' | 'eighth' | '16th'
    dots: int
    pitch: Optional[Pitch] = None
    tie_start: bool = False
    tie_stop: bool = False
    lyric: Optional[str] = None   # syllabe/mot de parole sur cette note (couplet unique,
    # legacy — lu par `from_musicxml` (une portée n'a qu'un `<lyric>` par note pour l'instant)
    lyrics: List[Optional[str]] = field(default_factory=list)
    """Paroles multi-couplets sur cette note : `lyrics[i]` = texte du couplet i (0-based),
    None si ce couplet n'a rien sur cette note. Rempli par
    `Measure.sync_lyrics_to_notes` depuis `Measure.beat_lyrics` ; consommé par
    `musicxml._append_note` pour émettre un `<lyric number="i+1">` par couplet.
    Prioritaire sur `lyric` (legacy, couplet unique) quand non vide."""
    # --- détail expressif (optionnel, lu du MusicXML ; ne change pas la hauteur)
    articulations: List[str] = field(default_factory=list)  # staccato, accent...
    ornaments: List[str] = field(default_factory=list)      # trill, mordent, turn
    slur: Optional[str] = None        # 'start' | 'stop' | 'continue' (phrasé)
    fermata: bool = False
    grace: bool = False               # note d'agrément (durée nulle)
    chord_pitches: List[Pitch] = field(default_factory=list)  # notes d'un accord
    # Silence « placeholder » : un TEMPS est bien présent (le mètre le garantit)
    # mais l'OCR n'a pas su lire ce qu'il y avait dessus (note illisible / temps
    # perdu). À distinguer d'un vrai silence voulu → l'interface peut le surligner
    # pour correction manuelle. Toujours False hors chemin OCR bruité.
    uncertain: bool = False
    # Triolet MusicXML : (actual-notes, normal-notes), ex. (3, 2).
    time_modification: Optional[Tuple[int, int]] = None

    def to_dict(self) -> dict:
        d: dict = {
            "isRest": self.is_rest,
            "duration": self.duration,
            "type": self.note_type,
            "dots": self.dots,
            "pitch": self.pitch.to_dict() if self.pitch else None,
            "tieStart": self.tie_start,
            "tieStop": self.tie_stop,
        }
        if self.lyric is not None:
            d["lyric"] = self.lyric
        if self.lyrics:
            d["lyrics"] = list(self.lyrics)
        if self.articulations:
            d["articulations"] = self.articulations
        if self.ornaments:
            d["ornaments"] = self.ornaments
        if self.slur is not None:
            d["slur"] = self.slur
        if self.fermata:
            d["fermata"] = True
        if self.grace:
            d["grace"] = True
        if self.chord_pitches:
            d["chordPitches"] = [p.to_dict() for p in self.chord_pitches]
        if self.uncertain:
            d["uncertain"] = True
        if self.time_modification is not None:
            d["timeModification"] = {
                "actualNotes": self.time_modification[0],
                "normalNotes": self.time_modification[1],
            }
        return d

    @classmethod
    def from_dict(cls, d: dict) -> "NoteEl":
        pitch_raw = d.get("pitch")
        chord_raw = d.get("chordPitches") or []
        tm_raw = d.get("timeModification")
        tm = None
        if isinstance(tm_raw, dict):
            tm = (int(tm_raw["actualNotes"]), int(tm_raw["normalNotes"]))
        return cls(
            is_rest=bool(d.get("isRest", False)),
            duration=int(d.get("duration", 0)),
            note_type=str(d.get("type", "quarter")),
            dots=int(d.get("dots", 0)),
            pitch=Pitch.from_dict(pitch_raw) if isinstance(pitch_raw, dict) else None,
            tie_start=bool(d.get("tieStart", False)),
            tie_stop=bool(d.get("tieStop", False)),
            lyric=d.get("lyric"),
            lyrics=list(d.get("lyrics") or []),
            articulations=list(d.get("articulations") or []),
            ornaments=list(d.get("ornaments") or []),
            slur=d.get("slur"),
            fermata=bool(d.get("fermata", False)),
            grace=bool(d.get("grace", False)),
            chord_pitches=[Pitch.from_dict(p) for p in chord_raw if isinstance(p, dict)],
            uncertain=bool(d.get("uncertain", False)),
            time_modification=tm,
        )


@dataclass
class Direction:
    """Indication à durée nulle attachée à une position dans la mesure
    (nuance, soufflet, texte, tempo, pédale)."""
    offset_divisions: int
    kind: str                 # 'dynamics' | 'wedge' | 'words' | 'metronome' | 'pedal'
    value: str                # 'f','p','crescendo','rall.','Andante','75'...
    placement: Optional[str] = None   # 'above' | 'below'
    staff: Optional[int] = None
    number: Optional[int] = None      # appariement des spans (soufflet/pédale)

    def to_dict(self) -> dict:
        d: dict = {
            "offset": self.offset_divisions,
            "kind": self.kind,
            "value": self.value,
        }
        if self.placement is not None:
            d["placement"] = self.placement
        if self.staff is not None:
            d["staff"] = self.staff
        if self.number is not None:
            d["number"] = self.number
        return d


@dataclass
class Harmony:
    """Symbole d'accord (root/kind/bass) attaché à une position dans la mesure."""
    offset_divisions: int
    root: str                 # 'C', 'F#', 'Bb'...
    kind: str                 # 'major','minor','dominant','major-seventh'...
    bass: Optional[str] = None

    def to_dict(self) -> dict:
        d: dict = {"offset": self.offset_divisions, "root": self.root, "kind": self.kind}
        if self.bass is not None:
            d["bass"] = self.bass
        return d


def _normalize_beat_lyrics(raw) -> List[List[Optional[str]]]:
    """Lit `beatLyrics` sous les DEUX formats JSON possibles et renvoie
    toujours `[couplet][temps]` (voir `Measure.beat_lyrics`).

    - nouveau format (imbriqué) : ``[["c1t0", ...], ["c2t0", ...]]`` — chaque
      élément de tête est déjà une liste, on la reprend telle quelle.
    - ancien format (plat, un seul couplet) : ``["mot0", null, "mot1"]`` —
      élevé au rang de couplet 0 unique : ``[["mot0", null, "mot1"]]``.
    """
    items = list(raw or [])
    if not items:
        return []
    if isinstance(items[0], list):
        return [list(couplet) for couplet in items if isinstance(couplet, list)]
    return [items]


@dataclass
class Measure:
    number: int
    notes: List[NoteEl] = field(default_factory=list)
    beat_lyrics: List[List[Optional[str]]] = field(default_factory=list)
    """Paroles par COUPLET puis par temps : `beat_lyrics[couplet][temps]`
    (couplet et temps 0-based). None = pas de texte pour ce temps sur ce
    couplet. Stockées à ce niveau pour le frontend (grille d'édition) ; la
    note portant chaque parole est la première note non-silence du temps
    correspondant (voir `sync_lyrics_to_notes`, qui recopie tous les
    couplets sur `NoteEl.lyrics` — SEULE source lue par `musicxml._append_note`
    pour émettre les `<lyric>`, jamais `beat_lyrics` directement).

    Format JSON (`to_dict`) toujours imbriqué : `[["c1 t0", "c1 t1"], ["c2
    t0", null]]`. `from_dict` accepte en LECTURE l'ancien format plat à un
    seul couplet (`["mot0", "mot1", ...]`, sans couplet 0) pour les scores
    déjà en base — rétrocompatibilité, jamais réémis."""
    directions: List[Direction] = field(default_factory=list)
    harmonies: List[Harmony] = field(default_factory=list)
    implicit: bool = False        # mesure de levée (anacrouse) / incomplète
    repeat: Optional[str] = None  # 'forward' (|:) | 'backward' (:|)
    ending: Optional[dict] = None  # {'number': '1', 'type': 'start'|'stop'} (volta)
    # Changement de signature rythmique À CETTE mesure (beats, beat_type). None =
    # inchangée depuis la mesure précédente. Posé uniquement là où le mètre change
    # (ex. 10/8 → 6/8 à la mesure 8) → l'affichage montre la nouvelle mesure au-
    # dessus de la barre, et le writer MusicXML émet un <time>.
    time_signature: Optional[Tuple[int, int]] = None
    # Changement d'armure À CETTE mesure (fifths MusicXML). None = inchangée.
    # Accompagné en sol-fa d'une indication « Doh = … » (direction words).
    key_fifths: Optional[int] = None
    # Tonique déclarée si key_fifths est posé (mouvable-do). Ex. 'F', 'Bb'.
    key_tonic: Optional[str] = None

    @staticmethod
    def _beat_of_notes(notes: List["NoteEl"], n_beats: int) -> List[int]:
        """Indice du temps où démarre chaque note. Même découpage que
        `sync_lyrics_to_notes` (taille du temps = somme réelle des durées / nb de
        temps) pour que lecture et écriture des paroles tombent sur les mêmes temps."""
        cap = sum(n.duration for n in notes)
        beat_size = cap // n_beats if n_beats > 0 else 0
        out: List[int] = []
        onset = 0
        for n in notes:
            out.append(onset // beat_size if beat_size > 0 else 0)
            onset += n.duration
        return out

    def fill_beat_lyrics_from_notes(self, n_beats: int) -> None:
        """Regroupe les paroles portées par les notes (`NoteEl.lyric`, une syllabe
        par note — chemin portée/MusicXML) en paroles PAR TEMPS (`beat_lyrics[0]`),
        syllabes d'un même temps jointes par une espace : en 2/2, ``lt.d'r'``
        porte « Il est bel et » dans UNE cellule (décision produit : rien n'est
        perdu ; l'ajustement visuel de la cellule dense vient après).

        Ne touche ni aux notes ni à des `beat_lyrics` déjà posés. Le retour vers
        le MusicXML reste fidèle tant que le texte n'est pas modifié : voir
        `sync_lyrics_to_notes`, qui reconnaît un temps inchangé et garde alors
        une syllabe par note."""
        if self.beat_lyrics or n_beats <= 0:
            return
        if not any(n.lyric for n in self.notes if not n.is_rest):
            return
        words: List[List[str]] = [[] for _ in range(n_beats)]
        for note, beat in zip(self.notes, self._beat_of_notes(self.notes, n_beats)):
            if not note.is_rest and note.lyric and beat < n_beats:
                words[beat].append(note.lyric)
        self.beat_lyrics = [[" ".join(w) if w else None for w in words]]

    def sync_lyrics_to_notes(self) -> None:
        """Recopie `beat_lyrics[couplet][beat]` sur la **1ʳᵉ note non-silence**
        de chaque temps, pour CHAQUE couplet. Sans cela, `musicxml.to_musicxml`
        n'émet aucun `<lyric>` (le writer lit `NoteEl.lyrics`/`NoteEl.lyric`,
        jamais `beat_lyrics`). L'octave/rythme ne sont pas touchés — on ne
        fait que porter les syllabes sur leur note.

        Auto-suffisant (aucun paramètre externe de mètre) : `n_beats` vient de
        la longueur de `beat_lyrics[0]` (un temps par entrée, par construction
        — voir le format ci-dessus) et `cap` de la somme réelle des durées de
        cette mesure (invariant « notes + silences = 1 mesure exacte »,
        cf. `parser._enforce_measure_capacity`) plutôt qu'un mètre théorique
        passé par l'appelant — robuste même sur une mesure en excédent
        signalé (§7.3 `music-theory.md`).

        Idempotent (recalcule `NoteEl.lyrics` en entier à chaque appel, sans
        lire son état précédent) : appelable à la fois par `parser.parse_solfa`
        (juste après avoir posé `beat_lyrics`) et par `musicxml._append_part`
        (systématiquement, pour couvrir aussi les paroles ajoutées/éditées
        APRÈS le parsing initial — édition sol-fa, `ScoreModel.from_dict` — qui
        ne repassent jamais par `parse_solfa`)."""
        if not self.beat_lyrics:
            return
        n_beats = len(self.beat_lyrics[0])
        if n_beats <= 0:
            return
        cap = sum(n.duration for n in self.notes)
        beat_size = cap // n_beats
        if beat_size <= 0:
            return
        n_couplets = len(self.beat_lyrics)
        assigned_by_couplet: List[set] = [set() for _ in range(n_couplets)]

        # Couplet 0 vs syllabes par note (`NoteEl.lyric`, chemin portée) : un
        # temps dont le texte est EXACTEMENT ses syllabes jointes est inchangé →
        # on garde une syllabe par note (MusicXML fidèle, pas de bloc « Il est bel
        # et » sur une seule note). Un temps édité prend le texte sur sa 1ʳᵉ note
        # et on EFFACE les syllabes héritées de ses autres notes — sinon le writer,
        # qui retombe sur `lyric` quand `lyrics` est vide, les dupliquerait.
        beats_of = self._beat_of_notes(self.notes, n_beats)
        legacy: dict = {}
        for note, beat in zip(self.notes, beats_of):
            if not note.is_rest and note.lyric:
                legacy.setdefault(beat, []).append(note.lyric)
        couplet0 = self.beat_lyrics[0]
        unchanged = {
            b for b, w in legacy.items()
            if b < len(couplet0) and couplet0[b] == " ".join(w)
        }
        for note, beat in zip(self.notes, beats_of):
            # Recalcul COMPLET (idempotent) : aucune valeur d'un appel précédent
            # ne doit survivre, sinon un temps édité après coup garderait ses
            # anciennes syllabes sur ses notes suivantes.
            note.lyrics = []
            if note.is_rest or not note.lyric:
                continue
            if beat in unchanged:
                # Copie explicite dans le couplet 0 : dès qu'un autre couplet
                # remplit `lyrics`, le writer ignore `lyric` — sans ça, le
                # couplet 1 de ce temps disparaîtrait du MusicXML.
                note.lyrics = [note.lyric]
            else:
                note.lyric = None
        assigned_by_couplet[0].update(unchanged)

        onset = 0
        for note in self.notes:
            beat = onset // beat_size
            if not note.is_rest:
                for ci, couplet in enumerate(self.beat_lyrics):
                    if (
                        beat not in assigned_by_couplet[ci]
                        and beat < len(couplet)
                        and couplet[beat]
                    ):
                        while len(note.lyrics) <= ci:
                            note.lyrics.append(None)
                        note.lyrics[ci] = couplet[beat]
                        assigned_by_couplet[ci].add(beat)
            onset += note.duration

    def to_dict(self) -> dict:
        d: dict = {"number": self.number, "notes": [n.to_dict() for n in self.notes]}
        if self.beat_lyrics:
            d["beatLyrics"] = [list(couplet) for couplet in self.beat_lyrics]
        if self.directions:
            d["directions"] = [x.to_dict() for x in self.directions]
        if self.harmonies:
            d["harmonies"] = [x.to_dict() for x in self.harmonies]
        if self.implicit:
            d["implicit"] = True
        if self.repeat is not None:
            d["repeat"] = self.repeat
        if self.ending is not None:
            d["ending"] = self.ending
        if self.time_signature is not None:
            d["timeSignature"] = {
                "beats": self.time_signature[0], "beatType": self.time_signature[1]
            }
        if self.key_fifths is not None:
            d["keyFifths"] = self.key_fifths
        if self.key_tonic is not None:
            d["keyTonic"] = self.key_tonic
        return d

    @classmethod
    def from_dict(cls, d: dict) -> "Measure":
        notes_raw = d.get("notes") or []
        dirs_raw = d.get("directions") or []
        harms_raw = d.get("harmonies") or []
        directions: List[Direction] = []
        for x in dirs_raw:
            if not isinstance(x, dict):
                continue
            directions.append(Direction(
                offset_divisions=int(x.get("offset", 0)),
                kind=str(x.get("kind", "")),
                value=str(x.get("value", "")),
                placement=x.get("placement"),
                staff=x.get("staff"),
                number=x.get("number"),
            ))
        harmonies: List[Harmony] = []
        for x in harms_raw:
            if not isinstance(x, dict):
                continue
            harmonies.append(Harmony(
                offset_divisions=int(x.get("offset", 0)),
                root=str(x.get("root", "")),
                kind=str(x.get("kind", "")),
                bass=x.get("bass"),
            ))
        ts_raw = d.get("timeSignature")
        time_signature: Optional[Tuple[int, int]] = None
        if isinstance(ts_raw, dict) and "beats" in ts_raw:
            time_signature = (int(ts_raw["beats"]), int(ts_raw.get("beatType", 4)))
        key_fifths = d.get("keyFifths")
        return cls(
            number=int(d.get("number", 1)),
            notes=[NoteEl.from_dict(n) for n in notes_raw if isinstance(n, dict)],
            beat_lyrics=_normalize_beat_lyrics(d.get("beatLyrics")),
            directions=directions,
            harmonies=harmonies,
            implicit=bool(d.get("implicit", False)),
            repeat=d.get("repeat"),
            ending=d.get("ending"),
            time_signature=time_signature,
            key_fifths=int(key_fifths) if key_fifths is not None else None,
            key_tonic=d.get("keyTonic"),
        )


@dataclass
class ScoreModel:
    """Partition complète prête à être rendue ou exportée."""
    tonic: str             # ex. "C", "F", "Bb" (le doh, mouvable-do)
    fifths: int            # armure MusicXML (nb de dièses>0 / bémols<0)
    beats: int             # numérateur de la mesure (nb de temps par mesure)
    beat_type: int         # dénominateur (4 = temps = noire)
    divisions: int         # divisions par noire (résolution rythmique)
    clef: str              # 'treble' | 'bass'
    measures: List[Measure] = field(default_factory=list)
    tempo: Optional[int] = None   # noires par minute (si connu)
    part_name: str = "Sol-fa"     # nom de la partie (ex. Soprano)
    mode: str = "major"           # 'major' | 'minor' (mineur = la-based)
    doh_octave: int = 4           # octave scientifique du doh (registre de réf.)
    # Signaux STRUCTURELS de rôle (voix chantée vs accompagnement). Renseignés par
    # `from_musicxml` depuis le MusicXML source ; servent au classement de rôle
    # (cf. staff/consolidate). staff_count>=2 = grand portée clavier = accompagnement.
    staff_count: int = 1
    midi_program: Optional[int] = None
    has_lyric: bool = False
    # Marques de triolet (repère front : {startMeasure, startBeat, spanBeats},
    # 0-based) dérivées des <time-modification> à l'import portée — sans elles le
    # front rend un triolet comme 3 notes « en trop » sur un temps binaire.
    triplets: List[dict] = field(default_factory=list)
    # Portée (mesures ABSOLUES, 0-based, inclusives) des couplets propres à
    # CETTE voix : {"couplet": int, "startMeasure": int, "endMeasure": int|absent}.
    # `couplet` indexe le même espace que `Measure.beat_lyrics[couplet]`.
    # `endMeasure` absent = jusqu'à la fin, suit la partition si elle
    # s'allonge. Un couplet SANS entrée ici n'est pas restreint (couplet
    # "global", affiché sur tout le système — comportement historique).
    # Repère front pur, comme `triplets` : jamais exprimée en MusicXML, donc
    # à re-attacher après régénération (voir `regenerateFromModels` côté
    # frontend, même piège que `enterMeasure`).
    lyrics_ranges: List[dict] = field(default_factory=list)
    # Avertissements de composition NON bloquants (ex. mesure excédentaire) — le
    # parseur ne fausse pas la partition en silence : il la produit ET signale le
    # défaut, pour affichage/correction dans l'interface (cf. invariant §7.3).
    warnings: List[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        d = {
            "tonic": self.tonic,
            "mode": self.mode,
            "fifths": self.fifths,
            "timeSignature": {"beats": self.beats, "beatType": self.beat_type},
            "divisions": self.divisions,
            "dohOctave": self.doh_octave,
            "clef": self.clef,
            "tempo": self.tempo,
            "partName": self.part_name,
            "staffCount": self.staff_count,
            "midiProgram": self.midi_program,
            "hasLyric": self.has_lyric,
            "measures": [m.to_dict() for m in self.measures],
        }
        if self.triplets:
            d["triplets"] = self.triplets
        if self.lyrics_ranges:
            d["lyricsRanges"] = self.lyrics_ranges
        if self.warnings:
            d["warnings"] = self.warnings
        return d

    @classmethod
    def from_dict(cls, d: dict) -> "ScoreModel":
        ts = d.get("timeSignature") or {}
        measures_raw = d.get("measures") or []
        tempo = d.get("tempo")
        return cls(
            tonic=str(d.get("tonic", "C")),
            fifths=int(d.get("fifths", 0)),
            beats=int(ts.get("beats", d.get("beats", 4))),
            beat_type=int(ts.get("beatType", d.get("beatType", 4))),
            divisions=int(d.get("divisions", 1)),
            clef=str(d.get("clef", "treble")),
            measures=[Measure.from_dict(m) for m in measures_raw if isinstance(m, dict)],
            tempo=int(tempo) if tempo is not None else None,
            part_name=str(d.get("partName", "Sol-fa")),
            mode=str(d.get("mode", "major")),
            doh_octave=int(d.get("dohOctave", 4)),
            staff_count=int(d.get("staffCount", 1)),
            midi_program=(
                int(d["midiProgram"]) if d.get("midiProgram") is not None else None
            ),
            has_lyric=bool(d.get("hasLyric", False)),
            triplets=list(d.get("triplets") or []),
            lyrics_ranges=list(d.get("lyricsRanges") or []),
        )
