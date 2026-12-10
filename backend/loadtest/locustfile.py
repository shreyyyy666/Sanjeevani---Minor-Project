"""Load test: simulate thousands of users and find what breaks.

Three kinds of user, weighted roughly as real traffic would be:

* Visitor       -- reads marketing pages. Most traffic.
* DeadlineUser  -- uses the deadline checker. The one action that must stay fast.
* Uploader      -- a pilot institution submitting a manuscript. Rare, heavy.

Run against the frontend (port 3000), which proxies /api/clock to the backend:

    locust -f loadtest/locustfile.py --host http://127.0.0.1:3000 \
        --headless -u 2000 -r 100 -t 2m --csv loadtest/results/run

Each simulated user sends its own X-Forwarded-For, so the per-IP rate limiter
treats them as distinct people, which is what real traffic looks like. (It
also demonstrates that the limiter trusts that header: see memory.md.)

Run Uploader against the backend directly (port 8080) with --tags upload;
the frontend has no upload route yet.
"""

from __future__ import annotations

import random
from datetime import date, timedelta

from locust import HttpUser, between, tag, task

PAGES = ["/", "/how-it-works", "/case-studies", "/faq", "/check", "/pilot", "/privacy"]
DISCLOSURES = [
    "not_yet_disclosed",
    "journal_article",
    "preprint",
    "conference_poster",
    "learned_society_paper",
    "thesis",
]

MANUSCRIPT = """# Synthesis of quinazoline derivatives

## Abstract
We report twelve quinazoline derivatives. Compound 7b showed an IC50 of 12 nM.

## Experimental Section

4-chloroquinazoline (3a). To a stirred solution of quinazolin-4(3H)-one (5.0 g)
in POCl3 (30 mL) was added N,N-dimethylaniline (1.2 mL) at r.t. The mixture was
heated at 110 degrees C for 3 h to give 3a (4.8 g, 86% yield). m.p. 96-98 C.

7b. A solution of 3a (0.50 g) and 3-ethynylaniline (0.39 g) in i-PrOH (15 mL)
was heated at reflux for 6 h to afford 7b (0.61 g, 78% yield).
SMILES: C#Cc1cccc(Nc2ncnc3ccccc23)c1
"""


def _fake_ip() -> str:
    # Documentation ranges (RFC 5737) so nothing resembles a real address.
    block = random.choice(["192.0.2", "198.51.100", "203.0.113"])
    return f"{block}.{random.randint(1, 254)}"


class _DistinctClient(HttpUser):
    abstract = True

    def on_start(self) -> None:
        self.client.headers["x-forwarded-for"] = _fake_ip()


class Visitor(_DistinctClient):
    weight = 6
    wait_time = between(2, 6)

    @task(5)
    def read_page(self) -> None:
        self.client.get(random.choice(PAGES), name="page")

    @task(1)
    def read_case(self) -> None:
        slug = random.choice(
            ["novartis-section-3d", "published-before-filing", "cheaper-route", "learned-society"]
        )
        self.client.get(f"/case-studies/{slug}", name="/case-studies/[slug]")


class DeadlineUser(_DistinctClient):
    weight = 3
    wait_time = between(1, 4)

    @task
    def check_deadline(self) -> None:
        disclosure = random.choice(DISCLOSURES)
        body: dict[str, str] = {"disclosure": disclosure}
        if disclosure != "not_yet_disclosed":
            offset = random.randint(-500, 300)
            body["disclosure_date"] = (date.today() + timedelta(days=offset)).isoformat()

        with self.client.post("/api/clock", json=body, name="/api/clock", catch_response=True) as r:
            if r.status_code == 200 and "urgency" in r.text:
                r.success()
            elif r.status_code == 429:
                r.failure("rate limited")
            else:
                r.failure(f"status {r.status_code}")


class Uploader(HttpUser):
    """Hits the backend directly. Exercises parsing, chunking and job state."""

    weight = 1
    wait_time = between(5, 15)

    @tag("upload")
    @task
    def submit(self) -> None:
        with self.client.post(
            "/submissions",
            data={"disclosure": "not_yet_disclosed", "text": MANUSCRIPT},
            name="/submissions",
            catch_response=True,
        ) as r:
            if r.status_code == 200:
                r.success()
            else:
                r.failure(f"status {r.status_code}")


class BackendClockUser(HttpUser):
    """Hits the backend's /clock directly, to separate Python cost from Node cost."""

    wait_time = between(1, 4)

    @task
    def clock(self) -> None:
        body = {"disclosure": random.choice(DISCLOSURES)}
        if body["disclosure"] != "not_yet_disclosed":
            body["disclosure_date"] = (date.today() + timedelta(days=random.randint(-500, 300))).isoformat()
        self.client.post("/clock", json=body, name="/clock (backend)")


class HealthProbe(HttpUser):
    """Measures whether the API stays responsive while uploads are parsed (H2)."""

    wait_time = between(0.5, 1)

    @task
    def health(self) -> None:
        self.client.get("/health", name="/health during uploads")
