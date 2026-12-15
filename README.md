# myNewTab WE

简约优雅的浏览器新标签页扩展（基于 [sakuyaa/myNewTabWE](https://github.com/sakuyaa/myNewTabWE) 重构并全面升级至 Manifest V3），支持 **Firefox 162+** 与 **Chromium 150+**。

## 主要特性

- **首屏纯赏图 + 双屏沉浸布局**：首屏呈现完整的 Bing 每日壁纸、时钟、节气农历与毛玻璃搜索栏；向下轻滚或点击「我的导航」进入分区导航页
- **Bing 每日壁纸**：支持官方 15 天历史回溯、壁纸缓存、一键切换上一张 / 下一张及自动/手动下载原图
- **多引擎与即时检索**：内置 Google、Bing、GitHub、Baidu、Bilibili、Zhihu，支持在选项页自定义与排序；支持 `/` 快捷键聚焦与本地站点即时筛选
- **我的导航管理**：支持网格 / 列表双布局、主页就地增删改分组与网址、右键快捷菜单，以及自动抓取网站图标
- **效率小组件**：极简倒计时 / 纪念日徽章、折叠式本地便签 / Todo 清单、纯享模式与明暗双毛玻璃外观预设
- **配置管理与云同步**：支持本地 JSON 导入/导出（不含敏感凭据）及 WebDAV 云端同步

## 本地构建

需要 Node.js 18+ 以及 `zip` 命令（用于打包扩展压缩包）：

```bash
npm run build
```

构建产物位于 `dist/`：
- `dist/firefox/`：Firefox MV3 扩展解包目录
- `dist/chromium/`：Chromium MV3 扩展解包目录
- `dist/artifacts/myNewTabWE-<version>-firefox.zip`：待签名 Firefox 扩展包
- `dist/artifacts/myNewTabWE-<version>-chromium.zip`：Chromium 扩展包（如本地存在 `CRX_PRIVATE_KEY` 还会生成 `.crx`）

## 自动发版（GitHub Actions）

推送以 `v` 开头的附注版本标签即可自动构建并生成 GitHub Release（附带已签名的 `.xpi` 与 `.crx`）：

```bash
git tag -a --cleanup=verbatim v2.1.1 -m "## 更新亮点
- ..."
git push origin v2.1.1
```

可选仓库 Secrets（Settings -> Secrets and variables -> Actions -> Secrets）：
- `CRX_PRIVATE_KEY`：Chromium `.crx` RSA-2048 PEM 私钥，配置后自动签发固定扩展 ID 的 `.crx`
- `AMO_JWT_ISSUER`、`AMO_JWT_SECRET`：Mozilla AMO API 凭据，配置后自动签发 Firefox `.xpi`
