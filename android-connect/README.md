# WardNote Connect · Android 0.1.8-preview (9)

独立评估包 `org.wardnote.connect.preview`。适用 Android 8 及以上与近期系统 WebView。只申请 INTERNET 权限。继续使用完全不需要联网权限的 WardNote Offline 时，无需安装此包。两个应用不共用资料或登录状态。此客户端不包含医院服务器，不会把 Offline 的记录自动上传。

1. 由获授权的管理员在专用 HTTPS 根站点部署相同版本的 WardNote Web 和所需同源服务。证书须通过系统校验，禁用重定向和第三方内容。仅使用虚构资料测试。机构使用仍须另行取得许可。
2. 应用启动仅显示本机八语入口。手动输入获核准的根地址，如 `https://ward.example.org/`。核对显示的主机和端口再连接。每次连接都会访问该站点。站点版的工作区和同步分别受网页账号及授权流程控制。连接确认本身不授权同步。
3. 选取或另存 .wnx、.wnpart、.wnmanifest 文件时先检查站点和文件。系统选择器只接受受支持、可读取并能提供文件名和大小的本地文档，每个文件最多 16 MiB。保持原文件名，使用空目录，每个文件分别确认。出现异常请自行检查是否留下未完成的文件，勿用残缺文件恢复。其他导出、打印、录音请用浏览器。浏览器和此应用的资料独立。
4. 先保存并退出站点账号，再点断开。断开会销毁当前网页，保留按站点隔离的本地数据，不能代替服务器注销。一般切到后台会暂停新请求，返回需再次确认。系统文件选择器例外，已有请求也可能完成。断开和冷启动均不自动重连。

## Scope and operation

Connect is optional. Android 8+ and a recent system WebView are required. Its only Android permission is INTERNET. The native start screen supports eight languages. The separate Offline package keeps its own data and does not need this package. No automatic migration or upload takes place. Institutional use needs separate permission.

Use a dedicated, institution-approved HTTPS root with the matching Web release, system-trusted TLS, first-party cookies, IndexedDB, Web Crypto and Web Locks. Confirm the exact host and port each session. Connecting loads the site. Login, authorization, team access and sync depend on the site's deployment and controls. Save and sign out before disconnecting. Local site data persists. Returning from the background normally requires confirmation, except during an Android file picker. Existing requests may finish. No automatic reconnection on cold start.

The WebView checks navigation and intercepted resource requests against one origin. This is not a network firewall. Require the approved WardNote code, restrictive same-origin CSP, no third-party resources or redirects, and appropriate network egress controls. WebView interception cannot guarantee inspection of every redirect, socket or system service. Test only with synthetic data. No general JavaScript-to-native interface, recording, camera, printing or generic file downloads are exposed.

The top-level page receives a scoped message port. Await `window.WardNoteSecureSave.save(blob,name)` for .wnx, .wnpart and .wnmanifest only. Files must retain their generated names, be at most 16 MiB each and use a supported local document provider. Choose an empty folder and confirm each save individually. Read-back verifies byte count and SHA-256. Inspect failed exports for partial files. The web application must validate and decrypt imported contents. A file extension alone cannot prove encryption. Other exports require a separate browser workspace.

## Local build / 本地构建

Use PowerShell, Node.js, the existing JDK 17, Android SDK 35 and Build Tools 35.0.0. Choose a fresh output path outside this source directory for each command.

```powershell
node .\tests\save.mjs
.\build-connect.ps1 -ToolsDirectory $tools -OutDir $newOutput -Unsigned
```

The unsigned check includes 43 JVM policy cases, JavaScript message tests, source guards, compilation, APK alignment, permission and package checks. A maintainer with the preserved external preview signing setup may omit `-Unsigned` and specify a different new output path. The signed build additionally checks the certificate fingerprint. Keep keys, passwords, recovery material and intermediate output outside all source and distribution packages.

本机检查仅覆盖上述软件路径。真实设备的登录、站点授权、文件选择和恢复、切换前后台、页面安全区域、键盘、八语排版、网络策略及临床使用仍待验证。请勿把测试构建当成真实机构部署验证。

Physical-device testing of authorization, TLS, file providers, backups, background transitions, UI layout and supported languages is pending. Hospital integration and clinical validation remain separate.

