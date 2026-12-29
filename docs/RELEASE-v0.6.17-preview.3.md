## WardNote · Web 0.6.17 UI r7 / Android 0.1.8-preview

**For an offline first launch on Android, choose Offline.** Connect is a separate client for an approved HTTPS site. It cannot access the Offline workspace. Both apps use version code 9 and have separate application IDs. This is a technical preview for synthetic data only.

| Choose one | Use it for |
| --- | --- |
| [Windows x64](https://github.com/Alias1027/wardnote/releases/download/v0.6.17-preview.3/wardnote-0.6.17-ui-r7-portable-win-x64.zip) | Extract to a new writable folder and launch `Start-WardNote.cmd`. |
| [Static PWA](https://github.com/Alias1027/wardnote/releases/download/v0.6.17-preview.3/wardnote-0.6.17-ui-r7-static-pwa.zip) | Deploy to a trusted HTTPS site. The static package has no ward service. |
| [Android Offline](https://github.com/Alias1027/wardnote/releases/download/v0.6.17-preview.3/wardnote-android-0.1.8-preview.apk) | Work locally without an internet permission. Back up before updating the existing app. |
| [Android Connect](https://github.com/Alias1027/wardnote/releases/download/v0.6.17-preview.3/wardnote-connect-android-0.1.8-preview.apk) | Open a separately deployed site after confirmation. Requires Android 8+ and a current WebView. |
| [Combined source](https://github.com/Alias1027/wardnote/releases/download/v0.6.17-preview.3/wardnote-0.6.17-ui-r7-android-0.1.8-preview-source.zip) · [SHA-256](https://github.com/Alias1027/wardnote/releases/download/v0.6.17-preview.3/SHA256SUMS.txt) | Includes the browser app, server, Offline, Connect, tests and documentation. |

### Changes since UI r6

- New patients start as unassessed. Verify two identifiers to link visits, review history and compare results with matching units. Undo a link if needed.
- Track medication changes and follow-up dates. Review editable discharge and referral drafts. Import an encrypted visit or handoff into a separate read-only inbox.
- Optional ward service with individual accounts, revocation, reviewed handoff snapshots, named replies and explicit refresh. Select one recipient or the entire ward. Future members can read prior ward-wide posts. Local edits do not change a published snapshot.
- Text-only backups omit audio. Before upgrading, finish recordings, save drafts and verify a full encrypted backup. Keep the previous folder and site data. Do not uninstall Offline to switch clients.
- The case-library JSON export is plaintext and may identify a person. Review and de-identify before authorized transfer. There is no automatic exchange, live co-editing or order execution.

Local synthetic checks covered 254 core tests (one platform skip), 373 browser checkpoints across 26 suites, a simulated upgrade with 1,221 records and audio, and separate Connect policy and package checks. Physical Android devices, low-resource hardware, institutional networks, clinical use and native-language review remain unverified.

## 中文说明

**希望在手机上首次脱机使用，请下载 Android Offline。** Connect 供已有可信 HTTPS 站点的用户单独安装，两者不共用账号和资料。两款应用的版本码均为 9。仅供使用虚构资料进行技术评估。

- **查房与复诊**　新建患者默认“尚未评估”。核对两个身份标识后可关联或解除既往就诊，查看用药变化、同单位检查趋势与随访日期。支持核对转诊和出院摘要。
- **离线交接**　选定一次就诊或一份已复核的交接，导出加密文件。导入后在独立收件箱只读查看。备份可选择仅文字或含录音的完整版本。
- **可选病区服务**　默认关闭，需独立部署。交接时可指定一人或明确选择全病区。新加入的成员也可查看以往全病区消息。接收方可按权限签收、澄清和追加回复。已发布的内容保留当时版本，后续修改需另行发布。无实时共编、自动全库同步或正式医嘱执行。
- **升级前**　保存草稿，结束录音并核验完整加密备份。文字备份无法恢复原声。Windows 请解压至新目录，保留原目录与站点数据。请勿卸载 Offline 来换用 Connect。病例库导出为可能含身份信息的明文 JSON，须在获准的范围内复核和去标识化。
- **验证范围**　本机主程序测试通过 254 项，平台相关跳过 1 项。浏览器共 26 组、373 个检查点通过。模拟升级保留 1,221 条记录及录音。Connect 另做策略和安装包检查。真机、低配置设备、院内环境、母语审阅和临床验证待完成。

[连续照护 / Continuity](https://github.com/Alias1027/wardnote/blob/v0.6.17-preview.3/browser-pwa/docs/CONTINUITY.md) · [病区服务 / Ward service](https://github.com/Alias1027/wardnote/blob/v0.6.17-preview.3/browser-pwa/docs/TEAM.md) · [Connect](https://github.com/Alias1027/wardnote/blob/v0.6.17-preview.3/android-connect/README.md) · [许可 / License](https://github.com/Alias1027/wardnote/blob/v0.6.17-preview.3/LICENSE) · [反馈 / Feedback](https://github.com/Alias1027/wardnote/issues/new/choose)

Personal noncommercial evaluation under the project license. Institutional or commercial use requires prior permission. Use fictional examples in feedback. 请勿提交真实患者资料、录音、备份或任何密钥。机构或商业使用需事先获得许可。
