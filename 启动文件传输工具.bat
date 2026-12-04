@echo off
chcp 65001 >nul
cd /d "%~dp0"

if not exist "build\com\landrop\LanDropServer.class" (
    call "%~dp0build.bat"
    if errorlevel 1 exit /b 1
)

echo [LAN Drop] 正在启动局域网文件快传服务...
echo.
java -Dfile.encoding=UTF-8 -cp build com.landrop.LanDropServer --open-browser

if errorlevel 1 (
    echo.
    echo [错误] 服务异常退出，请检查端口或 Java 环境。
    pause
)
