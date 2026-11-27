// SPDX-License-Identifier: GPL-2.0-or-later
//! Text recognition with Apple Vision: built into macOS, nothing to install, runs on the machine.

use std::fs;

use objc2::rc::Retained;
use objc2::AnyThread;
use objc2_foundation::{NSArray, NSData, NSDictionary, NSString};
use objc2_vision::{VNImageRequestHandler, VNRecognizeTextRequest, VNRequest, VNRequestTextRecognitionLevel};

/// Languages tried first; Vision still reads other Latin text.
const LANGUAGES: [&str; 2] = ["fr-FR", "en-US"];

/// The text of an image, one recognised line per line, top to bottom.
pub fn recognize(path: &str) -> Result<String, String> {
    let bytes = fs::read(path).map_err(|e| format!("{path}: {e}"))?;
    let request = VNRecognizeTextRequest::new();
    request.setRecognitionLevel(VNRequestTextRecognitionLevel::Accurate);
    request.setUsesLanguageCorrection(true);
    let languages: Vec<Retained<NSString>> = LANGUAGES.iter().map(|l| NSString::from_str(l)).collect();
    request.setRecognitionLanguages(&NSArray::from_retained_slice(&languages));

    let handler = VNImageRequestHandler::initWithData_options(
        VNImageRequestHandler::alloc(),
        &NSData::with_bytes(&bytes),
        &NSDictionary::new(),
    );
    let as_request: &VNRequest = &request;
    handler.performRequests_error(&NSArray::from_slice(&[as_request])).map_err(|e| e.localizedDescription().to_string())?;

    let lines: Vec<String> = request
        .results()
        .map(|observations| {
            observations
                .iter()
                .filter_map(|o| o.topCandidates(1).firstObject().map(|t| t.string().to_string()))
                .collect()
        })
        .unwrap_or_default();
    Ok(lines.join("\n"))
}

#[cfg(test)]
mod tests {
    use super::recognize;

    const SCREENSHOT: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../docs/screenshot-search.png");

    #[test]
    fn reads_the_text_of_a_screenshot_line_by_line() {
        let text = recognize(SCREENSHOT).expect("Vision reads the screenshot");
        let lines: Vec<&str> = text.lines().collect();
        assert!(lines.iter().any(|l| l.contains("Historique")), "{text}");
        assert!(lines.iter().any(|l| l.contains("Tableaux")), "{text}");
        assert!(lines.len() > 5, "one line per recognised line: {text}");
    }

    #[test]
    fn a_missing_file_is_an_error_not_a_crash() {
        assert!(recognize("/nonexistent/image.png").is_err());
    }
}
