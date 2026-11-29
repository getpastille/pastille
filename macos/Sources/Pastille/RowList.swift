// SPDX-License-Identifier: MIT
// The list of the palette: sections and copies as the view describes them. The pointer
// focuses a row, a click acts on it (⇧ and ⌘ select), and the focused row stays in sight.

import AppKit
import PastilleKit

final class RowList: NSScrollView, NSTableViewDataSource, NSTableViewDelegate {
    private let table = ClickTable()
    private var rows: [ViewRow] = []
    var onHover: (Int, NSView) -> Void = { _, _ in }
    var onClick: (Int, Bool, Bool) -> Void = { _, _, _ in }
    var onLeave: () -> Void = {}
    var thumbnail: (String) -> NSImage? = { _ in nil }
    /// Whether a redraw scrolls the focused row into sight: yes after a key, not after the pointer.
    var followsFocus = true

    override init(frame: NSRect) {
        super.init(frame: frame)
        let column = NSTableColumn(identifier: .init("row"))
        column.resizingMask = .autoresizingMask
        table.addTableColumn(column)
        table.headerView = nil
        table.backgroundColor = .clear
        table.intercellSpacing = .zero
        table.selectionHighlightStyle = .none
        table.columnAutoresizingStyle = .uniformColumnAutoresizingStyle
        table.style = .plain
        table.dataSource = self
        table.delegate = self
        table.onClick = { [weak self] row, event in
            guard let self, let index = self.rows[safe: row]?.index else { return }
            let flags = event.modifierFlags
            self.onClick(index, flags.contains(.shift), flags.contains(.command))
        }
        table.onMove = { [weak self] row in
            guard let self, let index = self.rows[safe: row]?.index,
                  let cell = self.table.view(atColumn: 0, row: row, makeIfNecessary: false) else { return }
            self.onHover(index, cell)
        }
        table.onExit = { [weak self] in self?.onLeave() }
        documentView = table
        drawsBackground = false
        hasVerticalScroller = true
        autohidesScrollers = true
        contentInsets = NSEdgeInsets(top: 4, left: 6, bottom: 6, right: 6)
    }

    required init?(coder: NSCoder) { fatalError("not from a nib") }

    func show(_ next: [ViewRow]) {
        let changedShape = next.count != rows.count || zip(next, rows).contains { !sameShape($0, $1) }
        rows = next
        if changedShape {
            table.reloadData()
        } else {
            table.reloadData(forRowIndexes: IndexSet(integersIn: 0..<rows.count), columnIndexes: IndexSet(integer: 0))
        }
        if followsFocus, let focused = rows.firstIndex(where: isFocused) { table.scrollRowToVisible(focused) }
    }

    /// The focused copy's image and its row, when it has one.
    func focusedImage() -> (path: String, cell: NSView)? {
        guard let row = rows.firstIndex(where: isFocused), case .item(let item) = rows[row], let path = item.imagePath,
              let cell = table.view(atColumn: 0, row: row, makeIfNecessary: true) else { return nil }
        return (path, cell)
    }

    func imagePath(at index: Int) -> String? {
        for row in rows { if case .item(let item) = row, item.index == index { return item.imagePath } }
        return nil
    }

    private func isFocused(_ row: ViewRow) -> Bool {
        switch row {
        case .item(let i): return i.focused
        case .section: return false
        }
    }

    private func sameShape(_ a: ViewRow, _ b: ViewRow) -> Bool {
        switch (a, b) {
        case (.section(let x), .section(let y)): return x == y
        case (.item(let x), .item(let y)): return x.id == y.id
        default: return false
        }
    }

    func numberOfRows(in tableView: NSTableView) -> Int { rows.count }

    func tableView(_ tableView: NSTableView, heightOfRow row: Int) -> CGFloat {
        if case .section = rows[row] { return Style.sectionHeight }
        return Style.rowHeight
    }

    func tableView(_ tableView: NSTableView, shouldSelectRow row: Int) -> Bool { false }

    func tableView(_ tableView: NSTableView, viewFor tableColumn: NSTableColumn?, row: Int) -> NSView? {
        switch rows[row] {
        case .section(let title):
            let cell = tableView.makeView(withIdentifier: .init("section"), owner: nil) as? SectionCell ?? SectionCell()
            cell.identifier = .init("section")
            cell.show(title)
            return cell
        case .item(let item):
            let cell = tableView.makeView(withIdentifier: .init("item"), owner: nil) as? ItemCell ?? ItemCell()
            cell.identifier = .init("item")
            cell.show(item, thumbnail: item.imagePath.flatMap(thumbnail))
            return cell
        }
    }
}

/// A table that reports clicks with their modifiers, and where the pointer moves.
final class ClickTable: NSTableView {
    var onClick: (Int, NSEvent) -> Void = { _, _ in }
    var onMove: (Int) -> Void = { _ in }
    var onExit: () -> Void = {}
    private var lastRow = -1

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        trackingAreas.forEach(removeTrackingArea)
        addTrackingArea(NSTrackingArea(rect: bounds, options: [.mouseMoved, .mouseEnteredAndExited, .activeAlways, .inVisibleRect],
                                       owner: self, userInfo: nil))
    }

    override func mouseMoved(with event: NSEvent) {
        let row = self.row(at: convert(event.locationInWindow, from: nil))
        guard row != lastRow else { return }
        lastRow = row
        if row >= 0 { onMove(row) }
    }

    override func mouseExited(with event: NSEvent) {
        lastRow = -1
        onExit()
    }

    override func mouseDown(with event: NSEvent) {
        let row = self.row(at: convert(event.locationInWindow, from: nil))
        if row >= 0 { onClick(row, event) }
    }
}

extension Array {
    subscript(safe index: Int) -> Element? { indices.contains(index) ? self[index] : nil }
}
