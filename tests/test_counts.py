"""The numbers under Statistics are those of the data files."""
import json

from pipeline import counts


def test_the_file_is_up_to_date():
    assert json.loads(counts.OUT.read_text(encoding="utf-8")) == json.loads(json.dumps(counts.totals())), "run python -m pipeline.counts"


def test_the_same_turns_count_once():
    assert counts.norm("y' (R U R' U')") == counts.norm("R U R' U'") and counts.norm("R2' U") == counts.norm("R2 U")
    assert counts.played("D", "U", "R' D2 R") == "D U R' D2 R U' R' D2 R D'"
    t = counts.totals()
    assert t["algs"] < sum(a for _, _, a in t["events"]) and all(a > 0 for _, _, a in t["events"])
