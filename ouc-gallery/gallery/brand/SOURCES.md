# 《山海之间》影集视觉素材

2026 年 12 月 27 日核对。这里保存中国海洋大学公开发布的标识原件。影集是校园三维重建作品集，图像为模型渲染。

| 文件或元素 | 来源与用法 |
| --- | --- |
| [ouc-white.svg](ouc-white.svg) | [中国海洋大学官网](https://www.ouc.edu.cn/)当前使用的[反白横式校徽与中英文校名组合](https://www.ouc.edu.cn/_upload/tpl/0c/00/3072/template3072/images/logo.svg)。校名和校徽按原比例整体放置。 |
| [ouc-icon.png](ouc-icon.png) | 来自[学校网站图标](https://www.ouc.edu.cn/_upload/tpl/0c/00/3072/template3072/favicon.ico)。下载文件为 PNG 编码，保留原字节。 |
| [ouc-motto.png](ouc-motto.png) | [标准字](https://news.ouc.edu.cn/2021/0610/c321a105823/page.htm)的 [PNG 素材包](https://news.ouc.edu.cn/_upload/article/files/ca/07/53b743d14975907a23b63cb339bb/4c56a6a6-7a34-4806-b7c0-5024fe7a421d.zip)内「校训 / 横式 / 校训横式4.png」。保留反白书法原图，页脚用 CSS 隐去透明空边。 |
| 界面配色 | 依[学校标准色](https://news.ouc.edu.cn/2021/0610/c321a105824/page.htm)采用海大海蓝 #004098 与海大天蓝 #00A0E9。正文、分隔线、底色和看图模式另用深浅蓝色。 |
| [tides.svg](../tides.svg) | 参照[辅助图形](https://news.ouc.edu.cn/2021/0610/c321a105826/page.htm)的三线波浪，为页眉与页脚单独绘制的纹样。 |
| [sea-gate.svg](../sea-gate.svg) 和目录图标 | 依据本影集「海之门」西立面及中庭系列绘制的导航插画，目录图标见 [folio.js](../folio.js)。 |

更多依据见[学校形象识别系统](https://news.ouc.edu.cn/15268/list1.htm)、[标识组合](https://news.ouc.edu.cn/2021/0610/c321a105825/page.htm)与[禁用规范](https://news.ouc.edu.cn/2021/1209/c321a107944/page.htm)。保留校方标识的原始比例与颜色。

[发布脚本](../publish.py)把上述界面图片嵌入根目录的 [海大影集.html](../../海大影集.html)，加载界面不需要访问学校网站。作品和本地更新清单继续使用原项目相对路径。更换界面模板后需刷新一次，新增作品仍由已打开的影集定时读取本地清单。
