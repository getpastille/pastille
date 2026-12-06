#!/usr/bin/env bash
# Draws the README's pictures from the real native palette, in memory (never on screen), then frames
# them on a soft background and turns the steps into GIFs: docs/media/*-light|dark.{png,gif}.
# The demo also comes out as a 4K GIF (3840 × 2160) in docs/media/4k, kept out of git for its size, with
# the raw palettes at 4x in docs/media/4k/palette.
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

#   loop <theme> <name> <scene:index:hold>...   writes docs/media/<name>-<theme>.gif; demo-4k goes to docs/media/4k.
loop() {
    local theme="$1" name="$2" size=readme width=880 quality=88 dest="$out/$2-$1.gif" seq_dir n=0 step scene index hold i
    shift 2
    if [[ "$name" == demo-4k ]]; then size=uhd width=3840 quality=90 dest="$out4k/demo-$theme.gif"; fi
    seq_dir="$(mktemp -d)"
    for step in "$@"; do
        IFS=: read -r scene index hold <<<"$step"
        "$size" "$theme" "$frames/$scene-$theme-$index.png" "$seq_dir/base.png"
        for ((i = 0; i < hold; i++)); do cp "$seq_dir/base.png" "$(printf '%s/f%03d.png' "$seq_dir" "$n")"; n=$((n + 1)); done
    done
    gifski --fps 8 --width "$width" --quality "$quality" -o "$dest" "$seq_dir"/f*.png
}

for theme in light dark; do
    for still in actions filter; do
        readme "$theme" "$frames/$still-$theme-00.png" "$out/$still-$theme.png"
    done
    readme "$theme" "$frames/search-$theme-03.png" "$out/search-$theme.png"
    # Each loop is a list of steps, scene:index:hold. A step is framed once per size, then held for its
    # number of frames (8 per second).
    # The hero: the history, a search that finds a favourite first, then ⌘T on a reply pasted three times.
    loop "$theme" demo history:00:14 search:01:3 search:02:3 search:03:16 favorite:01:14 favorite:02:12 favorite:03:16
    loop "$theme" demo-4k history:00:14 search:01:3 search:02:3 search:03:16 favorite:01:14 favorite:02:12 favorite:03:16
    # ⌘T pins a reply, Tab opens the boards, the arrows walk through them.
    loop "$theme" boards favorite:00:8 favorite:01:10 favorite:02:12 favorite:03:12 favorite:04:8 favorite:05:14
    # Typing l, ly, lyo: the list narrows at each key, a board's copy first.
    loop "$theme" search search:00:10 search:01:3 search:02:3 search:03:20
    # An invoice screenshot found by the words inside it, then shown with ⌘Y.
    loop "$theme" ocr ocr:00:8 ocr:01:3 ocr:02:3 ocr:03:10 ocr:04:12 ocr:05:22
    # The keyboard alone: arrows down, ⌘K for the actions, Escape, arrow up.
    loop "$theme" keys keys:00:8 keys:01:5 keys:02:5 keys:03:8 keys:04:16 keys:05:6 keys:06:12
done
# The raw palettes at 4x, for the website's Open Graph image and App Store screenshots.
mkdir -p "$out4k/palette"
cp "$frames"/*.png "$out4k/palette/"
ls -lh "$out" "$out4k"
