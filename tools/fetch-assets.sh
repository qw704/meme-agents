#!/usr/bin/env bash
# 重新下载仓库未包含的开源素材 (OpenGameArt, CC0 可商用)
set -e
cd "$(dirname "$0")/.."
mkdir -p art audio-assets
echo "下载 OpenGameArt CC0 素材..."
curl -sL -o art/stare.png "https://opengameart.org/sites/default/files/mons7.png"     # 全网围观 眼球簇 (Technopeasant, CC0)
curl -sL -o audio-assets/music-boss.mp3 "https://opengameart.org/sites/default/files/bossa.mp3"  # Boss 战 BGM (CC0)
echo "完成: art/stare.png, audio-assets/music-boss.mp3"
echo "若 curl 被限速, 请用浏览器打开上述 URL 手动保存到对应路径。"
