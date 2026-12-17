# 雨后的秋叶原 · Akihabara After Rain

**[在线漫游](https://amizaki.github.io/akihabara-rt/)** · [暮色中的 Q 线](https://amizaki.github.io/akihabara-rt/?route=Q&hour=18.7&weather=after&single) · [English](README.en.md) · [下载完整项目 ZIP](https://github.com/amizaki/akihabara-rt/archive/refs/heads/main.zip)

**[▶ 在线看完整版 · 2 分 39 秒](https://amizaki.github.io/akihabara-rt/film.html)** · [下载 1080p 原片 · 244 MB](https://github.com/amizaki/akihabara-rt/releases/download/route-q-v1.0/Akihabara-Route-Q.mp4)

这段 30 秒预告从中央通的车灯拍到零件街的灯笼。完整版有 8 个章节，看到喜欢的路口，可以从那里进入三维街区继续走。

https://github.com/user-attachments/assets/2f7fe86f-83cb-44ae-8741-aa2c29c428d9

从日比谷线秋叶原站 **3 号出口** 走上街面，穿过 JR 站房，沿着电器街的招牌走到中央通。走到一半，按 **V** 接管镜头，转进零件店旁的小巷，或者飞到总武线高架旁等一列车经过。

这座街区在 Blender 中制作，由 **Three.js 和 WebGL 2** 在浏览器中实时绘制。34 条摄影路线合计约 5.57 公里，部分路段重叠。你也可以直接跳到 878 个预设机位之一，观察行人、车流、列车和天气。以下画面和地图均取自网页版。

## 先走一段

直接[从秋叶原站 3 号出口出发](https://amizaki.github.io/akihabara-rt/)，无需下载或登录。推荐使用支持 WebGL 2 的桌面浏览器。默认入口先显示街景，左上角显示「街区加载中」时，后台正在读取行人、车流和高清材质。远处建筑会随位置加载。完整游览的数据量较大，建议在 Wi-Fi 下体验。

也可以离线漫游。

1. [下载 ZIP](https://github.com/amizaki/akihabara-rt/archive/refs/heads/main.zip)，完整解压，保留 `media/` 文件夹。
2. 用支持 WebGL 2 的桌面浏览器打开**根目录的 `index.html`**。可以离线运行，无需启动服务器、安装 Node.js 或 Blender。
3. 让 A 线自动播放，或按 **M** 打开路线地图。右上角可以开启环境声、选择天气、拖动东京时间。若移动不够流畅，打开齿轮菜单，选择「均衡」或「轻量」。

### A 线 · 从站前到电器街

| 3 号出口附近 · 00:02 | A 线地图 · 从右侧出发 |
| --- | --- |
| ![站前拱廊的灯箱、商铺与换乘通道](docs/images/station.png) | ![黄色路线从秋叶原公园经过车站，向西转上中央通](docs/images/route-a.png) |

站前拱廊的冷白灯一直延伸到店铺上方。沿黄色路线向西走，约 **01:57** 进入东西自由通道，**02:38** 到达电器街口。将进度拖到 **03:08**，就能找到下图中的斑马线。想看更窄的街巷，可以接着走 Q 线和 S 线。

![电器街的雨后路口，霓虹招牌和行人倒映在斑马线上](docs/images/electric-town.png)

### P 线 · 同一个路口，两种光线

| 13:24 · 晴天 | 22:00 · 阵雨 |
| --- | --- |
| ![晴天中央通，玻璃幕墙映出蓝色天空](docs/images/chuo-day.png) | ![雨夜中央通，车灯和店招反射在湿路面上](docs/images/chuo-night.png) |

在 P 线起点暂停镜头，切换晴天和阵雨。留意左侧玻璃幕墙、车头灯和斑马线之间的路面。还可以选择雨后、阴天或薄雾，观察远处街道的变化。

### 机位 24 · 从高架旁看中央通

![总武线列车横穿绿色高架桥，下面是中央通的车道和行人](docs/images/viaduct.png)

打开地图，切换到「自由机位」，选择 24 号机位。按 **H** 隐藏界面，待列车离开画面，再沿桥下道路向前飞行。

## 操作速查

| 按键或操作 | 功能 |
| --- | --- |
| V / 空格 | 切换游览与自由视角 / 暂停或继续镜头 |
| M / Esc | 打开地图 / 关闭面板 |
| W A S D / Shift | 移动 / 加速 |
| 拖动鼠标 / 滚轮 | 环顾 / 变焦 |
| G / Q、E | 切换步行与飞行 / 下降、上升 |
| H / F | 隐藏界面 / 全屏 |

步行模式依赖已采样的地面。楼梯、街区边缘或复杂室内可能无法通行，按 G 可改用飞行。

## 从源码构建

已提交可直接运行的网页。开发时使用 Node.js 20 或更高版本，在仓库根目录执行以下命令。

```sh
npm ci
npm run build
npm test
npm run test:assets
```

- [src/main.js](src/main.js) 管理界面与输入。[flow.js](src/flow.js) 处理摄影机、行人、交通和路线衔接。
- [engine.js](src/engine.js) 与 [街道着色器](src/street.frag.glsl) 负责光照、反射和湿路面。[world.js](src/world.js) 按相机位置装载场景区块。
- [media/](media/) 包含导出的几何、纹理、光照、导航和动画数据。构建脚本使用这些数据，将客户端打包成 `core.js`，并同步入口页、样式和图标。[影片播放页](film.html)使用仓库内的 720p 版本。[1080p 原片](https://github.com/amizaki/akihabara-rt/releases/tag/route-q-v1.0)单独放在 Releases，Blender 母工程未上传。
- GitHub Pages 从 `main` 的根目录发布。默认 A 线开场使用 `media/entry.js`，每个区块加载后都会替换对应的简化模型。加上 `?full` 可在进入街区前读取完整的首帧资源。
- 快速加载资源已随仓库发布。修改原始数据后，运行 `node prepare-entry.mjs` 重建出口模型。要重新生成低分辨率贴图和光照，可先运行 `npm install --no-save --package-lock=false @napi-rs/canvas@0.1.85`，再运行 `node prepare.mjs`。
- 两组测试分别检查路线与自动衔接、几何数据与索引。修改网页后请在浏览器中复查画面。要复现 A 线斑马线机位，在地址栏的 `index.html` 后添加 `?route=A&t=188&hour=16.6&weather=after&pause`。

## 取景与署名

这是艺术化重建，结合了不同时期的建筑和店铺。交通、天气与营业状态均为模拟，请勿用于实地导航。

街区采用东京都与日本国土交通省的 Project PLATEAU 数据（CC BY 4.0），并调整了坐标、几何与外观。天空、材质和部分人物来自 Poly Haven 与 Mint。部分广告插画由生成式图像工具制作。完整来源、修改说明与第三方许可见 [credits.html](credits.html)，可在解压后用浏览器阅读。品牌、商标和各项素材保留各自权利。项目未另行指定统一的开源许可证。
