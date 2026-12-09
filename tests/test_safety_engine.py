"""Unit tests for Layer 2 (quote grounding) & Layer 4 (deterministic clinical safety engine)."""

from __future__ import annotations

import pytest

from app.safety_engine import (
    normalize_medication_name,
    run_safety_engine,
    verify_quote_grounding,
)
from app.schemas import (
    AllergyItem,
    ExtractedMedicalData,
    MedicationItem,
    SymptomItem,
    VitalOrLabItem,
)


class TestIndianBrandNormalization:
    @pytest.mark.parametrize(
        "brand,expected_generic",
        [
            ("Ecosprin 75mg", "aspirin"),
            ("Crocin 500mg", "paracetamol"),
            ("Dolo 650", "paracetamol"),
            ("Augmentin 625mg", "amoxicillin"),
            ("Acitrom 2mg", "acenocoumarol"),
            ("Brufen 400", "ibuprofen"),
            ("Suhagra 50mg", "sildenafil"),
            ("Sorbitrate 5mg", "nitroglycerin"),
            ("Septran DS", "sulfamethoxazole"),
            ("Glycomet 500mg", "metformin"),
            ("Clopilet 75mg", "clopidogrel"),
            ("Omez 20mg", "omeprazole"),
        ],
    )
    def test_brand_to_generic_normalization(self, brand: str, expected_generic: str):
        generics, drug_class = normalize_medication_name(brand)
        assert expected_generic in generics
        assert drug_class != ""

    def test_combination_brand_combiflam(self):
        generics, _ = normalize_medication_name("Combiflam")
        assert "ibuprofen" in generics
        assert "paracetamol" in generics


class TestDrugDrugInteractions:
    def test_warfarin_plus_aspirin_critical_bleeding(self):
        extracted = ExtractedMedicalData(
            medications=[
                MedicationItem(name="Warf 5mg", source_quote="Warf 5mg OD"),
                MedicationItem(name="Ecosprin 75mg", source_quote="Ecosprin 75mg OD"),
            ]
        )
        res = run_safety_engine(extracted)
        assert res.triage_level == "RED_IMMEDIATE"
        assert res.critical_count >= 1
        assert any(
            a.severity == "CRITICAL" and a.category == "DRUG_INTERACTION" and "bleeding" in a.title.lower()
            for a in res.drug_interactions
        )

    def test_nitrates_plus_sildenafil_critical_fatal_hypotension(self):
        extracted = ExtractedMedicalData(
            medications=[
                MedicationItem(name="Sorbitrate 5mg", source_quote="Sorbitrate 5mg sublingual"),
                MedicationItem(name="Suhagra 50mg", source_quote="Suhagra 50mg taken 2h ago"),
            ]
        )
        res = run_safety_engine(extracted)
        assert res.triage_level == "RED_IMMEDIATE"
        assert any(
            a.severity == "CRITICAL"
            and a.category == "DRUG_INTERACTION"
            and "nitrate" in a.title.lower()
            for a in res.drug_interactions
        )

    def test_clopidogrel_plus_omeprazole_high_reduced_efficacy(self):
        extracted = ExtractedMedicalData(
            medications=[
                MedicationItem(name="Clopilet 75mg", source_quote="Clopilet 75mg OD"),
                MedicationItem(name="Omez 20mg", source_quote="Omez 20mg before breakfast"),
            ]
        )
        res = run_safety_engine(extracted)
        assert res.triage_level == "ORANGE_URGENT"
        assert any(
            a.severity == "HIGH"
            and a.category == "DRUG_INTERACTION"
            and "clopidogrel" in a.title.lower()
            for a in res.drug_interactions
        )

    def test_duplicate_paracetamol_high_overdose_risk(self):
        extracted = ExtractedMedicalData(
            medications=[
                MedicationItem(name="Dolo 650mg", source_quote="Dolo 650mg TID"),
                MedicationItem(name="Crocin 500mg", source_quote="Crocin 500mg BD"),
            ]
        )
        res = run_safety_engine(extracted)
        assert res.triage_level == "ORANGE_URGENT"
        assert any(
            a.severity == "HIGH"
            and a.category == "DUPLICATE_THERAPY"
            and "paracetamol" in a.title.lower()
            for a in res.drug_interactions
        )

    def test_metformin_with_elevated_creatinine_high_renal_contraindication(self):
        extracted = ExtractedMedicalData(
            medications=[MedicationItem(name="Glycomet 500mg", source_quote="Glycomet 500mg BD")],
            vitals_and_labs=[
                VitalOrLabItem(
                    name="Serum Creatinine",
                    value="2.4",
                    unit="mg/dL",
                    flag="HIGH",
                    source_quote="Serum Creatinine 2.4 mg/dL",
                )
            ],
        )
        res = run_safety_engine(extracted)
        assert any(
            a.severity == "HIGH" and a.category == "RENAL_CONTRAINDICATION"
            for a in res.drug_interactions
        )


class TestAllergyCrossReactivity:
    def test_penicillin_allergy_vs_augmentin_critical(self):
        extracted = ExtractedMedicalData(
            medications=[MedicationItem(name="Augmentin 625mg", source_quote="Augmentin 625mg BD")],
            allergies=[
                AllergyItem(
                    substance="Penicillin",
                    reaction="hives and throat tightness",
                    severity="CRITICAL",
                    source_quote="Known allergy to Penicillin",
                )
            ],
        )
        res = run_safety_engine(extracted)
        assert res.triage_level == "RED_IMMEDIATE"
        assert len(res.allergy_conflicts) == 1
        assert res.allergy_conflicts[0].severity == "CRITICAL"
        assert res.allergy_conflicts[0].category == "ALLERGY_CONFLICT"

    def test_sulfa_allergy_vs_septran_critical(self):
        extracted = ExtractedMedicalData(
            medications=[MedicationItem(name="Septran DS", source_quote="Septran DS BD")],
            allergies=[
                AllergyItem(
                    substance="Sulfa",
                    reaction="severe rash",
                    severity="CRITICAL",
                    source_quote="Sulfa allergy",
                )
            ],
        )
        res = run_safety_engine(extracted)
        assert res.triage_level == "RED_IMMEDIATE"
        assert len(res.allergy_conflicts) == 1
        assert res.allergy_conflicts[0].severity == "CRITICAL"
        assert "Septran" in " ".join(res.allergy_conflicts[0].matched_evidence)


class TestMultilingualRedFlags:
    def test_english_chest_pain_and_hypertensive_crisis(self):
        extracted = ExtractedMedicalData(
            chief_complaint="Severe chest pain radiating to left arm with sweating",
            chief_complaint_quote="chest pain radiating to left arm with sweating",
            vitals_and_labs=[
                VitalOrLabItem(name="BP", value="190/115", unit="mmHg", flag="CRITICAL", source_quote="BP 190/115")
            ],
            symptoms=[
                SymptomItem(
                    description="Chest pain radiating to left arm and profuse sweating",
                    severity="CRITICAL",
                    source_quote="chest pain radiating to left arm",
                )
            ],
        )
        res = run_safety_engine(extracted, language="en")
        assert res.triage_level == "RED_IMMEDIATE"
        categories = {a.category for a in res.red_flags}
        assert "RED_FLAG_SYMPTOM" in categories
        assert "RED_FLAG_VITAL" in categories

    def test_hindi_red_flags_devanagari_and_hinglish(self):
        extracted = ExtractedMedicalData(
            symptoms=[
                SymptomItem(
                    description="सीने में तेज दर्द बाएं हाथ तक और बहुत पसीना",
                    severity="CRITICAL",
                    source_quote="सीने में तेज दर्द हो रहा है जो बाएं हाथ तक जा रहा है और बहुत पसीना",
                )
            ]
        )
        res = run_safety_engine(extracted, raw_text="बीपी 192/122 और सांस लेने में बहुत दिक्कत", language="hi")
        assert res.triage_level == "RED_IMMEDIATE"
        assert len(res.red_flags) >= 3  # chest pain + dyspnea + hypertensive crisis
        assert any("रेड फ्लैग" in a.title for a in res.red_flags)

    def test_telugu_red_flags_script_and_transliterated(self):
        extracted = ExtractedMedicalData(
            symptoms=[
                SymptomItem(
                    description="ఛాతీ నొప్పి ఎడమ చేయి మరియు చెమట",
                    severity="CRITICAL",
                    source_quote="ఛాతీ నొప్పి మరియు చెమట",
                )
            ]
        )
        res = run_safety_engine(extracted, raw_text="గొంతు వాపు మరియు oopiri aadatam ledu", language="te")
        assert res.triage_level == "RED_IMMEDIATE"
        assert len(res.red_flags) >= 3  # chest pain + anaphylaxis + dyspnea
        assert any("రెడ్ ఫ్లాగ్" in a.title for a in res.red_flags)

    def test_low_spo2_and_hypotension_red_flags(self):
        extracted = ExtractedMedicalData(
            vitals_and_labs=[
                VitalOrLabItem(name="SpO2", value="88", unit="%", flag="CRITICAL", source_quote="SpO2 88%"),
                VitalOrLabItem(name="BP", value="82/50", unit="mmHg", flag="CRITICAL", source_quote="BP 82/50"),
            ]
        )
        res = run_safety_engine(extracted)
        assert res.triage_level == "RED_IMMEDIATE"
        assert len(res.red_flags) == 2


class TestLayer2QuoteGrounding:
    def test_quote_grounding_passes_when_all_facts_have_quotes(self):
        extracted = ExtractedMedicalData(
            chief_complaint="Chest pain",
            chief_complaint_quote="chest pain since 30 mins",
            medications=[MedicationItem(name="Ecosprin", source_quote="Ecosprin 75mg")],
        )
        result = verify_quote_grounding(extracted)
        assert result.passed is True
        assert result.grounded_count == 2
        assert result.total_facts == 2
        assert result.ungrounded_items == []

    def test_quote_grounding_flags_missing_or_placeholder_quotes(self):
        extracted = ExtractedMedicalData(
            medications=[
                MedicationItem(name="Warf 5mg", source_quote="Warf 5mg OD"),
                MedicationItem(name="HallucinatedDrug 10mg", source_quote=""),
                MedicationItem(name="PlaceholderDrug", source_quote="N/A"),
            ]
        )
        result = verify_quote_grounding(extracted)
        assert result.passed is False
        assert result.grounded_count == 1
        assert result.total_facts == 3
        assert len(result.ungrounded_items) == 2


class TestLayer2QuoteMatchesSource:
    SOURCE = "Anita Rao 62F. Taking Warf 5mg OD and Ecosprin 75 mg daily. Feeling dizzy since morning."

    def _extracted(self, quote: str) -> ExtractedMedicalData:
        return ExtractedMedicalData(
            medications=[MedicationItem(name="Warf 5mg", generic_name="warfarin", source_quote=quote)]
        )

    def test_quote_present_in_text_is_grounded(self):
        result = verify_quote_grounding(self._extracted("warf 5mg OD"), source_text=self.SOURCE)
        assert result.passed is True
        assert result.grounded_count == 1

    def test_quote_with_minor_punctuation_differences_is_grounded(self):
        result = verify_quote_grounding(self._extracted("Ecosprin 75 mg, daily"), source_text=self.SOURCE)
        assert result.passed is True

    def test_fabricated_quote_not_in_text_is_flagged(self):
        result = verify_quote_grounding(self._extracted("Insulin 20 units at bedtime"), source_text=self.SOURCE)
        assert result.passed is False
        assert result.grounded_count == 0
        assert "quote not found in input" in result.ungrounded_items[0]

    def test_quotes_are_not_string_matched_when_files_are_attached(self):
        # The quote may come from an attached image/PDF/audio, which Layer 3 audits instead
        result = verify_quote_grounding(
            self._extracted("Insulin 20 units at bedtime"), source_text=self.SOURCE, has_attachments=True
        )
        assert result.passed is True

    def test_hindi_quote_matches_devanagari_source(self):
        source = "मरीज को सीने में तेज दर्द है, BP 190/115 है।"
        result = verify_quote_grounding(self._extracted("सीने में तेज दर्द"), source_text=source)
        assert result.passed is True
