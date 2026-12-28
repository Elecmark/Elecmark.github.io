"""Curated photographic sequences. An image is eligible once its final file has landed.
Key format: prefix/stem | Chinese title | caption. Missing planned exposures are omitted.
"""
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sources={
 'h':('hub_rework/stills','R2'),
 'i':('hub_rework/interior_stills','R5 · 补拍'),
 'j':('hub_rework/detail_stills','R5b · 综合体精修'),
 'a':('axis_rework/stills','R3a'),
 'c':('coast_rework/stills','R4'),
 'e':('east_rework/stills','R5'),
 'w':('wetland_rework/stills','R6'),
 'ma':('axis_rework/motion','R3a'),
 'me':('east_rework/motion','R5'),
 'mi':('hub_rework/interior_motion','R5 · 补拍'),
 'mw':('wetland_rework/motion','R6'),
 'pa':('renders/phase2a','早期 · 2A'),
 'pb':('renders/phase2b','早期 · 2B'),
 's':('renders/showcase_preview','早期 · 样片'),
 'b':('7ma_pilot','试点 · 7MA'),
}
books=[]
def book(key,label,en,desc):
    books.append(dict(key=key,title=label,en=en,desc=desc,chapters=[]))
def seq(key,title,kicker,deck,body):
    photos=[]
    for line in body.strip().splitlines():
        name,caption,desc=(s.strip() for s in line.split('|'))
        p,f=name.split('/')
        folder,release=sources[p]
        video=p.startswith('m')
        url=folder+'/'+f+('.mp4' if video else '.png')
        photos.append(dict(id=p+'-'+f,src=url,version=release,title=caption,desc=desc,video=video))
    books[-1]['chapters'].append(dict(key=key,title=title,en=kicker,desc=deck,photos=photos))

book('hub','学习综合体','Learning complex','从大厅仰望木舟，循连桥入内，再走到面向黄海的阅览席。')
seq('atrium','中庭仰望','The atrium','西侧入口通向一个高敞的中庭。走到舟底，头顶的木肋一层层向外张开，三角形天窗把阳光送到大厅地面。',"""
h/hull | 创想之舟 | 从大厅正中抬头。舟底、两层连桥与天窗落在同一条视线上。
h/high | 舟首与天光 | 升到回廊的高度，悬索在三角网格前显出细密的线条。
j/bowl | 走进创想之舟 | 木阶弯向讲台。沿两侧折返梯上楼，就能从弧形护板后面回望讲堂。
j/window | 窗前的灵山岛 | 书架在这里向两侧分开。越过蓝色座椅，岛影落在玻璃窗的正中。
i/wide | 大厅的另一侧 | 从侧面绕过舟首，长梯与层层退进的书廊同时进入视野。
i/tall | 迎着光走进中庭 | 越过西侧栏板，看地面上的光斑怎样延伸到东侧。
h/info | 服务台前 | 柜台贴着楼梯转折，深处是玻璃隔断后的书架。
i/entry | 西门与门禁 | 沿西门进入，近处是闸机，远处是舟首。
i/desk | 服务台前的问询区 | 收近视角，查看服务台的木饰面、照明和座位。
i/greeting | 借阅与问询 | 在一层的视点看服务台、照明和梯下空间。
i/spine | 木肋的节奏 | 顺着舟底看向中庭深处，木色在迎光与背光之间变化。
""")
seq('bridge','走上连桥','Bridges','先从回廊看整条舟身，再靠近玻璃与扶手。人走在桥上时，两侧的木肋逐渐抬高，直到视线越过船舷。',"""
h/loft | 与舟身平视 | 从转角看悬挂结构，斜跨的连桥从两层楼不同的高度探出。
i/tier | 上层回廊 | 站在北侧上层，俯看层叠的舟舷和中庭。
i/walk | 通往讲堂的桥 | 沿较低的一座敞桥走进木构围合的讲堂。
mi/12_UpperDeck | 沿上层廊道 | 从侧面接近木舟，观察光线和视差。
i/cross | 玻璃连桥内 | 黑色框架与两道扶手向前收束，桥尽头可以看见席位和钢桁架。
mi/10_Glasswalk | 从廊桥入舟 | 顺着玻璃连桥，向舟内走去。
i/return | 从舟里回望 | 隔着透明侧墙向外看，脚下是中庭的空隙。
i/pier | 斜跨中庭 | 换到另一座桥，看木肋在桥口两侧让开。
i/beam | 桥与书廊 | 越过舟体看横向连通的廊道。
i/quarter | 由下向上 | 从低一层的回廊看两座斜跨的桥。
i/tread | 上楼途中 | 中庭两侧的退台随楼层改变。
i/timbers | 舟舷近处 | 木材、拉索与玻璃交叠的局部。
""")
seq('forum','舟内与天窗','Inside the ark','进入舟身，座席沿着两侧弧线层层升高。视线上方，白色钢架跨过木色的内圈。',"""
j/bowl | 舟腹里的讲堂 | 射灯沿弯木护板排开，顶上的透光膜隐约映出三角形钢架。
j/lantern | 透光天幕 | 从讲台旁抬头，灯带横跨天幕。吊杆把天幕接到上方桁架。
h/lecture | 创想之舟内部 | 正对半环形座席与两侧折返梯。抛光地面映出天窗。
mi/13_Forum | 走进讲堂 | 沿座席之间的通道靠近天窗。
i/lantern | 天窗之下 | 沿舟内开口向上，观察三角网格、边梁和弧形木饰面。
ma/02_Lantern | 天光流转 | 3 秒移动延时。光影沿天窗与木肋移动。
""")
seq('library','图书馆与阅览席','The library','从中庭的亮处转入书架之间。靠窗的座椅向东，玻璃外是校园中轴和海面。',"""
j/window | 从书架之间望海 | 窗前挑空连起两层阅览室，木扶手在玻璃前留下一道细线。
j/eastdesk | 午后的阅览桌 | 从六层看挑空的海景窗。长桌外侧压着校徽，窗下的斜架上陈列着期刊。
j/gilt | 绿灯下 | 一对弧形灯罩映着整排窗，两根开关拉绳垂在黄铜灯座上方。
j/racks | 窗边期刊架 | 倾斜的托板让每本期刊露出封面。书刊名称与封面图案均为模型里的示意设计。
j/subjects | 架上的海洋学 | 从潮汐到海底地质，书脊按海洋学科设计。每册都有单独的封板与书芯。
j/salt | 走到栏杆前 | 顺着七层玻璃扶手望向六层，能看到绿灯长桌和窗外的校园中轴。
i/ring | 环灯下的书廊 | 格栅吊顶与悬挂的圆灯把目光引向尽端的玻璃窗。
i/lounge | 窗边休息区 | 低椅和边几排在长窗前，留出看海的视线。
i/green | 大阅览室 | 成排的木桌和绿玻璃灯罩沿着柱网展开。
i/aisle | 书架之间 | 沿着书墙与阅览桌之间的通道望向采光面。
i/stacklit | 翻书时分 | 书架和长桌之间的光线变化。
i/reading | 落座之前 | 在书桌旁回看靠窗座位。
h/lamp | 桌上的绿灯 | 绿玻璃双罩灯、黄铜底座与木桌面。浅景深保留了近处的反光。
i/sunlit | 桌面上的晨光 | 桌沿之上，灯罩的弧线与玻璃外的水平线相接。
mi/11_ReadingBay | 走近海景窗 | 推过书架和环灯，穿过玻璃看灵山岛。
i/ocean | 窗前 | 视点移向玻璃栏板，桌椅和中轴远景逐渐重叠。
a/study | 面朝黄海 | 越过窗框，视线沿校园中轴一直抵达远处的灵山岛。
""")
seq('portal','东西两面','Two elevations','西立面以层层内收的门框迎接来人，东立面将竖向石材与海景窗并置。',"""
h/gate | 海之门 | 从大台阶前正看西入口，门框一层层退向玻璃幕墙。
h/threshold | 门下仰望 | 侧面观察门框进深和雨棚，路灯与停放的车辆给出尺度。
h/east | 面海的书窗 | 从东面看纵向窗间墙和中央的通高玻璃。
a/letterbox | 从西广场望去 | 红心与白色字母在前，综合体的西门框出天光。
a/crest | 从浩海广场回望 | 百年纪念装置、东侧台阶与海景窗落在中轴上。
""")
book('axis','东西中轴','Campus axis','从西广场穿过学习综合体，经过浩海广场，在东门回望。')
seq('west','西广场','West square','沿着广场走向海之门，红心、树影和层叠门框先后占满视野。',"""
a/heart_coastsun | I ♥ OUC | 西广场上的合影点。白色字母背后是综合体入口。
a/row | 树影与门廊 | 从步行道一侧看林荫和台阶。
a/letterbox | 广场中轴 | 穿过红心与字母装置望向海之门。
""")
seq('square','浩海广场','Haohai square','海大印章和两组年份立在东立面前。台阶的另一端朝向黄海。',"""
a/bank_oceanam | 海风里的广场 | 从侧面看广场、行人和综合体长窗。
a/seals_oceanam | 1924 · 2024 | 靠近红色印章，看纪念装置与铺地之间的投影。
a/crest | 东侧中轴 | 从远处看装置与建筑立面之间的尺度。
a/steps_oceanam | 从东阶出发 | 雨棚下的阴影越过石阶，海岸在中轴尽头。
a/long | 海天一线 | 视线从屋顶高度沿中轴一直越过校门。
""")
seq('eastgate','校门与旗阵','The east gate','离开综合体，回看建筑和山脊。',"""
a/silk | 旗帜与远山 | 透过旗杆之间的空隙回望学习综合体。
a/facade | 东门正面 | 低矮的门岗分列两边，石质题名墙留在中间。
a/gateletter_oceanam | 中国海洋大学 | 侧光在石材和红色校名之间留下窄窄的阴影。
""")
book('east','东区学院','East campus','从海德楼走进信息楼群，再向智慧海洋大楼的临海一侧转去。楼群部分细节依据公开设计图推定。')
seq('haide','海德楼与交叉学科楼','Courtyards','银灰挂板、深色窗带与沿街树列形成不同尺度的边界。',"""
e/haide | 海德楼 | 站在道路转折处看楼名和玻璃入口。
e/spark | 海德楼东翼 | 看树木、草坪和低处的通透玻璃。
e/inter | 新兴交叉学科楼 | 转角的两面墙在日照下呈现不同色温。
e/house | 楼角的人行道 | 阴影横穿石材分缝，行人沿墙边经过。
e/across | 连廊前 | 玻璃与窗间墙映着对面的天空。
""")
seq('info','信息楼南北院','North & south','两组院落之间，架空连廊、地面入口和屋顶花园构成连续的路线。',"""
e/arcade | 架空连廊 | 从绿地一侧看二层廊桥与首层通道。
e/north | 北院俯瞰 | 透过屋面看院落、裙楼和种植区的关系。
e/south | 南院俯瞰 | 低处的绿化屋顶围着内院。
e/nine | 南楼石阶 | 拾级而上，入口透出暖色门扇。
e/ten | 北楼入口 | 在台阶前看幕墙与石材的交界。
e/lantern | 从西庭望去 | 松针与枝杈遮住一部分规整的窗格。
e/sunhall | 午后的树影 | 行道树把建筑底层分成几段明暗。
e/facets | 门前的导向牌 | 近处的道路标线指向灰色雨棚。
e/glass | 玻璃的倒影 | 靠近入口看幕墙反射和台阶收边。
""")
seq('smart','智慧海洋大楼','Smart ocean','抬高视点，观察靠海一侧的围合体量和屋顶。',"""
e/tower | 街角看主楼 | 前后两组体量隔着绿地展开。
e/loop | 沿街的门廊 | 看立面竖向构件如何落到入口雨棚。
e/seadeck | 方院与屋面 | 屋顶分格和庭院从高处连成一片。
e/wing | 从东北看楼群 | 连续的浅色立面在墙角折向内院。
e/air | 东区一览 | 从上空核对学院楼与综合体、广场及水系的关系。
""")
book('coast','黄海之滨','The shore','越过海军路，顺着栈道去看海。远景的灵山岛依据公开高程数据塑造。')
seq('shore','从校门到海边','Along the shore','从校园中轴走到岸边，脚下的铺装换成了木板和细沙。',"""
c/long | 海岸在前 | 从校内高处看中轴、岸线与远岛。
c/seaGate | 路的另一侧 | 回头看校门、山脊和旗帜。
c/crosser | 过街之后 | 两个人沿着铺地走近海岸。
c/viewpoint | 观海台 | 栏杆在中间断开，为下海的石阶让出位置。
c/seaside | 从海滩回望 | 从低处看台阶、东门和起伏的远山。
c/bluewalk | 花带旁的弯道 | 木板路沿海岸弯向远处，跑道贴着它延伸。
c/pier | 并肩看海 | 在栈道上看背光的人物与岸边的草丛。
c/timber | 贴近木栈道 | 斜射的光在栏杆和木板上留下窄长的影子。
""")
seq('tide','潮线与远岛','Tidelands','海面在不同的观察高度下，时而照出天空，时而露出水下的礁石。',"""
c/amber | 岛与晨光 | 海面上一条亮带沿着湿沙伸到岸边。
c/silhouette | 岛前的剪影 | 近处的长椅、人和礁石将岸线分成几段。
c/stones | 近岸礁石 | 看浅水的反光、碎波与露出水面的石头。
c/sandbar | 灵山岛 | 在海面高度看远岛的山脊和空气透视。
c/wavetop | 越过路口 | 海军路、观海台和弯曲的步道在这里交接。
c/birds | 沿岸俯瞰 | 从上方看海滩宽度和滨海绿带。
c/pool | 岸边水池 | 矩形水面紧贴自然岸线。
c/overflight | 越过潮线 | 从海上回望校区，沿岸线辨认大道与组团。
""")
book('motion','动态镜头','Motion studies','原生 1920 × 1080，24 帧／秒。每段 3 秒，可循环观看。当前为无声试镜。')
seq('films','光影与行进','Moving views','从三角天窗出发，推向中轴、海岸与东区庭院。',"""
mi/10_Glasswalk | 走过连桥 | 从玻璃和钢框的阴影下走到舟内。
mi/11_ReadingBay | 窗前看海 | 从环灯下走向落地窗。
mi/12_UpperDeck | 上层回廊 | 向前移动时，舟身外的木肋逐渐展开。
mi/13_Forum | 讲堂天光 | 光影掠过弧形座席与地面。
ma/02_Lantern | 创想之舟 · 天窗 | 在移动中观察光影掠过中庭。
ma/01_Portico | 西侧门廊 | 沿中轴看层层后退的入口。
ma/03_Haohai | 浩海广场 | 从纪念装置前看向学习综合体。
me/04_Landfall | 向岸飞行 | 从海面上空靠近陆地。
me/05_LowTide | 近岸低潮 | 贴近水线观察光斑的变化。
me/06_SunCrossing | 观海台 · 光移 | 看海面和铺地上的光线流转。
me/07_SilverCourt | 银灰庭院 | 穿过学院楼之间的院落。
me/08_Haide | 海德楼 · 日影 | 光线沿窗带和墙角移动。
me/09_SmartOcean | 智慧海洋楼 | 观察围合楼群在运动中的层次。
""")
book('archive','早期存档','Work prints','这些画面保留了综合体早期的空间推敲和样片构图。天窗、舟身、桥口、材质与周围地形后来已有改动。')
seq('inside-old','中庭与连桥旧稿','First interiors','先看大厅和书库，再对照早期的高层回廊和玻璃连桥。',"""
pb/p2b_02_interior_forward_ark | 西侧入厅 | 最初从入口看悬舟和两边的楼梯。
pb/p2b_03_interior_back_westgate | 面向西门 | 从门禁附近回头，门外的亮光穿入室内。
pb/p2b_04_interior_south_right | 大厅南侧 | 查看楼层退台与导览屏的位置。
pb/p2b_05_interior_north_left | 大厅北侧 | 从另一侧看书架、门厅和展板。
pb/p2b_08_ark_upper_gallery_view | 舟身与廊桥 | 早期木肋、上层玻璃栏板和入口的尺度关系。
pb/p2b_09_skybridge_corridor_view | 玻璃连桥 | 初版封闭廊道的顶灯、地面与出口。
s/05_atrium_lobby_to_ark_hero | 大厅试镜 | 初期样片的中庭广角镜头。
s/06_ark_upper_canyon_glide_hero | 沿桥靠近舟身 | 初期样片从上层看木构外壳的角度。
s/07_ark_skybridge_corridor_hero | 走廊试镜 | 早期玻璃连桥内部的反向视点。
""")
seq('outside-old','外观推敲','Envelope studies','最早两轮模型中的门框、立面与屋顶。周边场地仅用于判断体量。',"""
pb/p2b_01_west_entrance_stilt | 西侧入口 | 早期西侧大台阶与架空层。
pb/p2b_06_east_aerial_haohai | 从东侧看广场 | 俯看主楼、裙楼及广场的占地。
pb/p2b_07_west_aerial_overview | 西南侧鸟瞰 | 对照门前设备区与侧翼。
pb/p2b_10_east_facade_closeup | 东立面 | 窗墙分格和竖向构件的初版比例。
pb/p2b_11_west_high_ark_roof | 高处望向西门 | 估计天窗在中轴上的位置。
pb/p2b_12_7ma_scooter_bay | 车棚与电动车 | 综合体架空层边的停车区。
s/04_walkin_west_portal_hero | 入口雨棚 | 最初样片里的玻璃门与挑檐。
pa/p2a_01_aerial_west_overview | 初始体块 | 从西侧俯瞰体量和侧翼。
pa/p2a_02_stairs_gate_oblique | 大台阶 | 侧看台阶与高门框的关系。
pa/p2a_03_entrance_closeup_match | 西入口近景 | 入口位置的早期构图。
pa/p2a_03_west_plaza_wide_eye | 广场人视点 | 初始开敞广场上的视野范围。
pa/p2a_04_west_plaza_wide_eye | 广场人视点调整 | 合影装置和建筑轮廓之间的间距。
pa/p2a_04_skylight_ark_aerial | 早期屋面 | 从斜上方观察天窗的长宽关系。
pa/p2a_05_skylight_ark_aerial | 早期天窗分格 | 网格改动前的屋顶轮廓。
""")
book('scooter','小蓝车','7MA scooter','西海岸校区的 7MA 共享电动车独立资产试点，按实车比例在米制空间建模。')
seq('7ma','7MA 共享小蓝车','Campus scooter','晴蓝座箱、黑色双肩前叉、注塑车筐与单侧脚撑。贴花已打包，无外部依赖。',"""
b/7MA | 7MA 校园共享小蓝车 | 前侧四分之三近景。白色无缝背景下的双轮、车把、车筐与晴蓝侧壳移印。
""")
