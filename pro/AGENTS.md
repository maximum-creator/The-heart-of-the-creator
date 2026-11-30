# NovelOS Pro 安装与首次检查

面向 Codex、Claude Code 等能操作本机文件的助手。用户说「帮我安装 NovelOS Pro 并检查」时，执行下面三步，给用户看结果。

1. **准备安装包。** 用 `node --version` 检查 Node.js 22 或更新版本。已下载的项目文件夹里如果同时有 `feelfish.json`、`model-routes.json` 和 `NovelOS/tools/pro/mcp.mjs`，可直接使用。否则从源码仓库根目录执行 `node scripts/build-novelos-pro.mjs <新目录>`，把占位符换成一个尚不存在的本地路径，路径有空格时加引号。已有作品使用单独的试用目录，保留原项目。
2. **先离线自检。** 进入安装包根目录，运行 `node NovelOS/tools/pro/mcp.mjs doctor`。以输出里的 `OFFLINE_READY` 为通过。这个命令校验包内路由并在临时目录编译自带示例，跳过云端模型和真实设定库。遇到失败，先把错误修到可复现并重新检查。普通安装无需先注册 MCP 服务。
3. **导入 FeelFish。** 如果能操作用户桌面，在 FeelFish 项目中心点「导入已有 FeelFish 项目文件夹」，选第 1 步准备的目录，打开并核对方案名和模型。只能操作终端时，告诉用户这一个按钮和准备好的目录，等用户打开项目再继续。回报时区分离线自检、客户端导入、模型实调三个结果。

首次试用默认 Carbon 主写、Opus 副写。想让 Opus 主写时，在构建输出目录后加 `--writer=opus`，Carbon 自动成为副写。核对项目仅一个「正文主笔」，模型与自检输出 `writerModel` 一致。已有作品和草稿保留原样。第一次只安装时停在导入完成。

本地安装和自检无需 API Key 或 FeelFish 积分。实际试写前确认使用哪个项目和预算，以 FeelFish 内置积分为准。授权登录、实际扣费、发布和作者终审按用户的明确授权执行。已有作品的稿件和设定使用私有目录。接下来按 [运行命令](templates/local-run.md) 操作。宿主有直调能力时，按 [Pro README](README.md) 接入 MCP。
