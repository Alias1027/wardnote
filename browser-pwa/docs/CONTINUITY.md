# 连续照护与交接 / Continuity of care and handoffs

Web 0.6.17 UI r7 · Android Offline / Connect 0.1.8-preview (9) · 技术预发布 / Technical pre-release

## 在原有页面使用

1. 新建患者时病情默认为“尚未评估”。旧记录保留原值，旧版已存的“稳定”可能来自旧默认值，请复核。打开“关联既往就诊”选择一个既往就诊并核对两个标识，关联其所在组。患者姓名相同不会触发合并。误关联时在患者资料中将本次解除，再按需重新关联。旧记录不作批量转换。只有同一工作区内已建立的关联能串联历史。
2. 患者页展开“连续照护”。本机患者码仅编码随机标识，仍应作为敏感资料保管。在“患者管理”输入或粘贴代码，支持 BarcodeDetector 的设备可选取二维码图片。核实患者后进入对应就诊。代码不能跨工作区查询资料，也不能代替身份核对。
3. “既往就诊”可查看关联记录、经复核的病历和跨次趋势。相同指标名、单位且采样时间明确、已核对的结果才会放在一起。无单位换算、自动诊断或历史用药自动沿用。使用“用药变化”记录开始、调整、停用及复核，仅作工作备忘。随访日期到期后，工作台列出需跟进的患者，含出院患者。需手动完成或改期，无系统后台通知。
4. “转诊摘要”和“出院摘要”从已核对的病历、用药及未完成事项起草，可手改，补充接收情况后重新核对。摘要不会包含全部来源细节。改动来源会停用旧版打印及传输，需核对新旧内容。浏览器支持打印。Android 客户端不提供此处打印。核对属于工作记录，不构成正式签署。
5. “核对与交接”生成 SBAR，复核后可手记接收人、澄清意见或导出交接包。回执仅针对特定版本，不能代替正式交班或完成待办。本地手记不验证签收者身份。可选病区另有独立授权及具名回复。
6. 本次就诊加密包或交接包（.wnx，最多 2 MiB）使用独立的 12–200 字符口令，另行传递，需核实发送方及授权。预览后在本地工作区“数据管理”导入到隔离的只读收件箱。仅导出选定就诊允许的字段或一份已核对的交接，排除音频、私人备忘、教学复盘和未核对的病历草稿。检查和任务可以仍待核对。请防止转述内容中包含敏感信息。接收资料不会自动并入患者档案，重复或旧版会被拒绝。加密不能认证发送人。工作区备份包含该收件箱。
7. “设置与帮助”分卷备份默认完整，空间不足时可选择文字备份。后者保留记录、转写及录音元数据，不包含音频，不能用于找回原声。仅向新的空账号恢复，先核验所有分卷和清单，保护原设备和完整备份。单次就诊存储视图估算当前记录及原声，未计索引、历史版本、密文开销与备份。仅按既有保留策略处理原声，没有新增自动清理。
8. 机构账号在“数据管理”或已复核的 SBAR 进入病区交接。完整 Node 服务由管理员启用。独立人员登录、显式确认、按需刷新。接收范围默认留空，必须选择一名有回复权限的接收人或明确选择全病区。可勾选附带当次就诊的只读资料（上限 96 KiB），含患者信息、背景、已核对病历、检查、用药变化和待办。超出时仅能发布 SBAR，或另行使用离线加密包。病区共享内容对今后加入的授权成员也可见。定向内容只供发送人、接收人访问。原作者可发布同一来源的新版本，其他具名人员按权限阅读、追加回复或澄清。发布后原数据的更改不会追溯到已发送版本。禁用实时共编和共享密码。参阅 [部署与撤权](TEAM.md)。

## 文件接口及限制

“病例库 · 导出 JSON”只在本机预览后生成明文 wardnote/1 文件，可能含姓名、出生日期、就诊号及可识别叙述，并未自动脱敏。请先获得授权、核实正文后按当地要求去标识化。经本机病例库导入器检查兼容，无自动上传、群体登记或回写。Connect 只保存允许的加密文件。正式医嘱预留 [只读上下文协议](clinical-context.schema.json)，仅为独立开发参考，未启用传输、开立、执行、签署及结算。机构使用及定制仍适用现行许可。

建议先用虚构病例试用。初次使用网络版需可信站点，离线版无需网络权限。新旧程序间切换前先核验完整备份，旧版可能不识别新记录或文字备份，避免用旧版继续写入新版工作区。备份不能替代临床机构正式流程。

## English

New encounters start as not yet assessed. Check old “Stable” entries. Select a prior encounter only after checking two identifiers. An explicit link groups visits within one local workspace. Unlink a mistaken visit before linking it again. Local QR codes carry a random identifier. Type or paste it, or select a QR image on supported browsers. Treat codes as sensitive and check the patient independently.

Open Continuity of care to review earlier visits, medication changes and reviewed results with matching names, units and known sample times. Due follow-ups appear on the dashboard, including after discharge. There are no background notifications. Review discharge or referral drafts after editing and after changes in source data. Printing is available in the browser. A manual handoff response refers to one reviewed SBAR version. It neither authenticates the recipient nor completes pending tasks.

Review the selected visit or SBAR before exporting an encrypted .wnx file (2 MiB limit). Share its separate 12–200 character passphrase through a different channel. Verify the sender independently. Data management imports into a read-only inbox, without merging into local charts. Some tasks and labs may still require review. Audio, private memos, reflections and unreviewed note drafts are excluded. The inbox is included in workspace backups. Full backup remains the default. Text-only backups retain transcripts and metadata but cannot restore audio. Verify every part and manifest and restore into a new account only. Keep previous versions, devices and complete backups. Older versions may not handle new record types or text-only backups.

The optional ward service requires a configured Node deployment and individually authorized institutional accounts. Choose one eligible recipient or explicitly select the ward. New members also see prior ward-wide posts. Optionally include a read-only visit snapshot up to 96 KiB. Publish reviewed handoffs explicitly, refresh on demand, and append named replies. Readers cannot edit. The source author can post a newer version. No live co-editing, shared login or automatic synchronization. Offline and static builds have no team service. Android Connect opens a separately approved HTTPS site and saves only supported encrypted files. It does not share Offline storage.

The case library handoff exports plain JSON manually. It may identify patients. Review, obtain permission and protect or de-identify the file before sharing. The read-only order context schema is a design contract only. No order execution, automatic registry or real hospital integration is enabled. Use synthetic data for evaluation. Local tests do not establish clinical effectiveness or hardware compatibility.


---

# Continuity aids / 连续查房辅助

WardNote 0.6.12 · 2026-10-18

本产品首先是可独立使用的便携式查房记录。完成首次离线资源准备后，文字记录、变化对照、SBAR 预览、人工修改、核对和本机备份不依赖 EMR/HIS、云端模型或互联网。医院接口、院内身份认证、外部识别及同步仅为可选扩展；其缺失不应被当作核心产品不成熟的依据。不同国家、语言和基础设施环境应能使用同一套核心记录流程。脱机模式不等于无需首次安装或资源准备，也不自动满足机构使用的安全要求。

WardNote is primarily an independently usable, portable ward-round worksheet. After initial offline preparation, text notes, comparisons, SBAR previews, manual editing, review and local backups do not require an EHR/HIS, cloud model or internet connection. Hospital interfaces, institutional authentication, external recognition and synchronization are optional extensions, not core maturity criteria. Initial installation/resource preparation and deployment-specific safeguards still apply.

## Changes since the previous round / 自上次查房以来的变化

- 在“每日查房”中按需展开；按记录日期、建立时间排序，同一天的前次查房也可以对照。
- 对比两份记录**当前保存的版本**，展示字段前后文字及评估与计划。它不是当时状态的历史快照或自动病情判定；回填或修订历史记录后，对照随之更新，必要时查看修改历史。
- 空白明确为“未录入”，不能据此认定正常、未变化或问题已解决；没有前次记录时不推算。
- 补充资料列表根据录入/更新时间筛选，从前次记录建立时间至当前时点；查看历史查房时，上限为该条记录的更新时间。它不是临床事件发生时间，也不是未读清单。检查的实际采样时间仍在来源内。
- 支持查看同一患者的原始来源、版本和更新时间；修改源记录仍走现有保存机制。

Expand the optional panel in Daily rounds. It compares the currently saved versions of consecutive notes, including same-day rounds. It does not reconstruct the historical state or infer clinical change. Blank fields remain explicitly unrecorded. Associated entries are filtered by entry/update timestamps, not clinical event times; the upper bound for a historical note is its saved update time. Source versions, update times and source contents remain available. Historical corrections may alter the comparison.

## Brief handoff preview / 简版交接预览

在“核对与交接”选择“生成交接预览”。SBAR 分区引用当前患者信息、最近一次初诊/背景、最近一次查房的已记录判断与计划，以及当前未完成待办的负责人、期限及下一步。不会从旧查房自动填补最近空白，也不推断诊断、危急程度或正常结果。独立检查表和备忘不会自动全量复制，交接前需核对是否存在遗漏的关键结果或备忘；可手动补充。原文较长时预览也会较长，可人工精简。

预览作为现有“阶段摘要”记录保存，保留生成语言、来源引用与时间。可编辑、查看历史、核对；修改会清除复核状态，新增/修改相关源记录或完成待办后旧预览需重新生成。重新生成产生一条新摘要，旧摘要及其编辑历史保留。来源变化时不允许将旧预览重新标为已核对或通过专用按钮复制。核对后才启用“复制已核对交接”；复制前再次检查最新源版本。此限制不阻止人工选中文字，不能视为访问控制。

In Review and handoff, choose Generate handoff preview. Local SBAR assembly quotes patient details, the latest initial/background entries, the latest daily assessment/plan, and open tasks with owner, due time and next action. It does not fill a blank current note from older rounds or infer diagnoses. The separate laboratory table and memos are not copied wholesale: review for relevant omissions and add them manually. Long source wording remains long until edited.

The preview uses existing summary storage, generated-label language, source references/times, revisions and review. Editing clears review. Changes or additions to relevant records, including completed tasks, invalidate the snapshot; regenerate to create a new draft while retaining old versions. The dedicated copy action requires review and rechecks current sources. Manual text selection remains possible. Neither review nor copying establishes formal sign-off, acceptance by the receiving team, or EHR entry. No model call or automatic transmission is made.

## What to borrow from comparable products / 同类产品功能取舍

| 功能 / Feature | 判断 / Decision | 理由 / Reason |
|---|---|---|
| 变化对照、SBAR、来源定位、核对 / Comparison, SBAR, provenance, review | 核心适用 / Core fit | 利用本机记录减轻重复抄写，维持独立性 / Reduces repeated work using local records |
| 便携备份、多语言、简洁导航 / Portable backup, languages, simple navigation | 核心优先 / Core priority | 适应不同基础设施 / Useful across infrastructure settings |
| 自定义短语与词汇提示 / Personal phrases and terminology cues | 按需小规模评估 / Evaluate selectively | 不能自动填正常、否定或剂量 / Must not autofill normal findings, negatives or doses |
| EMR/LIS、院内认证、跨设备同步 / EHR/LIS, institutional identity, device sync | 可选扩展 / Optional extension | 不可成为首次使用、核心读写或备份的前提 / Must not gate core use or backup |
| 厂商医疗语音能力 / Vendor medical speech services | 可替换适配器 / Replaceable adapter | 语音为辅助，质量与授权依实际服务验证 / Speech is optional; verify service quality and authorization |
| 医嘱、计费、审批、人员排班 / Orders, billing, approvals, staff scheduling | 不纳入 / Out of scope | 属于正式院内管理职责 / Belongs to institutional systems |

界面翻译和自动测试不等于母语临床审校、真实设备或医院验收；相关验证见 [后续计划](RELEASE-CHECKLIST.md)。

Translation and automated checks do not replace native clinical review, physical-device testing or hospital acceptance; see the [follow-up checklist](RELEASE-CHECKLIST.md).

## Bedside navigation and source follow-up / 床旁导航与来源跟进

0.6.11：患者页提供上一位、下一位及可搜索的在院患者列表，顺序与工作台床位排序一致，当前分区保留但不会带入上一患者的记录。保存失败时阻止切换；录音中须先结束并保存。已出院患者仍从患者管理查看，不进入在院切换队列。

“核对与交接”中的未完成事项为现有待办的折叠视图，包含负责人、期限、下一步及编辑入口。它不是另一份清单或团队平台；完成操作更新原事项并使旧 SBAR 预览需重新生成核对。查看回报不会自动标记已完成，保存失败会还原勾选状态。

来源预览显示版本、更新时间及适用的核对/完成状态，支持打开本患者的原始记录。SBAR 保存时的引用与当前来源继续区分；修订原始记录不会悄悄改写旧交接。临床文本不随界面语言切换而翻译。后续候选能力见 [路线记录](ROADMAP.md#selective-borrowing-deferred-directions--同类产品启发的后续方向)。

Version 0.6.11 adds previous/next inpatient navigation and a searchable list in the same bed order as the census. It preserves the selected section, not the previous patient's note. Failed saves block navigation, and recording must be ended and saved first. Discharged patients remain available through Patient management, outside the inpatient sequence.

The collapsed unfinished-task view in Review and handoff uses the existing tasks, including owner, due time, next action and editing. Completion updates the original task and invalidates the old SBAR preview; viewing a result does not complete it. Failed writes restore the checkbox. Source previews show version, update time and applicable review/completion state, with a link to the current patient's original record. Saved SBAR quotations remain distinct from current sources. No interface change translates authored clinical text. Conditional future features are documented in the [roadmap](ROADMAP.md).
