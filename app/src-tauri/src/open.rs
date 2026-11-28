// SPDX-License-Identifier: MIT
//! Opens a web page or an app, through the system's own opener. Arguments are checked by the
//! caller and passed as they are: no shell reads them.

use std::process::Command;

fn run(program: &str, args: &[&str]) -> Result<(), String> {
    let status = Command::new(program).args(args).status().map_err(|e| format!("{program}: {e}"))?;
    if status.success() { Ok(()) } else { Err(format!("{program} failed ({status})")) }
}

/// The default browser opens the page.
pub fn page(url: &str) -> Result<(), String> {
    run("open", &[url])
}

/// The app comes to the front, found by its bundle identifier.
pub fn app(bundle: &str) -> Result<(), String> {
    run("open", &["-b", bundle])
}
