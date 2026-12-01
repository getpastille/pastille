// SPDX-License-Identifier: MIT
// Who is at the keyboard, as macOS knows it: Touch ID, or the session's password when there is no
// Touch ID or it fails (LocalAuthentication). Nothing leaves the Mac; Pastille learns yes or no.

import Foundation
import LocalAuthentication

public enum Owner {
    /// Asks; `done` runs on the main thread: true once the system says yes, false when the person
    /// cancels or fails, an error when macOS cannot ask at all.
    public static func authenticate(reason: String, done: @escaping (Result<Bool, Error>) -> Void) {
        let context = LAContext()
        var unavailable: NSError?
        guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &unavailable) else {
            let error: Error = unavailable ?? LAError(.passcodeNotSet)
            DispatchQueue.main.async { done(.failure(error)) }
            return
        }
        context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { opened, error in
            let answer: Result<Bool, Error>
            if opened {
                answer = .success(true)
            } else if let error, isRefusal(error) {
                answer = .success(false)
            } else {
                answer = .failure(error ?? LAError(.authenticationFailed))
            }
            DispatchQueue.main.async { done(answer) }
        }
    }

    /// An answer of the person (cancelled, failed), as opposed to macOS being unable to ask.
    static func isRefusal(_ error: Error) -> Bool {
        guard let code = (error as? LAError)?.code else { return false }
        return [.userCancel, .systemCancel, .appCancel, .authenticationFailed, .userFallback].contains(code)
    }
}
