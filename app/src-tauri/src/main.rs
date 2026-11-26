// SPDX-License-Identifier: GPL-2.0-or-later
// Pas de console sous Windows en mode release.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    clipdeck_lib::run();
}
