"""Three built-in 1-click multilingual clinical demo cases (English, Hindi, Telugu)."""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from app.schemas import (
    AllergyItem,
    AuditorResult,
    ConditionItem,
    ExtractedMedicalData,
    MedicationItem,
    SupportedLanguage,
    SymptomItem,
    VitalOrLabItem,
)

DEMO_CASES: Dict[str, Dict[str, Any]] = {
    "en_polypharmacy": {
        "id": "en_polypharmacy",
        "language": "en",
        "title": "Elderly Polypharmacy & Allergy Conflict",
        "subtitle": "Warfarin + Ecosprin + Brufen bleeding risk & Penicillin allergy vs Augmentin",
        "input_type": "prescription_note",
        "input_text": (
            "Patient: Ramesh Kulkarni, 72M, Blood Group O+. "
            "History of Atrial Fibrillation and knee osteoarthritis. "
            "Known SEVERE ALLERGY to Penicillin (developed full-body hives and throat tightness in 2019). "
            "Current messy prescriptions from two clinics: "
            "1) Warf 5mg OD at night, 2) Ecosprin 75mg OD morning, 3) Brufen 400mg BD for knee pain, "
            "4) Augmentin 625mg BD started yesterday for dental infection. "
            "Today complaining of dark tarry stools and dizziness since morning. BP 102/66 mmHg, HR 108 bpm. "
            "Emergency contact: Meera Kulkarni (Daughter) +91-98765-43210."
        ),
        "fallback_extracted": ExtractedMedicalData(
            patient_name="Ramesh Kulkarni",
            age_sex="72M",
            blood_group="O+",
            chief_complaint="Dark tarry stools, dizziness, and polypharmacy conflict",
            chief_complaint_quote="complaining of dark tarry stools and dizziness since morning",
            medications=[
                MedicationItem(
                    name="Warf 5mg",
                    generic_name="warfarin",
                    dose="5 mg",
                    frequency="OD at night",
                    source_quote="Warf 5mg OD at night",
                ),
                MedicationItem(
                    name="Ecosprin 75mg",
                    generic_name="aspirin",
                    dose="75 mg",
                    frequency="OD morning",
                    source_quote="Ecosprin 75mg OD morning",
                ),
                MedicationItem(
                    name="Brufen 400mg",
                    generic_name="ibuprofen",
                    dose="400 mg",
                    frequency="BD",
                    source_quote="Brufen 400mg BD for knee pain",
                ),
                MedicationItem(
                    name="Augmentin 625mg",
                    generic_name="amoxicillin",
                    dose="625 mg",
                    frequency="BD",
                    source_quote="Augmentin 625mg BD started yesterday for dental infection",
                ),
            ],
            allergies=[
                AllergyItem(
                    substance="Penicillin",
                    reaction="full-body hives and throat tightness",
                    severity="CRITICAL",
                    source_quote="Known SEVERE ALLERGY to Penicillin (developed full-body hives and throat tightness in 2019)",
                )
            ],
            conditions=[
                ConditionItem(
                    name="Atrial Fibrillation",
                    status="chronic",
                    source_quote="History of Atrial Fibrillation",
                ),
                ConditionItem(
                    name="Knee Osteoarthritis",
                    status="chronic",
                    source_quote="knee osteoarthritis",
                ),
                ConditionItem(
                    name="Dental Infection",
                    status="active",
                    source_quote="started yesterday for dental infection",
                ),
            ],
            vitals_and_labs=[
                VitalOrLabItem(
                    name="BP",
                    value="102/66",
                    unit="mmHg",
                    flag="NORMAL",
                    source_quote="BP 102/66 mmHg",
                ),
                VitalOrLabItem(
                    name="Heart Rate",
                    value="108",
                    unit="bpm",
                    flag="HIGH",
                    source_quote="HR 108 bpm",
                ),
            ],
            symptoms=[
                SymptomItem(
                    description="Dark tarry stools (possible GI bleeding)",
                    onset="since morning",
                    severity="CRITICAL",
                    source_quote="dark tarry stools",
                ),
                SymptomItem(
                    description="Dizziness",
                    onset="since morning",
                    severity="HIGH",
                    source_quote="dizziness since morning",
                ),
            ],
            emergency_contact="Meera Kulkarni (Daughter) +91-98765-43210",
        ),
    },
    "hi_chest_pain": {
        "id": "hi_chest_pain",
        "language": "hi",
        "title": "हिंदी आपातकालीन कॉल: सीने में दर्द व घातक ड्रग इंटरैक्शन",
        "subtitle": "सीने में तेज दर्द + BP 190/115 + Sorbitrate और Suhagra (Sildenafil) का जानलेवा टकराव",
        "input_type": "voice_transcript",
        "input_text": (
            "डॉक्टर साहब जल्दी मदद कीजिए! मेरे पापा सुरेश शर्मा (उम्र 58 साल, पुरुष, ब्लड ग्रुप B+) को "
            "पिछले 30 मिनट से सीने में तेज दर्द हो रहा है जो बाएं हाथ तक जा रहा है और बहुत पसीना आ रहा है। "
            "घर की मशीन में बीपी 190/115 आ रहा है। उन्हें पहले से हाई बीपी और डायबिटीज है। "
            "उन्होंने 2 घंटे पहले Suhagra 50mg ली थी और अभी दर्द होने पर Sorbitrate 5mg जीभ के नीचे रखने वाले हैं। "
            "रोज़ Telma 40mg और Atorva 20mg लेते हैं। इमरजेंसी नंबर: राहुल शर्मा (बेटा) +91-98111-22334।"
        ),
        "fallback_extracted": ExtractedMedicalData(
            patient_name="Suresh Sharma",
            age_sex="58M",
            blood_group="B+",
            chief_complaint="Acute chest pain radiating to left arm with profuse sweating and BP 190/115",
            chief_complaint_quote="पिछले 30 मिनट से सीने में तेज दर्द हो रहा है जो बाएं हाथ तक जा रहा है और बहुत पसीना आ रहा है",
            medications=[
                MedicationItem(
                    name="Suhagra 50mg",
                    generic_name="sildenafil",
                    dose="50 mg",
                    frequency="Taken 2 hours ago",
                    source_quote="उन्होंने 2 घंटे पहले Suhagra 50mg ली थी",
                ),
                MedicationItem(
                    name="Sorbitrate 5mg",
                    generic_name="nitroglycerin",
                    dose="5 mg",
                    frequency="Sublingual SOS (intended)",
                    source_quote="अभी दर्द होने पर Sorbitrate 5mg जीभ के नीचे रखने वाले हैं",
                ),
                MedicationItem(
                    name="Telma 40mg",
                    generic_name="telmisartan",
                    dose="40 mg",
                    frequency="OD",
                    source_quote="रोज़ Telma 40mg",
                ),
                MedicationItem(
                    name="Atorva 20mg",
                    generic_name="atorvastatin",
                    dose="20 mg",
                    frequency="OD",
                    source_quote="Atorva 20mg लेते हैं",
                ),
            ],
            allergies=[],
            conditions=[
                ConditionItem(
                    name="Hypertension",
                    status="chronic",
                    source_quote="उन्हें पहले से हाई बीपी",
                ),
                ConditionItem(
                    name="Diabetes Mellitus",
                    status="chronic",
                    source_quote="और डायबिटीज है",
                ),
            ],
            vitals_and_labs=[
                VitalOrLabItem(
                    name="BP",
                    value="190/115",
                    unit="mmHg",
                    flag="CRITICAL",
                    source_quote="घर की मशीन में बीपी 190/115 आ रहा है",
                )
            ],
            symptoms=[
                SymptomItem(
                    description="Severe chest pain radiating to left arm (सीने में तेज दर्द बाएं हाथ तक)",
                    onset="30 minutes ago",
                    severity="CRITICAL",
                    source_quote="पिछले 30 मिनट से सीने में तेज दर्द हो रहा है जो बाएं हाथ तक जा रहा है",
                ),
                SymptomItem(
                    description="Profuse sweating (बहुत पसीना)",
                    onset="30 minutes ago",
                    severity="CRITICAL",
                    source_quote="और बहुत पसीना आ रहा है",
                ),
            ],
            emergency_contact="Rahul Sharma (Son) +91-98111-22334",
        ),
    },
    "te_allergy_lab": {
        "id": "te_allergy_lab",
        "language": "te",
        "title": "తెలుగు ప్రిస్క్రిప్షన్ & ల్యాబ్ రిపోర్ట్: అలెర్జీ + కిడ్నీ హెచ్చరిక",
        "subtitle": "Sulfa అలెర్జీ vs Septran + Creatinine 2.4 తో Glycomet + డూప్లికేట్ Dolo & Crocin",
        "input_type": "prescription_and_lab",
        "input_text": (
            "రోగి పేరు: లక్ష్మి నారాయణ, 64M, Blood Group A+. "
            "షుగర్ (Type 2 Diabetes) మరియు కిడ్నీ సమస్య ఉంది. గతంలో Sulfa మందులకు తీవ్రమైన దద్దుర్లు (Sulfa Allergy) వచ్చాయి. "
            "ఈరోజు ల్యాబ్ రిపోర్ట్: Serum Creatinine 2.4 mg/dL, HbA1c 8.1%, BP 148/90 mmHg. "
            "మందుల చీటీ: 1) Glycomet 500mg BD, 2) Septran DS BD (యూరిన్ ఇన్ఫెక్షన్ కోసం), "
            "3) జ్వరం మరియు ఒళ్ళు నొప్పులకు Dolo 650mg TID మరియు Crocin 500mg BD రెండూ తీసుకుంటున్నారు. "
            "అత్యవసర సంప్రదింపు: పద్మ (భార్య) +91-98480-55667."
        ),
        "fallback_extracted": ExtractedMedicalData(
            patient_name="Lakshmi Narayana",
            age_sex="64M",
            blood_group="A+",
            chief_complaint="Fever, body aches, urinary infection with elevated creatinine (2.4 mg/dL)",
            chief_complaint_quote="జ్వరం మరియు ఒళ్ళు నొప్పులకు ... యూరిన్ ఇన్ఫెక్షన్ కోసం",
            medications=[
                MedicationItem(
                    name="Glycomet 500mg",
                    generic_name="metformin",
                    dose="500 mg",
                    frequency="BD",
                    source_quote="Glycomet 500mg BD",
                ),
                MedicationItem(
                    name="Septran DS",
                    generic_name="sulfamethoxazole",
                    dose="DS",
                    frequency="BD",
                    source_quote="Septran DS BD (యూరిన్ ఇన్ఫెక్షన్ కోసం)",
                ),
                MedicationItem(
                    name="Dolo 650mg",
                    generic_name="paracetamol",
                    dose="650 mg",
                    frequency="TID",
                    source_quote="Dolo 650mg TID",
                ),
                MedicationItem(
                    name="Crocin 500mg",
                    generic_name="paracetamol",
                    dose="500 mg",
                    frequency="BD",
                    source_quote="Crocin 500mg BD రెండూ తీసుకుంటున్నారు",
                ),
            ],
            allergies=[
                AllergyItem(
                    substance="Sulfa",
                    reaction="severe rash (తీవ్రమైన దద్దుర్లు)",
                    severity="CRITICAL",
                    source_quote="గతంలో Sulfa మందులకు తీవ్రమైన దద్దుర్లు (Sulfa Allergy) వచ్చాయి",
                )
            ],
            conditions=[
                ConditionItem(
                    name="Type 2 Diabetes Mellitus",
                    status="chronic",
                    source_quote="షుగర్ (Type 2 Diabetes)",
                ),
                ConditionItem(
                    name="Chronic Kidney Disease / Renal Impairment",
                    status="chronic",
                    source_quote="కిడ్నీ సమస్య ఉంది",
                ),
                ConditionItem(
                    name="Urinary Tract Infection",
                    status="active",
                    source_quote="యూరిన్ ఇన్ఫెక్షన్ కోసం",
                ),
            ],
            vitals_and_labs=[
                VitalOrLabItem(
                    name="Serum Creatinine",
                    value="2.4",
                    unit="mg/dL",
                    flag="HIGH",
                    source_quote="Serum Creatinine 2.4 mg/dL",
                ),
                VitalOrLabItem(
                    name="HbA1c",
                    value="8.1",
                    unit="%",
                    flag="HIGH",
                    source_quote="HbA1c 8.1%",
                ),
                VitalOrLabItem(
                    name="BP",
                    value="148/90",
                    unit="mmHg",
                    flag="HIGH",
                    source_quote="BP 148/90 mmHg",
                ),
            ],
            symptoms=[
                SymptomItem(
                    description="Fever and body aches (జ్వరం మరియు ఒళ్ళు నొప్పులు)",
                    onset="recent",
                    severity="MODERATE",
                    source_quote="జ్వరం మరియు ఒళ్ళు నొప్పులకు",
                )
            ],
            emergency_contact="Padma (Wife) +91-98480-55667",
        ),
    },
}


def list_demo_cases_public() -> List[Dict[str, str]]:
    """Return public metadata for GET /api/demo-cases."""
    return [
        {
            "id": case["id"],
            "language": case["language"],
            "title": case["title"],
            "subtitle": case["subtitle"],
            "input_text": case["input_text"],
            "input_type": case["input_type"],
        }
        for case in DEMO_CASES.values()
    ]


def get_demo_case(demo_case_id: str) -> Optional[Dict[str, Any]]:
    return DEMO_CASES.get(demo_case_id)


def get_fallback_auditor_result(demo_case_id: str, language: SupportedLanguage) -> AuditorResult:
    """Realistic Layer 3 auditor summary for offline demo fallback mode."""
    summaries = {
        "en": (
            "Demo fallback audit complete (live Gemini API key not configured). "
            "All extracted medications, allergies, vitals, and symptoms are grounded with verbatim source quotes. "
            "Verify exact timing of last doses before ER handoff."
        ),
        "hi": (
            "डेमो फ़ॉलबैक ऑडिट पूर्ण (लाइव Gemini API कुंजी सेट नहीं है)। "
            "सभी निकाली गई दवाइयाँ, एलर्जी और लक्षण मूल टेक्स्ट उद्धरणों से सत्यापित हैं। "
            "इमरजेंसी हैंडऑफ़ से पहले आखिरी खुराक का समय अवश्य जांचें।"
        ),
        "te": (
            "డెమో ఫాల్‌బ్యాక్ ఆడిట్ పూర్తయింది (లైవ్ Gemini API కీ కాన్ఫిగర్ చేయబడలేదు). "
            "అన్ని మందులు, అలెర్జీలు మరియు లక్షణాలు అసలు టెక్స్ట్ కోట్‌లతో ధృవీకరించబడ్డాయి. "
            "అత్యవసర హ్యాండ్‌ఆఫ్ ముందు చివరి డోస్ సమయాన్ని నిర్ధారించండి."
        ),
    }
    missing_map = {
        "en_polypharmacy": ["Recent INR / hemoglobin lab values", "Exact time of last Warfarin and Augmentin doses"],
        "hi_chest_pain": ["Baseline ECG & SpO2 reading", "Known drug allergies (not mentioned in call)"],
        "te_allergy_lab": ["Current urine output & eGFR calculation", "Temperature reading & exact onset of fever"],
    }
    return AuditorResult(
        passed=True,
        trust_score=93,
        summary=summaries.get(language, summaries["en"]),
        discrepancies=[],
        missing_critical_info=missing_map.get(demo_case_id, ["Verify last medication dose times"]),
    )
