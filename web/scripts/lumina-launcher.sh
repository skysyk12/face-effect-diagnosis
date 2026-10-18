#!/bin/bash
# Lumina 启动器 —— 双击桌面图标切换：未运行则启动（端口 8900 + Chrome 打开），运行中则停止。
# 桌面 App 只是个壳，全部逻辑在本文件（桌面 .app 内文件不便编辑，改这里即可）。
#
# 必须用 /usr/local/bin/node（v24，ABI137）并强制 arm64 slice：
# ① 它是 universal 二进制，经 launchd 启动默认跑 x86_64 → 原生模块架构不匹配；
# ② /opt/homebrew/bin/node 是 v25（ABI141），而 better-sqlite3/sharp 按 ABI137
#    编译 → NODE_MODULE_VERSION 不匹配。arch -arm64 两者都解决。
#
# ⚠️ TCC：项目在 ~/Downloads 下，经 Finder 双击启动的 app 需要「下载文件夹」授权。
# 没授权时 bash 的 cd 能成功，但 node 的 getcwd() 会 EPERM 直接死掉（不弹授权框）。
# 所以启动前先 touch 项目根目录一个探测文件 —— 首次会弹出系统授权框，点「允许」即可。
export PATH="/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin"

ROOT="/Users/sunyongkang/Downloads/personal_hobby&study/AI大模型/AI agnets/面部效果诊断"
PROJECT="$ROOT/web"
PORT=8900
URL="http://localhost:$PORT"
LOG="/tmp/lumina-launcher-dev.log"

notify() {
	osascript -e "display notification \"$1\" with title \"Lumina\"" >/dev/null 2>&1 || true
}

if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
	# ===== 运行中 → 停止 =====
	pkill -f "next/dist/bin/next dev -p $PORT" 2>/dev/null
	lsof -nP -iTCP:"$PORT" -sTCP:LISTEN -t | xargs kill 2>/dev/null
	for _ in $(seq 1 10); do
		lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1 || break
		sleep 0.5
	done
	lsof -nP -iTCP:"$PORT" -sTCP:LISTEN -t | xargs kill -9 2>/dev/null
	notify "已停止"
else
	# ===== 未运行 → 启动 =====
	# TCC 探测：在 Downloads 里写文件，触发/校验「下载文件夹」授权
	if ! touch "$ROOT/.tcc-probe" 2>/dev/null; then
		notify "缺少「下载文件夹」权限：系统设置 → 隐私与安全性 → 完全磁盘访问权限 → 添加 Lumina"
		exit 1
	fi
	rm -f "$ROOT/.tcc-probe"

	cd "$PROJECT" || exit 1
	# 防重复启动：服务器已在启动中（端口还没就绪）就不再起第二个
	if ! pgrep -f "next/dist/bin/next dev -p $PORT" >/dev/null 2>&1; then
		nohup arch -arm64 /usr/local/bin/node ./node_modules/next/dist/bin/next dev -p "$PORT" >"$LOG" 2>&1 &
	fi
	for _ in $(seq 1 90); do
		if curl -s -o /dev/null --max-time 2 "$URL"; then
			open -a "Google Chrome" "$URL"
			notify "已启动：$URL"
			exit 0
		fi
		sleep 1
	done
	notify "启动超时，日志见 $LOG"
fi
