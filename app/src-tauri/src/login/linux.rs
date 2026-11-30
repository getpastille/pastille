// SPDX-License-Identifier: MIT
//! Opening at login on Linux: an XDG autostart entry starts Pastille hidden at login.

use std::fs;
use std::path::{Path, PathBuf};

const FILE: &str = "io.github.perloudo.pastille.desktop";

fn autostart_dir() -> Option<PathBuf> {
    let config = std::env::var_os("XDG_CONFIG_HOME")
        .filter(|d| !d.is_empty())
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("HOME").map(|home| Path::new(&home).join(".config")))?;
    Some(config.join("autostart"))
}

/// Quotes an argument of an Exec line (Desktop Entry specification).
fn quote(arg: &str) -> String {
    let escaped = arg.replace('\\', "\\\\").replace('"', "\\\"").replace('`', "\\`").replace('$', "\\$");
    format!("\"{escaped}\"")
}

/// The autostart entry for an executable: hidden at login, under GNOME as elsewhere.
pub fn entry(executable: &str) -> String {
    format!(
        "[Desktop Entry]\nType=Application\nName=Pastille\nExec={} --hidden\nIcon=io.github.perloudo.pastille\nX-GNOME-Autostart-enabled=true\nNoDisplay=true\n",
        quote(executable)
    )
}

/// Only an installed app registers itself: a development build would point login at a build folder.
fn installed_executable() -> Option<String> {
    let exe = std::env::current_exe().ok()?;
    let path = exe.to_string_lossy().into_owned();
    (!path.contains("/target/")).then_some(path)
}

/// Writes or removes the autostart entry; nothing changes when it is already as wanted.
pub fn apply(enabled: bool) -> Result<(), String> {
    let Some(dir) = autostart_dir() else { return Ok(()) };
    let path = dir.join(FILE);
    if !enabled {
        return match fs::remove_file(&path) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
            _ => Ok(()),
        };
    }
    let Some(exe) = installed_executable() else { return Ok(()) };
    let wanted = entry(&exe);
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
    fn entry_starts_hidden() {
        let e = entry("/home/me/.local/bin/pastille");
        assert!(e.contains("Exec=\"/home/me/.local/bin/pastille\" --hidden\n"));
        assert!(e.starts_with("[Desktop Entry]\nType=Application\n"));
    }

    #[test]
    fn exec_paths_are_quoted() {
        assert_eq!(quote("/a b/$x\"`"), "\"/a b/\\$x\\\"\\`\"");
    }
}
