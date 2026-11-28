// SPDX-License-Identifier: MIT
//! Opening at login. On macOS a LaunchAgent opens Pastille at login and reopens it if it stops
//! abnormally; quitting from the menu (exit 0) leaves it closed until the next login.

use std::fs;
use std::path::{Path, PathBuf};

const LABEL: &str = "io.github.perloudo.pastille";
/// Written by the launch-at-login plugin of the first versions, named after the old product.
const LEGACY_PLIST: &str = "Clipdeck.plist";

fn agents_dir() -> Option<PathBuf> {
    std::env::var_os("HOME").map(|home| Path::new(&home).join("Library/LaunchAgents"))
}

pub fn plist_path() -> Option<PathBuf> {
    agents_dir().map(|d| d.join(format!("{LABEL}.plist")))
}

fn xml_escape(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;")
}

/// Where Pastille's messages go when launchd starts it: ~/Library/Logs/Pastille.log.
pub fn log_path() -> Option<PathBuf> {
    std::env::var_os("HOME").map(|home| Path::new(&home).join("Library/Logs/Pastille.log"))
}

/// The LaunchAgent for an executable: start at login, restart after a crash, never after a quit;
/// what it reports goes to `log`.
pub fn plist(executable: &str, log: &str) -> String {
    format!(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>{LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>{}</string>
    <string>--hidden</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <dict>
    <key>SuccessfulExit</key>
    <false/>
  </dict>
  <key>ThrottleInterval</key>
  <integer>5</integer>
  <key>ProcessType</key>
  <string>Interactive</string>
  <key>StandardErrorPath</key>
  <string>{}</string>
</dict>
</plist>
"#,
        xml_escape(executable),
        xml_escape(log)
    )
}

/// Only an installed app registers itself: a development build would point login at a build folder.
fn installed_executable() -> Option<String> {
    let exe = std::env::current_exe().ok()?;
    let path = exe.to_string_lossy().into_owned();
    path.contains(".app/Contents/MacOS/").then_some(path)
}

/// Writes or removes the LaunchAgent; nothing changes when it is already as wanted.
pub fn apply(enabled: bool) -> Result<(), String> {
    if !cfg!(target_os = "macos") {
        return Ok(());
    }
    let (Some(path), Some(dir), Some(log)) = (plist_path(), agents_dir(), log_path()) else { return Ok(()) };
    if let Ok(legacy) = fs::metadata(dir.join(LEGACY_PLIST)) {
        if legacy.is_file() {
            let _ = fs::remove_file(dir.join(LEGACY_PLIST));
        }
    }
    if !enabled {
        return match fs::remove_file(&path) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
            _ => Ok(()),
        };
    }
    let Some(exe) = installed_executable() else { return Ok(()) };
    let wanted = plist(&exe, &log.to_string_lossy());
    if fs::read_to_string(&path).ok().as_deref() == Some(wanted.as_str()) {
        return Ok(());
    }
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    fs::write(&path, wanted).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plist_restarts_after_a_crash_only() {
        let p = plist("/Applications/Pastille.app/Contents/MacOS/Pastille", "/Users/me/Library/Logs/Pastille.log");
        assert!(p.contains("<string>/Applications/Pastille.app/Contents/MacOS/Pastille</string>"));
        assert!(p.contains("<key>SuccessfulExit</key>\n    <false/>"));
        assert!(p.contains("<key>RunAtLoad</key>\n  <true/>"));
        assert!(p.contains("--hidden"));
    }

    #[test]
    fn what_pastille_reports_goes_to_its_log() {
        let p = plist("/x", "/Users/me/Library/Logs/Pastille.log");
        assert!(p.contains("<key>StandardErrorPath</key>\n  <string>/Users/me/Library/Logs/Pastille.log</string>"));
    }

    #[test]
    fn paths_are_escaped() {
        assert!(plist("/A & B/<x>", "/l").contains("/A &amp; B/&lt;x&gt;"));
        assert!(plist("/x", "/L & M/p.log").contains("/L &amp; M/p.log"));
    }
}
