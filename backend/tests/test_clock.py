"""Tests for the disclosure clock.

This is the module where a wrong answer does the most damage: telling a
researcher they have 12 months when they have none would cost them the
patent. The cases below encode the rules the product depends on.
"""

from __future__ import annotations

from datetime import date

from app.legal.clock import DisclosureKind, Urgency, assess_window

TODAY = date(2026, 6, 1)


class TestGraceEligibility:
    def test_journal_article_gets_no_grace_period(self) -> None:
        # The core legal point: Section 31 does not cover ordinary journal
        # publication, so the 12-month assumption is wrong.
        assert not DisclosureKind.JOURNAL_ARTICLE.grace_eligible
        assert not DisclosureKind.PREPRINT.grace_eligible
        assert not DisclosureKind.THESIS.grace_eligible

    def test_narrow_list_is_eligible(self) -> None:
        assert DisclosureKind.LEARNED_SOCIETY_PAPER.grace_eligible
        assert DisclosureKind.NOTIFIED_EXHIBITION.grace_eligible
        assert DisclosureKind.PUBLIC_TRIAL.grace_eligible


class TestNotYetDisclosed:
    def test_nothing_public_is_safe_and_advises_provisional(self) -> None:
        window = assess_window(
            disclosure=DisclosureKind.NOT_YET_DISCLOSED, today=TODAY
        )
        assert window.urgency is Urgency.SAFE
        assert window.foreign_rights_available
        assert "provisional" in window.recommended_action.lower()

    def test_imminent_publication_is_urgent(self) -> None:
        window = assess_window(
            disclosure=DisclosureKind.JOURNAL_ARTICLE,
            disclosure_date=date(2026, 6, 20),
            today=TODAY,
        )
        assert window.urgency is Urgency.ACT_NOW
        assert window.days_remaining == 19
        assert window.foreign_rights_available

    def test_distant_publication_leaves_room(self) -> None:
        window = assess_window(
            disclosure=DisclosureKind.JOURNAL_ARTICLE,
            disclosure_date=date(2026, 12, 1),
            today=TODAY,
        )
        assert window.urgency is Urgency.SAFE
        assert window.days_remaining == 183


class TestAlreadyDisclosed:
    def test_published_journal_article_likely_lost(self) -> None:
        window = assess_window(
            disclosure=DisclosureKind.JOURNAL_ARTICLE,
            disclosure_date=date(2025, 10, 1),
            today=TODAY,
        )
        assert window.urgency is Urgency.LIKELY_LOST
        assert not window.foreign_rights_available
        # The useful remaining option is a process patent.
        assert "route" in window.recommended_action.lower()

    def test_learned_society_paper_within_year_has_india_window(self) -> None:
        window = assess_window(
            disclosure=DisclosureKind.LEARNED_SOCIETY_PAPER,
            disclosure_date=date(2026, 2, 1),
            today=TODAY,
        )
        assert window.urgency is Urgency.GRACE_RUNNING
        assert window.india_deadline == date(2027, 2, 1)
        # Grace in India does not restore foreign rights.
        assert not window.foreign_rights_available

    def test_expired_grace_period_is_lost(self) -> None:
        window = assess_window(
            disclosure=DisclosureKind.NOTIFIED_EXHIBITION,
            disclosure_date=date(2024, 1, 1),
            today=TODAY,
        )
        assert window.urgency is Urgency.LIKELY_LOST

    def test_unknown_disclosure_date_demands_investigation(self) -> None:
        window = assess_window(
            disclosure=DisclosureKind.CONFERENCE_POSTER, today=TODAY
        )
        assert window.urgency is Urgency.ACT_NOW
        assert "unknown" in window.recommended_action.lower()


class TestProvisionalFiled:
    def test_filing_secures_the_window(self) -> None:
        window = assess_window(
            disclosure=DisclosureKind.JOURNAL_ARTICLE,
            disclosure_date=date(2026, 3, 1),  # published after filing
            provisional_filed_on=date(2026, 1, 15),
            today=TODAY,
        )
        assert window.urgency is Urgency.SAFE
        assert window.india_deadline == date(2027, 1, 15)
        # Filing first is what keeps foreign rights alive.
        assert window.foreign_rights_available

    def test_complete_specification_deadline_approaching(self) -> None:
        window = assess_window(
            disclosure=DisclosureKind.NOT_YET_DISCLOSED,
            provisional_filed_on=date(2025, 7, 1),
            today=TODAY,
        )
        assert window.urgency is Urgency.ACT_NOW
        assert window.days_remaining == 30

    def test_caveat_about_new_matter(self) -> None:
        window = assess_window(
            disclosure=DisclosureKind.NOT_YET_DISCLOSED,
            provisional_filed_on=date(2026, 5, 1),
            today=TODAY,
        )
        assert any("new matter" in c for c in window.caveats)


def test_every_window_carries_a_disclaimer() -> None:
    for disclosure in DisclosureKind:
        window = assess_window(
            disclosure=disclosure, disclosure_date=date(2026, 1, 1), today=TODAY
        )
        assert any("not legal advice" in c.lower() for c in window.caveats)
