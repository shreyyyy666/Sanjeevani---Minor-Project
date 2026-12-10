"""The analysis endpoints the workspace calls.

Analysis is the product, so these are plain synchronous endpoints: paste
text, get molecules; pick a molecule, get its profile and its routes.
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.config import get_settings

TEXT = (
    "We prepared 4-chloroquinazoline (3a) and coupled it with 3-ethynylaniline "
    "to give the target 7b."
)
ASPIRIN = "CC(=O)Oc1ccccc1C(=O)O"


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("SANJEEVANI_ENV", "development")
    get_settings.cache_clear()
    import app.api as api

    api.JOBS.clear()
    yield TestClient(api.app)
    get_settings.cache_clear()


class TestDetect:
    def test_finds_molecules_in_pasted_text(self, client):
        response = client.post("/analysis/detect", json={"text": TEXT})
        assert response.status_code == 200
        body = response.json()
        names = {m["name"].lower() for m in body["molecules"]}
        assert "4-chloroquinazoline" in names
        assert body["unresolved_labels"] == ["7b"]

    def test_every_molecule_carries_what_the_workspace_needs(self, client):
        molecule = client.post("/analysis/detect", json={"text": TEXT}).json()["molecules"][0]
        for key in ("name", "smiles", "inchikey", "source", "start", "end", "evidence", "mentions"):
            assert key in molecule

    def test_empty_text_is_refused_rather_than_silently_empty(self, client):
        assert client.post("/analysis/detect", json={"text": "   "}).status_code == 422

    def test_oversized_text_is_refused(self, client):
        assert client.post("/analysis/detect", json={"text": "x" * 200_001}).status_code == 422


class TestProfile:
    def test_profiles_a_structure(self, client):
        body = client.post("/analysis/profile", json={"smiles": ASPIRIN}).json()
        assert body["formula"] == "C9H8O4"
        assert body["inchikey"].startswith("BSYNRYMUTXBXSQ")
        assert 0 <= body["qed"] <= 1
        assert body["svg"].startswith("<svg")
        assert body["lipinski_violations"] == 0

    def test_a_systematic_name_is_accepted_as_well_as_a_structure(self, client):
        body = client.post("/analysis/profile", json={"name": "2-acetyloxybenzoic acid"}).json()
        assert body["formula"] == "C9H8O4"

    def test_a_trade_name_is_refused_with_advice(self, client):
        # OPSIN reads systematic nomenclature, not trade names, so "aspirin"
        # fails. The message has to tell the researcher what to type instead.
        response = client.post("/analysis/profile", json={"name": "aspirin"})
        assert response.status_code == 422
        assert "systematic" in response.json()["detail"].lower()

    def test_an_unparseable_structure_says_so(self, client):
        response = client.post("/analysis/profile", json={"smiles": "not-a-molecule"})
        assert response.status_code == 422
        assert "could not" in response.json()["detail"].lower()

    def test_a_name_that_is_not_a_molecule_says_so(self, client):
        response = client.post("/analysis/profile", json={"name": "qwertyuiop"})
        assert response.status_code == 422

    def test_one_of_name_or_smiles_is_required(self, client):
        assert client.post("/analysis/profile", json={}).status_code == 422


class TestRoutes:
    def test_without_a_search_backend_it_says_so_instead_of_inventing(self, client):
        body = client.post("/analysis/routes", json={"smiles": ASPIRIN}).json()
        assert body["status"] == "not_configured"
        assert body["routes"] == []
        assert "aizynthfinder" in body["message"].lower()

    def test_a_configured_backend_returns_routes_with_feasibility(self, client, monkeypatch):
        import app.api as api
        from app.routes.backends import RouteSearchStatus
        from app.routes.tree import parse_route_tree

        tree = {
            "type": "mol",
            "smiles": ASPIRIN,
            "in_stock": False,
            "children": [
                {
                    "type": "reaction",
                    "metadata": {"classification": "Esterification"},
                    "children": [
                        {"type": "mol", "smiles": "O=C(O)c1ccccc1O", "in_stock": True},
                        {"type": "mol", "smiles": "CC(=O)OC(C)=O", "in_stock": True},
                    ],
                }
            ],
        }

        class Backend:
            status = RouteSearchStatus.READY

            def find_routes(self, smiles):
                return [parse_route_tree(tree, score=0.9)]

        monkeypatch.setattr(api, "get_route_backend", lambda: Backend())
        body = client.post("/analysis/routes", json={"smiles": ASPIRIN}).json()

        assert body["status"] == "ready"
        assert len(body["routes"]) == 1
        entry = body["routes"][0]
        assert entry["route"]["longest_linear_sequence"] == 1
        assert entry["feasibility"]["verdict"] == "makeable"
        assert entry["feasibility"]["local_sourcing"] == "unknown"

    def test_a_search_that_finds_nothing_is_not_a_verdict(self, client, monkeypatch):
        import app.api as api
        from app.routes.backends import RouteSearchStatus

        class Backend:
            status = RouteSearchStatus.READY

            def find_routes(self, smiles):
                return []

        monkeypatch.setattr(api, "get_route_backend", lambda: Backend())
        body = client.post("/analysis/routes", json={"smiles": ASPIRIN}).json()
        assert body["status"] == "no_routes_found"
        assert "does not mean" in body["message"].lower()
