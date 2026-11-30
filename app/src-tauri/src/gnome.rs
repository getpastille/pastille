// SPDX-License-Identifier: MIT
//! The opening shortcut under GNOME. Wayland gives no app a global shortcut, so Pastille asks GNOME
//! for a custom one that runs `pastille --toggle`; the running Pastille receives it and toggles.

use std::process::Command;

const LIST_SCHEMA: &str = "org.gnome.settings-daemon.plugins.media-keys";
const LIST_KEY: &str = "custom-keybindings";
const ENTRY_SCHEMA: &str = "org.gnome.settings-daemon.plugins.media-keys.custom-keybinding";
const PATH: &str = "/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/pastille/";

/// Whether the session is GNOME, where this is how a shortcut is made.
pub fn is_gnome() -> bool {
    std::env::var("XDG_CURRENT_DESKTOP").is_ok_and(|d| d.split(':').any(|p| p.eq_ignore_ascii_case("gnome")))
}

/// "Cmd+Shift+V" as GNOME writes it: "<Super><Shift>v". None for a shortcut it cannot hold.
pub fn accelerator(accel: &str) -> Option<String> {
    let parts: Vec<&str> = accel.split('+').collect();
    let (key, modifiers) = parts.split_last()?;
    let key = match *key {
        "Space" => "space".to_owned(),
        k if k.len() > 1 && k.starts_with('F') => k.to_owned(),
        k if k.chars().count() == 1 => k.to_lowercase(),
        _ => return None,
    };
    let mods = modifiers
        .iter()
        .map(|m| match m.to_ascii_lowercase().as_str() {
            "cmd" | "super" | "meta" => Some("<Super>"),
            "shift" => Some("<Shift>"),
            "alt" | "option" => Some("<Alt>"),
            "ctrl" | "control" => Some("<Control>"),
            _ => None,
        })
        .collect::<Option<String>>()?;
    Some(format!("{mods}{key}"))
}

/// The custom shortcut paths listed by `gsettings get` ("@as []" or "['/a/', '/b/']").
fn parse_paths(listed: &str) -> Vec<String> {
    listed.split('\'').skip(1).step_by(2).map(str::to_owned).collect()
}

fn format_paths(paths: &[String]) -> String {
    format!("[{}]", paths.iter().map(|p| format!("'{p}'")).collect::<Vec<_>>().join(", "))
}

/// Quotes an argument for GNOME's command line, which splits it as a shell would.
fn quote(arg: &str) -> String {
    format!("'{}'", arg.replace('\'', r"'\''"))
}

/// A text as gsettings reads a value: a GVariant string, so spaces and quotes stay in it.
fn gvariant_string(text: &str) -> String {
    format!("\"{}\"", text.replace('\\', "\\\\").replace('"', "\\\""))
}

fn gsettings(args: &[&str]) -> Result<String, String> {
    let out = Command::new("gsettings").args(args).output().map_err(|e| format!("gsettings: {e}"))?;
    if out.status.success() {
        Ok(String::from_utf8_lossy(&out.stdout).trim().to_owned())
    } else {
        Err(format!("gsettings: {}", String::from_utf8_lossy(&out.stderr).trim()))
    }
}

/// Makes `accel` run `executable --toggle`, replacing Pastille's previous shortcut.
pub fn bind(accel: &str, executable: &str) -> Result<(), String> {
    let binding = accelerator(accel).ok_or_else(|| format!("GNOME cannot hold the shortcut {accel}"))?;
    let entry = format!("{ENTRY_SCHEMA}:{PATH}");
    let command = format!("{} --toggle", quote(executable));
    for (key, value) in [("name", "Pastille"), ("command", command.as_str()), ("binding", binding.as_str())] {
        gsettings(&["set", &entry, key, &gvariant_string(value)])?;
    }
    let mut paths = parse_paths(&gsettings(&["get", LIST_SCHEMA, LIST_KEY])?);
    if !paths.iter().any(|p| p == PATH) {
        paths.push(PATH.to_owned());
        gsettings(&["set", LIST_SCHEMA, LIST_KEY, &format_paths(&paths)])?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shortcuts_read_as_gnome_writes_them() {
        assert_eq!(accelerator("Cmd+Shift+V").as_deref(), Some("<Super><Shift>v"));
        assert_eq!(accelerator("Cmd+Ctrl+V").as_deref(), Some("<Super><Control>v"));
        assert_eq!(accelerator("Cmd+Alt+V").as_deref(), Some("<Super><Alt>v"));
        assert_eq!(accelerator("Cmd+Hyper+V"), None);
        assert_eq!(accelerator("Ctrl+P").as_deref(), Some("<Control>p"));
        assert_eq!(accelerator("Super+Alt+F5").as_deref(), Some("<Super><Alt>F5"));
        assert_eq!(accelerator("Ctrl+Space").as_deref(), Some("<Control>space"));
        assert_eq!(accelerator("Ctrl+Enter"), None);
    }

    #[test]
    fn the_list_of_custom_shortcuts_round_trips() {
        assert!(parse_paths("@as []").is_empty());
        let paths = parse_paths("['/a/custom0/', '/a/custom1/']");
        assert_eq!(paths, ["/a/custom0/", "/a/custom1/"]);
        assert_eq!(format_paths(&paths), "['/a/custom0/', '/a/custom1/']");
    }

    #[test]
    fn values_reach_gsettings_as_strings() {
        assert_eq!(gvariant_string("'/a b' --toggle"), r#""'/a b' --toggle""#);
        assert_eq!(gvariant_string(r#"say "hi" \ bye"#), r#""say \"hi\" \\ bye""#);
    }

    #[test]
    fn the_command_survives_odd_paths() {
        assert_eq!(quote("/home/me/it's/pastille"), r"'/home/me/it'\''s/pastille'");
    }
}
