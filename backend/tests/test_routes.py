"""Tests for synthesis route parsing and feasibility.

The retrosynthesis itself comes from AiZynthFinder. What is tested here is
our side of the boundary: reading its route tree, and judging whether the
route can actually be run in an Indian lab.
"""

from __future__ import annotations

import json

import pytest

from app.routes.backends import (
    RouteSearchStatus,
    SearchUnavailable,
    get_backend,
    resolve_backend,
)
from app.routes.feasibility import FeasibilityVerdict, assess_route
from app.routes.tree import RouteParseError, parse_route_tree

TARGET = "C#Cc1cccc(Nc2ncnc3ccccc23)c1"

# The shape AiZynthFinder returns for one route: alternating molecule and
# reaction nodes, leaves marked in_stock.
TWO_STEP = {
    "type": "mol",
    "smiles": TARGET,
    "in_stock": False,
    "children": [
        {
            "type": "reaction",
            "metadata": {"classification": "N-arylation", "policy_probability": 0.42},
            "children": [
                {
                    "type": "mol",
                    "smiles": "Clc1ncnc2ccccc12",
                    "in_stock": False,
                    "children": [
                        {
                            "type": "reaction",
                            "metadata": {"classification": "Chlorination"},
                            "children": [
                                {"type": "mol", "smiles": "O=c1[nH]cnc2ccccc12", "in_stock": True},
                                {"type": "mol", "smiles": "O=P(Cl)(Cl)Cl", "in_stock": True},
                            ],
                        }
                    ],
                },
                {"type": "mol", "smiles": "C#Cc1cccc(N)c1", "in_stock": True},
            ],
        }
    ],
}

ONE_STEP_UNSOLVED = {
    "type": "mol",
    "smiles": TARGET,
    "in_stock": False,
    "children": [
        {
            "type": "reaction",
            "metadata": {"classification": "N-arylation"},
            "children": [
                {"type": "mol", "smiles": "Clc1ncnc2ccccc12", "in_stock": False},
                {"type": "mol", "smiles": "C#Cc1cccc(N)c1", "in_stock": True},
            ],
        }
    ],
}

JUST_BUY_IT = {"type": "mol", "smiles": "CCO", "in_stock": True}


class TestParsing:
    def test_reads_steps_in_the_order_they_are_run(self):
        route = parse_route_tree(TWO_STEP)
        assert [s.transformation for s in route.steps] == ["Chlorination", "N-arylation"]
        assert route.steps[0].number == 1

    def test_counts_the_longest_linear_sequence(self):
        assert parse_route_tree(TWO_STEP).longest_linear_sequence == 2
        assert parse_route_tree(ONE_STEP_UNSOLVED).longest_linear_sequence == 1

    def test_collects_starting_materials_and_their_stock(self):
        route = parse_route_tree(TWO_STEP)
        assert {m.smiles for m in route.starting_materials} == {
            "O=c1[nH]cnc2ccccc12",
            "O=P(Cl)(Cl)Cl",
            "C#Cc1cccc(N)c1",
        }
        assert all(m.in_stock for m in route.starting_materials)
        assert route.solved

    def test_a_leaf_that_cannot_be_bought_leaves_the_route_unsolved(self):
        route = parse_route_tree(ONE_STEP_UNSOLVED)
        assert not route.solved
        assert [m.smiles for m in route.missing_materials] == ["Clc1ncnc2ccccc12"]

    def test_a_target_already_in_stock_needs_no_synthesis(self):
        route = parse_route_tree(JUST_BUY_IT)
        assert route.steps == []
        assert route.solved
        assert route.longest_linear_sequence == 0

    def test_each_step_records_what_goes_in_and_what_comes_out(self):
        first = parse_route_tree(TWO_STEP).steps[0]
        assert first.product == "Clc1ncnc2ccccc12"
        assert set(first.reactants) == {"O=c1[nH]cnc2ccccc12", "O=P(Cl)(Cl)Cl"}

    def test_rejects_a_tree_that_is_not_a_route(self):
        with pytest.raises(RouteParseError):
            parse_route_tree({"type": "reaction", "children": []})
        with pytest.raises(RouteParseError):
            parse_route_tree({"type": "mol"})
        with pytest.raises(RouteParseError):
            parse_route_tree("not a tree")  # type: ignore[arg-type]

    def test_an_unrecognised_template_is_not_shown_as_a_step_name(self):
        """A real run returned classification "0.0 Unrecognized", which is
        AiZynthFinder saying it has no name for the template."""
        tree = {
            "type": "mol",
            "smiles": TARGET,
            "in_stock": False,
            "children": [
                {
                    "type": "reaction",
                    "metadata": {"classification": "0.0 Unrecognized"},
                    "children": [{"type": "mol", "smiles": "CCO", "in_stock": True}],
                }
            ],
        }
        assert parse_route_tree(tree).steps[0].transformation == "Unnamed step"

    def test_drops_the_reaction_class_code_from_the_name(self):
        tree = {
            "type": "mol",
            "smiles": TARGET,
            "in_stock": False,
            "children": [
                {
                    "type": "reaction",
                    "metadata": {"classification": "1.7.9 Williamson ether synthesis"},
                    "children": [{"type": "mol", "smiles": "CCO", "in_stock": True}],
                }
            ],
        }
        assert parse_route_tree(tree).steps[0].transformation == "Williamson ether synthesis"

    def test_survives_an_unlabelled_reaction(self):
        tree = {
            "type": "mol",
            "smiles": TARGET,
            "in_stock": False,
            "children": [
                {"type": "reaction", "children": [{"type": "mol", "smiles": "CCO", "in_stock": True}]}
            ],
        }
        assert parse_route_tree(tree).steps[0].transformation == "Unnamed step"


class TestFeasibility:
    def test_a_short_route_from_stock_is_makeable(self):
        report = assess_route(parse_route_tree(TWO_STEP))
        assert report.verdict is FeasibilityVerdict.MAKEABLE
        assert report.steps == 2
        assert report.materials_in_stock

    def test_an_unsolved_route_is_never_called_makeable(self):
        report = assess_route(parse_route_tree(ONE_STEP_UNSOLVED))
        assert report.verdict is FeasibilityVerdict.INCOMPLETE
        assert not report.materials_in_stock
        assert any("could not be traced" in r.lower() for r in report.reasons)

    def test_hazardous_reagents_are_flagged_with_a_reason(self):
        report = assess_route(parse_route_tree(TWO_STEP))
        hazards = {h.smiles: h for h in report.hazards}
        assert "O=P(Cl)(Cl)Cl" in hazards
        assert hazards["O=P(Cl)(Cl)Cl"].reason
        assert hazards["O=P(Cl)(Cl)Cl"].rule

    def test_a_hazard_free_route_reports_no_hazards(self):
        tree = {
            "type": "mol",
            "smiles": "CCOC(C)=O",
            "in_stock": False,
            "children": [
                {
                    "type": "reaction",
                    "metadata": {"classification": "Esterification"},
                    "children": [
                        {"type": "mol", "smiles": "CCO", "in_stock": True},
                        {"type": "mol", "smiles": "CC(=O)O", "in_stock": True},
                    ],
                }
            ],
        }
        assert assess_route(parse_route_tree(tree)).hazards == []

    def test_a_long_route_is_harder_even_when_everything_is_in_stock(self):
        short = assess_route(parse_route_tree(TWO_STEP))
        long_route = assess_route(parse_route_tree(TWO_STEP), steps_override=9)
        assert long_route.verdict is FeasibilityVerdict.DIFFICULT
        assert long_route.confidence < short.confidence

    def test_local_sourcing_is_unknown_rather_than_guessed(self):
        report = assess_route(parse_route_tree(TWO_STEP))
        # We hold no Indian supplier data, so the report must say so instead
        # of implying a material is easy to get here.
        assert report.local_sourcing == "unknown"
        assert any("india" in c.lower() for c in report.caveats)

    def test_every_report_says_a_chemist_must_check_it(self):
        for tree in (TWO_STEP, ONE_STEP_UNSOLVED, JUST_BUY_IT):
            report = assess_route(parse_route_tree(tree))
            assert any("chemist" in c.lower() for c in report.caveats)

    def test_buying_the_target_is_not_a_synthesis_win(self):
        report = assess_route(parse_route_tree(JUST_BUY_IT))
        assert report.verdict is FeasibilityVerdict.ALREADY_AVAILABLE
        assert report.steps == 0


class TestBackend:
    def test_without_a_configured_backend_nothing_is_claimed(self):
        backend = resolve_backend(name="none")
        assert backend.status is RouteSearchStatus.NOT_CONFIGURED
        with pytest.raises(SearchUnavailable) as caught:
            backend.find_routes(TARGET)
        # The message must send the reader somewhere useful.
        assert "aizynthfinder" in str(caught.value).lower()

    def test_an_unknown_backend_name_is_refused_loudly(self):
        with pytest.raises(ValueError, match="unknown route search backend"):
            resolve_backend(name="magic")

    def test_the_default_backend_is_whatever_is_configured(self):
        assert get_backend() is get_backend()

    def test_the_aizynthfinder_adapter_turns_its_output_into_routes(self):
        from app.routes.backends import AiZynthFinderBackend

        class FakeFinder:
            """Stands in for aizynthfinder.aizynthfinder.AiZynthFinder."""

            def __init__(self):
                self.target_smiles = ""
                self.tree_search_called = False
                self.routes = _FakeRoutes()

            def tree_search(self):
                self.tree_search_called = True
                return 1.0

            def build_routes(self):
                pass

        class _FakeRoutes:
            dicts = [TWO_STEP]
            scores = [{"state score": 0.99}]

        finder = FakeFinder()
        backend = AiZynthFinderBackend(finder_factory=lambda: finder)
        routes = backend.find_routes(TARGET)

        assert finder.tree_search_called
        assert finder.target_smiles == TARGET
        assert len(routes) == 1
        assert routes[0].longest_linear_sequence == 2
        assert routes[0].score == pytest.approx(0.99)

    def test_the_adapter_reports_an_empty_search_honestly(self):
        from app.routes.backends import AiZynthFinderBackend

        class EmptyFinder:
            target_smiles = ""
            routes = type("R", (), {"dicts": [], "scores": []})()

            def tree_search(self):
                return 0.1

            def build_routes(self):
                pass

        backend = AiZynthFinderBackend(finder_factory=lambda: EmptyFinder())
        assert backend.find_routes(TARGET) == []


class TestHttpWorkerBackend:
    """The API reaches AiZynthFinder over HTTP, because it cannot import it."""

    def _backend(self, handler, **kwargs):
        import httpx

        from app.routes.backends import HttpRouteBackend

        transport = httpx.MockTransport(handler)
        return HttpRouteBackend(
            base_url="http://route-worker:8090",
            client_factory=lambda timeout: httpx.Client(transport=transport, timeout=timeout),
            **kwargs,
        )

    def test_sends_the_target_and_parses_what_comes_back(self):
        import httpx

        seen = {}

        def handler(request: httpx.Request) -> httpx.Response:
            seen["url"] = str(request.url)
            seen["body"] = json.loads(request.content)
            seen["token"] = request.headers.get("x-internal-token")
            return httpx.Response(200, json={"trees": [TWO_STEP], "scores": [0.93], "search_time_s": 2.1})

        routes = self._backend(handler, token="s3cret").find_routes(TARGET)

        assert seen["url"] == "http://route-worker:8090/routes"
        assert seen["body"]["smiles"] == TARGET
        assert seen["token"] == "s3cret"
        assert len(routes) == 1
        assert routes[0].longest_linear_sequence == 2
        assert routes[0].score == pytest.approx(0.93)

    def test_sends_no_token_when_none_is_configured(self):
        import httpx

        seen = {}

        def handler(request: httpx.Request) -> httpx.Response:
            seen["token"] = request.headers.get("x-internal-token")
            return httpx.Response(200, json={"trees": [], "scores": [], "search_time_s": 0.1})

        self._backend(handler).find_routes(TARGET)
        assert seen["token"] is None

    def test_an_empty_search_is_an_empty_list(self):
        import httpx

        def handler(request):
            return httpx.Response(200, json={"trees": [], "scores": [], "search_time_s": 0.4})

        assert self._backend(handler).find_routes(TARGET) == []

    def test_a_worker_with_no_model_says_what_to_do(self):
        import httpx

        def handler(request):
            return httpx.Response(503, json={"detail": "Download the public data with `download_public_data`."})

        with pytest.raises(SearchUnavailable, match="download_public_data"):
            self._backend(handler).find_routes(TARGET)

    def test_an_unreachable_worker_is_reported_as_unavailable(self):
        import httpx

        def handler(request):
            raise httpx.ConnectError("connection refused")

        with pytest.raises(SearchUnavailable, match="could not be reached"):
            self._backend(handler).find_routes(TARGET)

    def test_a_worker_failure_does_not_leak_its_internals(self):
        import httpx

        def handler(request):
            return httpx.Response(502, text="Traceback: /models/policy.onnx missing")

        with pytest.raises(SearchUnavailable) as caught:
            self._backend(handler).find_routes(TARGET)
        assert "policy.onnx" not in str(caught.value)

    def test_a_malformed_reply_is_refused_rather_than_half_parsed(self):
        import httpx

        def handler(request):
            return httpx.Response(200, json={"trees": [{"type": "reaction"}], "scores": []})

        with pytest.raises(SearchUnavailable, match="did not make sense"):
            self._backend(handler).find_routes(TARGET)

    def test_resolve_backend_builds_it_from_the_configured_url(self, monkeypatch):
        from app.config import get_settings
        from app.routes.backends import HttpRouteBackend

        monkeypatch.setenv("SANJEEVANI_ROUTE_BACKEND", "worker")
        monkeypatch.setenv("SANJEEVANI_ROUTE_WORKER_URL", "http://route-worker:8090")
        get_settings.cache_clear()
        try:
            backend = resolve_backend()
            assert isinstance(backend, HttpRouteBackend)
            assert backend.status is RouteSearchStatus.READY
        finally:
            get_settings.cache_clear()

    def test_the_worker_backend_without_a_url_is_not_configured(self, monkeypatch):
        from app.config import get_settings

        monkeypatch.setenv("SANJEEVANI_ROUTE_BACKEND", "worker")
        monkeypatch.delenv("SANJEEVANI_ROUTE_WORKER_URL", raising=False)
        get_settings.cache_clear()
        try:
            backend = resolve_backend()
            assert backend.status is RouteSearchStatus.NOT_CONFIGURED
        finally:
            get_settings.cache_clear()
