// SPDX-License-Identifier: MIT
// The palette's logic (app/src/engine.ts and the shared core), run by JavaScriptCore: a JavaScript
// engine without a web page, so no WebKit process. Values cross as JSON.

import Foundation
import JavaScriptCore

public enum EngineError: Error, CustomStringConvertible {
    case script(String)
    case decoding(String)

    public var description: String {
        switch self {
        case .script(let m): return "engine: \(m)"
        case .decoding(let m): return "engine: unexpected answer: \(m)"
        }
    }
}

/// One line of the list: a section heading, or a copy.
public enum Row: Decodable, Equatable {
    case section(title: String)
    case item(ItemRow)

    private enum CodingKeys: String, CodingKey { case type, title }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        if try c.decode(String.self, forKey: .type) == "section" {
            self = .section(title: try c.decode(String.self, forKey: .title))
        } else {
            self = .item(try ItemRow(from: decoder))
        }
    }
}

public struct ItemRow: Decodable, Equatable {
    public let id: String
    public let title: String
    public let detail: String
    public let kind: String
    public let mono: Bool
    public let imagePath: String?
    public let swatch: String?
    public let number: Int?
}

/// What goes on the clipboard for a paste.
public struct PasteContent: Codable, Equatable {
    public var text: String?
    public var html: String?
    public var rtf: String?
    public var imagePath: String?
    public var files: [String]?

    public init(text: String? = nil, html: String? = nil, rtf: String? = nil, imagePath: String? = nil, files: [String]? = nil) {
        (self.text, self.html, self.rtf, self.imagePath, self.files) = (text, html, rtf, imagePath, files)
    }
}

public final class Engine {
    private let context: JSContext
    private let api: JSValue
    private var lastError: String?

    /// Loads the bundled script (macos/scripts/bundle-engine.sh) and creates an engine.
    public init(script: String) throws {
        guard let context = JSContext() else { throw EngineError.script("no JavaScript context") }
        self.context = context
        var failure: String?
        context.exceptionHandler = { _, exception in failure = exception?.toString() }
        context.evaluateScript(script)
        guard failure == nil,
              let api = context.objectForKeyedSubscript("PastilleEngine")?.invokeMethod("createEngine", withArguments: []),
              api.isObject else {
            throw EngineError.script(failure ?? "PastilleEngine.createEngine missing")
        }
        self.api = api
        context.exceptionHandler = { [weak self] _, exception in self?.lastError = exception?.toString() }
    }

    public func load(stateJSON: String, settingsJSON: String) throws {
        try call("load", stateJSON, try parse(settingsJSON))
    }

    public func settingsJSON() throws -> String { try json(call("settings")) }

    public func setSettings(json: String) throws -> String { try self.json(call("setSettings", try parse(json))) }

    public func word(_ key: String, _ vars: [String: Any] = [:]) -> String {
        (try? call("word", key, vars).toString()) ?? key
    }

    /// Adds a copy (JSON as the clipboard reader gives it); returns the id of an image to read.
    public func addClip(json: String, id: String) throws -> String? {
        let value = try call("addClip", try parse(json), id)
        return value.isNull || value.isUndefined ? nil : value.toString()
    }

    public func setOcr(id: String, text: String) throws { try call("setOcr", id, text) }

    public func unread() throws -> [(id: String, imagePath: String)] {
        struct Unread: Decodable { let id: String; let imagePath: String }
        return try decode([Unread].self, call("unread")).map { ($0.id, $0.imagePath) }
    }

    public func rows(query: String, now: Date = Date()) throws -> [Row] {
        try decode([Row].self, call("rows", query, millis(now)))
    }

    public func paste(id: String, original: Bool, now: Date = Date()) throws -> PasteContent? {
        let value = try call("paste", id, original, millis(now))
        return value.isNull ? nil : try decode(PasteContent.self, value)
    }

    public func remove(id: String) throws { try call("remove", id) }
    public func toggleKeep(id: String) throws { try call("toggleKeep", id) }
    public func prune(now: Date = Date()) throws -> Bool { try call("prune", millis(now)).toBool() }
    public func stateJSON() throws -> String { try call("stateJson").toString() }
    public func images() throws -> [String] { try decode([String].self, call("images")) }

    // MARK: - Calls

    private func millis(_ date: Date) -> Double { (date.timeIntervalSince1970 * 1000).rounded() }

    private func parse(_ json: String) throws -> Any {
        if json.isEmpty { return [String: Any]() }
        do {
            return try JSONSerialization.jsonObject(with: Data(json.utf8), options: [.fragmentsAllowed])
        } catch {
            throw EngineError.decoding("not JSON: \(json.prefix(40))")
        }
    }

    @discardableResult
    private func call(_ name: String, _ args: Any...) throws -> JSValue {
        lastError = nil
        let value = api.invokeMethod(name, withArguments: args)
        if let error = lastError { throw EngineError.script("\(name): \(error)") }
        guard let value else { throw EngineError.script("\(name): no value") }
        return value
    }

    private func json(_ value: JSValue) throws -> String {
        guard let s = context.objectForKeyedSubscript("JSON")?.invokeMethod("stringify", withArguments: [value])?.toString() else {
            throw EngineError.decoding("not JSON")
        }
        return s
    }

    private func decode<T: Decodable>(_ type: T.Type, _ value: JSValue) throws -> T {
        do {
            return try JSONDecoder().decode(type, from: Data(try json(value).utf8))
        } catch let error as EngineError {
            throw error
        } catch {
            throw EngineError.decoding(String(describing: error))
        }
    }
}
