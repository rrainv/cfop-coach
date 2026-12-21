# Build dist\CFOPCoach\CFOPCoach.exe (Windows, needs the .venv with pyinstaller + pywebview installed)
Set-Location $PSScriptRoot
& .\.venv\Scripts\python.exe -m PyInstaller --noconfirm --windowed --name CFOPCoach `
  --add-data "data\cfop_dataset.json;data" --add-data "web;web" `
  --collect-submodules uvicorn --collect-submodules webview --hidden-import twophase.defs `
  desktop.py
