import unittest

from app.solfa.model import Direction, Harmony, Measure, NoteEl, Pitch, ScoreModel


class TestModelSerialization(unittest.TestCase):
    def test_note_minimal_is_backward_compatible(self):
        """Une note simple ne sérialise que les champs historiques."""
        note = NoteEl(False, 4, "quarter", 0, Pitch("C", 0, 4, "d"))
        d = note.to_dict()
        self.assertEqual(
            set(d),
            {"isRest", "duration", "type", "dots", "pitch", "tieStart", "tieStop"},
        )

    def test_note_expression_fields_emitted_only_if_present(self):
        note = NoteEl(
            False, 4, "quarter", 0, Pitch("C", 0, 4, "d"),
            articulations=["staccato"], slur="start", fermata=True,
            ornaments=["trill"],
        )
        d = note.to_dict()
        self.assertEqual(d["articulations"], ["staccato"])
        self.assertEqual(d["slur"], "start")
        self.assertTrue(d["fermata"])
        self.assertEqual(d["ornaments"], ["trill"])

    def test_measure_directions_and_harmony(self):
        m = Measure(1)
        m.directions.append(Direction(0, "dynamics", "f", placement="below"))
        m.harmonies.append(Harmony(0, "C", "major"))
        m.repeat = "backward"
        d = m.to_dict()
        self.assertEqual(d["directions"][0]["value"], "f")
        self.assertEqual(d["harmonies"][0]["root"], "C")
        self.assertEqual(d["repeat"], "backward")
        # Une mesure vide reste minimale.
        self.assertEqual(set(Measure(2).to_dict()), {"number", "notes"})

    def test_score_exposes_mode_and_doh_octave(self):
        score = ScoreModel(
            tonic="C", fifths=0, beats=4, beat_type=4, divisions=4, clef="treble",
            mode="minor", doh_octave=3,
        )
        d = score.to_dict()
        self.assertEqual(d["mode"], "minor")
        self.assertEqual(d["dohOctave"], 3)


class TestMultiCoupletLyrics(unittest.TestCase):
    """Persistance de plusieurs couplets (Measure.beat_lyrics) : le round-trip
    to_dict/from_dict doit conserver TOUS les couplets, et from_dict doit
    rester lisible sur l'ancien format plat (un seul couplet) déjà en base."""

    def test_round_trip_preserves_every_couplet(self):
        measure = Measure(
            1,
            beat_lyrics=[["A", None, "C", "D"], ["a", "b", None, "d"]],
        )
        restored = Measure.from_dict(measure.to_dict())
        self.assertEqual(
            restored.beat_lyrics, [["A", None, "C", "D"], ["a", "b", None, "d"]]
        )

    def test_to_dict_emits_nested_format(self):
        measure = Measure(1, beat_lyrics=[["A", "B"], ["a", "b"]])
        d = measure.to_dict()
        self.assertEqual(d["beatLyrics"], [["A", "B"], ["a", "b"]])

    def test_from_dict_reads_legacy_flat_format_as_single_couplet(self):
        """Score déjà en base AVANT ce correctif : beatLyrics est une liste
        plate str|None, pas une liste de couplets."""
        old = {"number": 1, "notes": [], "beatLyrics": ["mot0", None, "mot1"]}
        restored = Measure.from_dict(old)
        self.assertEqual(restored.beat_lyrics, [["mot0", None, "mot1"]])

    def test_no_lyrics_stays_empty(self):
        restored = Measure.from_dict({"number": 1, "notes": []})
        self.assertEqual(restored.beat_lyrics, [])
        self.assertNotIn("beatLyrics", Measure(1).to_dict())

    def test_note_lyrics_round_trip(self):
        """NoteEl.lyrics (multi-couplet, consommé par musicxml._append_note)
        survit à to_dict/from_dict, index par index (None inclus)."""
        note = NoteEl(
            False, 4, "quarter", 0, Pitch("C", 0, 4, "d"),
            lyrics=["A", None, "C"],
        )
        restored = NoteEl.from_dict(note.to_dict())
        self.assertEqual(restored.lyrics, ["A", None, "C"])


if __name__ == "__main__":
    unittest.main()
