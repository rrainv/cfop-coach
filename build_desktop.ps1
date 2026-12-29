# Build dist\CFOPCoach\CFOPCoach.exe (folder) or, with -OneFile, a single dist\CFOPCoach.exe (Windows, needs the .venv with pyinstaller + pywebview)
param([switch]$OneFile)
Set-Location $PSScriptRoot
$mode = if ($OneFile) { '--onefile' } else { '--onedir' }
& .\.venv\Scripts\python.exe -m PyInstaller --noconfirm --windowed $mode --name CFOPCoach --icon web\icon.ico `
  --add-data "data\cfop_dataset.json;data" --add-data "data\bld_moves.json;data" --add-data "data\f2l_finder.json;data" --add-data "data\f2l_pairs.json;data" --add-data "data\two_cases.json;data" --add-data "data\pyra_cases.json;data" --add-data "data\skewb_cases.json;data" --add-data "data\mega_cases.json;data" --add-data "data\sq_cases.json;data" --add-data "data\two_packs.json;data" --add-data "data\coll_cases.json;data" --add-data "data\slot_cases.json;data" --add-data "data\zbll_cases.json;data" --add-data "data\vls_cases.json;data" --add-data "data\ell_cases.json;data" --add-data "data\roux_cases.json;data" --add-data "data\three_style.json;data" --add-data "data\pyra_packs.json;data" --add-data "data\skewb_packs.json;data" --add-data "data\bigbld_library.json;data" --add-data "data\fto_cases.json;data" --add-data "data\ollcp_cases.json;data" --add-data "data\cls_cases.json;data" --add-data "data\big_cases.json;data" --add-data "data\oh_cases.json;data" --add-data "data\bld_library.json;data" --add-data "data\fmc_library.json;data" --add-data "web;web" `
  --collect-submodules uvicorn --collect-submodules webview --hidden-import twophase.defs `
  desktop.py
