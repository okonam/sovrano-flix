@echo off
echo ═══════════════════════════════════════
echo   SOVRANOFLIX — Inicializando Motor
echo ═══════════════════════════════════════
echo.

:: Check Python
python --version >nul 2>&1
if errorlevel 1 (
    echo [ERRO] Python não encontrado. Instale Python 3.12+
    pause
    exit /b 1
)

:: Install backend deps
echo [1/3] Instalando dependências do backend...
pip install -q -r backend\requirements.txt

:: Start backend
echo [2/3] Iniciando API backend na porta 9800...
start "SovranoFlix API" /min cmd /c "cd backend && python server.py"

:: Wait for API to be ready
timeout /t 3 /nobreak >nul

:: Start frontend
echo [3/3] Iniciando UI na porta 5173...
cd ui
call npm run dev

pause
