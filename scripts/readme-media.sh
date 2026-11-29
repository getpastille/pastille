#!/usr/bin/env bash
# Draws the README's pictures from the real native palette, in memory (never on screen), then frames
# them on a soft background and turns the steps into GIFs: docs/media/*-light|dark.{png,gif}.
# Needs ImageMagick and gifski (brew install imagemagick gifski).
set -euo pipefail
cd "$(dirname "$0")/.."
frames="$(mktemp -d)"
out=docs/media
mkdir -p "$out"

macos/scripts/bundle-engine.sh
F=/Library/Developer/CommandLineTools/Library/Developer/Frameworks
L=/Library/Developer/CommandLineTools/Library/Developer/usr/lib
flags=()
if [[ "$(xcode-select -p)" == /Library/Developer/CommandLineTools && -d "$F/Testing.framework" ]]; then
    flags=(-Xswiftc -F -Xswiftc "$F" -Xlinker -F -Xlinker "$F" -Xlinker -rpath -Xlinker "$F" -Xlinker -rpath -Xlinker "$L")
fi
(cd macos && PASTILLE_SHOTS_DIR="$frames" swift test "${flags[@]}" --filter drawTheReadmePictures >/dev/null)

# A frame: the palette (720 × 960 at 2×) at 80 %, with a shadow, on a soft gradient.
frame() { # theme in out
    local top bottom
    if [[ "$1" == light ]]; then top='#eef0ff'; bottom='#f7f3ff'; else top='#15141c'; bottom='#24213a'; fi
    magick "$2" -resize 80% \
        \( +clone -background 'rgba(20,16,60,0.35)' -shadow 60x24+0+18 \) +swap -background none -layers merge +repage \
        -size 880x940 gradient:"$top-$bottom" +swap -gravity center -compose over -composite "$3"
}

for theme in light dark; do
    for still in actions filter; do
        frame "$theme" "$frames/$still-$theme-00.png" "$out/$still-$theme.png"
    done
    frame "$theme" "$frames/search-$theme-03.png" "$out/search-$theme.png"
    # The hero: the history, a search that finds a favourite first, then ⌘T on a reply pasted three times.
    seq_dir="$(mktemp -d)"
    n=0
    add() { # source hold
        local i
        frame "$theme" "$1" "$seq_dir/base.png"
        for ((i = 0; i < $2; i++)); do cp "$seq_dir/base.png" "$(printf '%s/f%03d.png' "$seq_dir" "$n")"; n=$((n + 1)); done
    }
    add "$frames/history-$theme-00.png" 14
    add "$frames/search-$theme-01.png" 3
    add "$frames/search-$theme-02.png" 3
    add "$frames/search-$theme-03.png" 16
    add "$frames/favorite-$theme-01.png" 14
    add "$frames/favorite-$theme-02.png" 12
    add "$frames/favorite-$theme-03.png" 16
    gifski --fps 8 --width 880 --quality 88 -o "$out/demo-$theme.gif" "$seq_dir"/f*.png
done
ls -lh "$out"
