"""Download the public pages the F2L and PLL algs come from, once, into data/raw/ (never committed), so the data can be rebuilt.
SpeedCubeDB (their robots.txt: ai-train=no, use=reference), Viktor Danilov's Expert F2L and Brant Holbein's ZZ sheet.
Only the algs are used, each one checked by our own simulator. No crawling."""
import json
import sys
import time
import urllib.request
from pathlib import Path

RAW = Path(__file__).resolve().parent.parent / "data" / "raw"
PAGES = {"pll.html": "https://speedcubedb.com/a/3x3/PLL", "f2l.html": "https://speedcubedb.com/a/3x3/F2L",
         "AdvancedF2L.html": "https://speedcubedb.com/a/3x3/AdvancedF2L", "FRUF.html": "https://speedcubedb.com/a/3x3/FRUF",
         "zz_f2l.html": "https://docs.google.com/spreadsheets/d/1eva73qzgmnsqMsLZ89Uqc-UURb0MPWgRppTf-KmAgRs/htmlview/sheet?headers=true&gid=55147438"}
PAGES |= {f"two_2x2_{n}.html": f"https://speedcubedb.com/a/2x2/{n}" for n in ("CLL", "EG1", "EG2", "OrtegaOLL", "OrtegaPBL")}
PAGES |= {f"pyra_{n}.html": f"https://speedcubedb.com/a/Pyraminx/{n}" for n in ("L3E", "L4E")}
PAGES["skewb_SarahsAdvanced.html"] = "https://speedcubedb.com/a/Skewb/SarahsAdvanced"
PAGES |= {f"big_{n.replace('/', '_')}.html": f"https://speedcubedb.com/a/{n}" for n in ("4x4/OLLParity", "4x4/PLLParity", "5x5/L2E", "5x5/L2C", "6x6/6x6L2E", "6x6/6x6L2C")}
PAGES |= {f"mega_{n}.html": f"https://speedcubedb.com/a/Megaminx/Megaminx{n}" for n in ("EO", "CO", "EP", "CP", "OLL", "PLL")}
PAGES |= {f"sq_{n}.html": f"https://speedcubedb.com/a/SQ1/{n}" for n in ("SQ1CS", "SQ1CO", "SQ1EO", "SQ1CP", "SQ1EP", "SQ1Parity", "Lin")}
PAGES |= {f"set_{n}.html": f"https://speedcubedb.com/a/3x3/{n}" for n in ("COLL", "WV", "SV", "VLS", "CLS", "CMLL", "ELL", "OLLCP", "ZBLL", "1LLL", "AntiPLL", "SBLS", "EO4A",
    *(f"ZBLL{k}" for k in ("T", "U", "L", "H", "Pi", "S", "AS")), *(f"VLS{k}" for k in ("UB", "UBUL", "UF", "UFUB", "UFUL", "UL", "NE")))}
# OLLCP is a page for each OLL case, the page set_OLLCP.html only lists them. robots.txt there shuts out AI agents by name,
# so these are for a person to fetch: python -m pipeline.fetch_raw ollcp_
PAGES |= {f"ollcp_{n}.html": f"https://speedcubedb.com/a/3x3/OLLCP{n}" for n in range(1, 58)}
EXPERT = "http://algs.expertcuber.by/data/f2l_{}.json"                  # 22 small files, kept together as expert_f2l.json


def get(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (personal CFOP trainer data build)"})
    return urllib.request.urlopen(req, timeout=60).read()


if __name__ == "__main__":
    RAW.mkdir(parents=True, exist_ok=True)
    only = tuple(sys.argv[1:])                                     # beginnings of file names, to fetch just those
    for name, url in PAGES.items():
        if only and not name.startswith(only):
            continue
        (RAW / name).write_bytes(get(url))
        print("saved", RAW / name)
        time.sleep(.5)
    if only:
        sys.exit()
    cases = []
    for i in range(1, 23):
        cases.append(json.loads(get(EXPERT.format(i)).decode("utf-8-sig")))
        time.sleep(.5)
    (RAW / "expert_f2l.json").write_text(json.dumps(cases, ensure_ascii=False), encoding="utf-8")
    print("saved", RAW / "expert_f2l.json")
