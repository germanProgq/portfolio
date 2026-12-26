#!/bin/bash
# make.sh auctions|residents|promdesign [SAMPLES] : builds a piece, bakes the light on it with that many samples (128 for good), and packs it into src/lib/files/things.
# Without SAMPLES it uses the last bake again: enough as long as only colours have changed.
# Needs Python with numpy, scipy and Pillow (PY), Blender (BLENDER), and GLTF=folder/ where @gltf-transform/core, @gltf-transform/extensions, @gltf-transform/functions, meshoptimizer and sharp are installed.
set -e -o pipefail
here=$(cd "$(dirname "$0")" && pwd); work=${WORK:-$here/../../node_modules/.cache/things}; py="${PY:-python3} -I"
blender=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
mkdir -p "$work"
[ -e "$work/bow.npz" ] || $py "$here/bow.py" "$work/bow.npz"
$py "$here/$1.py" "$work"
if [ -n "$2" ]; then
	$py "$here/feet.py" "$work"
	$blender -b --factory-startup -P "$here/bake.py" -- "$work" "$1" "$2" 2>&1 | grep -E "BAKED|Error"
	$py "$here/develop.py" "$work" "$1"
fi
node "$here/press.mjs" "$work" "$1" "$here/../../src/lib/files/things"
