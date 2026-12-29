# Start Cubing Atlas and open it in the default browser.
Set-Location $PSScriptRoot
$py = Join-Path $PSScriptRoot ".venv\Scripts\python.exe"
Start-Process $py -ArgumentList "-m","uvicorn","app.main:app","--port","8765" -WindowStyle Minimized
Start-Sleep 3
Start-Process "http://127.0.0.1:8765"
