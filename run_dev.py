import os, uvicorn
os.environ.setdefault("CFOP_NO_RANDSTATE", "1")  # dev preview: do not start a 2nd table build
uvicorn.run("app.main:app", port=8765)
