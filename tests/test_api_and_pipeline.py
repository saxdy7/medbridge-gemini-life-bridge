"""API & 5-Layer Pipeline integration tests (zero live Gemini API key required)."""

from __future__ import annotations

import base64
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.schemas import (
    AuditorResult,
    ExtractedMedicalData,
    MedicationItem,
    SymptomItem,
)

client = TestClient(app)


class TestBasicEndpoints:
    def test_root_serves_html(self):
        res = client.get("/")
        assert res.status_code == 200
        assert "text/html" in res.headers.get("content-type", "")
        assert "MedBridge" in res.text

    def test_health_endpoint(self):
        res = client.get("/health")
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "ok"
        assert body["service"] == "medbridge"
        assert body["stateless"] is True
        assert body["languages"] == ["en", "hi", "te", "ta", "kn", "ml", "mr", "bn", "gu"]
        assert isinstance(body["gemini_configured"], bool)

    def test_demo_cases_endpoint(self):
        res = client.get("/api/demo-cases")
        assert res.status_code == 200
        body = res.json()
        assert "cases" in body
        ids = {c["id"] for c in body["cases"]}
        assert ids == {"en_polypharmacy", "hi_chest_pain", "te_allergy_lab"}
        for c in body["cases"]:
            assert c["language"] in ("en", "hi", "te")
            assert c["title"]
            assert c["input_text"]


class TestAnalyzeDemoCasesAndFallbacks:
    @pytest.mark.parametrize(
        "demo_id,lang,expected_triage",
        [
            ("en_polypharmacy", "en", "RED_IMMEDIATE"),
            ("hi_chest_pain", "hi", "RED_IMMEDIATE"),
            ("te_allergy_lab", "te", "RED_IMMEDIATE"),
        ],
    )
    def test_all_three_demo_cases_offline_fallback(self, monkeypatch, demo_id: str, lang: str, expected_triage: str):
        monkeypatch.delenv("GEMINI_API_KEY", raising=False)
        res = client.post(
            "/api/analyze",
            data={"demo_case_id": demo_id, "language": lang},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["mode"] == "demo_fallback"
        assert body["locked"] is True
        assert body["language"] == lang
        assert body["confirmation_token"]
        assert body["verification"]["layer1_schema_valid"] is True
        assert body["verification"]["layer2_quote_grounding"]["passed"] is True
        assert body["verification"]["layer4_safety_engine"]["triage_level"] == expected_triage
        assert body["verification"]["layer5_user_confirmed"] is False

    def test_custom_input_without_gemini_key_returns_503(self, monkeypatch):
        monkeypatch.delenv("GEMINI_API_KEY", raising=False)
        res = client.post(
            "/api/analyze",
            data={"text": "Patient takes Ecosprin 75mg and Warf 5mg", "language": "en"},
        )
        assert res.status_code == 503
        assert "GEMINI_API_KEY" in res.json()["detail"]

    def test_unknown_demo_case_returns_400(self):
        res = client.post("/api/analyze", data={"demo_case_id": "nonexistent_case"})
        assert res.status_code == 400

    def test_empty_analyze_request_returns_400(self):
        res = client.post("/api/analyze", data={"text": "   ", "language": "en"})
        assert res.status_code == 400


class TestMockedGeminiTwoPassPipeline:
    def test_pass1_and_pass2_auditor_catches_ungrounded_hallucination(self, monkeypatch):
        monkeypatch.setenv("GEMINI_API_KEY", "test-mock-key-not-real")

        # Pass 1 returns a valid med + an ungrounded hallucinated med with empty source_quote
        mock_pass1_extracted = ExtractedMedicalData(
            patient_name="Anita Rao",
            age_sex="62F",
            chief_complaint="Dizziness after taking prescriptions",
            chief_complaint_quote="feeling dizzy since morning",
            medications=[
                MedicationItem(
                    name="Warf 5mg",
                    generic_name="warfarin",
                    dose="5 mg",
                    frequency="OD",
                    source_quote="Warf 5mg OD",
                ),
                MedicationItem(
                    name="HallucinatedInsulin 20U",
                    generic_name="insulin",
                    dose="20 U",
                    frequency="OD",
                    source_quote="",
                ),
            ],
            symptoms=[
                SymptomItem(
                    description="Dizziness",
                    severity="MODERATE",
                    source_quote="feeling dizzy since morning",
                )
            ],
        )

        # Pass 2 independent Gemini auditor catches the hallucination
        mock_pass2_auditor = AuditorResult(
            passed=False,
            trust_score=42,
            summary="Hallucination detected: HallucinatedInsulin 20U is not present in the raw input.",
            discrepancies=["HallucinatedInsulin 20U has no supporting evidence in the patient input."],
            missing_critical_info=["Recent INR value"],
        )

        fake_client = MagicMock()
        fake_client.models.generate_content.side_effect = [
            SimpleNamespace(parsed=mock_pass1_extracted, text=mock_pass1_extracted.model_dump_json()),
            SimpleNamespace(parsed=mock_pass2_auditor, text=mock_pass2_auditor.model_dump_json()),
        ]

        # Include a small valid PNG attachment to verify multimodal in-memory upload handling
        tiny_png = (
            b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
            b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\x0f\x00"
            b"\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82"
        )

        with patch("app.gemini_pipeline.genai.Client", return_value=fake_client):
            res = client.post(
                "/api/analyze",
                data={"text": "Anita Rao 62F taking Warf 5mg OD, feeling dizzy since morning.", "language": "en"},
                files=[("files", ("rx.png", tiny_png, "image/png"))],
            )

        assert res.status_code == 200
        body = res.json()
        assert body["mode"] == "gemini_live"
        assert body["locked"] is True
        assert fake_client.models.generate_content.call_count == 2

        # Layer 2 programmatic check caught the ungrounded medication
        l2 = body["verification"]["layer2_quote_grounding"]
        assert l2["passed"] is False
        assert any("HallucinatedInsulin" in item for item in l2["ungrounded_items"])

        # Layer 3 independent Gemini auditor flagged the hallucination
        l3 = body["verification"]["layer3_gemini_auditor"]
        assert l3["passed"] is False
        assert l3["trust_score"] == 42
        assert len(l3["discrepancies"]) == 1
        assert "HallucinatedInsulin" in l3["discrepancies"][0]

    def test_pass2_transient_503_degrades_gracefully_without_502(self, monkeypatch):
        monkeypatch.setenv("GEMINI_API_KEY", "test-mock-key-degrade")
        monkeypatch.setenv("GEMINI_MODEL", "gemini-flash-latest")

        mock_pass1 = ExtractedMedicalData(
            patient_name="Kiran Patel",
            age_sex="70M",
            chief_complaint="Taking blood thinners together",
            chief_complaint_quote="Warf 5mg and Ecosprin 75mg",
            medications=[
                MedicationItem(name="Warf 5mg", generic_name="warfarin", source_quote="Warf 5mg"),
                MedicationItem(name="Ecosprin 75mg", generic_name="aspirin", source_quote="Ecosprin 75mg"),
            ],
        )

        fake_client = MagicMock()
        fake_client.models.generate_content.side_effect = [
            SimpleNamespace(parsed=mock_pass1, text=mock_pass1.model_dump_json()),
            RuntimeError("503 Service Unavailable"),
            RuntimeError("503 Service Unavailable"),
            RuntimeError("503 Service Unavailable"),
        ]

        with (
            patch("app.gemini_pipeline.get_gemini_client", return_value=fake_client),
            patch("app.gemini_pipeline.time.sleep", return_value=None),
        ):
            res = client.post(
                "/api/analyze",
                data={"text": "Kiran Patel 70M taking Warf 5mg and Ecosprin 75mg", "language": "en"},
            )

        assert res.status_code == 200
        body = res.json()
        assert body["mode"] == "gemini_live"
        assert body["verification"]["layer4_safety_engine"]["triage_level"] == "RED_IMMEDIATE"
        l3 = body["verification"]["layer3_gemini_auditor"]
        assert l3["passed"] is False
        assert l3["trust_score"] == 0  # an audit that did not run must never look trusted
        assert "temporarily unavailable" in l3["summary"].lower()
        assert any("manual verification required" in m.lower() for m in l3["missing_critical_info"])
        # Pass 1 (1 call) + Pass 2 (flash-latest, flash-lite-latest, 3.5-flash = 3 calls, no same-model retry)
        assert fake_client.models.generate_content.call_count == 4

    def test_transient_503_retries_and_falls_back_to_secondary_model(self, monkeypatch):
        monkeypatch.setenv("GEMINI_API_KEY", "test-mock-key-fallback")
        monkeypatch.setenv("GEMINI_MODEL", "gemini-flash-latest")

        mock_pass1 = ExtractedMedicalData(
            patient_name="Meena Iyer",
            age_sex="55F",
            medications=[MedicationItem(name="Crocin 500mg", generic_name="paracetamol", source_quote="Crocin 500mg")],
        )
        mock_pass2 = AuditorResult(
            passed=True,
            trust_score=95,
            summary="Verified cleanly on fallback model.",
            discrepancies=[],
            missing_critical_info=[],
        )

        fake_client = MagicMock()
        fake_client.models.generate_content.side_effect = [
            RuntimeError("503 Service Unavailable"),
            SimpleNamespace(parsed=mock_pass1, text=mock_pass1.model_dump_json()),
            SimpleNamespace(parsed=mock_pass2, text=mock_pass2.model_dump_json()),
        ]

        with (
            patch("app.gemini_pipeline.get_gemini_client", return_value=fake_client),
            patch("app.gemini_pipeline.time.sleep", return_value=None),
        ):
            res = client.post(
                "/api/analyze",
                data={"text": "Meena Iyer 55F taking Crocin 500mg", "language": "en"},
            )

        assert res.status_code == 200
        body = res.json()
        assert body["verification"]["layer3_gemini_auditor"]["trust_score"] == 95
        # Pass 1 falls straight to Flash-Lite (no sleep, no same-model retry); Pass 2 succeeds on the primary
        called_models = [c.kwargs["model"] for c in fake_client.models.generate_content.call_args_list]
        assert called_models == [
            "gemini-flash-latest",
            "gemini-flash-lite-latest",
            "gemini-flash-latest",
        ]

    def test_404_not_found_immediately_falls_back_without_sleep(self, monkeypatch):
        monkeypatch.setenv("GEMINI_API_KEY", "test-mock-key-404")
        monkeypatch.setenv("GEMINI_MODEL", "gemini-2.5-flash")

        mock_pass1 = ExtractedMedicalData(
            patient_name="Raju Nair",
            age_sex="48M",
            medications=[MedicationItem(name="Dolo 650", generic_name="paracetamol", source_quote="Dolo 650")],
        )
        mock_pass2 = AuditorResult(
            passed=True,
            trust_score=96,
            summary="Verified on gemini-flash-latest after 404 fallback.",
            discrepancies=[],
            missing_critical_info=[],
        )

        fake_client = MagicMock()
        fake_client.models.generate_content.side_effect = [
            RuntimeError("404 NOT_FOUND: models/gemini-2.5-flash is not found"),
            SimpleNamespace(parsed=mock_pass1, text=mock_pass1.model_dump_json()),
            RuntimeError("404 NOT_FOUND: models/gemini-2.5-flash is not found"),
            SimpleNamespace(parsed=mock_pass2, text=mock_pass2.model_dump_json()),
        ]

        with (
            patch("app.gemini_pipeline.get_gemini_client", return_value=fake_client),
            patch("app.gemini_pipeline.time.sleep") as mock_sleep,
        ):
            res = client.post(
                "/api/analyze",
                data={"text": "Raju Nair 48M taking Dolo 650", "language": "en"},
            )

        assert res.status_code == 200
        assert mock_sleep.call_count == 0
        called_models = [c.kwargs["model"] for c in fake_client.models.generate_content.call_args_list]
        assert called_models == [
            "gemini-2.5-flash",
            "gemini-flash-latest",
            "gemini-2.5-flash",
            "gemini-flash-latest",
        ]


class TestLayer5ConfirmGateAndOutputs:
    def _analyze_demo(self, monkeypatch, demo_id: str = "en_polypharmacy", lang: str = "en"):
        monkeypatch.delenv("GEMINI_API_KEY", raising=False)
        res = client.post("/api/analyze", data={"demo_case_id": demo_id, "language": lang})
        assert res.status_code == 200
        return res.json()

    def test_confirm_rejected_when_user_confirmed_false(self, monkeypatch):
        analyzed = self._analyze_demo(monkeypatch)
        res = client.post(
            "/api/confirm",
            json={
                "analysis_id": analyzed["analysis_id"],
                "confirmation_token": analyzed["confirmation_token"],
                "user_confirmed": False,
                "language": "en",
                "extracted": analyzed["extracted"],
            },
        )
        assert res.status_code == 400

    def test_confirm_rejected_when_token_tampered(self, monkeypatch):
        analyzed = self._analyze_demo(monkeypatch)
        res = client.post(
            "/api/confirm",
            json={
                "analysis_id": analyzed["analysis_id"],
                "confirmation_token": "0" * 64,
                "user_confirmed": True,
                "language": "en",
                "extracted": analyzed["extracted"],
            },
        )
        assert res.status_code == 403

    def test_confirm_unlocks_all_four_clinical_outputs_and_valid_svg_qr(self, monkeypatch):
        analyzed = self._analyze_demo(monkeypatch, "en_polypharmacy", "en")
        res = client.post(
            "/api/confirm",
            json={
                "analysis_id": analyzed["analysis_id"],
                "confirmation_token": analyzed["confirmation_token"],
                "user_confirmed": True,
                "language": "en",
                "extracted": analyzed["extracted"],
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert body["confirmed"] is True
        assert body["confirmed_at_utc"].endswith("Z")

        # 1. SBAR ER Handoff Summary
        sbar = body["er_handoff_summary"]
        assert sbar["triage_level"] == "RED_IMMEDIATE"
        assert sbar["situation"]
        assert sbar["background"]
        assert sbar["assessment"]
        assert sbar["recommendation"]
        assert "S (Situation):" in sbar["plain_text"]

        # 2. Medication & Allergy Checklist
        checklist = body["medication_allergy_checklist"]
        assert len(checklist) >= 5
        categories = {item["category"] for item in checklist}
        assert "ALERT" in categories
        assert "ALLERGY" in categories
        assert "MEDICATION" in categories

        # 3. Red-Flag & Clinical Alerts
        alerts = body["red_flag_alerts"]
        assert len(alerts) >= 2
        assert alerts[0]["severity"] == "CRITICAL"

        # 4. Offline SVG QR Emergency Health Card
        qr = body["qr_health_card"]
        uri = qr["qr_svg_data_uri"]
        assert uri.startswith("data:image/svg+xml;base64,")
        svg_bytes = base64.b64decode(uri.split(",", 1)[1])
        svg_text = svg_bytes.decode("utf-8")
        assert "<svg" in svg_text and "</svg>" in svg_text
        assert "MEDBRIDGE VERIFIED ER CARD" in qr["compact_payload_text"]

    def test_user_edits_in_confirm_trigger_deterministic_safety_recheck(self, monkeypatch):
        analyzed = self._analyze_demo(monkeypatch, "en_polypharmacy", "en")
        # User removes conflicting Ecosprin, Brufen, and Augmentin, leaving only Warf 5mg
        edited_extracted = dict(analyzed["extracted"])
        edited_extracted["medications"] = [
            {
                "name": "Warf 5mg",
                "generic_name": "warfarin",
                "dose": "5 mg",
                "frequency": "OD at night",
                "source_quote": "Warf 5mg OD at night",
            }
        ]
        res = client.post(
            "/api/confirm",
            json={
                "analysis_id": analyzed["analysis_id"],
                "confirmation_token": analyzed["confirmation_token"],
                "user_confirmed": True,
                "language": "en",
                "extracted": edited_extracted,
            },
        )
        assert res.status_code == 200
        body = res.json()
        recheck = body["safety_recheck"]
        assert recheck["drug_interactions"] == []
        assert recheck["allergy_conflicts"] == []
        assert recheck["triage_level"] == "GREEN_STANDARD"
        assert body["er_handoff_summary"]["triage_level"] == "GREEN_STANDARD"


class TestResilienceBudget:
    def test_spent_time_budget_skips_slow_models_but_keeps_flash_lite(self):
        """Once the per-pass budget is spent, only the fast last-resort Flash-Lite model is still tried."""
        from app import gemini_pipeline as gp

        fake_client = MagicMock()
        ok = SimpleNamespace(parsed=None, text="{}")
        fake_client.models.generate_content.side_effect = [RuntimeError("503 Service Unavailable"), ok]
        clock = iter([0.0, gp.PASS_TIME_BUDGET_S + 5, gp.PASS_TIME_BUDGET_S + 5])
        with patch("app.gemini_pipeline.time.monotonic", side_effect=lambda: next(clock)):
            res = gp._generate_with_resilience(fake_client, "gemini-3.5-flash", ["x"], MagicMock())
        assert res is ok
        called = [c.kwargs["model"] for c in fake_client.models.generate_content.call_args_list]
        assert called == ["gemini-3.5-flash", "gemini-flash-lite-latest"]
