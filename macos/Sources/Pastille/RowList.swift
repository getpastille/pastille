// SPDX-License-Identifier: MIT
// The list of the palette: sections and copies as the view describes them. The pointer
// focuses a row, a click acts on it (⇧ and ⌘ select), and the focused row stays in sight.
// Only the rows on screen are built: the palette sends a window of them, and the list asks for
// the others page by page as they scroll into sight.

import AppKit
import PastilleKit

final class RowList: NSScrollView, NSTableViewDataSource, NSTableViewDelegate, NSDraggingSource {
    private let table = ClickTable()
    /// The rows built so far, by row, and how many rows the whole list has.
    private var rows: [Int: ViewRow] = [:]
    private var rowCount = 0
    /// The rows the palette sent with its drawing, kept; and the pages asked for since, oldest first,
    /// a few kept: scrolling 10,000 copies keeps the rows around those in sight, not all of them (TASK-7).
    private var sent = 0..<0
    private var pages: [Int] = []
    private static let keptPages = 6
    private var sectionRows: Set<Int> = []
    /// Tighter rows, the title alone (settings.compact).
    private var compact = false
    /// Rows of the list as the palette's script last computed it, for rows scrolled into sight.
    var rowsAt: (Range<Int>) -> [ViewRow] = { _ in [] }
    private static let page = 40
    var onHover: (Int, NSView) -> Void = { _, _ in }
    var onClick: (Int, Bool, Bool) -> Void = { _, _, _ in }
    var onLeave: () -> Void = {}
    var thumbnail: (String) -> NSImage? = { _ in nil }
    /// Whether a redraw scrolls the focused row into sight: yes after a key, not after the pointer.
    var followsFocus = true
    /// Dragging (TASK-16): what copy `index` carries, a drag that starts and ends, a copy moved in its board.
    var dragItems: (Int) -> [NSPasteboardItem] = { _ in [] }
    var onDragBegan: (Int) -> Void = { _ in }
    var onDragEnded: () -> Void = {}
    var onMove: (Int, Int) -> Void = { _, _ in }
    /// The list is a whole board: its copies reorder by dragging.
    var reorder = false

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
            guard let self, let index = self.row(row)?.index else { return }
            let flags = event.modifierFlags
            self.onClick(index, flags.contains(.shift), flags.contains(.command))
        }
        table.onMove = { [weak self] row in
            guard let self, let index = self.row(row)?.index,
                  let cell = self.table.view(atColumn: 0, row: row, makeIfNecessary: false) else { return }
            self.onHover(index, cell)
        }
        table.onExit = { [weak self] in self?.onLeave() }
        table.onDragStart = { [weak self] row, event in self?.beginDrag(row: row, event: event) }
        table.registerForDraggedTypes([RowDrag.type])
        table.setDraggingSourceOperationMask(.copy, forLocal: false)
        table.setDraggingSourceOperationMask([.copy, .move], forLocal: true)
        documentView = table
        drawsBackground = false
        hasVerticalScroller = true
        autohidesScrollers = true
        contentInsets = NSEdgeInsets(top: 4, left: 6, bottom: 6, right: 6)
    }

    required init?(coder: NSCoder) { fatalError("not from a nib") }

    /// The rows the palette needs drawn: a window of them, from `from`, in a list of `count` rows.
    func show(_ window: [ViewRow], from: Int, count: Int, sections: [Int], focusRow: Int, compact: Bool = false) {
        let changedHeights = Set(sections) != sectionRows || compact != self.compact
        let changedShape = count != rowCount || changedHeights
            || window.enumerated().contains { offset, next in rows[from + offset].map { !sameShape($0, next) } ?? true }
        let built = builtRows()
        rowCount = count
        sectionRows = Set(sections)
        self.compact = compact
        rows = Dictionary(uniqueKeysWithValues: window.enumerated().map { (from + $0.offset, $0.element) })
        sent = from..<from + window.count
        pages = []
        var redrawn = IndexSet(integersIn: from..<from + window.count)
        if changedShape {
            // Not reloadData(): it makes every cell again. The rows built are drawn again in place,
            // each in its own cell (see `tableView(_:viewFor:row:)`).
            table.noteNumberOfRowsChanged()
            if changedHeights { table.noteHeightOfRows(withIndexesChanged: IndexSet(integersIn: 0..<count)) }
            redrawn.formUnion(built)
        }
        redrawn = redrawn.filteredIndexSet { $0 < count }
        if !redrawn.isEmpty { table.reloadData(forRowIndexes: redrawn, columnIndexes: IndexSet(integer: 0)) }
        if followsFocus, focusRow >= 0, focusRow < rowCount { table.scrollRowToVisible(focusRow) }
    }

    /// How many rows the list shows at once.
    var rowsInSight: Int { table.rows(in: table.visibleRect).length }

    /// The rows to ask for at the next drawing: those on screen, and a page around them.
    var wantedRows: Range<Int> {
        let visible = table.rows(in: table.visibleRect)
        let first = max(0, visible.location - RowList.page / 2)
        return first..<(first + max(visible.length, 15) + RowList.page)
    }

    var debugTable: NSTableView { table }
    func debugRow(_ row: Int) -> ViewRow? { self.row(row) }

    // MARK: Dragging (TASK-16)

    private func beginDrag(row: Int, event: NSEvent) {
        guard case .item(let item)? = self.row(row) else { return }
        let items = dragItems(item.index)
        guard !items.isEmpty else { return }
        let frame = table.rect(ofRow: row)
        let picture = table.view(atColumn: 0, row: row, makeIfNecessary: false).flatMap(RowList.picture)
        let dragged = items.enumerated().map { offset, writer in
            let dragging = NSDraggingItem(pasteboardWriter: writer)
            dragging.setDraggingFrame(frame, contents: offset == 0 ? picture : nil)
            return dragging
        }
        onDragBegan(item.index)
        table.beginDraggingSession(with: dragged, event: event, source: self)
    }

    private static func picture(of view: NSView) -> NSImage? {
        guard let rep = view.bitmapImageRepForCachingDisplay(in: view.bounds) else { return nil }
        view.cacheDisplay(in: view.bounds, to: rep)
        let image = NSImage(size: view.bounds.size)
        image.addRepresentation(rep)
        return image
    }

    func draggingSession(_ session: NSDraggingSession, sourceOperationMaskFor context: NSDraggingContext) -> NSDragOperation {
        context == .withinApplication ? [.copy, .move] : .copy
    }

    func draggingSession(_ session: NSDraggingSession, endedAt screenPoint: NSPoint, operation: NSDragOperation) {
        onDragEnded()
    }

    func tableView(_ tableView: NSTableView, validateDrop info: NSDraggingInfo, proposedRow row: Int,
                   proposedDropOperation dropOperation: NSTableView.DropOperation) -> NSDragOperation {
        guard reorder, info.draggingSource as? RowList === self else { return [] }
        if dropOperation == .on { tableView.setDropRow(row, dropOperation: .above) }
        return .move
    }

    func tableView(_ tableView: NSTableView, acceptDrop info: NSDraggingInfo, row: Int,
                   dropOperation: NSTableView.DropOperation) -> Bool {
        acceptMove(info.draggingPasteboard, above: row)
    }

    /// A copy of the board shown, dropped above table row `row` (or below the last): it takes that place.
    func acceptMove(_ pasteboard: NSPasteboard, above row: Int) -> Bool {
        guard reorder, let from = RowDrag.index(in: pasteboard) else { return false }
        let to: Int
        if row >= rowCount {
            guard case .item(let last)? = self.row(rowCount - 1) else { return false }
            to = last.index
        } else {
            guard case .item(let target)? = self.row(row) else { return false }
            to = target.index > from ? target.index - 1 : target.index
        }
        guard to != from else { return false }
        onMove(from, to)
        return true
    }

    /// A row, built now if it was not sent with the drawing.
    private func row(_ row: Int) -> ViewRow? {
        guard row >= 0, row < rowCount else { return nil }
        if let built = rows[row] { return built }
        let start = row / RowList.page * RowList.page
        for (offset, fetched) in rowsAt(start..<min(rowCount, start + RowList.page)).enumerated() { rows[start + offset] = fetched }
        pages.append(start)
        if pages.count > RowList.keptPages {
            let oldest = pages.removeFirst()
            for index in oldest..<oldest + RowList.page where !sent.contains(index) && !pages.contains(index / RowList.page * RowList.page) {
                rows[index] = nil
            }
        }
        return rows[row]
    }

    /// The focused copy's image and its row, when it has one.
    func focusedImage() -> (path: String, cell: NSView)? {
        guard let row = rows.first(where: { isFocused($0.value) })?.key, case .item(let item) = rows[row], let path = item.imagePath,
              let cell = table.view(atColumn: 0, row: row, makeIfNecessary: true) else { return nil }
        return (path, cell)
    }

    func imagePath(at index: Int) -> String? {
        for row in rows.values { if case .item(let item) = row, item.index == index { return item.imagePath } }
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

    /// For tests: the rows in sight now, and for each whether it is drawn complete (a cell, and an image
    /// row with its thumbnail), with the pixels of that thumbnail.
    var debugRowsInSight: [(complete: Bool, thumbnailPixels: Int?)] {
        let visible = table.rows(in: table.visibleRect)
        return (visible.location..<visible.location + visible.length).map { index in
            guard let view = table.view(atColumn: 0, row: index, makeIfNecessary: false) else { return (false, nil) }
            guard case .item(let item)? = row(index), item.imagePath != nil, let cell = view as? ItemCell else { return (true, nil) }
            let pixels = cell.debugThumbnailPixels
            return (pixels != nil, pixels)
        }
    }

    /// The copies in sight now, by id, for the scroll test.
    var debugIdsInSight: [String] {
        let visible = table.rows(in: table.visibleRect)
        return (visible.location..<visible.location + visible.length).compactMap { index in
            if case .item(let item)? = row(index) { return item.id }
            return nil
        }
    }

    /// The rows in sight drawn empty, for tests: without a cell, or with one another row took.
    var debugEmptyRowsInSight: [String] {
        let visible = table.rows(in: table.visibleRect)
        return (visible.location..<visible.location + visible.length).compactMap { index in
            guard let cell = table.view(atColumn: 0, row: index, makeIfNecessary: false) else { return "\(index) without a cell" }
            return cell.superview === table.rowView(atRow: index, makeIfNecessary: false) ? nil : "\(index) with a cell taken"
        }
    }

    /// How many rows the list holds built, for the scroll test.
    var debugRowsHeld: Int { rows.count }

    /// The height of the whole list, for tests that scroll it to its end.
    var debugContentHeight: CGFloat { table.frame.height }

    /// The cells on screen now, for tests.
    var debugCells: [NSView] {
        (0..<table.numberOfRows).compactMap { table.view(atColumn: 0, row: $0, makeIfNecessary: false) }
    }

    /// The rows the table holds a view for, in sight or kept ready around it.
    private func builtRows() -> IndexSet {
        var built = IndexSet()
        table.enumerateAvailableRowViews { _, row in built.insert(row) }
        return built
    }

    private static let itemCell = NSUserInterfaceItemIdentifier("item")

    func numberOfRows(in tableView: NSTableView) -> Int { rowCount }

    func tableView(_ tableView: NSTableView, heightOfRow row: Int) -> CGFloat {
        sectionRows.contains(row) ? (compact ? Style.compactSectionHeight : Style.sectionHeight)
            : (compact ? Style.compactRowHeight : Style.rowHeight)
    }

    func tableView(_ tableView: NSTableView, shouldSelectRow row: Int) -> Bool { false }

    func tableView(_ tableView: NSTableView, viewFor tableColumn: NSTableColumn?, row: Int) -> NSView? {
        switch self.row(row) {
        case nil:
            return nil
        case .section(let title)?:
            let cell = tableView.makeView(withIdentifier: .init("section"), owner: nil) as? SectionCell ?? SectionCell()
            cell.identifier = .init("section")
            cell.show(title)
            return cell
        case .item(let item)?:
            // Making a cell (its fields, layers and constraints) was most of what drawing a list cost
            // (8de3bc0): a row drawn again keeps its own, a row scrolled into sight takes one the
            // table let go. Never a cell taken from a row view: AppKit may put that row view back
            // with it, and the row was drawn empty (0.7.0).
            let cell = tableView.view(atColumn: 0, row: row, makeIfNecessary: false) as? ItemCell
                ?? tableView.makeView(withIdentifier: RowList.itemCell, owner: nil) as? ItemCell ?? ItemCell()
            cell.identifier = RowList.itemCell
            cell.show(item, thumbnail: item.imagePath.flatMap(thumbnail), compact: compact)
            return cell
        }
    }
}

/// A table that reports clicks with their modifiers, and where the pointer moves.
final class ClickTable: NSTableView {
    var onClick: (Int, NSEvent) -> Void = { _, _ in }
    /// The pointer moved far enough with the button down on a row: that row is dragged (TASK-16).
    var onDragStart: (Int, NSEvent) -> Void = { _, _ in }
    private var press = PressTracker()
    private var pressEvent: NSEvent?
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

    /// A row pastes when the button comes up on it, not when it goes down: a press may become a drag.
    override func mouseDown(with event: NSEvent) {
        let point = convert(event.locationInWindow, from: nil)
        let row = self.row(at: point)
        guard row >= 0 else { return }
        press.down(row: row, at: point)
        pressEvent = event
    }

    override func mouseDragged(with event: NSEvent) {
        guard let row = press.moved(to: convert(event.locationInWindow, from: nil)) else { return }
        onDragStart(row, pressEvent ?? event)
    }

    override func mouseUp(with event: NSEvent) {
        pressEvent = nil
        if case .click(let row)? = press.up() { onClick(row, event) }
    }
}

extension Array {
    subscript(safe index: Int) -> Element? { indices.contains(index) ? self[index] : nil }
}
