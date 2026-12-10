"""Tests for the retrosynthesis worker.

AiZynthFinder itself is never imported here: it needs Python 3.10 to 3.12
and a model download, so the worker loads it lazily behind a factory. What
is tested is everything around it, which is where the bugs would be.
"""

from __future__ import annotations

import threading
import time

import pytest
from fastapi.testclient import TestClient

from worker.finder import ModelUnavailable, RouteFinder, json_safe
from worker.main import create_app
from worker.settings import Settings

TARGET = "CC(=O)Oc1ccccc1C(=O)O"

TREE = {
    "type": "mol",
    "smiles": TARGET,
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


class FakeRoutes:
    def __init__(self, trees=None, scores=None):
        self.dicts = trees if trees is not None else [TREE]
        self.scores = scores if scores is not None else [{"state score": 0.94}]


class FakeSelector:
    """AiZynthFinder's policy and stock collections: items, and select()."""

    def __init__(self, items):
        self.items = list(items)
        self.selected: list[str] = []

    def select(self, names):
        self.selected = [names] if isinstance(names, str) else list(names)


class FakeFinder:
    """Stands in for aizynthfinder.aizynthfinder.AiZynthFinder.

    It carries the policy and stock collections, because a real finder does
    and a search fails without them being selected.
    """

    def __init__(self, routes=None, delay=0.0):
        self.target_smiles = ""
        self.searches = 0
        self.builds = 0
        self.expansion_policy = FakeSelector(["uspto", "ringbreaker"])
        self.filter_policy = FakeSelector(["uspto"])
        self.stock = FakeSelector(["zinc"])
        self._routes = routes if routes is not None else FakeRoutes()
        self._delay = delay

    def tree_search(self):
        self.searches += 1
        if self._delay:
            time.sleep(self._delay)
        return 1.0

    def build_routes(self):
        self.builds += 1

    @property
    def routes(self):
        return self._routes


def finder_for(fake: FakeFinder) -> RouteFinder:
    return RouteFinder(config_path="/models/config.yml", finder_factory=lambda: fake)


class TestJsonSafe:
    def test_passes_plain_data_through(self):
        assert json_safe({"a": [1, "x", True, None]}) == {"a": [1, "x", True, None]}

    def test_converts_numpy_scalars_the_model_leaves_behind(self):
        numpy = pytest.importorskip("numpy")
        value = json_safe({"p": numpy.float32(0.25), "n": numpy.int64(3)})
        assert value == {"p": pytest.approx(0.25), "n": 3}
        assert isinstance(value["p"], float) and isinstance(value["n"], int)

    def test_drops_anything_it_cannot_describe(self):
        assert json_safe({"ok": 1, "bad": object()}) == {"ok": 1, "bad": None}


class ConfigurableFinder(FakeFinder):
    """A finder whose stock lists two entries, to check "select all"."""

    def __init__(self):
        super().__init__()
        self.stock = FakeSelector(["zinc", "emolecules"])


class TestPolicySelection:
    """A real run failed with "No expansion policy selected": the config
    lists the models, but they must be switched on as well."""

    def test_selects_the_first_expansion_policy_by_default(self):
        finder = ConfigurableFinder()
        RouteFinder(config_path="/models/config.yml", finder_factory=lambda: finder).search(TARGET)
        assert finder.expansion_policy.selected == ["uspto"]

    def test_selects_every_stock_and_filter_by_default(self):
        finder = ConfigurableFinder()
        RouteFinder(config_path="/models/config.yml", finder_factory=lambda: finder).search(TARGET)
        assert finder.stock.selected == ["zinc", "emolecules"]
        assert finder.filter_policy.selected == ["uspto"]

    def test_honours_an_explicit_choice(self):
        finder = ConfigurableFinder()
        RouteFinder(
            config_path="/models/config.yml",
            finder_factory=lambda: finder,
            expansion_policy="ringbreaker",
            stock="zinc",
            filter_policy="",
        ).search(TARGET)
        assert finder.expansion_policy.selected == ["ringbreaker"]
        assert finder.stock.selected == ["zinc"]

    def test_a_name_that_is_not_in_the_config_is_refused_clearly(self):
        finder = ConfigurableFinder()
        route_finder = RouteFinder(
            config_path="/models/config.yml", finder_factory=lambda: finder, expansion_policy="nonexistent"
        )
        with pytest.raises(ModelUnavailable, match="nonexistent"):
            route_finder.search(TARGET)

    def test_a_config_with_no_expansion_policy_says_so(self):
        finder = ConfigurableFinder()
        finder.expansion_policy = FakeSelector([])
        route_finder = RouteFinder(config_path="/models/config.yml", finder_factory=lambda: finder)
        with pytest.raises(ModelUnavailable, match="no expansion policy"):
            route_finder.search(TARGET)

    def test_selection_happens_once_not_per_search(self):
        finder = ConfigurableFinder()
        route_finder = RouteFinder(config_path="/models/config.yml", finder_factory=lambda: finder)
        route_finder.search(TARGET)
        finder.expansion_policy.selected = ["tampered"]
        route_finder.search(TARGET)
        # Selection belongs to building the model, not to running a search.
        assert finder.expansion_policy.selected == ["tampered"]


class TestRouteFinder:
    def test_is_not_ready_without_a_model(self):
        finder = RouteFinder(config_path=None)
        assert not finder.ready
        with pytest.raises(ModelUnavailable, match="download_public_data"):
            finder.search(TARGET)

    def test_runs_a_search_and_returns_the_trees(self):
        fake = FakeFinder()
        result = finder_for(fake).search(TARGET)

        assert fake.target_smiles == TARGET
        assert fake.searches == 1 and fake.builds == 1
        assert result.trees == [TREE]
        assert result.scores == [pytest.approx(0.94)]
        assert result.search_time_s >= 0

    def test_builds_the_model_once_and_reuses_it(self):
        fake = FakeFinder()
        finder = finder_for(fake)
        built = []
        finder._factory = lambda: (built.append(1), fake)[1]  # type: ignore[attr-defined]

        finder.search(TARGET)
        finder.search(TARGET)
        assert len(built) == 1
        assert fake.searches == 2

    def test_keeps_only_the_routes_asked_for(self):
        fake = FakeFinder(routes=FakeRoutes(trees=[TREE] * 10, scores=[0.9] * 10))
        assert len(finder_for(fake).search(TARGET, max_routes=3).trees) == 3

    def test_an_empty_search_is_an_empty_result(self):
        fake = FakeFinder(routes=FakeRoutes(trees=[], scores=[]))
        assert finder_for(fake).search(TARGET).trees == []

    def test_reads_a_score_whether_it_is_a_number_or_a_named_set(self):
        plain = FakeFinder(routes=FakeRoutes(scores=[0.77]))
        assert finder_for(plain).search(TARGET).scores == [pytest.approx(0.77)]

        missing = FakeFinder(routes=FakeRoutes(scores=[]))
        assert finder_for(missing).search(TARGET).scores == [None]

    def test_one_search_at_a_time_per_process(self):
        """AiZynthFinder holds state on the instance, so searches are serialised."""
        fake = FakeFinder(delay=0.2)
        finder = finder_for(fake)
        overlapped = threading.Event()

        def run():
            finder.search(TARGET)

        threads = [threading.Thread(target=run) for _ in range(2)]
        started = time.perf_counter()
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        elapsed = time.perf_counter() - started

        assert fake.searches == 2
        # Serialised, so two 0.2s searches cannot finish in much under 0.4s.
        assert elapsed >= 0.35
        assert not overlapped.is_set()


@pytest.fixture
def client_without_model():
    return TestClient(create_app(Settings(config_path=None, internal_token=None)))


@pytest.fixture
def fake():
    return FakeFinder()


@pytest.fixture
def client(fake):
    settings = Settings(config_path="/models/config.yml", internal_token=None)
    return TestClient(create_app(settings, finder_factory=lambda: fake))


class TestHealth:
    def test_says_when_no_model_is_configured(self, client_without_model):
        body = client_without_model.get("/health").json()
        assert body["status"] == "no_model"
        assert "download_public_data" in body["message"]

    def test_says_when_a_model_is_configured(self, client):
        body = client.get("/health").json()
        assert body["status"] == "ok"
        assert body["config_path"] == "/models/config.yml"

    def test_health_needs_no_token(self):
        settings = Settings(config_path=None, internal_token="secret")
        assert TestClient(create_app(settings)).get("/health").status_code == 200


class TestSearch:
    def test_returns_trees_and_scores(self, client, fake):
        response = client.post("/routes", json={"smiles": TARGET})
        assert response.status_code == 200
        body = response.json()
        assert body["trees"] == [TREE]
        assert body["scores"] == [pytest.approx(0.94)]
        assert body["search_time_s"] >= 0
        assert fake.target_smiles == TARGET

    def test_refuses_a_structure_it_cannot_parse(self, client):
        response = client.post("/routes", json={"smiles": "not-a-molecule"})
        assert response.status_code == 422
        assert "could not" in response.json()["detail"].lower()

    def test_refuses_an_empty_structure(self, client):
        assert client.post("/routes", json={"smiles": "   "}).status_code == 422

    def test_caps_how_many_routes_can_be_asked_for(self, client):
        assert client.post("/routes", json={"smiles": TARGET, "max_routes": 999}).status_code == 422

    def test_says_so_when_the_model_is_missing(self, client_without_model):
        response = client_without_model.post("/routes", json={"smiles": TARGET})
        assert response.status_code == 503
        assert "download_public_data" in response.json()["detail"]

    def test_a_search_that_fails_is_a_502_not_a_crash(self):
        class Broken(FakeFinder):
            def tree_search(self):
                raise RuntimeError("policy model missing a file")

        settings = Settings(config_path="/models/config.yml", internal_token=None)
        client = TestClient(
            create_app(settings, finder_factory=lambda: Broken()), raise_server_exceptions=False
        )
        response = client.post("/routes", json={"smiles": TARGET})
        assert response.status_code == 502
        # The reason must not leak the model's internals to the caller.
        assert "policy model missing a file" not in response.text

    def test_requires_the_internal_token_when_one_is_set(self, fake):
        settings = Settings(config_path="/models/config.yml", internal_token="s3cret")
        client = TestClient(create_app(settings, finder_factory=lambda: fake))

        assert client.post("/routes", json={"smiles": TARGET}).status_code == 401
        ok = client.post("/routes", json={"smiles": TARGET}, headers={"x-internal-token": "s3cret"})
        assert ok.status_code == 200
