# 局域网文件快传工具（LAN Drop）

一款零第三方依赖的局域网无线传文件工具。电脑与手机共用同一个自适应网页站点：电脑打开即可看到扫码二维码与实时文件接收库，iPhone / 安卓手机扫码即开，无需安装任何 App，支持原画照片、4K 大视频、文档及纯文字/链接在局域网内极速互传。

## 核心特点

- **电脑与手机同一自适应站点**：桌面端双栏布局（扫码连接 + 目录管理 + 实时接收库），移动端触控优先（一键选照片/视频/任意文件 + 上传队列进度）。
- **真·扫码即连**：服务端纯本地离线生成高清 SVG 二维码，智能屏蔽 WSL / VPN / 虚拟机等虚拟网卡，优先识别真实 Wi-Fi 局域网 IP。
- **自动落盘电脑目录**：手机上传完成后，文件直接流式写入电脑指定接收目录（默认 `received_files/`），支持同名自动编号防覆盖，电脑端通过 SSE 实时收到新文件提醒与声音提示，无需二次手动点击保存。
- **双向同步与媒体预览**：支持电脑把文件拖进网页或目录发回手机；内置图片、视频（支持 HTTP Range 拖动进度条）、音频、PDF、纯文本在线预览。
- **文本/链接秒传**：支持手机与电脑之间快速互传文字、网址、口令并一键复制。
- **中英文双语与公网 IP 自动切换**：支持简体中文 / English 实时切换，默认根据用户公网 IP 所在国家/地区自动识别语言（中国大陆及港澳台自动中文，海外自动英文，纯离线时平滑回退到浏览器语言）。

---

## 快速开始

### 方式一：Electron 桌面客户端（推荐 · 独立 Windows 应用）
- **开发模式启动**：双击运行 **`启动Electron客户端.bat`**（或在终端运行 `npm install` 后执行 `npm start`）。
- **打包独立 `.exe` 客户端**：运行 `npm run build:win`，将在 `dist\` 目录生成无需安装环境的 `LAN-Drop-Portable-1.0.0.exe`（便携单文件版）与 `dist\win-unpacked\LAN Drop.exe`。
- **桌面原生特性**：内置独立后端无需配置 JDK、关闭窗口自动最小化到系统托盘、托盘右键快速打开接收目录/复制扫码地址、后台收到新文件弹出桌面通知、原生目录选择与文件夹定位。

### 方式二：Java 轻量脚本版（无需 Node.js）
双击运行文件夹中的 **`启动文件传输工具.bat`**。

#### 1. 启动服务（电脑端）
双击运行文件夹中的：
- **`启动文件传输工具.bat`**

启动后会自动在电脑默认浏览器中打开控制面板（如 `http://127.0.0.1:8899`），并生成手机扫码用的局域网二维码。

> 保持弹出的黑色命令行窗口开启即可持续提供服务；关闭窗口或按 `Ctrl + C` 停止服务。

### 2. 手机扫码上传（iPhone / 安卓通用）
1. 确保手机与电脑连接**同一个 Wi-Fi 路由器**（同一局域网）。
2. 打开手机：
   - **iPhone**：直接用系统「相机」扫一扫电脑屏幕上的二维码，点击顶部黄色横幅在 Safari 打开。
   - **安卓**：用系统相机扫一扫、浏览器扫一扫或微信扫一扫打开。
3. 在手机网页上点击 **「选照片 / 视频」** 或 **「选任意文件」**，可一次多选批量上传。
4. 电脑端网页会实时显示手机正在传输的进度条，传完即自动保存至电脑接收文件夹。

### 3. 电脑端管理接收文件
- 点击左侧 **「📂 打开接收文件夹」** 可直接打开 Windows 资源管理器查看已收到的文件。
- 点击 **「更改目录」** 可通过系统弹窗选择任意硬盘路径作为接收目录（配置自动保存到 `config.json`）。
- 每条收到的数据支持：**预览**、**定位**（在文件夹中选中该文件）、**下载**、**删除**。

---

## 常见问题排查

### Q1：手机扫码后打不开网页 / 一直转圈？
1. **检查防火墙**：Windows 防火墙可能拦截了局域网设备访问 `8899` 端口。右键 **`配置防火墙放行.bat`**，选择 **「以管理员身份运行」** 即可一键放行。
2. **确认同一局域网**：确保手机没有开移动数据断连或连在“访客 Wi-Fi”（访客网络通常开启了 AP 隔离禁止设备互通）。
3. **切换网卡 IP**：如果电脑装有虚拟机或代理软件，可在网页左侧「局域网网卡」下拉框中手动切换到 `192.168.x.x` 开头的 Wi-Fi 地址后重新扫码。

### Q2：iPhone 上传的 HEIC 照片在电脑网页缩略图不显示？
部分 Windows 浏览器不内置 HEIC 解码器，文件已完整原样保存在电脑接收目录中，可直接点击 **「定位」** 或 **「打开接收文件夹」** 用 Windows 照片查看器打开。

### Q3：微信内扫码打开后下载电脑文件受限？
微信内置浏览器可正常向电脑**上传**文件；如需从电脑**下载**文件保存到手机本地，点击微信右上角 `···` 选择 **「在默认浏览器打开」**（Safari / Chrome）即可。

---

## 开发者构建与测试

需要本地已安装 JDK 8（`javac` 与 `java` 已配置到 `PATH`）：

- 编译：运行 `build.bat`
- 运行单元测试与端到端 HTTP/SSE 集成测试：

```powershell
java "-Dfile.encoding=UTF-8" -cp build com.landrop.SelfTest
```

## 开源协议

本项目基于 [MIT License](LICENSE) 开源。

---

## English Overview

**LAN Drop** is a zero-dependency local-network file transfer tool powered by pure Java 8 and responsive HTML5/CSS3/ES6. Both desktop and mobile (iPhone Safari / Android Chrome / WeChat) share the same adaptive web UI:

- **Scan & Send**: Generates an offline SVG QR code locally and prioritizes real Wi-Fi/LAN adapters over virtual interfaces.
- **Auto-Save to PC Folder**: Files uploaded from phones stream directly into the chosen Windows folder with collision-safe renaming and real-time SSE notifications.
- **Bilingual (ZH / EN) with Public IP Auto-Detection**: Automatically switches between Chinese (`CN`/`HK`/`MO`/`TW`) and English (other regions) based on public IP geolocation, with instant manual toggle (`Auto (IP)` / `中文` / `English`) and browser-language fallback when offline.
- **Quick Start (Desktop App)**: Run `npm install && npm start` or `npm run build:win` to build a standalone Windows `.exe` with system tray, native folder picker, and desktop notifications.
- **Quick Start (Java Edition)**: Run `启动文件传输工具.bat` (or compile via `build.bat` and launch `java -Dfile.encoding=UTF-8 -cp build com.landrop.LanDropServer --open-browser`).

