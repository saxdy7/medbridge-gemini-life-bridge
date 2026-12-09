"""Strict Pydantic v2 schemas for MedBridge (Layer 1 Verification & API contracts)."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

SupportedLanguage = Literal["en", "hi", "te", "ta", "kn", "ml", "mr", "bn", "gu"]
SeverityLevel = Literal["CRITICAL", "HIGH", "MODERATE", "LOW", "INFO"]
AnalysisMode = Literal["gemini_live", "demo_fallback"]
StorageBackend = Literal["firestore", "memory"]
TriageLevel = Literal["RED_IMMEDIATE", "ORANGE_URGENT", "YELLOW_DELAYED", "GREEN_STANDARD"]


class MedicationItem(BaseModel):
    """A medication as written, its generic name, dose, frequency and verbatim source quote."""

    name: str = Field(..., min_length=1, description="Medication name as written or spoken (brand or generic).")
    generic_name: str = Field(default="", description="Normalized generic drug name if known.")
    dose: str = Field(default="", description="Dosage strength, e.g. '75 mg' or '650 mg'.")
    frequency: str = Field(default="", description="Frequency/schedule, e.g. 'OD', 'BD', 'SOS', 'twice daily'.")
    source_quote: str = Field(..., description="Exact verbatim quote from the input supporting this medication.")


class AllergyItem(BaseModel):
    """A drug or substance allergy with the reaction and severity reported."""

    substance: str = Field(..., min_length=1, description="Allergen substance or drug class.")
    reaction: str = Field(default="", description="Reported allergic reaction, e.g. 'rash', 'throat swelling'.")
    severity: str = Field(default="HIGH", description="Severity: CRITICAL, HIGH, MODERATE, or UNKNOWN.")
    source_quote: str = Field(..., description="Exact verbatim quote from the input supporting this allergy.")


class ConditionItem(BaseModel):
    """A known medical condition or diagnosis."""

    name: str = Field(..., min_length=1, description="Medical condition or diagnosis.")
    status: str = Field(default="active", description="Status such as active, chronic, history, suspected.")
    source_quote: str = Field(..., description="Exact verbatim quote from the input supporting this condition.")


class VitalOrLabItem(BaseModel):
    """A vital sign or lab value with unit and abnormality flag."""

    name: str = Field(
        ..., min_length=1, description="Vital sign or lab test name, e.g. 'BP', 'SpO2', 'Serum Creatinine'."
    )
    value: str = Field(..., min_length=1, description="Measured value, e.g. '190/115', '89', '2.4'.")
    unit: str = Field(default="", description="Measurement unit, e.g. 'mmHg', '%', 'mg/dL'.")
    flag: str = Field(default="NORMAL", description="Clinical flag: CRITICAL, HIGH, LOW, NORMAL.")
    source_quote: str = Field(..., description="Exact verbatim quote from the input supporting this vital/lab.")


class SymptomItem(BaseModel):
    """A presenting symptom with onset and severity."""

    description: str = Field(..., min_length=1, description="Patient symptom description.")
    onset: str = Field(default="", description="When the symptom started or duration.")
    severity: str = Field(default="MODERATE", description="Severity: CRITICAL, HIGH, MODERATE, LOW.")
    source_quote: str = Field(..., description="Exact verbatim quote from the input supporting this symptom.")


class ExtractedMedicalData(BaseModel):
    """Layer 1 strict schema for Pass 1 structured clinical extraction."""

    patient_name: str = Field(default="Unknown", description="Patient name if present, else 'Unknown'.")
    age_sex: str = Field(default="Unknown", description="Age and sex if present, e.g. '68M', else 'Unknown'.")
    blood_group: str = Field(default="Unknown", description="Blood group if present, e.g. 'O+', else 'Unknown'.")
    chief_complaint: str = Field(default="", description="Concise primary reason for care.")
    chief_complaint_quote: str = Field(default="", description="Verbatim quote supporting the chief complaint.")
    medications: list[MedicationItem] = Field(default_factory=list)
    allergies: list[AllergyItem] = Field(default_factory=list)
    conditions: list[ConditionItem] = Field(default_factory=list)
    vitals_and_labs: list[VitalOrLabItem] = Field(default_factory=list)
    symptoms: list[SymptomItem] = Field(default_factory=list)
    emergency_contact: str = Field(default="", description="Emergency contact name/number if present.")


class AuditorResult(BaseModel):
    """Layer 3 independent Gemini Flash Auditor structured output."""

    passed: bool = Field(default=True, description="Whether extraction is broadly grounded and reliable.")
    trust_score: int = Field(default=85, ge=0, le=100, description="0-100 grounding & completeness trust score.")
    summary: str = Field(..., description="Concise audit verdict in the requested output language.")
    discrepancies: list[str] = Field(
        default_factory=list, description="Any hallucinations, dosage ambiguities, or unsupported facts."
    )
    missing_critical_info: list[str] = Field(
        default_factory=list, description="Critical clinical info missing from the input."
    )


class QuoteGroundingResult(BaseModel):
    """Layer 2 programmatic source-quote grounding check result."""

    passed: bool
    grounded_count: int
    total_facts: int
    ungrounded_items: list[str] = Field(default_factory=list)


class ClinicalAlert(BaseModel):
    """One deterministic safety finding: allergy conflict, drug interaction or red flag."""

    severity: SeverityLevel
    category: Literal[
        "DRUG_INTERACTION",
        "ALLERGY_CONFLICT",
        "DUPLICATE_THERAPY",
        "RENAL_CONTRAINDICATION",
        "RED_FLAG_SYMPTOM",
        "RED_FLAG_VITAL",
    ]
    title: str
    message: str
    action: str
    matched_evidence: list[str] = Field(default_factory=list)


class NormalizedMedicationInfo(BaseModel):
    """A medication mapped from its brand name to a generic drug class."""

    original_name: str
    generic_name: str
    drug_class: str = ""


class SafetyEngineResult(BaseModel):
    """Layer 4 deterministic clinical rule engine output."""

    triage_level: TriageLevel
    drug_interactions: list[ClinicalAlert] = Field(default_factory=list)
    allergy_conflicts: list[ClinicalAlert] = Field(default_factory=list)
    red_flags: list[ClinicalAlert] = Field(default_factory=list)
    normalized_medications: list[NormalizedMedicationInfo] = Field(default_factory=list)
    total_alerts: int = 0
    critical_count: int = 0
    high_count: int = 0


class VerificationReport(BaseModel):
    """Results of all five verification layers for one analysis."""

    layer1_schema_valid: bool = True
    layer2_quote_grounding: QuoteGroundingResult
    layer3_gemini_auditor: AuditorResult
    layer4_safety_engine: SafetyEngineResult
    layer5_user_confirmed: bool = False


class AnalyzeResponse(BaseModel):
    """Locked analysis returned by POST /api/analyze, with the Layer-5 confirmation token."""

    analysis_id: str
    language: SupportedLanguage
    detected_input_language: str
    mode: AnalysisMode
    locked: bool = True
    confirmation_token: str
    extracted: ExtractedMedicalData
    verification: VerificationReport
    disclaimer: str


class ConfirmRequest(BaseModel):
    """Human-confirmed (and possibly edited) facts submitted to unlock the outputs."""

    analysis_id: str = Field(..., min_length=1)
    confirmation_token: str = Field(..., min_length=1)
    user_confirmed: bool
    language: SupportedLanguage = "en"
    extracted: ExtractedMedicalData


class ERHandoffSummary(BaseModel):
    """SBAR (Situation, Background, Assessment, Recommendation) handoff for the ER team."""

    triage_level: TriageLevel
    situation: str
    background: str
    assessment: str
    recommendation: str
    plain_text: str


class ChecklistItem(BaseModel):
    """One bedside checklist line, ordered alerts first."""

    id: str
    category: Literal["ALLERGY", "MEDICATION", "ALERT", "VITAL_LAB"]
    priority: SeverityLevel
    item: str
    detail: str
    source_quote: str = ""
    checked: bool = False


class QRHealthCard(BaseModel):
    """Offline QR health card: SVG data URI plus the compact text it encodes."""

    qr_svg_data_uri: str
    compact_payload_text: str
    card_fields: dict[str, Any]


class ConfirmResponse(BaseModel):
    """Unlocked ER handoff suite returned after human confirmation."""

    confirmed: bool = True
    confirmed_at_utc: str
    language: SupportedLanguage
    er_handoff_summary: ERHandoffSummary
    medication_allergy_checklist: list[ChecklistItem]
    red_flag_alerts: list[ClinicalAlert]
    qr_health_card: QRHealthCard
    safety_recheck: SafetyEngineResult
    stateless_notice: str


class SavedCaseResponse(BaseModel):
    """Receipt for an opt-in saved handoff. The delete_token is shown once and never stored in plain text."""

    case_id: str
    delete_token: str
    saved_at_utc: str
    expires_at_utc: str
    storage_backend: StorageBackend


class StoredCaseResponse(BaseModel):
    """A saved handoff opened from its link."""

    case_id: str
    saved_at_utc: str
    expires_at_utc: str
    storage_backend: StorageBackend
    result: ConfirmResponse
