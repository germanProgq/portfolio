#!/bin/bash
# The girl of the Milky piece: from the dense pieces of her sculpture to src/lib/files/things/milky.glb.
#
#   model/milky/run.sh WORK [first step]
#
# The dense pieces are in pieces/. WORK is a folder for about 350 MB of steps in between.
# Needs Blender, cwebp, Python with numpy, scipy and pillow (say which with PYTHON=...), and once:
#   npm install --no-save watlas meshoptimizer @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions
# Steps: pose milk light seen split low worth atlas texels bake merge face pack. The slowest are light and atlas, some minutes each.
set -euo pipefail
mkdir -p "$1"
work=$(cd "$1" && pwd)
from=${2:-pose}
here=$(cd "$(dirname "$0")" && pwd)
python=${PYTHON:-python3}

started=
step() {
	[ "$from" = "$1" ] && started=yes
	[ -n "$started" ] || return 0
	echo "== $1 $(date +%H:%M:%S)"
	shift
	"$@"
}
blend() { "${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}" -b --factory-startup --python-exit-code 1 --python "$here/$1.py" -- "$work"; }

step pose "$python" "$here/pose.py" "$work"
step milk "$python" "$here/milk.py" "$work"
step light blend light
step seen blend seen
step split "$python" "$here/split.py" "$work"
step low node "$here/low.mjs" "$work"
step worth blend worth
step atlas node "$here/atlas.mjs" "$work"
step texels blend texels
step bake "$python" "$here/bake.py" "$work"
step merge "$python" "$here/merge.py" "$work"
step face node "$here/face/build.mjs" "$work"
step pack node "$here/pack.mjs" "$work" "$here/../../src/lib/files/things/milky.glb"
[ -n "$started" ] || { echo "no such step: $from" >&2; exit 1; }
