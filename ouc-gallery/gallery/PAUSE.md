# 已按用户指示暂停 · 2026-12-27 15:35（北京时间）

仅在用户主动要求继续后复工。已检查，项目无运行中的 Blender、编码、渲染或发布进程。影集文件只会被动读取本地目录清单。

当前可编辑母版为 hub_rework/OUC_WestCoast_Interior_R5a.blend。14 个场景、13 条共存的 3 秒轨道，检查见 INSIDE_VERIFIED.json。影集在根目录 海大影集.html。共 101 件，92 张静帧、9 个已有无声镜头，综合体首册 26 件。新增 13 张 3840 长边的室内图已发布。运行 python gallery/check.py 可复核。

- 末批 proofInsideA 已完成并正常退出。B:\OUC_Archive\20261227_Interior\checks\tracksA 已检查四个新增镜头 10–13 首、中、尾共 12 张试帧，尚未出完整视频。tracksA_angles 八个候选取景已检查。优先采用 desk、tier、lounge、stacklit、tread，entry 上方顶棚过多、study 书架遮挡、quarter 贴近墙体，需换角度。此前 tall、wide、greeting 已试拍，也可出图。不要重复已发布帧。复工前先复查运行中的进程、日志和文件。
- 室内高质量批次对应 hub_rework/interior_motion.py 的 nativeInTracks 模式，以 R5a 为输入。首轮取样合格才可继续完整编码。gallery/catalogue.py 有以上视角及视频的说明，gallery/publish.py 会自动略过未完工文件。
- 另有 B:\OUC_Archive\20261227_Wetland\checks\draftParkA.blend 湿地合并工稿，基于 R5a，未代替主工程。已重开，67 组 GN、64801 个实例点。仅对初级独立场景做过实渲，合并后需再看道路交接、桥头落脚、岸石与植栽、草坪 OUC 字样，检查后才发布。详见 wetland_rework/STAGE.md。
- 继续保持学习综合体优先。未改漫游、UE 或无畏契约。用户先前打开的 Blender 窗口已退出，旧工程的退出快照和自动保存文件已复制到 B:\OUC_Archive\20261227_Interior 并核对哈希。
