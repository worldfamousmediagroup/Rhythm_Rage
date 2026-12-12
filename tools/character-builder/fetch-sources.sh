#!/usr/bin/env bash
# Fetches the CC0 source data the character builder needs, at pinned commits, into .cache/.
# Nothing fetched here is committed; only the built GLB/texture outputs are (see docs/ASSET_LICENSES.md).
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p .cache
fetch() { # name url commit paths...
  local name=$1 url=$2 commit=$3; shift 3
  if [ ! -d ".cache/$name/.git" ]; then
    git clone --filter=blob:none --no-checkout "$url" ".cache/$name"
  fi
  git -C ".cache/$name" sparse-checkout init --no-cone
  git -C ".cache/$name" sparse-checkout set "$@"
  git -C ".cache/$name" fetch --depth 1 origin "$commit" 2>/dev/null || true
  git -C ".cache/$name" checkout -q "$commit"
}
# MakeHuman / MPFB2 core assets (CC0): base mesh, macro targets, game_engine rig + weights, region layers.
fetch mpfb2 https://github.com/makehumancommunity/mpfb2.git 0bf1118c5918b60c6f86c7ad7f05fa3cf1012613 \
  '/src/mpfb/data/3dobjs/' '/src/mpfb/data/rigs/standard/*game_engine.json' '/src/mpfb/data/targets/macrodetails/' \
  '/src/mpfb/data/targets/breast/' '/src/mpfb/data/targets/nose/' '/src/mpfb/data/targets/mouth/' '/src/mpfb/data/targets/chin/' \
  '/src/mpfb/data/targets/cheek/' '/src/mpfb/data/targets/head/' '/src/mpfb/data/targets/eyebrows/' '/src/mpfb/data/targets/eyes/' \
  '/src/mpfb/data/mesh_metadata/' '/src/mpfb/data/uv_layers/' '/LICENSE.ASSETS.md'
# MakeHuman 1.x (CC0 assets): high-poly eyes proxy + iris texture.
fetch makehuman https://github.com/makehumancommunity/makehuman.git a8bc2d54ff0ac92e78ff71431b1023eda42bf482 \
  '/makehuman/data/eyes/' '/LICENSE.ASSETS.md'
# Mesh2Motion (art assets CC0): human skeleton + animation clips.
fetch mesh2motion https://github.com/scottpetrovic/mesh2motion-app.git 342da14956893dab0d2a4687588c2ce09f423e01 \
  '/static/assets/human/model.glb' '/static/assets/human/animations/' '/LICENSE-CC0.MD'
echo "Sources ready in $(pwd)/.cache"
