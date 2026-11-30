// SPDX-License-Identifier: MIT
//! Opening at login, the way each platform does it. Quitting from the menu leaves Pastille closed
//! until the next login.

#[cfg_attr(target_os = "macos", path = "login/macos.rs")]
#[cfg_attr(target_os = "linux", path = "login/linux.rs")]
mod imp;

pub use imp::apply;
