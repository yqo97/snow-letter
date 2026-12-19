# GitHub Pages 发布步骤（尚未执行）

> 按规格要求：**只有在用户本地验收并明确说「可以发布」之后，才执行本文件的步骤。**
> 当前状态：未创建公开仓库、未推送、未启用 Pages、没有公开链接。

## 1 · 发布前确认

- [ ] 用户已在本地 `http://127.0.0.1:8765/` 体验并明确同意发布。
- [ ] 用户确认本地音乐（`G:\MUSIC2` 来源的 5 段剪辑）可公开用于 GitHub Pages；若不可以，先替换为无版权 / 已授权音源，再重跑音频与自动验收。
- [ ] 确认要发布的仓库名（默认建议 `snow-letter`，公开仓库）。
- [ ] Git / GitHub 认证已就绪（不把 token 写入仓库、命令历史或任何页面文件）。

## 2 · 发布内容

- 只把 `site/` 目录作为站点根发布；`tools/`、`docs/`、`screenshots/`、`README.md` 作为仓库里的工程文档，不进入 Pages artifact。
- 已准备 `.github/workflows/pages.yml`：push `main` 或手动 `workflow_dispatch` 时，上传 `site/` 并部署 Pages。
- 页面内全部相对路径，可部署在 `https://<账号>.github.io/<仓库名>/` 的子路径下，不需要改任何资源路径。
- `site/.nojekyll` 已放置。
- 音频总 3.52MB；静态服务器与 GitHub Pages 均支持 Range，可直接从片段起点播放。

## 3 · 发布步骤（确认后执行）

1. 在 GitHub 创建公开仓库（例如 `snow-letter`），不要自动初始化 README（避免与本地 git 冲突）。
2. 本地 `git init -b main`，按 `.gitignore` 提交站点与工程文件；确认 `site/` 内无任何隐私信息、无密钥、无 `.tmp`。
3. 推送 `main`。
4. 仓库 Settings → Pages → Build and deployment → Source 选择 **GitHub Actions**。
5. 推送会触发 workflow `Deploy Snow Letter to GitHub Pages`（或手动 Run workflow）；等待完成，取 `page_url`。
6. 访问公开链接，逐项检查：
   - 首页 HTML 200、CSS / JS / 字体 / favicon 全部加载，无 404 / 混合内容错误；
   - 四张背景按 orientation 正确显示；
   - `manifest.json`、5 个 MP3、3 张雪堆图在子路径下正常加载（Network 无外链、无失败）；
   - localStorage 确实落在 `https://<账号>.github.io` 域下，三个键行为与本地一致；
   - 音频 Range 请求正常；桌面 Edge、手机浏览器（至少一部）实际试听音量与自动播放提示；
   - 完整体验一次：验收台（公开链接加 `?demo=1`）走三档 → 保底过渡 → 拖拽拼句 → 刷新保持；
   - 清缓存 / 无痕实际验一次 25% 随机路径；
   - 如与本地有差异（缓存旧资源最常见），确认 Pages 部署的是最新 commit，并在链接后加临时查询参数或硬刷新排查。
7. 把公开链接、验收结论与任何差异处理结果回报给用户。

## 4 · 回滚 / 更新

- 更新：提交到 `main` → workflow 自动重新部署；HTML / CSS / JS 引用带 `?v=` 版本 hash 或利用 Pages 缓存策略（默认 10 分钟）并提示用户硬刷新。
- 回滚：`git revert` 最近提交并推送，或 Actions 中重新运行上一个成功部署的 commit。
- 若 Pages 暂时不可用 / 想临时停用：仓库 Settings → Pages → Unpublish。

## 5 · 备注

- 本机目前没有可用的 `git` / `gh` 命令（PATH 中未找到）。发布时可用安装的 Git、GitHub API（token 从本机既有凭据安全读取，绝不明文输出 / 写入仓库）或 GitHub Desktop 完成；不改变页面本身的纯静态属性。
- 不要在公开仓库 / 页面中放入：GitHub token、本机绝对路径以外的私人信息、用户账号、本机音乐原始文件（只放 5 段已剪辑片段）、`tools/tests` 的缓存凭据等。
