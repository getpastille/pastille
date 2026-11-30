// SPDX-License-Identifier: MIT
// Puts each copy of the corpus on the general pasteboard, one every <interval> seconds, the way a
// person copies: every clipboard manager running then captures the same copies through the same
// path. An image line becomes an 800×600 PNG drawn from its seed; a "concealed" line is marked the
// way password managers mark theirs (nspasteboard.org), which a clipboard manager should not keep.
//   swift benchmarks/copier.swift <corpus.jsonl> [interval seconds] [start line]

import AppKit

let args = CommandLine.arguments
guard args.count >= 2, let lines = try? String(contentsOfFile: args[1], encoding: .utf8).split(separator: "\n") else {
    FileHandle.standardError.write(Data("usage: copier.swift <corpus.jsonl> [interval] [start]\n".utf8))
    exit(2)
}
let interval = args.count > 2 ? Double(args[2]) ?? 0.6 : 0.6
let start = args.count > 3 ? Int(args[3]) ?? 0 : 0

func png(seed: Int) -> Data? {
    let size = NSSize(width: 800, height: 600)
    let image = NSImage(size: size, flipped: false) { rect in
        let hue = CGFloat(seed % 360) / 360
        NSGradient(starting: NSColor(hue: hue, saturation: 0.6, brightness: 0.9, alpha: 1),
                   ending: NSColor(hue: 1 - hue, saturation: 0.7, brightness: 0.5, alpha: 1))?.draw(in: rect, angle: 35)
        let label = "Benchmark image \(seed)" as NSString
        label.draw(at: NSPoint(x: 40, y: 280), withAttributes: [.font: NSFont.boldSystemFont(ofSize: 48), .foregroundColor: NSColor.white])
        return true
    }
    guard let tiff = image.tiffRepresentation, let bitmap = NSBitmapImageRep(data: tiff) else { return nil }
    return bitmap.representation(using: .png, properties: [:])
}

// PASTEBOARD names another pasteboard than the general one (Pastille Bench reads its own).
let board = ProcessInfo.processInfo.environment["PASTEBOARD"].map { NSPasteboard(name: NSPasteboard.Name($0)) } ?? .general
for (index, line) in lines.enumerated() where index >= start {
    guard let object = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any] else { continue }
    board.clearContents()
    if object["kind"] as? String == "image", let seed = object["seed"] as? Int, let data = png(seed: seed) {
        board.setData(data, forType: .png)
    } else if object["kind"] as? String == "concealed", let text = object["text"] as? String {
        board.declareTypes([.string, NSPasteboard.PasteboardType("org.nspasteboard.ConcealedType")], owner: nil)
        board.setString(text, forType: .string)
        board.setData(Data(), forType: NSPasteboard.PasteboardType("org.nspasteboard.ConcealedType"))
    } else if let text = object["text"] as? String {
        board.setString(text, forType: .string)
    }
    if index % 100 == 0 { print("\(index)/\(lines.count)"); fflush(stdout) }
    Thread.sleep(forTimeInterval: interval)
}
print("done \(lines.count)")
