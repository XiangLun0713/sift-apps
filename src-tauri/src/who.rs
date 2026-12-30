//! Which window may use which command. A command that this does not give to a window is refused before it runs.

use crate::{pet, terminal};

/// The page of the terminal has only its own commands, and nothing else has those: not even the main window, because
/// what stands there comes from other people. The pet has its own few, and the main window all the rest.
pub fn may_use(window: &str, command: &str) -> bool {
    let of_the_shell = terminal::page::FEATURE.commands.contains(&command);
    match window {
        "main" => !of_the_shell,
        terminal::WINDOW => of_the_shell,
        _ => pet::WINDOWS.contains(&window) && pet::ITS_OWN.contains(&command),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::names;

    const SHELL: [&str; 10] = [
        "terminal_hear",
        "terminal_look",
        "terminal_start",
        "terminal_write",
        "terminal_size",
        "terminal_took",
        "terminal_branch",
        "terminal_runs",
        "terminal_end",
        "terminal_pass",
    ];
    fn given(window: &str) -> Vec<&'static str> {
        (names().into_iter())
            .filter(|c| may_use(window, c))
            .collect()
    }

    #[test]
    fn the_main_window_has_every_command_but_those_of_the_shell() {
        let all = names();
        assert!(all.len() > 50 && all.contains(&"review") && all.contains(&"merge"));
        let kept: Vec<&str> = (all.iter().copied())
            .filter(|c| !may_use("main", c))
            .collect();
        assert_eq!(kept, SHELL);
        // All that it may say about the terminal: where its box is, that you want to type there, and which of
        // the lines that Rust knows should stand there for you.
        let about: Vec<&str> = (given("main").into_iter())
            .filter(|c| c.contains("terminal"))
            .collect();
        assert_eq!(
            about,
            ["stand_terminal", "go_to_terminal", "type_in_terminal"]
        );
    }

    #[test]
    fn the_page_of_the_terminal_has_its_own_commands_and_no_others() {
        assert_eq!(given("terminal"), SHELL);
    }

    #[test]
    fn the_pet_can_use_nothing_but_its_own_commands() {
        for window in pet::WINDOWS {
            assert_eq!(
                given(window),
                [
                    "pet_now",
                    "pet_pointer",
                    "pet_ground",
                    "pet_takes",
                    "ask_pet"
                ]
            );
        }
    }

    #[test]
    fn a_window_that_nobody_knows_has_nothing() {
        for wrong in [
            "other",
            "pet-",
            "pet-1",
            "pet-9",
            "pet-22",
            "petal",
            "Pet",
            "terminal-2",
            "Terminal",
            "",
        ] {
            assert!(given(wrong).is_empty(), "{wrong}");
        }
    }
}
