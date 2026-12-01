#!/usr/bin/env bash
# Draws the README's pictures from the real native palette, in memory (never on screen), then frames
# them on a soft background and turns the steps into GIFs: docs/media/*-light|dark.{png,gif}.
# The demo also comes out as a 4K GIF (3840 × 2160) in docs/media/4k, kept out of git for its size.
# Needs ImageMagick and gifski (brew install imagemagick gifski).
set -euo pipefail
cd "$(dirname "$0")/.."
frames="$(mktemp -d)"
out=docs/media
out4k="$out/4k"
mkdir -p "$out" "$out4k"

macos/scripts/bundle-engine.sh
F=/Library/Developer/CommandLineTools/Library/Developer/Frameworks
L=/Library/Developer/CommandLineTools/Library/Developer/usr/lib
flags=()
if [[ "$(xcode-select -p)" == /Library/Developer/CommandLineTools && -d "$F/Testing.framework" ]]; then
    flags=(-Xswiftc -F -Xswiftc "$F" -Xlinker -F -Xlinker "$F" -Xlinker -rpath -Xlinker "$F" -Xlinker -rpath -Xlinker "$L")
fi
(cd macos && PASTILLE_SHOTS_DIR="$frames" swift test "${flags[@]}" --filter drawTheReadmePictures >/dev/null)

# A frame: the palette (drawn at 4x, 1440 × 1920) with a shadow, centred on a soft gradient.
#   frame <theme> <in> <out> <palette height> <canvas> <shadow>
frame() {
    local top bottom
    if [[ "$1" == light ]]; then top='#eef0ff'; bottom='#f7f3ff'; else top='#15141c'; bottom='#24213a'; fi
    magick "$2" -resize "x$4" \
        \( +clone -background 'rgba(20,16,60,0.35)' -shadow "$6" \) +swap -background none -layers merge +repage \
        -size "$5" gradient:"$top-$bottom" +swap -gravity center -compose over -composite "$3"
}
readme() { frame "$1" "$2" "$3" 768 880x940 60x24+0+18; }
uhd() { frame "$1" "$2" "$3" 1800 3840x2160 60x60+0+45; }

for theme in light dark; do
    for still in actions filter; do
        readme "$theme" "$frames/$still-$theme-00.png" "$out/$still-$theme.png"
    done
    readme "$theme" "$frames/search-$theme-03.png" "$out/search-$theme.png"
    # The hero: the history, a search that finds a favourite first, then ⌘T on a reply pasted three times.
    # Each step is framed once per size, then held for its number of frames (8 per second).
    steps=(history:00:14 search:01:3 search:02:3 search:03:16 favorite:01:14 favorite:02:12 favorite:03:16)
    for size in readme uhd; do
        seq_dir="$(mktemp -d)"
        n=0
        for step in "${steps[@]}"; do
            IFS=: read -r scene index hold <<<"$step"
            "$size" "$theme" "$frames/$scene-$theme-$index.png" "$seq_dir/base.png"
            for ((i = 0; i < hold; i++)); do cp "$seq_dir/base.png" "$(printf '%s/f%03d.png' "$seq_dir" "$n")"; n=$((n + 1)); done
        done
        if [[ "$size" == readme ]]; then
            gifski --fps 8 --width 880 --quality 88 -o "$out/demo-$theme.gif" "$seq_dir"/f*.png
        else
            gifski --fps 8 --width 3840 --quality 90 -o "$out4k/demo-$theme.gif" "$seq_dir"/f*.png
        fi
    done
done
ls -lh "$out" "$out4k"
