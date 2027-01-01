"""The Print button of the lessons: every page that shows a lesson has its foot, and the button opens the sheet."""
from pathlib import Path

WEB = Path(__file__).resolve().parents[1] / "web"
PAGES = ("big", "bigbld", "bld-course", "fmc", "fto", "mbld", "mega", "oh", "pyra", "route", "roux", "skewb", "sq", "two")
OTHERS = ("guides", "lessons", "event-examples")                  # pages without that foot have the button at the top


def test_every_lesson_can_be_printed():
    assert "data-printlesson" in (WEB / "lesson-parts.js").read_text(encoding="utf-8").split("export const doneBox", 1)[1].split("\n", 1)[0]
    assert all("doneBox(" in (WEB / f"{p}.js").read_text(encoding="utf-8") for p in PAGES)
    assert all("data-printlesson" in (WEB / f"{p}.js").read_text(encoding="utf-8") for p in OTHERS)
    assert "[data-printlesson]" in (WEB / "printsheet.js").read_text(encoding="utf-8")


def test_the_part_to_read_has_the_name_the_sheet_looks_for():
    sheet = (WEB / "lesson-sheet.js").read_text(encoding="utf-8")
    assert "['read', 'see']" in sheet and "[data-panel=" in sheet
    assert all("['read', 'Read'" in (WEB / f"{p}.js").read_text(encoding="utf-8") for p in ("course", "bld-course"))
