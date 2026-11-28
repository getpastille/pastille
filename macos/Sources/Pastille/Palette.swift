// SPDX-License-Identifier: MIT
// The palette: one search field, the list, one line of hints. A non-activating panel, as Maccy
// does it: the app you were in stays in front, so ⌘V lands there without any focus juggling.

import AppKit
import PastilleKit

/// A borderless panel that takes the keyboard without activating Pastille.
final class PalettePanel: NSPanel {
    var onKeyEquivalent: (NSEvent) -> Bool = { _ in false }

    override var canBecomeKey: Bool { true }

    override func performKeyEquivalent(with event: NSEvent) -> Bool {
        onKeyEquivalent(event) || super.performKeyEquivalent(with: event)
    }
}

final class Palette: NSObject, NSWindowDelegate, NSTableViewDataSource, NSTableViewDelegate, NSTextFieldDelegate {
    private let controller: Controller
    let panel: PalettePanel
    private let search = NSTextField()
    private let table = NSTableView()
    private let scroll = NSScrollView()
    private let foot = NSTextField(labelWithString: "")
    private let empty = NSTextField(wrappingLabelWithString: "")
    private let access = AccessCard()
    private let peek = Peek()
    private var rows: [Row] = []
    /// Index in `rows` of the focused copy.
    private var focus = 0
    private var pendingPaste: (id: String, original: Bool)?
    private var accessTimer: Timer?
    var onSettings: () -> Void = {}

    init(controller: Controller) {
        self.controller = controller
        panel = PalettePanel(contentRect: NSRect(x: 0, y: 0, width: 380, height: 480),
                             styleMask: [.nonactivatingPanel, .borderless, .resizable], backing: .buffered, defer: false)
        super.init()
        build()
    }

    var isOpen: Bool { panel.isVisible }

    // MARK: Building

    private func build() {
        panel.isFloatingPanel = true
        panel.level = .popUpMenu
        panel.hidesOnDeactivate = false
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = true
        panel.delegate = self
        panel.minSize = NSSize(width: 320, height: 360)
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
        panel.onKeyEquivalent = { [weak self] in self?.keyEquivalent($0) ?? false }

        let background = NSVisualEffectView()
        background.material = .popover
        background.state = .active
        background.blendingMode = .behindWindow
        background.wantsLayer = true
        background.layer?.cornerRadius = Style.radius
        background.layer?.masksToBounds = true
        background.layer?.borderWidth = 1
        background.layer?.borderColor = Style.line.cgColor
        panel.contentView = background

        let lens = NSImageView(image: NSImage(systemSymbolName: "magnifyingglass", accessibilityDescription: nil)!)
        lens.contentTintColor = .tertiaryLabelColor
        search.isBordered = false
        search.drawsBackground = false
        search.focusRingType = .none
        search.font = .systemFont(ofSize: 15)
        search.delegate = self
        search.cell?.isScrollable = true

        let rule = NSBox()
        rule.boxType = .separator

        let column = NSTableColumn(identifier: .init("row"))
        table.addTableColumn(column)
        table.headerView = nil
        table.backgroundColor = .clear
        table.intercellSpacing = NSSize(width: 0, height: 0)
        table.selectionHighlightStyle = .none
        table.dataSource = self
        table.delegate = self
        table.target = self
        table.action = #selector(clicked)
        table.style = .plain
        scroll.documentView = table
        scroll.drawsBackground = false
        scroll.hasVerticalScroller = true
        scroll.autohidesScrollers = true
        scroll.contentInsets = NSEdgeInsets(top: 4, left: 6, bottom: 6, right: 6)

        empty.alignment = .center
        empty.textColor = .secondaryLabelColor
        foot.font = .systemFont(ofSize: 11)
        foot.textColor = .tertiaryLabelColor
        foot.lineBreakMode = .byTruncatingTail
        let footRule = NSBox()
        footRule.boxType = .separator

        access.isHidden = true
        access.onOpen = { Accessibility.openSettings() }
        access.onCopyOnly = { [weak self] in self?.copyOnly() }

        for v in [lens, search, rule, scroll, empty, footRule, foot, access] as [NSView] {
            v.translatesAutoresizingMaskIntoConstraints = false
            background.addSubview(v)
        }
        NSLayoutConstraint.activate([
            lens.leadingAnchor.constraint(equalTo: background.leadingAnchor, constant: 14),
            lens.centerYAnchor.constraint(equalTo: search.centerYAnchor),
            search.leadingAnchor.constraint(equalTo: lens.trailingAnchor, constant: 8),
            search.trailingAnchor.constraint(equalTo: background.trailingAnchor, constant: -12),
            search.topAnchor.constraint(equalTo: background.topAnchor, constant: 12),
            rule.topAnchor.constraint(equalTo: search.bottomAnchor, constant: 10),
            rule.leadingAnchor.constraint(equalTo: background.leadingAnchor),
            rule.trailingAnchor.constraint(equalTo: background.trailingAnchor),
            scroll.topAnchor.constraint(equalTo: rule.bottomAnchor),
            scroll.leadingAnchor.constraint(equalTo: background.leadingAnchor),
            scroll.trailingAnchor.constraint(equalTo: background.trailingAnchor),
            scroll.bottomAnchor.constraint(equalTo: footRule.topAnchor),
            empty.centerYAnchor.constraint(equalTo: scroll.centerYAnchor),
            empty.leadingAnchor.constraint(equalTo: background.leadingAnchor, constant: 32),
            empty.trailingAnchor.constraint(equalTo: background.trailingAnchor, constant: -32),
            footRule.leadingAnchor.constraint(equalTo: background.leadingAnchor),
            footRule.trailingAnchor.constraint(equalTo: background.trailingAnchor),
            footRule.bottomAnchor.constraint(equalTo: foot.topAnchor, constant: -8),
            foot.leadingAnchor.constraint(equalTo: background.leadingAnchor, constant: 14),
            foot.trailingAnchor.constraint(equalTo: background.trailingAnchor, constant: -14),
            foot.bottomAnchor.constraint(equalTo: background.bottomAnchor, constant: -9),
            access.topAnchor.constraint(equalTo: rule.bottomAnchor),
            access.leadingAnchor.constraint(equalTo: background.leadingAnchor),
            access.trailingAnchor.constraint(equalTo: background.trailingAnchor),
            access.bottomAnchor.constraint(equalTo: background.bottomAnchor),
        ])
        column.width = 360
        table.columnAutoresizingStyle = .uniformColumnAutoresizingStyle
    }

    // MARK: Opening and closing

    /// Opens under `anchor` (the menu bar icon), or centred; each opening starts fresh.
    func open(under anchor: NSRect?, query: String = "") {
        search.placeholderString = controller.word("search.placeholder")
        search.stringValue = query
        hideAccess()
        reload(resetFocus: true)
        place(under: anchor)
        panel.makeKeyAndOrderFront(nil)
        panel.makeFirstResponder(search)
    }

    func close() {
        peek.hide()
        panel.orderOut(nil)
        hideAccess()
    }

    func windowDidResignKey(_ notification: Notification) {
        if access.isHidden { close() }
    }

    private func place(under anchor: NSRect?) {
        let size = panel.frame.size
        guard let anchor, let screen = NSScreen.screens.first(where: { $0.frame.intersects(anchor) }) ?? NSScreen.main else {
            panel.center()
            return
        }
        let visible = screen.visibleFrame
        let x = min(max(anchor.midX - size.width / 2, visible.minX + 6), visible.maxX - size.width - 6)
        panel.setFrameOrigin(NSPoint(x: x, y: anchor.minY - size.height - 6))
    }

    // MARK: The list

    func reload(resetFocus: Bool = false) {
        rows = controller.rows(search.stringValue)
        let items = itemIndexes
        if resetFocus || !items.contains(focus) { focus = items.first ?? 0 }
        table.reloadData()
        let q = search.stringValue.trimmingCharacters(in: .whitespaces)
        empty.isHidden = !items.isEmpty
        empty.stringValue = q.isEmpty
            ? "\(controller.word("empty.history"))\n\(controller.word("empty.historyText"))"
            : "\(controller.word("empty.search"))\n\(controller.word("empty.searchText", ["q": q]))"
        foot.stringValue = controller.paused ? NativeWords.paused(controller.settings.lang) : NativeWords.hints(controller.settings.lang)
        if !items.isEmpty { table.scrollRowToVisible(focus) }
    }

    private var itemIndexes: [Int] { rows.indices.filter { if case .item = rows[$0] { return true } else { return false } } }

    private func item(at index: Int) -> ItemRow? {
        guard rows.indices.contains(index), case .item(let row) = rows[index] else { return nil }
        return row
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
            cell.show(item, focused: row == focus, thumbnail: item.imagePath.flatMap(controller.thumbnail))
            cell.addTrackingArea(NSTrackingArea(rect: .zero, options: [.mouseEnteredAndExited, .activeAlways, .inVisibleRect],
                                                owner: self, userInfo: ["row": row]))
            return cell
        }
    }

    func mouseEntered(with event: NSEvent) {
        guard let row = event.trackingArea?.userInfo?["row"] as? Int, let item = item(at: row) else { return }
        move(to: row)
        if let path = item.imagePath, let image = controller.thumbnail(path), let cell = table.view(atColumn: 0, row: row, makeIfNecessary: false) {
            peek.show(image, beside: cell, in: panel)
        } else {
            peek.hide()
        }
    }

    func mouseExited(with event: NSEvent) { peek.hide() }

    @objc private func clicked() {
        guard item(at: table.clickedRow) != nil else { return }
        focus = table.clickedRow
        paste(original: NSEvent.modifierFlags.contains(.option))
    }

    private func move(to index: Int) {
        guard index != focus, item(at: index) != nil else { return }
        let old = focus
        focus = index
        table.reloadData(forRowIndexes: IndexSet([old, index]), columnIndexes: IndexSet(integer: 0))
        table.scrollRowToVisible(index)
    }

    private func step(_ delta: Int) {
        let items = itemIndexes
        guard let at = items.firstIndex(of: focus) else { return }
        move(to: items[max(0, min(items.count - 1, at + delta))])
    }

    // MARK: Keyboard

    func controlTextDidChange(_ obj: Notification) {
        peek.hide()
        reload(resetFocus: true)
    }

    func control(_ control: NSControl, textView: NSTextView, doCommandBy selector: Selector) -> Bool {
        switch selector {
        case #selector(NSResponder.moveUp(_:)): step(-1)
        case #selector(NSResponder.moveDown(_:)): step(1)
        case #selector(NSResponder.insertNewline(_:)): paste(original: false)
        case #selector(NSResponder.insertNewlineIgnoringFieldEditor(_:)): paste(original: true)
        case #selector(NSResponder.cancelOperation(_:)):
            if search.stringValue.isEmpty { close() } else { search.stringValue = ""; reload(resetFocus: true) }
        default: return false
        }
        return true
    }

    private func keyEquivalent(_ event: NSEvent) -> Bool {
        let mods = event.modifierFlags.intersection(.deviceIndependentFlagsMask)
        guard mods == .command, let key = event.charactersIgnoringModifiers else { return false }
        if let n = Int(key), (1...9).contains(n) {
            let items = itemIndexes
            guard items.count >= n else { return true }
            focus = items[n - 1]
            paste(original: false)
            return true
        }
        switch key {
        case ",": onSettings()
        case "\u{7f}": if let id = item(at: focus)?.id { controller.remove(id); reload() }
        case "s": if let id = item(at: focus)?.id { controller.toggleKeep(id); reload() }
        default: return false
        }
        return true
    }

    // MARK: Pasting

    private func paste(original: Bool) {
        guard let id = item(at: focus)?.id else { return }
        guard Accessibility.trusted else {
            pendingPaste = (id, original)
            showAccess()
            return
        }
        close()
        controller.paste(id, original: original)
    }

    private func copyOnly() {
        if let p = pendingPaste { controller.paste(p.id, original: p.original, press: false) }
        close()
    }

    private func showAccess() {
        access.show(title: controller.word("access.title"), text: controller.word("access.text"),
                    open: controller.word("access.open"), copy: controller.word("access.copy"),
                    waiting: controller.word("access.waiting"))
        accessTimer?.invalidate()
        accessTimer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
            guard let self, Accessibility.trusted, let p = self.pendingPaste else { return }
            self.close()
            self.controller.paste(p.id, original: p.original)
        }
    }

    private func hideAccess() {
        accessTimer?.invalidate()
        accessTimer = nil
        pendingPaste = nil
        access.isHidden = true
    }
}

/// Asks once for the Accessibility permission, which pasting needs.
final class AccessCard: NSView {
    private let title = NSTextField(labelWithString: "")
    private let text = NSTextField(wrappingLabelWithString: "")
    private let openButton = NSButton(title: "", target: nil, action: nil)
    private let copyButton = NSButton(title: "", target: nil, action: nil)
    private let waiting = NSTextField(labelWithString: "")
    var onOpen: () -> Void = {}
    var onCopyOnly: () -> Void = {}

    override init(frame: NSRect) {
        super.init(frame: frame)
        wantsLayer = true
        layer?.backgroundColor = NSColor.windowBackgroundColor.cgColor
        title.font = .systemFont(ofSize: 14, weight: .semibold)
        text.textColor = .secondaryLabelColor
        waiting.textColor = .tertiaryLabelColor
        waiting.font = .systemFont(ofSize: 11)
        openButton.bezelStyle = .rounded
        openButton.keyEquivalent = "\r"
        openButton.target = self
        openButton.action = #selector(open)
        copyButton.bezelStyle = .rounded
        copyButton.target = self
        copyButton.action = #selector(copyOnly)
        let buttons = NSStackView(views: [openButton, copyButton])
        let stack = NSStackView(views: [title, text, buttons, waiting])
        stack.orientation = .vertical
        stack.alignment = .leading
        stack.spacing = 12
        stack.translatesAutoresizingMaskIntoConstraints = false
        addSubview(stack)
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 18),
            stack.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -18),
            stack.topAnchor.constraint(equalTo: topAnchor, constant: 18),
        ])
    }

    required init?(coder: NSCoder) { fatalError("not from a nib") }

    func show(title: String, text: String, open: String, copy: String, waiting: String) {
        self.title.stringValue = title
        self.text.stringValue = text
        openButton.title = open
        copyButton.title = copy
        self.waiting.stringValue = waiting
        isHidden = false
    }

    @objc private func open() { onOpen() }
    @objc private func copyOnly() { onCopyOnly() }
}

/// An image copy shown larger while the pointer rests on its row.
final class Peek {
    private let window: NSPanel
    private let imageView = NSImageView()

    init() {
        window = NSPanel(contentRect: .zero, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: true)
        window.isOpaque = false
        window.backgroundColor = .clear
        window.level = .popUpMenu
        window.hasShadow = true
        window.ignoresMouseEvents = true
        let box = NSVisualEffectView()
        box.material = .popover
        box.state = .active
        box.wantsLayer = true
        box.layer?.cornerRadius = 10
        box.layer?.masksToBounds = true
        imageView.imageScaling = .scaleProportionallyUpOrDown
        imageView.wantsLayer = true
        imageView.layer?.cornerRadius = 7
        imageView.layer?.masksToBounds = true
        imageView.translatesAutoresizingMaskIntoConstraints = false
        box.addSubview(imageView)
        NSLayoutConstraint.activate([
            imageView.leadingAnchor.constraint(equalTo: box.leadingAnchor, constant: 4),
            imageView.trailingAnchor.constraint(equalTo: box.trailingAnchor, constant: -4),
            imageView.topAnchor.constraint(equalTo: box.topAnchor, constant: 4),
            imageView.bottomAnchor.constraint(equalTo: box.bottomAnchor, constant: -4),
        ])
        window.contentView = box
    }

    /// Beside the palette, level with the row, at most 280 × 210.
    func show(_ image: NSImage, beside cell: NSView, in parent: NSWindow) {
        let fit = min(280 / max(image.size.width, 1), 210 / max(image.size.height, 1), 1)
        let size = NSSize(width: max(image.size.width * fit, 40) + 8, height: max(image.size.height * fit, 40) + 8)
        let rowOnScreen = parent.convertToScreen(cell.convert(cell.bounds, to: nil))
        let screen = parent.screen?.visibleFrame ?? .infinite
        var x = parent.frame.maxX + 8
        if x + size.width > screen.maxX { x = parent.frame.minX - size.width - 8 }
        let y = min(max(rowOnScreen.midY - size.height / 2, screen.minY), screen.maxY - size.height)
        imageView.image = image
        window.setFrame(NSRect(x: x, y: y, width: size.width, height: size.height), display: true)
        window.orderFront(nil)
    }

    func hide() { window.orderOut(nil) }
}
