"""The disclosure clock.

The product's core job: tell a researcher what their filing window actually
is, *before* they disclose.

Two facts drive everything here:

1. India's Section 31 grace period is narrow. It covers display at a
   government-notified exhibition, a paper read before a learned society,
   and public working by way of trial. An ordinary journal article or
   preprint is not covered, and outside India (EPO, China) there is no grace
   period at all.
2. The reliable 12-month window is the one a *provisional application*
   opens. Filing a provisional sets the priority date; the complete
   specification is then due within 12 months, and the Paris Convention year
   for foreign filings runs from the same date.

So the advice is almost always: file a provisional, then publish.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, timedelta
from enum import StrEnum

# Section 31 covers a short, specific list. Anything else destroys novelty on
# the day it becomes public.
GRACE_ELIGIBLE_DISCLOSURES: frozenset[str] = frozenset(
    {"notified_exhibition", "learned_society_paper", "public_trial"}
)


class DisclosureKind(StrEnum):
    """How the work has been, or is about to be, made public."""

    JOURNAL_ARTICLE = "journal_article"
    PREPRINT = "preprint"
    CONFERENCE_POSTER = "conference_poster"
    CONFERENCE_TALK = "conference_talk"
    THESIS = "thesis"
    LEARNED_SOCIETY_PAPER = "learned_society_paper"
    NOTIFIED_EXHIBITION = "notified_exhibition"
    PUBLIC_TRIAL = "public_trial"
    NOT_YET_DISCLOSED = "not_yet_disclosed"

    @property
    def grace_eligible(self) -> bool:
        """True when Section 31's 12-month grace period plausibly applies.

        Even then it is fact-specific and a patent agent must confirm it.
        """
        return self.value in GRACE_ELIGIBLE_DISCLOSURES


class Urgency(StrEnum):
    """How much time the researcher has."""

    SAFE = "safe"  # not yet disclosed, no deadline running
    ACT_NOW = "act_now"  # disclosure imminent: file before it happens
    GRACE_RUNNING = "grace_running"  # arguable grace period, clock ticking
    INDIA_ONLY = "india_only"  # disclosed; foreign rights likely gone
    LIKELY_LOST = "likely_lost"  # disclosed, no grace, window closed


@dataclass(slots=True)
class FilingWindow:
    """What the researcher must do, and by when.

    Attributes:
        urgency: Overall severity.
        india_deadline: Last date on which an Indian application is still
            arguable. None when nothing is running yet.
        foreign_rights_available: Whether foreign filing still looks possible.
        recommended_action: The one thing to do next, in plain language.
        days_remaining: Days to `india_deadline`, if there is one.
        caveats: Everything a patent agent must verify.
    """

    urgency: Urgency
    india_deadline: date | None
    foreign_rights_available: bool
    recommended_action: str
    days_remaining: int | None = None
    caveats: list[str] = field(default_factory=list)


_PROVISIONAL_TO_COMPLETE = timedelta(days=365)
_GRACE_PERIOD = timedelta(days=365)
# Below this, there is not enough time to draft and file properly.
_TIGHT_WINDOW_DAYS = 45


def assess_window(
    *,
    disclosure: DisclosureKind,
    disclosure_date: date | None = None,
    provisional_filed_on: date | None = None,
    today: date | None = None,
) -> FilingWindow:
    """Work out the filing window from the disclosure history.

    Args:
        disclosure: What kind of disclosure has happened or is planned.
        disclosure_date: When it happened, or is scheduled to happen. For a
            future date the work is treated as not yet disclosed.
        provisional_filed_on: Date a provisional application was filed, if
            any. This overrides the disclosure analysis: priority is secured.
        today: Override for the current date, for testing.

    Returns:
        The filing window.
    """
    now = today or date.today()
    caveats = [
        "Not legal advice. A registered patent agent must confirm dates and "
        "eligibility before you rely on them.",
    ]

    # A filed provisional settles the question: priority is secured.
    if provisional_filed_on is not None:
        complete_due = provisional_filed_on + _PROVISIONAL_TO_COMPLETE
        remaining = (complete_due - now).days
        return FilingWindow(
            urgency=Urgency.SAFE if remaining > _TIGHT_WINDOW_DAYS else Urgency.ACT_NOW,
            india_deadline=complete_due,
            foreign_rights_available=True,
            days_remaining=remaining,
            recommended_action=(
                f"Priority is secured from {provisional_filed_on.isoformat()}. "
                f"File the complete specification by {complete_due.isoformat()}, "
                "and any foreign (PCT/Paris) applications by the same date."
            ),
            caveats=caveats
            + [
                "The complete specification must stay within what the "
                "provisional disclosed; new matter does not get the earlier date.",
            ],
        )

    not_yet = disclosure is DisclosureKind.NOT_YET_DISCLOSED or (
        disclosure_date is not None and disclosure_date > now
    )

    if not_yet:
        action = (
            "File a provisional application before you disclose. This is the "
            "cheap, reliable way to start a real 12-month window and keep "
            "foreign rights."
        )
        if disclosure_date is not None:
            days = (disclosure_date - now).days
            action = (
                f"You have {days} days before the planned "
                f"{disclosure.value.replace('_', ' ')} on "
                f"{disclosure_date.isoformat()}. File a provisional "
                "application before that date."
            )
            return FilingWindow(
                urgency=Urgency.ACT_NOW if days <= _TIGHT_WINDOW_DAYS else Urgency.SAFE,
                india_deadline=disclosure_date,
                foreign_rights_available=True,
                days_remaining=days,
                recommended_action=action,
                caveats=caveats,
            )
        return FilingWindow(
            urgency=Urgency.SAFE,
            india_deadline=None,
            foreign_rights_available=True,
            recommended_action=action,
            caveats=caveats,
        )

    # Already disclosed.
    if disclosure_date is None:
        return FilingWindow(
            urgency=Urgency.ACT_NOW,
            india_deadline=None,
            foreign_rights_available=False,
            recommended_action=(
                "The work is already public but the disclosure date is "
                "unknown. Establish that date first: it decides whether "
                "anything can still be filed."
            ),
            caveats=caveats,
        )

    if disclosure.grace_eligible:
        deadline = disclosure_date + _GRACE_PERIOD
        remaining = (deadline - now).days
        if remaining <= 0:
            return FilingWindow(
                urgency=Urgency.LIKELY_LOST,
                india_deadline=deadline,
                foreign_rights_available=False,
                days_remaining=remaining,
                recommended_action=(
                    "The Section 31 grace period expired on "
                    f"{deadline.isoformat()}. Patent protection on this "
                    "disclosure is likely gone. Consider instead: a patent on "
                    "an improved synthetic route, or publishing defensively "
                    "to stop someone else patenting it."
                ),
                caveats=caveats,
            )
        return FilingWindow(
            urgency=Urgency.GRACE_RUNNING,
            india_deadline=deadline,
            foreign_rights_available=False,
            days_remaining=remaining,
            recommended_action=(
                f"Section 31 may give you until {deadline.isoformat()} "
                f"({remaining} days) to file in India. Have a patent agent "
                "confirm this disclosure qualifies, then file immediately. "
                "Foreign rights are probably already lost."
            ),
            caveats=caveats
            + [
                "Section 31 is narrow and fact-specific. Do not assume it "
                "applies without an agent's confirmation.",
                "Most countries have no equivalent grace period, so foreign "
                "filing is likely barred.",
            ],
        )

    return FilingWindow(
        urgency=Urgency.LIKELY_LOST,
        india_deadline=None,
        foreign_rights_available=False,
        days_remaining=0,
        recommended_action=(
            f"A {disclosure.value.replace('_', ' ')} on "
            f"{disclosure_date.isoformat()} is not covered by Section 31, so "
            "novelty in the compound is likely destroyed. Two routes remain: "
            "patent an improved synthesis route that was not disclosed, or "
            "patent a further development that is itself new."
        ),
        caveats=caveats
        + [
            "An improved process or a new form may still be patentable if it "
            "was not part of the disclosure.",
        ],
    )
