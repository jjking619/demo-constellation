#!/bin/sh
# Run once as the user who will run server.py. Network needed only during setup.
set -eu
cd "$(dirname "$0")"
root="$HOME/.local/share/demo-constellation"
mkdir -p "$root/models"
if [ ! -x "$root/env/bin/python" ]; then
  "${PYTHON:-python3}" -m venv "$root/env"
fi
"$root/env/bin/python" -m pip install --only-binary=:all: sherpa-onnx==2.0.4 numpy==2.2.6
cd "$root/models"
fetch_model() {
  archive="$2.tar.bz2"
  if [ ! -f "$archive" ]; then
    curl --fail --location --retry 3 "https://github.com/k2-fsa/sherpa-onnx/releases/download/$1/$archive" -o "$archive.part"
    mv "$archive.part" "$archive"
  fi
  printf '%s  %s\n' "$3" "$archive" | sha256sum -c -
  tar -xjf "$archive"
}
fetch_model asr-models sherpa-onnx-paraformer-zh-small-2024-03-09 da92b3db5218c5be53aad53e57d1b6e63e7fc98a0e054fbdd6dbe18e9c6b1450
fetch_model tts-models vits-melo-tts-zh_en 826530766943389dad1512371db97997f51676922039268178105d79b5db8217
