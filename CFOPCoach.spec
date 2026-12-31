# -*- mode: python ; coding: utf-8 -*-
from PyInstaller.utils.hooks import collect_submodules

hiddenimports = []
hiddenimports += collect_submodules('uvicorn')
hiddenimports += collect_submodules('webview')


a = Analysis(
    ['desktop.py'],
    pathex=[],
    binaries=[],
    datas=[('data/cfop_dataset.json', 'data'), ('data/scramble_tables.xz', 'data'), ('data/bld_moves.json', 'data'), ('data/f2l_finder.json', 'data'), ('data/f2l_pairs.json', 'data'), ('data/lll_cases.json', 'data'), ('data/old_algs.json', 'data'), ('data/old_order.json', 'data'), ('data/two_cases.json', 'data'), ('data/pyra_cases.json', 'data'), ('data/skewb_cases.json', 'data'), ('data/mega_cases.json', 'data'), ('data/sq_cases.json', 'data'), ('data/sq_packs.json', 'data'), ('data/sq_parity.json', 'data'), ('data/two_packs.json', 'data'), ('data/leg1_cases.json', 'data'), ('data/hls_cases.json', 'data'), ('data/coll_cases.json', 'data'), ('data/slot_cases.json', 'data'), ('data/zbll_cases.json', 'data'), ('data/vls_cases.json', 'data'), ('data/ell_cases.json', 'data'), ('data/roux_cases.json', 'data'), ('data/three_style.json', 'data'), ('data/pyra_packs.json', 'data'), ('data/mega_packs.json', 'data'), ('data/fto_packs.json', 'data'), ('data/skewb_packs.json', 'data'), ('data/bigbld_library.json', 'data'), ('data/fto_cases.json', 'data'), ('data/ollcp_cases.json', 'data'), ('data/cls_cases.json', 'data'), ('data/zbls_cases.json', 'data'), ('data/sbls_cases.json', 'data'), ('data/big_cases.json', 'data'), ('data/oh_cases.json', 'data'), ('data/oh_sets.json', 'data'), ('data/bld_library.json', 'data'), ('data/fmc_library.json', 'data'), ('web', 'web')],
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name='CFOPCoach',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon=['web/icon.ico'],
)
