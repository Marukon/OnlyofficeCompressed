# ONLYOFFICE Compressed

在浏览器里新建或打开 Word、Excel、PowerPoint 和 PDF，记录和文档副本保存在当前站点的 IndexedDB。也可以通过允许跨域读取的 HTTP(S) 文件直链导入。PDF 沿用项目原有的查看模式。

- **编辑器**：使用 [ONLYOFFICE Docs 10.0.0 社区版](https://github.com/ONLYOFFICE/DocumentServer/releases/tag/v10.0.0) 的 Web Apps、SDK 和原版界面。客户端模拟文档服务，普通打开和编辑流程无需 Document Server。
- **转换器**：更新到 [CryptPad 浏览器 x2t v9.3.2+4](https://github.com/cryptpad/onlyoffice-x2t-wasm/releases/tag/v9.3.2%2B4)。Worker 在需要转换时加载 `x2t.wasm.gz`，用 `DecompressionStream` 在内存解压。官方服务器包中的 Linux x2t 是原生程序。
- **本地资源**：首页 CSS、JS 和 Manrope WOFF2 从本站加载，中文界面正文使用终端系统字形。编辑器的 `AllFonts.js`、字体文件与缩略图由官方工具使用发行包中的字体生成，包含文泉驿正黑和 AR PL UKai 等中文字体。需要原样显示特定文档字体时，需提供对应字体及可分发许可。

## 本地运行

```sh
python serve.py
```

默认在浏览器打开 `http://127.0.0.1:8080/`。静态站点需要从 HTTP 或 HTTPS 打开。请在清除站点数据前导出需要保留的文档。

## 部署到 EdgeOne Pages

```sh
node scripts/export-pages.js
```

部署生成的 `_build/pages`：控制台直接上传此文件夹，或在 Git 集成中将构建命令设为 `node scripts/export-pages.js`、输出目录设为 `_build/pages`。已有本地输出时，可通过脚本参数指定一个新的目录。

导出时执行限额检查：单文件 **25,000,000 字节**、单项目 **20,000 个文件**，并报告整包体积。站点剩余存储空间以控制台为准。详见 [EdgeOne Pages 排障指南](https://edgeone.cloud.tencent.com/pages/document/176994654809202688)。

## 更新首页和编辑器

首页源码在 `index.html`、`assets/css/style.css`、`assets/js/`。修改 CSS 或 JS 后，安装项目开发依赖并运行 `npm run build:home`；把生成的 `*.min.css` 和 `*.min.js` 随源码更新。编辑器相关 JS 和 WASM 按需加载。

更新编辑器时，下载上游公开发布的 Linux amd64 DEB，再按下列步骤在 Linux/WSL 中提取。只运行字体和主题生成工具，无需安装 Document Server 服务：

```bash
unpacked="$(mktemp -d)"
dpkg-deb -x onlyoffice-documentserver_amd64.deb "$unpacked"
ds="$unpacked/var/www/onlyoffice/documentserver"
bin="$ds/server/FileConverter/bin"
export LD_LIBRARY_PATH="$bin${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
mkdir -p "$ds/fonts"
"$ds/server/tools/allfontsgen" \
  --input="$ds/core-fonts" --allfonts-web="$ds/sdkjs/common/AllFonts.js" \
  --allfonts="$bin/AllFonts.js" --images="$ds/sdkjs/common/Images" \
  --selection="$bin/font_selection.bin" --output-web="$ds/fonts" \
  --use-system=false --use-system-user-fonts=false
"$ds/server/tools/allthemesgen" --converter-dir="$bin" \
  --src="$ds/sdkjs/slide/themes" --output="$ds/sdkjs/common/Images"
ESBUILD_BINARY_PATH="$PWD/node_modules/.bin/esbuild" \
  python3 scripts/prepare-upstream.py "$ds" v10.0.0
```

为下个版本使用新目录，更新 `assets/js/release.js` 和 `_headers`，重新生成前端并导出。打包脚本保持四类编辑器的本地布局，精简帮助文档和其他语言包，关闭编辑器 Service Worker 注册，避免覆盖浏览器内的文档请求。升级时复测四种文档与本地字体，特别是编辑、保存和文件转换。

## 上游与许可

- ONLYOFFICE 官方源码：[DocumentServer](https://github.com/ONLYOFFICE/DocumentServer/tree/v10.0.0)、[web-apps](https://github.com/ONLYOFFICE/web-apps)、[sdkjs](https://github.com/ONLYOFFICE/sdkjs)、[core](https://github.com/ONLYOFFICE/core)。采用官方发行包中的许可证、许可声明与 ONLYOFFICE 标识；编辑器及字体声明见 `v10.0.0/LICENSE.txt`、`v10.0.0/license/` 和 `v10.0.0/licenses/fonts/`。
- 浏览器虚拟文档服务参考 [baotlake/office-website](https://github.com/baotlake/office-website)，gzip 与 Worker 内存解压方式沿用 [Marukon/OnlyofficeCompressed](https://github.com/Marukon/OnlyofficeCompressed)。转换器源码和构建说明见 [cryptpad/onlyoffice-x2t-wasm](https://github.com/cryptpad/onlyoffice-x2t-wasm/tree/v9.3.2%2B4)。
- 首页 [Manrope](https://github.com/sharanda/manrope) 字体采用 SIL Open Font License 1.1，许可文件位于 `assets/fonts/`。

本项目为第三方改造版，仅供技术研究、静态部署试验与个人学习。商业用途请向 [ONLYOFFICE](https://www.onlyoffice.com/) 确认授权。
