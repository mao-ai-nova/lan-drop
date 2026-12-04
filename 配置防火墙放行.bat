@echo off
chcp 65001 >nul

net session >nul 2>&1
if errorlevel 1 (
    echo [提示] 需要管理员权限来配置 Windows 防火墙规则。
    echo 请右键点击本文件，选择“以管理员身份运行”。
    pause
    exit /b 1
)

echo [LAN Drop] 正在添加 Windows 防火墙入站放行规则 (TCP 8899-8910)...
netsh advfirewall firewall delete rule name="LAN-Drop-FileTransfer" >nul 2>&1
netsh advfirewall firewall add rule name="LAN-Drop-FileTransfer" dir=in action=allow protocol=TCP localport=8899-8910 profile=private,domain,public

if errorlevel 1 (
    echo [错误] 防火墙规则添加失败。
    pause
    exit /b 1
)

echo.
echo [成功] 已放行 TCP 8899-8910 端口，手机现在可以正常扫码连接！
pause
