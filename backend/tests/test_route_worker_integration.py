"""The API and the route worker, talking over a real socket.

Everything here is the real code except AiZynthFinder itself, which cannot
be installed on Python 3.13. So this covers the whole boundary that unit
tests mock out: HTTP, JSON, the token header, timeouts, and the trees
surviving the trip into a judged route.

What it does not cover is whether AiZynthFinder's actual output matches the
shape used here. That needs the worker image and its model files.
"""

from __future__ import annotations

import socket
import sys
import threading
import time
from pathlib import Path

import pytest
import uvicorn

from app.routes.backends import HttpRouteBackend, SearchUnavailable
from app.routes.feasibility import FeasibilityVerdict, assess_route

# The worker is a sibling service in this repo, not an installed package.
# Its package is named `worker`, not `app`, so it cannot shadow this one.
WORKER_ROOT = Path(__file__).resolve().parents[2] / "route-worker"
sys.path.insert(0, str(WORKER_ROOT))

ASPIRIN = "CC(=O)Oc1ccccc1C(=O)O"

TREE = {
    "type": "mol",
    "smiles": ASPIRIN,
    "in_stock": False,
    "children": [
        {
            "type": "reaction",
            "metadata": {"classification": "Esterification", "policy_probability": 0.42},
            "children": [
                {"type": "mol", "smiles": "O=C(O)c1ccccc1O", "in_stock": True},
                {"type": "mol", "smiles": "CC(=O)OC(C)=O", "in_stock": True},
            ],
        }
    ],
}

TOKEN = "integration-token"


class StubSelector:
    def __init__(self, items):
        self.items = list(items)
        self.selected: list[str] = []

    def select(self, names):
        self.selected = [names] if isinstance(names, str) else list(names)


class StubFinder:
    """What AiZynthFinder looks like from the worker's side, including the
    policy and stock collections a search cannot run without."""

    def __init__(self):
        self.target_smiles = ""
        self.expansion_policy = StubSelector(["uspto"])
        self.filter_policy = StubSelector(["uspto"])
        self.stock = StubSelector(["zinc"])
        self.routes = type("Routes", (), {"dicts": [TREE], "scores": [{"state score": 0.91}]})()

    def tree_search(self):
        return 1.0

    def build_routes(self):
        pass


def _free_port() -> int:
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        return probe.getsockname()[1]


@pytest.fixture(scope="module")
def worker() -> str:
    """A real worker process-in-thread, with the model stubbed."""
    from worker.main import create_app as create_worker_app  # type: ignore[import-not-found]
    from worker.settings import Settings as WorkerSettings  # type: ignore[import-not-found]

    port = _free_port()
    worker_app = create_worker_app(
        WorkerSettings(config_path="/models/config.yml", internal_token=TOKEN),
        finder_factory=StubFinder,
    )
    server = uvicorn.Server(
        uvicorn.Config(worker_app, host="127.0.0.1", port=port, log_level="warning")
    )
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()

    deadline = time.time() + 20
    while not server.started and time.time() < deadline:
        time.sleep(0.05)
    if not server.started:
        pytest.fail("the route worker did not start")

    yield f"http://127.0.0.1:{port}"

    server.should_exit = True
    thread.join(timeout=10)


def test_the_api_gets_a_judged_route_from_the_worker(worker):
    backend = HttpRouteBackend(base_url=worker, token=TOKEN, timeout_s=20)
    routes = backend.find_routes(ASPIRIN)

    assert len(routes) == 1
    route = routes[0]
    assert route.target == ASPIRIN
    assert route.longest_linear_sequence == 1
    assert route.steps[0].transformation == "Esterification"
    assert route.steps[0].confidence == pytest.approx(0.42)
    assert route.score == pytest.approx(0.91)
    assert route.solved

    report = assess_route(route)
    assert report.verdict is FeasibilityVerdict.MAKEABLE
    assert report.local_sourcing == "unknown"


def test_the_worker_refuses_the_api_without_the_token(worker):
    with pytest.raises(SearchUnavailable):
        HttpRouteBackend(base_url=worker, token="wrong", timeout_s=20).find_routes(ASPIRIN)


def test_a_structure_the_worker_cannot_read_comes_back_as_unavailable(worker):
    with pytest.raises(SearchUnavailable):
        HttpRouteBackend(base_url=worker, token=TOKEN, timeout_s=20).find_routes("not-a-molecule")


def test_the_worker_reports_its_health_without_a_token(worker):
    import httpx

    body = httpx.get(f"{worker}/health", timeout=10).json()
    assert body["status"] == "ok"


def test_a_worker_that_is_not_listening_is_reported_not_invented():
    backend = HttpRouteBackend(base_url=f"http://127.0.0.1:{_free_port()}", timeout_s=2)
    with pytest.raises(SearchUnavailable, match="could not be reached"):
        backend.find_routes(ASPIRIN)
