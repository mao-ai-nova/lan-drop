@echo off
chcp 65001 >nul
cd /d "%~dp0"

set "PATH=C:\Program Files\nodejs;%PATH%"

where npm >nul 2>&1
if errorlevel 1 (
    echo [错误] 未检测到 Node.js / npm，请先安装 Node.js LTS。
    pause
    exit /b 1
)

if not exist "node_modules\electron" (
    echo [LAN Drop] 首次运行，正在安装 Electron 依赖...
    call npm install
    if errorlevel 1 (
        echo [错误] 依赖安装失败。
        pause
        exit /b 1
    )
)

echo [LAN Drop] 正在启动 Electron 桌面客户端...
call npm start
