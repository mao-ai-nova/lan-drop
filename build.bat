@echo off
chcp 65001 >nul
cd /d "%~dp0"

if not exist "build" mkdir "build"

echo [LAN Drop] 正在编译 Java 服务端...
javac -encoding UTF-8 -d build src\com\landrop\*.java
if errorlevel 1 (
    echo.
    echo [错误] 编译失败，请确认已安装 JDK 8 并配置 javac 到 PATH。
    pause
    exit /b 1
)

echo [LAN Drop] 编译完成！
exit /b 0
