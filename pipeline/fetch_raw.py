"""Download the SpeedCubeDB category pages (PLL, F2L, Advanced F2L) once into data/raw/ so ``python -m pipeline`` can rebuild the dataset.
For personal, local use only (their robots.txt: ai-train=no, use=reference). Three requests, no crawling."""
import urllib.request
from pathlib import Path

RAW = Path(__file__).resolve().parent.parent / "data" / "raw"
PAGES = {"pll.html": "https://speedcubedb.com/a/3x3/PLL", "f2l.html": "https://speedcubedb.com/a/3x3/F2L",
         "AdvancedF2L.html": "https://speedcubedb.com/a/3x3/AdvancedF2L"}

if __name__ == "__main__":
    RAW.mkdir(parents=True, exist_ok=True)
    for name, url in PAGES.items():
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (personal CFOP trainer data build)"})
        (RAW / name).write_bytes(urllib.request.urlopen(req, timeout=60).read())
        print("saved", RAW / name)
