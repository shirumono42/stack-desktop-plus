//! Ordering for the browser transport's commands.
//!
//! Every `audio_*` command is its own IPC request and its own async task, so
//! the backend does not receive them in the order the frontend sent them.
//! Most of the time it does, which is what made the failure intermittent:
//! clicking the waveform during playback sent `audio_stop` then `audio_play`,
//! and when the two crossed, the stop landed second and silenced the seek it
//! was meant to prepare. Two quick clicks crossed the same way and left the
//! playhead at the first one. `audio_play` decodes on a blocking thread and
//! `audio_stop` does not, so they do not even take comparable paths.
//!
//! The frontend now numbers its transport commands. A command older than one
//! already accepted is refused outright, and a play that was overtaken while
//! it decoded is dropped instead of sent.

use parking_lot::Mutex;

/// Which transport command this is, in the order the frontend issued them.
///
/// `session` changes when the webview reloads, which restarts its counter;
/// a new session is adopted rather than compared against the old one.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Ticket {
    pub session: u64,
    pub seq: u64,
}

impl Ticket {
    /// Both halves or neither. A caller that sends no ticket is not ordered.
    pub fn from_parts(session: Option<u64>, seq: Option<u64>) -> Option<Self> {
        match (session, seq) {
            (Some(session), Some(seq)) => Some(Self { session, seq }),
            _ => None,
        }
    }
}

#[derive(Default)]
pub struct TransportGate {
    newest: Mutex<Option<Ticket>>,
}

impl TransportGate {
    pub fn new() -> Self {
        Self::default()
    }

    /// Record `ticket` as the newest command, unless something newer has
    /// already been accepted. Untracked commands always pass.
    pub fn admit(&self, ticket: Option<Ticket>) -> bool {
        let Some(ticket) = ticket else { return true };
        let mut newest = self.newest.lock();
        Self::admit_locked(&mut newest, ticket)
    }

    fn admit_locked(newest: &mut Option<Ticket>, ticket: Ticket) -> bool {
        match *newest {
            Some(n) if n.session == ticket.session && ticket.seq < n.seq => false,
            _ => {
                *newest = Some(ticket);
                true
            }
        }
    }

    /// Admit and act in one step, so nothing newer can be admitted and acted
    /// on in between. `None` when the command was stale.
    pub fn run<R>(&self, ticket: Option<Ticket>, act: impl FnOnce() -> R) -> Option<R> {
        let Some(ticket) = ticket else { return Some(act()) };
        let mut newest = self.newest.lock();
        if !Self::admit_locked(&mut newest, ticket) {
            return None;
        }
        Some(act())
    }

    /// Act only if `ticket` is still the newest command — for a play that
    /// was admitted, then spent a while decoding. Holds the lock while acting
    /// so a newer command cannot slip between the check and the send.
    pub fn if_current<R>(&self, ticket: Option<Ticket>, act: impl FnOnce() -> R) -> Option<R> {
        let Some(ticket) = ticket else { return Some(act()) };
        let newest = self.newest.lock();
        if *newest != Some(ticket) {
            return None;
        }
        Some(act())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn t(seq: u64) -> Option<Ticket> {
        Some(Ticket { session: 1, seq })
    }

    #[test]
    fn an_older_command_is_refused_once_a_newer_one_is_in() {
        let gate = TransportGate::new();
        assert!(gate.admit(t(2)));
        assert!(!gate.admit(t(1)));
        assert!(gate.run(t(1), || ()).is_none());
        assert!(gate.admit(t(3)));
    }

    #[test]
    fn a_play_overtaken_while_decoding_is_not_sent() {
        let gate = TransportGate::new();
        assert!(gate.admit(t(5)));
        assert!(gate.run(t(6), || ()).is_some());
        assert!(gate.if_current(t(5), || ()).is_none());
        assert!(gate.if_current(t(6), || ()).is_some());
    }

    #[test]
    fn a_reloaded_webview_starts_a_new_session() {
        let gate = TransportGate::new();
        assert!(gate.admit(t(900)));
        assert!(gate.admit(Some(Ticket { session: 2, seq: 1 })));
        assert!(gate.if_current(Some(Ticket { session: 2, seq: 1 }), || ()).is_some());
    }

    #[test]
    fn untracked_commands_are_not_ordered() {
        let gate = TransportGate::new();
        assert!(gate.admit(t(4)));
        assert!(gate.admit(None));
        assert!(gate.run(None, || ()).is_some());
        assert!(gate.if_current(t(4), || ()).is_some(), "None must not displace the newest");
    }
}
