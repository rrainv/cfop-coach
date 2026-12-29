"""Custom title bar on Windows. The window stays a normal resizable window (so snap, shadows and animations keep
working); we only take the caption out of the non-client area and let the page draw its own."""
from __future__ import annotations

import ctypes
import os
from ctypes import wintypes

WM_SIZE, WM_NCCALCSIZE, WM_NCLBUTTONDOWN = 0x0005, 0x0083, 0x00A1
SIZE_RESTORED, SIZE_MAXIMIZED = 0, 2
HTCAPTION, HTTOP = 2, 12
SW_MAXIMIZE, SW_MINIMIZE, SW_RESTORE = 3, 6, 9
GWLP_WNDPROC = -4
SWP_REFRAME = 0x0001 | 0x0002 | 0x0004 | 0x0020          # nosize, nomove, nozorder, framechanged


class Chrome:
    """Also the page's js_api: minimize / toggle_maximize / close / drag / resize_top."""

    def __init__(self) -> None:
        self._win = None
        self._hwnd = 0
        self._proc = None                               # keep the callback alive
        self._old = 0
        self._restore = None                            # size to return to after un-maximizing

    # -- setup ------------------------------------------------------------
    def attach(self, win) -> None:
        self._win = win

    def install(self) -> None:
        if os.name != "nt":
            return
        self._on_ui(self._hook)

    def _on_ui(self, fn) -> None:
        from System import Action                       # provided by pythonnet once the GUI is up
        self._win.native.BeginInvoke(Action(fn))

    def _hook(self) -> None:
        user32 = ctypes.windll.user32
        self._hwnd = hwnd = self._win.native.Handle.ToInt64()
        lresult = ctypes.c_ssize_t
        proto = ctypes.WINFUNCTYPE(lresult, wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM)
        user32.CallWindowProcW.restype = lresult
        user32.CallWindowProcW.argtypes = [ctypes.c_void_p, wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]
        user32.GetWindowLongPtrW.restype = user32.SetWindowLongPtrW.restype = ctypes.c_void_p
        user32.GetWindowLongPtrW.argtypes = [wintypes.HWND, ctypes.c_int]
        user32.SetWindowLongPtrW.argtypes = [wintypes.HWND, ctypes.c_int, ctypes.c_void_p]
        user32.IsZoomed.argtypes = user32.GetDpiForWindow.argtypes = [wintypes.HWND]

        def wndproc(h, msg, wparam, lparam):
            if msg == WM_SIZE and wparam == SIZE_MAXIMIZED:
                self._restore = self._normal_size(h)
            elif msg == WM_SIZE and wparam == SIZE_RESTORED and self._restore:
                size, self._restore = self._restore, None
                self._on_ui(lambda: self._resize(*size))   # WinForms re-adds a caption height on restore; undo it
            if msg == WM_NCCALCSIZE and wparam:
                rect = ctypes.cast(lparam, ctypes.POINTER(wintypes.RECT)).contents
                top = rect.top
                result = user32.CallWindowProcW(self._old, h, msg, wparam, lparam)   # keeps the invisible side borders
                rect.top = top
                if user32.IsZoomed(h):                  # a maximized window hangs past the screen by the frame size
                    dpi = user32.GetDpiForWindow(h)
                    rect.top += user32.GetSystemMetricsForDpi(33, dpi) + user32.GetSystemMetricsForDpi(92, dpi)
                return result
            return user32.CallWindowProcW(self._old, h, msg, wparam, lparam)

        self._proc = proto(wndproc)
        self._old = user32.GetWindowLongPtrW(hwnd, GWLP_WNDPROC)
        user32.SetWindowLongPtrW(hwnd, GWLP_WNDPROC, ctypes.cast(self._proc, ctypes.c_void_p))
        dark = ctypes.c_int(1)
        ctypes.windll.dwmapi.DwmSetWindowAttribute(wintypes.HWND(hwnd), 20, ctypes.byref(dark), ctypes.sizeof(dark))
        user32.SetWindowPos(wintypes.HWND(hwnd), None, 0, 0, 0, 0, SWP_REFRAME)

    def _normal_size(self, hwnd):
        class Placement(ctypes.Structure):
            _fields_ = [("length", wintypes.UINT), ("flags", wintypes.UINT), ("show", wintypes.UINT), ("min", wintypes.POINT),
                        ("max", wintypes.POINT), ("normal", wintypes.RECT)]
        p = Placement()
        p.length = ctypes.sizeof(p)
        ctypes.windll.user32.GetWindowPlacement(wintypes.HWND(hwnd), ctypes.byref(p))
        return (p.normal.right - p.normal.left, p.normal.bottom - p.normal.top)

    def _resize(self, width: int, height: int) -> None:
        ctypes.windll.user32.SetWindowPos(wintypes.HWND(self._hwnd), None, 0, 0, width, height, 0x0002 | 0x0004)

    # -- page actions -----------------------------------------------------
    def minimize(self) -> None:
        ctypes.windll.user32.ShowWindow(wintypes.HWND(self._hwnd), SW_MINIMIZE)

    def pick_folder(self, start: str = "") -> str:
        """The folder window of Windows; empty when it is closed without a choice."""
        import webview
        got = self._win.create_file_dialog(webview.FileDialog.FOLDER, directory=start or "")
        return got[0] if got else ""

    def toggle_maximize(self) -> None:
        user32, hwnd = ctypes.windll.user32, wintypes.HWND(self._hwnd)
        user32.ShowWindow(hwnd, SW_RESTORE if user32.IsZoomed(hwnd) else SW_MAXIMIZE)

    def close(self) -> None:
        self._win.destroy()

    def drag(self) -> None:
        self._on_ui(lambda: self._nc_press(HTCAPTION))

    def resize_top(self) -> None:
        self._on_ui(lambda: self._nc_press(HTTOP))

    def _nc_press(self, where: int) -> None:
        user32 = ctypes.windll.user32
        user32.ReleaseCapture()
        user32.PostMessageW(wintypes.HWND(self._hwnd), WM_NCLBUTTONDOWN, wintypes.WPARAM(where), 0)
