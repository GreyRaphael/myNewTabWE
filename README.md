# myNewTabWE

基于 [myNewTabWE](https://github.com/sakuyaa/myNewTabWE) 改造的 **Manifest V3** 新标签页扩展，已移除天气栏功能，支持 **Firefox 162+**（兼容 Firefox 140+）与 **Chromium 150+**。

## 本地构建

环境依赖：Node.js 20+、`zip`（零 npm 第三方依赖）。

```bash
npm run build
```

构建产物位于 `dist/`：

- 解压扩展目录：`dist/firefox/`、`dist/chromium/`
- 安装包产物：`dist/artifacts/myNewTabWE-<version>-firefox.xpi`、`dist/artifacts/myNewTabWE-<version>-chromium.crx`

可选环境变量：

- `VERSION`：覆盖 `src/manifest.base.json` 中的版本号
- `CRX_PRIVATE_KEY` / `CRX_PRIVATE_KEY_PATH`：指定 RSA PEM 私钥用于固定 Chromium 扩展 ID（未提供时自动生成临时私钥）
- `FIREFOX_ADDON_ID`：覆盖默认的 `browser_specific_settings.gecko.id`（默认 `myNewTabWE@GreyRaphael`）

## 浏览器安装

- **Firefox**：从 GitHub Releases 下载已签名的 `.xpi` 文件直接安装；本地调试或未签名的包可在 `about:debugging#/runtime/this-firefox` 中临时载入 `dist/firefox/manifest.json`。
- **Chromium / Chrome / Edge**：打开扩展管理页（如 `chrome://extensions`）并开启**开发者模式**，将 `.crx` 文件拖入页面即可安装，或点击“加载已解压的扩展程序”选择 `dist/chromium`。

## GitHub Actions 发版

推送 `v*` 标签即可自动构建并在对应 Release 页面附带 `.xpi` 与 `.crx`：

```bash
git tag v2.0.0
git push origin v2.0.0
```

也支持在 GitHub Actions 页面通过 `workflow_dispatch` 手动触发构建（产物作为 Workflow Artifact 上传）。

### 可选仓库 Secrets / Variables 配置

| 名称 | 类型 | 说明 |
| :--- | :--- | :--- |
| `CRX_PRIVATE_KEY` | Secret | RSA 2048 PEM 私钥，用于固定 Chromium 扩展 ID（推荐配置 `openssl genrsa 2048` 生成的私钥） |
| `AMO_JWT_ISSUER` | Secret | Mozilla Add-ons API JWT Issuer，用于自动执行 `web-ext sign --channel unlisted` 官方签名 |
| `AMO_JWT_SECRET` | Secret | Mozilla Add-ons API JWT Secret，与 `AMO_JWT_ISSUER` 配合使用，使正式版 Firefox 可直接安装 `.xpi` |
| `FIREFOX_ADDON_ID` | Variable | 自定义 Firefox `gecko.id`（默认 `myNewTabWE@GreyRaphael`） |
