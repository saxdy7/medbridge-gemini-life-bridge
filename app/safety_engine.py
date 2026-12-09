"""Layer 2 (Source-Quote Grounding) & Layer 4 (Deterministic Clinical Safety Engine).

Pure-Python, zero-LLM, deterministic clinical verification rules:
- Indian + global brand-to-generic drug normalizer
- Drug-drug interaction & duplicate therapy detector
- Allergy cross-reactivity checker
- Renal contraindication checker (e.g. Metformin + elevated creatinine)
- Multilingual (English, Hindi/Hinglish, Telugu/transliterated) red-flag symptom & vital detector
"""

from __future__ import annotations

import re
from typing import Dict, List, Optional, Set, Tuple

from app.schemas import (
    ClinicalAlert,
    ExtractedMedicalData,
    NormalizedMedicationInfo,
    QuoteGroundingResult,
    SafetyEngineResult,
    SupportedLanguage,
    TriageLevel,
)

# Brand / alias -> (list of generic active ingredients, drug class)
BRAND_TO_GENERICS: Dict[str, Tuple[List[str], str]] = {
    # Antiplatelets / Anticoagulants
    "ecosprin": (["aspirin"], "antiplatelet_nsaid"),
    "disprin": (["aspirin"], "antiplatelet_nsaid"),
    "loprin": (["aspirin"], "antiplatelet_nsaid"),
    "aspirin": (["aspirin"], "antiplatelet_nsaid"),
    "acetylsalicylic acid": (["aspirin"], "antiplatelet_nsaid"),
    "clopilet": (["clopidogrel"], "antiplatelet"),
    "plavix": (["clopidogrel"], "antiplatelet"),
    "deplatt": (["clopidogrel"], "antiplatelet"),
    "clopidogrel": (["clopidogrel"], "antiplatelet"),
    "warf": (["warfarin"], "anticoagulant"),
    "warfarin": (["warfarin"], "anticoagulant"),
    "coumadin": (["warfarin"], "anticoagulant"),
    "acitrom": (["acenocoumarol"], "anticoagulant"),
    "acenocoumarol": (["acenocoumarol"], "anticoagulant"),
    # Analgesics / NSAIDs
    "crocin": (["paracetamol"], "analgesic"),
    "dolo": (["paracetamol"], "analgesic"),
    "calpol": (["paracetamol"], "analgesic"),
    "tylenol": (["paracetamol"], "analgesic"),
    "paracetamol": (["paracetamol"], "analgesic"),
    "acetaminophen": (["paracetamol"], "analgesic"),
    "brufen": (["ibuprofen"], "nsaid"),
    "advil": (["ibuprofen"], "nsaid"),
    "motrin": (["ibuprofen"], "nsaid"),
    "ibuprofen": (["ibuprofen"], "nsaid"),
    "combiflam": (["ibuprofen", "paracetamol"], "nsaid"),
    "voveran": (["diclofenac"], "nsaid"),
    "voltaren": (["diclofenac"], "nsaid"),
    "diclofenac": (["diclofenac"], "nsaid"),
    "naprosyn": (["naproxen"], "nsaid"),
    "naproxen": (["naproxen"], "nsaid"),
    "zerodol": (["aceclofenac"], "nsaid"),
    "aceclofenac": (["aceclofenac"], "nsaid"),
    "celebrex": (["celecoxib"], "nsaid_sulfa"),
    "celecoxib": (["celecoxib"], "nsaid_sulfa"),
    "ketorol": (["ketorolac"], "nsaid"),
    "ketorolac": (["ketorolac"], "nsaid"),
    # Antibiotics
    "augmentin": (["amoxicillin"], "penicillin"),
    "mox": (["amoxicillin"], "penicillin"),
    "amoxil": (["amoxicillin"], "penicillin"),
    "clavam": (["amoxicillin"], "penicillin"),
    "amoxicillin": (["amoxicillin"], "penicillin"),
    "ampicillin": (["ampicillin"], "penicillin"),
    "penicillin": (["penicillin"], "penicillin"),
    "septran": (["sulfamethoxazole"], "sulfonamide"),
    "bactrim": (["sulfamethoxazole"], "sulfonamide"),
    "cotrimoxazole": (["sulfamethoxazole"], "sulfonamide"),
    "sulfamethoxazole": (["sulfamethoxazole"], "sulfonamide"),
    "sulfasalazine": (["sulfasalazine"], "sulfonamide"),
    # Diabetes
    "glycomet": (["metformin"], "biguanide"),
    "glucophage": (["metformin"], "biguanide"),
    "cetapin": (["metformin"], "biguanide"),
    "metformin": (["metformin"], "biguanide"),
    # GI / PPIs
    "pantocid": (["pantoprazole"], "ppi"),
    "pan": (["pantoprazole"], "ppi"),
    "pantoprazole": (["pantoprazole"], "ppi"),
    "omez": (["omeprazole"], "ppi"),
    "prilosec": (["omeprazole"], "ppi"),
    "omeprazole": (["omeprazole"], "ppi"),
    "nexium": (["esomeprazole"], "ppi"),
    "esomeprazole": (["esomeprazole"], "ppi"),
    # Cardiovascular / Nitrates / PDE5i / Statins / Antihypertensives / Diuretics
    "atorva": (["atorvastatin"], "statin"),
    "lipitor": (["atorvastatin"], "statin"),
    "atorvastatin": (["atorvastatin"], "statin"),
    "telma": (["telmisartan"], "arb"),
    "telmisartan": (["telmisartan"], "arb"),
    "losar": (["losartan"], "arb"),
    "losartan": (["losartan"], "arb"),
    "cardace": (["ramipril"], "acei"),
    "ramipril": (["ramipril"], "acei"),
    "enalapril": (["enalapril"], "acei"),
    "lisinopril": (["lisinopril"], "acei"),
    "lasix": (["furosemide"], "diuretic"),
    "furosemide": (["furosemide"], "diuretic"),
    "hydrochlorothiazide": (["hydrochlorothiazide"], "diuretic"),
    "hctz": (["hydrochlorothiazide"], "diuretic"),
    "sorbitrate": (["nitroglycerin"], "nitrate"),
    "nitro": (["nitroglycerin"], "nitrate"),
    "nitroglycerin": (["nitroglycerin"], "nitrate"),
    "nitrocontin": (["nitroglycerin"], "nitrate"),
    "isosorbide": (["isosorbide"], "nitrate"),
    "monotrate": (["isosorbide"], "nitrate"),
    "viagra": (["sildenafil"], "pde5i"),
    "suhagra": (["sildenafil"], "pde5i"),
    "manforce": (["sildenafil"], "pde5i"),
    "sildenafil": (["sildenafil"], "pde5i"),
    "cialis": (["tadalafil"], "pde5i"),
    "tadalafil": (["tadalafil"], "pde5i"),
    # CNS / Opioids / SSRIs
    "tramadol": (["tramadol"], "opioid_serotonergic"),
    "ultracet": (["tramadol", "paracetamol"], "opioid_serotonergic"),
    "zoloft": (["sertraline"], "ssri"),
    "sertraline": (["sertraline"], "ssri"),
    "prozac": (["fluoxetine"], "ssri"),
    "fluoxetine": (["fluoxetine"], "ssri"),
    "nexito": (["escitalopram"], "ssri"),
    "cipralex": (["escitalopram"], "ssri"),
    "escitalopram": (["escitalopram"], "ssri"),
    "paroxetine": (["paroxetine"], "ssri"),
}

ANTICOAGULANTS = {"warfarin", "acenocoumarol"}
NSAIDS = {"ibuprofen", "diclofenac", "naproxen", "aceclofenac", "celecoxib", "ketorolac"}
NITRATES = {"nitroglycerin", "isosorbide"}
PDE5_INHIBITORS = {"sildenafil", "tadalafil"}
OMEPRAZOLE_CLASS = {"omeprazole", "esomeprazole"}
ACEI_ARB = {"telmisartan", "losartan", "ramipril", "enalapril", "lisinopril"}
DIURETICS = {"furosemide", "hydrochlorothiazide"}
SSRIS = {"sertraline", "fluoxetine", "escitalopram", "paroxetine"}
PENICILLINS = {"penicillin", "amoxicillin", "ampicillin"}
SULFONAMIDES = {"sulfamethoxazole", "celecoxib", "sulfasalazine"}


def normalize_medication_name(raw_name: str, existing_generic: str = "") -> Tuple[List[str], str]:
    """Normalize a brand or generic medication string into generic active ingredient(s) and drug class."""
    candidates = [raw_name or "", existing_generic or ""]
    found_generics: List[str] = []
    found_class = ""

    for text in candidates:
        cleaned = re.sub(r"[^a-zA-Z\s]", " ", text.lower()).strip()
        if not cleaned:
            continue
        # Direct full-string match
        if cleaned in BRAND_TO_GENERICS:
            gens, dclass = BRAND_TO_GENERICS[cleaned]
            for g in gens:
                if g not in found_generics:
                    found_generics.append(g)
            if not found_class:
                found_class = dclass
            continue
        # Token / substring match (longest keys first to avoid partial collisions like 'pan' in 'pantoprazole')
        tokens = cleaned.split()
        for tok in tokens:
            if tok in BRAND_TO_GENERICS:
                gens, dclass = BRAND_TO_GENERICS[tok]
                for g in gens:
                    if g not in found_generics:
                        found_generics.append(g)
                if not found_class:
                    found_class = dclass
        if not found_generics:
            for key, (gens, dclass) in sorted(BRAND_TO_GENERICS.items(), key=lambda kv: -len(kv[0])):
                if len(key) >= 4 and key in cleaned:
                    for g in gens:
                        if g not in found_generics:
                            found_generics.append(g)
                    if not found_class:
                        found_class = dclass
                    break

    if not found_generics:
        fallback = (existing_generic or raw_name or "unknown").strip().lower()
        found_generics = [fallback]

    return found_generics, found_class


_PLACEHOLDER_QUOTES = {"n/a", "none", "unknown", "null", "-"}
_QUOTE_TOKEN_OVERLAP_THRESHOLD = 0.8


def _normalize_for_matching(text: str) -> str:
    """Lowercase, drop punctuation and collapse whitespace (Unicode-aware, so Hindi/Telugu work)."""
    cleaned = re.sub(r"[^\w\s]", " ", (text or "").lower())
    return " ".join(cleaned.split())


def quote_appears_in_source(quote: str, source_text: str) -> bool:
    """True when the quote occurs in the source, allowing minor punctuation/spacing differences.

    Exact normalized substring match first; otherwise at least 80% of the quote's words
    must appear in the source (tolerates small transcription differences by Gemini).
    """
    q = _normalize_for_matching(quote)
    src = _normalize_for_matching(source_text)
    if not q or not src:
        return False
    if q in src:
        return True
    quote_tokens = q.split()
    source_tokens = set(src.split())
    matched = sum(1 for tok in quote_tokens if tok in source_tokens)
    return matched / len(quote_tokens) >= _QUOTE_TOKEN_OVERLAP_THRESHOLD


def verify_quote_grounding(
    extracted: ExtractedMedicalData,
    source_text: str = "",
    has_attachments: bool = False,
) -> QuoteGroundingResult:
    """Layer 2: Programmatic check that every extracted clinical fact is backed by a real source quote.

    A fact is grounded when its source_quote is non-empty AND, for text-only input, the quote
    actually appears in the submitted text. When images/PDFs/audio were attached, a quote may
    come from those files (which cannot be string-matched here), so only the non-empty rule
    applies and the independent Gemini auditor (Layer 3) cross-checks them.
    """
    total_facts = 0
    grounded_count = 0
    ungrounded: List[str] = []
    check_against_text = bool(source_text.strip()) and not has_attachments

    def _check(label: str, quote: Optional[str]) -> None:
        nonlocal total_facts, grounded_count
        total_facts += 1
        q = (quote or "").strip()
        if len(q) < 2 or q.lower() in _PLACEHOLDER_QUOTES:
            ungrounded.append(label)
        elif check_against_text and not quote_appears_in_source(q, source_text):
            ungrounded.append(f"{label} (quote not found in input)")
        else:
            grounded_count += 1

    if extracted.chief_complaint.strip():
        _check(f"Chief complaint: {extracted.chief_complaint}", extracted.chief_complaint_quote)

    for m in extracted.medications:
        _check(f"Medication: {m.name}", m.source_quote)
    for a in extracted.allergies:
        _check(f"Allergy: {a.substance}", a.source_quote)
    for c in extracted.conditions:
        _check(f"Condition: {c.name}", c.source_quote)
    for v in extracted.vitals_and_labs:
        _check(f"Vital/Lab: {v.name} {v.value}", v.source_quote)
    for s in extracted.symptoms:
        _check(f"Symptom: {s.description}", s.source_quote)

    return QuoteGroundingResult(
        passed=(len(ungrounded) == 0 and total_facts > 0),
        grounded_count=grounded_count,
        total_facts=total_facts,
        ungrounded_items=ungrounded,
    )


def _extract_creatinine_value(extracted: ExtractedMedicalData, raw_text: str) -> Optional[float]:
    """Parse serum creatinine in mg/dL from vitals_and_labs or raw text."""
    for item in extracted.vitals_and_labs:
        if any(k in item.name.lower() for k in ("creatinine", "creat", "scr", "cr")):
            m = re.search(r"(\d+(?:\.\d+)?)", item.value)
            if m:
                val = float(m.group(1))
                if 0.2 <= val <= 30.0:
                    return val
    m = re.search(r"(?:creatinine|creat|s\.?\s*cr)[^0-9]{0,15}(\d+(?:\.\d+)?)", raw_text.lower())
    if m:
        val = float(m.group(1))
        if 0.2 <= val <= 30.0:
            return val
    return None


def _extract_bp_values(extracted: ExtractedMedicalData, raw_text: str) -> List[Tuple[int, int, str]]:
    """Extract (systolic, diastolic, evidence) tuples from vitals_and_labs and raw_text."""
    results: List[Tuple[int, int, str]] = []
    seen: Set[Tuple[int, int]] = set()
    for item in extracted.vitals_and_labs:
        if any(k in item.name.lower() for k in ("bp", "blood pressure", "बीपी", "రక్తపోటు")):
            m = re.search(r"(\d{2,3})\s*/\s*(\d{2,3})", item.value)
            if m:
                sbp, dbp = int(m.group(1)), int(m.group(2))
                if (sbp, dbp) not in seen and 40 <= sbp <= 300 and 20 <= dbp <= 200:
                    seen.add((sbp, dbp))
                    results.append((sbp, dbp, f"BP {sbp}/{dbp} mmHg"))
    for m in re.finditer(r"(?:bp|blood pressure|बीपी|రక్తపోటు)[^0-9]{0,12}(\d{2,3})\s*/\s*(\d{2,3})", raw_text, re.IGNORECASE):
        sbp, dbp = int(m.group(1)), int(m.group(2))
        if (sbp, dbp) not in seen and 40 <= sbp <= 300 and 20 <= dbp <= 200:
            seen.add((sbp, dbp))
            results.append((sbp, dbp, f"BP {sbp}/{dbp} mmHg"))
    return results


def _extract_spo2_values(extracted: ExtractedMedicalData, raw_text: str) -> List[Tuple[int, str]]:
    results: List[Tuple[int, str]] = []
    seen: Set[int] = set()
    for item in extracted.vitals_and_labs:
        if any(k in item.name.lower() for k in ("spo2", "oxygen", "o2 sat", "saturation")):
            m = re.search(r"(\d{2,3})", item.value)
            if m:
                val = int(m.group(1))
                if 40 <= val <= 100 and val not in seen:
                    seen.add(val)
                    results.append((val, f"SpO2 {val}%"))
    for m in re.finditer(r"(?:spo2|sp02|o2\s*sat|oxygen)[^0-9]{0,10}(\d{2,3})\s*%?", raw_text, re.IGNORECASE):
        val = int(m.group(1))
        if 40 <= val <= 100 and val not in seen:
            seen.add(val)
            results.append((val, f"SpO2 {val}%"))
    return results


def _extract_temp_f(extracted: ExtractedMedicalData, raw_text: str) -> List[Tuple[float, str]]:
    results: List[Tuple[float, str]] = []
    for item in extracted.vitals_and_labs:
        if any(k in item.name.lower() for k in ("temp", "fever", "temperature", "बुखार", "జ్వరం")):
            m = re.search(r"(\d{2,3}(?:\.\d+)?)", item.value)
            if m:
                val = float(m.group(1))
                unit = (item.unit or item.value).lower()
                if "c" in unit and 35.0 <= val <= 44.0:
                    val_f = val * 9.0 / 5.0 + 32.0
                    results.append((val_f, f"Temp {val}°C ({val_f:.1f}°F)"))
                elif 95.0 <= val <= 110.0:
                    results.append((val, f"Temp {val:.1f}°F"))
    return results


def _localized_text(lang: SupportedLanguage, en: str, hi: str, te: str) -> str:
    if lang == "hi":
        return hi
    if lang == "te":
        return te
    return en


def run_safety_engine(
    extracted: ExtractedMedicalData,
    raw_text: str = "",
    language: SupportedLanguage = "en",
) -> SafetyEngineResult:
    """Layer 4: Deterministic clinical rule engine for drug interactions, allergy conflicts, and red flags."""
    drug_interactions: List[ClinicalAlert] = []
    allergy_conflicts: List[ClinicalAlert] = []
    red_flags: List[ClinicalAlert] = []
    normalized_meds: List[NormalizedMedicationInfo] = []

    # Track generic -> list of original medication labels
    generic_to_originals: Dict[str, List[str]] = {}
    all_generics: Set[str] = set()

    for med in extracted.medications:
        gens, dclass = normalize_medication_name(med.name, med.generic_name)
        primary_generic = " + ".join(gens)
        if not med.generic_name:
            med.generic_name = primary_generic
        normalized_meds.append(
            NormalizedMedicationInfo(
                original_name=med.name,
                generic_name=primary_generic,
                drug_class=dclass,
            )
        )
        for g in gens:
            all_generics.add(g)
            generic_to_originals.setdefault(g, []).append(med.name)

    def _ev(generics_subset: Set[str]) -> List[str]:
        items: List[str] = []
        for g in sorted(generics_subset):
            for orig in generic_to_originals.get(g, []):
                label = f"{orig} ({g})" if g not in orig.lower() else orig
                if label not in items:
                    items.append(label)
        return items

    # --- 1. DRUG-DRUG INTERACTIONS ---
    active_anticoags = all_generics & ANTICOAGULANTS
    active_nsaids = all_generics & NSAIDS
    has_aspirin = "aspirin" in all_generics

    # Rule DDI-1: Warfarin/Acitrom + Aspirin or NSAIDs -> CRITICAL bleeding
    if active_anticoags and (has_aspirin or active_nsaids):
        offending = active_anticoags | ({"aspirin"} if has_aspirin else set()) | active_nsaids
        drug_interactions.append(
            ClinicalAlert(
                severity="CRITICAL",
                category="DRUG_INTERACTION",
                title=_localized_text(
                    language,
                    "Severe Bleeding Risk: Anticoagulant + Aspirin/NSAID",
                    "गंभीर रक्तस्राव जोखिम: एंटीकोआगुलेंट + एस्पिरिन/NSAID",
                    "తీవ్ర రక్తస్రావం ప్రమాదం: యాంటీకోగ్యులెంట్ + ఆస్పిరిన్/NSAID",
                ),
                message=_localized_text(
                    language,
                    "Concurrent use of Warfarin/Acenocoumarol with Aspirin and/or NSAIDs markedly increases the risk of life-threatening GI or intracranial hemorrhage.",
                    "वारफारिन/एसिट्रोम के साथ एस्पिरिन या NSAID (ब्रूफेन/डाइक्लोफेनाक) लेने से जानलेवा आंतरिक रक्तस्राव का खतरा बहुत बढ़ जाता है।",
                    "వార్ఫారిన్/అసిట్రోమ్‌తో ఆస్పిరిన్ లేదా NSAID (బ్రూఫెన్/డైక్లోఫెనాక్) తీసుకోవడం వల్ల ప్రాణాంతక అంతర్గత రక్తస్రావం ప్రమాదం పెరుగుతుంది.",
                ),
                action=_localized_text(
                    language,
                    "Hold NSAIDs immediately, notify ER/physician urgently, and check INR/CBC for bleeding.",
                    "NSAID तुरंत रोकें, डॉक्टर/इमरजेंसी को तुरंत बताएं और INR/रक्तस्राव की जांच कराएं।",
                    "NSAID మందులను వెంటనే ఆపండి, అత్యవసర వైద్యుడికి తెలియజేయండి మరియు INR/రక్తస్రావం పరీక్షించండి.",
                ),
                matched_evidence=_ev(offending),
            )
        )

    # Rule DDI-2: Nitrates + PDE5 inhibitors (Sildenafil/Tadalafil) -> CRITICAL fatal hypotension
    active_nitrates = all_generics & NITRATES
    active_pde5 = all_generics & PDE5_INHIBITORS
    if active_nitrates and active_pde5:
        drug_interactions.append(
            ClinicalAlert(
                severity="CRITICAL",
                category="DRUG_INTERACTION",
                title=_localized_text(
                    language,
                    "FATAL INTERACTION: Nitrates + Sildenafil/PDE5 Inhibitor",
                    "जानलेवा ड्रग इंटरैक्शन: नाइट्रेट (Sorbitrate) + सिल्डेनाफिल (Suhagra/Viagra)",
                    "ప్రాణాంతక ఔషధ చర్య: నైట్రేట్ (Sorbitrate) + సిల్డెనాఫిల్ (Suhagra/Viagra)",
                ),
                message=_localized_text(
                    language,
                    "Combining Nitroglycerin/Sorbitrate with Sildenafil/Tadalafil causes profound, refractory hypotension, cardiovascular collapse, and death.",
                    "सॉर्बिट्रेट/नाइट्रोग्लिसरीन के साथ सिल्डेनाफिल (Suhagra/Viagra) लेने से ब्लड प्रेशर अचानक खतरनाक स्तर तक गिर सकता है और हृदय गति रुक सकती है।",
                    "సార్బిట్రేట్/నైట్రోగ్లిజరిన్‌తో సిల్డెనాఫిల్ (Suhagra/Viagra) కలపడం వల్ల రక్తపోటు ప్రాణాంతకంగా పడిపోయి గుండె ఆగిపోయే ప్రమాదం ఉంది.",
                ),
                action=_localized_text(
                    language,
                    "DO NOT administer nitrates within 24h of Sildenafil (48h of Tadalafil). Alert ER resuscitation team immediately!",
                    "सिल्डेनाफिल के 24 घंटे के भीतर नाइट्रेट बिल्कुल न दें। तुरंत इमरजेंसी टीम को सूचित करें!",
                    "సిల్డెనాఫిల్ తీసుకున్న 24 గంటలలోపు నైట్రేట్ ఇవ్వకూడదు. వెంటనే అత్యవసర వైద్య బృందానికి తెలియజేయండి!",
                ),
                matched_evidence=_ev(active_nitrates | active_pde5),
            )
        )

    # Rule DDI-3: Clopidogrel + Omeprazole/Esomeprazole -> HIGH reduced efficacy
    active_omep = all_generics & OMEPRAZOLE_CLASS
    if "clopidogrel" in all_generics and active_omep:
        drug_interactions.append(
            ClinicalAlert(
                severity="HIGH",
                category="DRUG_INTERACTION",
                title=_localized_text(
                    language,
                    "Reduced Antiplatelet Efficacy: Clopidogrel + Omeprazole",
                    "दवा का असर कम: क्लोपिडोग्रेल + ओमेप्राज़ोल",
                    "మందు ప్రభావం తగ్గుదల: క్లోపిడోగ్రెల్ + ఒమెప్రజోల్",
                ),
                message=_localized_text(
                    language,
                    "Omeprazole/Esomeprazole inhibits CYP2C19 activation of Clopidogrel, increasing risk of stent thrombosis or recurrent heart attack.",
                    "ओमेप्राज़ोल (Omez) क्लोपिडोग्रेल के असर को कम करता है, जिससे क्लॉट या हार्ट अटैक का खतरा बढ़ सकता है।",
                    "ఒమెప్రజోల్ (Omez) క్లోపిడోగ్రెల్ ప్రభావాన్ని తగ్గిస్తుంది, దీనివల్ల రక్తం గడ్డకట్టే ప్రమాదం పెరుగుతుంది.",
                ),
                action=_localized_text(
                    language,
                    "Ask physician to substitute Omeprazole with Pantoprazole (Pantocid).",
                    "डॉक्टर से ओमेप्राज़ोल के स्थान पर पैंटोप्राज़ोल (Pantocid) बदलने की सलाह लें।",
                    "వైద్యుడిని సంప్రదించి ఒమెప్రజోల్ బదులుగా పాంటోప్రజోల్ (Pantocid) వాడండి.",
                ),
                matched_evidence=_ev({"clopidogrel"} | active_omep),
            )
        )

    # Rule DDI-4: Duplicate Paracetamol (e.g. Dolo 650 + Crocin) -> HIGH overdose/hepatotoxicity
    paracetamol_sources = generic_to_originals.get("paracetamol", [])
    if len(paracetamol_sources) >= 2:
        drug_interactions.append(
            ClinicalAlert(
                severity="HIGH",
                category="DUPLICATE_THERAPY",
                title=_localized_text(
                    language,
                    "Duplicate Paracetamol / Acetaminophen Overdose Risk",
                    "डुप्लिकेट पैरासिटामोल: लिवर डैमेज/ओवरडोज़ का खतरा",
                    "డూప్లికేట్ పారాసెటమాల్: లివర్ దెబ్బతినే/ఓవర్‌డోస్ ప్రమాదం",
                ),
                message=_localized_text(
                    language,
                    f"Multiple paracetamol-containing brands detected ({', '.join(paracetamol_sources)}). Exceeding 4 g/day risks severe liver toxicity.",
                    f"एक से अधिक पैरासिटामोल ब्रांड पाए गए ({', '.join(paracetamol_sources)})। अधिक खुराक से गंभीर लिवर क्षति हो सकती है।",
                    f"ఒకటి కంటే ఎక్కువ పారాసెటమాల్ బ్రాండ్లు గుర్తించబడ్డాయి ({', '.join(paracetamol_sources)}). అధిక మోతాదు లివర్‌కు తీవ్ర హాని కలిగిస్తుంది.",
                ),
                action=_localized_text(
                    language,
                    "Stop duplicate brand immediately; keep only ONE paracetamol product and verify total daily dose.",
                    "डुप्लिकेट दवा तुरंत बंद करें; केवल एक ही पैरासिटामोल ब्रांड रखें।",
                    "డూప్లికేట్ బ్రాండ్‌ను వెంటనే ఆపివేసి, ఒకే పారాసెటమాల్ మందును మాత్రమే కొనసాగించండి.",
                ),
                matched_evidence=paracetamol_sources,
            )
        )

    # Rule DDI-5: Duplicate NSAIDs (2+ NSAIDs or Aspirin + NSAID without anticoag) -> HIGH GI/renal
    nsaid_entries = []
    for g in active_nsaids:
        nsaid_entries.extend(generic_to_originals.get(g, []))
    if len(nsaid_entries) >= 2 or (has_aspirin and len(nsaid_entries) >= 1 and not active_anticoags):
        ev_list = list(dict.fromkeys(nsaid_entries + (generic_to_originals.get("aspirin", []) if has_aspirin else [])))
        drug_interactions.append(
            ClinicalAlert(
                severity="HIGH",
                category="DUPLICATE_THERAPY",
                title=_localized_text(
                    language,
                    "Duplicate NSAID / Aspirin GI Bleeding & Kidney Risk",
                    "डुप्लिकेट NSAID: पेट में रक्तस्राव और किडनी का खतरा",
                    "డూప్లికేట్ NSAID: కడుపులో రక్తస్రావం మరియు కిడ్నీ ప్రమాదం",
                ),
                message=_localized_text(
                    language,
                    "Taking multiple NSAIDs or combining Ibuprofen/Diclofenac with Aspirin increases GI ulcer/bleeding risk and blunts Aspirin cardioprotection.",
                    "एक साथ कई NSAID या एस्पिरिन के साथ ब्रूफेन/वोवेरान लेने से पेट में अल्सर/रक्तस्राव और किडनी क्षति का खतरा बढ़ता है।",
                    "ఒకేసారి అనేక NSAIDలు లేదా ఆస్పిరిన్‌తో బ్రూఫెన్/వోవెరాన్ తీసుకోవడం వల్ల కడుపులో రక్తస్రావం మరియు కిడ్నీ ప్రమాదం పెరుగుతుంది.",
                ),
                action=_localized_text(
                    language,
                    "Review with clinician to eliminate duplicate NSAID therapy.",
                    "डुप्लिकेट दर्द निवारक दवा बंद करने के लिए डॉक्टर से परामर्श करें।",
                    "డూప్లికేట్ నొప్పి నివారణ మందులను ఆపడానికి వైద్యుడిని సంప్రదించండి.",
                ),
                matched_evidence=ev_list,
            )
        )

    # Rule DDI-6: Triple Whammy (ACEi/ARB + NSAID + Diuretic) -> HIGH AKI
    active_ace_arb = all_generics & ACEI_ARB
    active_diuretics = all_generics & DIURETICS
    if active_ace_arb and active_nsaids and active_diuretics:
        drug_interactions.append(
            ClinicalAlert(
                severity="HIGH",
                category="DRUG_INTERACTION",
                title=_localized_text(
                    language,
                    "Triple Whammy Nephrotoxicity (ACEi/ARB + NSAID + Diuretic)",
                    "किडनी पर गंभीर खतरा (ACEi/ARB + NSAID + Diuretic)",
                    "కిడ్నీ వైఫల్యం ప్రమాదం (ACEi/ARB + NSAID + Diuretic)",
                ),
                message=_localized_text(
                    language,
                    "Combining an ACEi/ARB, NSAID, and Diuretic sharply raises the risk of Acute Kidney Injury (AKI).",
                    "ब्लड प्रेशर की दवा (Telma/Ramipril), दर्द की दवा (NSAID) और डाइयूरेटिक (Lasix) एक साथ लेने से किडनी फेल होने का खतरा बढ़ता है।",
                    "బీపీ మందు (Telma/Ramipril), NSAID మరియు డైయూరెటిక్ (Lasix) కలిపి వాడటం వల్ల అక్యూట్ కిడ్నీ ఇంజురీ ప్రమాదం పెరుగుతుంది.",
                ),
                action=_localized_text(
                    language,
                    "Avoid NSAIDs and check serum creatinine / eGFR promptly.",
                    "NSAID से बचें और तुरंत सीरम क्रिएटिनिन/किडनी फंक्शन जांचें।",
                    "NSAIDలను నివారించి, వెంటనే సీరం క్రియాటినిన్ / eGFR పరీక్షించండి.",
                ),
                matched_evidence=_ev(active_ace_arb | active_nsaids | active_diuretics),
            )
        )

    # Rule DDI-7: SSRI + Tramadol -> HIGH Serotonin Syndrome
    active_ssris = all_generics & SSRIS
    if active_ssris and "tramadol" in all_generics:
        drug_interactions.append(
            ClinicalAlert(
                severity="HIGH",
                category="DRUG_INTERACTION",
                title=_localized_text(
                    language,
                    "Serotonin Syndrome & Seizure Risk: SSRI + Tramadol",
                    "सेरोटोनिन सिंड्रोम का खतरा: SSRI + ट्रामाडोल",
                    "సెరోటోనిన్ సిండ్రోమ్ ప్రమాదం: SSRI + ట్రామడాల్",
                ),
                message=_localized_text(
                    language,
                    "Co-administration of Tramadol with an SSRI increases risk of serotonin toxicity and seizures.",
                    "SSRI और ट्रामाडोल को साथ लेने से सेरोटोनिन सिंड्रोम और दौरे का खतरा बढ़ता है।",
                    "SSRI మరియు ట్రామడాల్ కలిపి తీసుకోవడం వల్ల సెరోటోనిన్ టాక్సిసిటీ మరియు ఫిట్స్ ప్రమాదం పెరుగుతుంది.",
                ),
                action=_localized_text(
                    language,
                    "Substitute Tramadol with a non-serotonergic analgesic under clinician supervision.",
                    "डॉक्टर की सलाह से ट्रामाडोल के स्थान पर सुरक्षित विकल्प चुनें।",
                    "వైద్యుడి పర్యవేక్షణలో ట్రామడాల్ బదులుగా సురక్షిత ప్రత్యామ్నాయాన్ని వాడండి.",
                ),
                matched_evidence=_ev(active_ssris | {"tramadol"}),
            )
        )

    # Rule DDI-8: Metformin + Elevated Creatinine (>= 1.5 mg/dL) -> HIGH Lactic Acidosis
    creatinine_val = _extract_creatinine_value(extracted, raw_text)
    if "metformin" in all_generics and creatinine_val is not None and creatinine_val >= 1.5:
        drug_interactions.append(
            ClinicalAlert(
                severity="HIGH",
                category="RENAL_CONTRAINDICATION",
                title=_localized_text(
                    language,
                    f"Metformin Renal Contraindication (Creatinine {creatinine_val} mg/dL)",
                    f"मेटफॉर्मिन किडनी चेतावनी (क्रिएटिनिन {creatinine_val} mg/dL)",
                    f"మెట్‌ఫార్మిన్ కిడ్నీ హెచ్చరిక (క్రియాటినిన్ {creatinine_val} mg/dL)",
                ),
                message=_localized_text(
                    language,
                    f"Elevated serum creatinine ({creatinine_val} mg/dL) with Metformin carries a high risk of life-threatening lactic acidosis.",
                    f"बढ़े हुए सीरम क्रिएटिनिन ({creatinine_val} mg/dL) में मेटफॉर्मिन (Glycomet) लेने से खतरनाक लैक्टिक एसिडोसिस का जोखिम होता है।",
                    f"అధిక సీరం క్రియాటినిన్ ({creatinine_val} mg/dL) ఉన్నప్పుడు మెట్‌ఫార్మిన్ (Glycomet) తీసుకోవడం వల్ల ప్రాణాంతక లాక్టిక్ అసిడోసిస్ ప్రమాదం ఉంది.",
                ),
                action=_localized_text(
                    language,
                    "Hold Metformin immediately and consult physician for eGFR assessment and renal-safe glucose control.",
                    "मेटफॉर्मिन तुरंत रोकें और डॉक्टर से eGFR जांच व सुरक्षित शुगर दवा पर सलाह लें।",
                    "మెట్‌ఫార్మిన్‌ను వెంటనే ఆపి, eGFR పరీక్ష మరియు కిడ్నీకి సురక్షితమైన షుగర్ మందు కోసం వైద్యుడిని సంప్రదించండి.",
                ),
                matched_evidence=_ev({"metformin"}) + [f"Serum Creatinine: {creatinine_val} mg/dL"],
            )
        )

    # --- 2. ALLERGY CROSS-REACTIVITY ---
    for allergy in extracted.allergies:
        sub_l = allergy.substance.lower()
        matched_drugs: Set[str] = set()
        cross_reason = ""

        # Penicillin cross-reactivity
        if any(k in sub_l for k in ("penicillin", "amoxicillin", "ampicillin", "beta-lactam", "augmentin")):
            overlap = all_generics & PENICILLINS
            if overlap:
                matched_drugs |= overlap
                cross_reason = "Penicillin / beta-lactam cross-reactivity"

        # Sulfa cross-reactivity
        if any(k in sub_l for k in ("sulfa", "sulfonamide", "sulfamethoxazole", "bactrim", "septran")):
            overlap = all_generics & SULFONAMIDES
            if overlap:
                matched_drugs |= overlap
                cross_reason = "Sulfonamide cross-reactivity"

        # Aspirin / NSAID cross-reactivity
        if any(k in sub_l for k in ("aspirin", "nsaid", "ibuprofen", "diclofenac", "naproxen")):
            overlap = all_generics & (NSAIDS | {"aspirin"})
            if overlap:
                matched_drugs |= overlap
                cross_reason = "Aspirin / NSAID cross-reactivity"

        # Direct substance match
        for med in extracted.medications:
            if sub_l and (sub_l in med.name.lower() or sub_l in med.generic_name.lower()):
                gens, _ = normalize_medication_name(med.name, med.generic_name)
                matched_drugs.update(gens)
                if not cross_reason:
                    cross_reason = "Direct allergen match"

        if matched_drugs:
            drug_labels = _ev(matched_drugs)
            allergy_conflicts.append(
                ClinicalAlert(
                    severity="CRITICAL",
                    category="ALLERGY_CONFLICT",
                    title=_localized_text(
                        language,
                        f"CRITICAL ALLERGY CONFLICT: {allergy.substance} vs {', '.join(drug_labels)}",
                        f"गंभीर एलर्जी टकराव: {allergy.substance} बनाम {', '.join(drug_labels)}",
                        f"తీవ్ర అలెర్జీ విరుద్ధం: {allergy.substance} vs {', '.join(drug_labels)}",
                    ),
                    message=_localized_text(
                        language,
                        f"Patient has documented {allergy.substance} allergy ({allergy.reaction or 'reported reaction'}). Prescribed {', '.join(drug_labels)} triggers {cross_reason} — high risk of anaphylaxis.",
                        f"मरीज को {allergy.substance} से एलर्जी है। लिखी गई दवा {', '.join(drug_labels)} से गंभीर एलर्जी/एनाफिलेक्सिस का खतरा है।",
                        f"రోగికి {allergy.substance} అలెర్జీ ఉంది. రాసిన మందు {', '.join(drug_labels)} తీవ్రమైన అలెర్జీ/అనాఫిలాక్సిస్ ప్రమాదాన్ని కలిగిస్తుంది.",
                    ),
                    action=_localized_text(
                        language,
                        "DO NOT administer this medication. Alert prescribing clinician immediately for a safe non-cross-reactive alternative.",
                        "यह दवा बिल्कुल न दें। सुरक्षित विकल्प के लिए तुरंत डॉक्टर को सूचित करें।",
                        "ఈ మందును అస్సలు ఇవ్వకండి. సురక్షితమైన ప్రత్యామ్నాయ మందు కోసం వెంటనే వైద్యుడికి తెలియజేయండి.",
                    ),
                    matched_evidence=[f"Allergy: {allergy.substance}"] + drug_labels,
                )
            )

    # --- 3. RED-FLAG SYMPTOMS & VITALS (EN + HI + TE) ---
    combined_text_parts = [
        raw_text or "",
        extracted.chief_complaint or "",
        " ".join(s.description for s in extracted.symptoms),
        " ".join(f"{v.name} {v.value} {v.unit}" for v in extracted.vitals_and_labs),
    ]
    combined = " ".join(combined_text_parts)
    combined_l = combined.lower()

    # 3a. Acute Coronary Syndrome / Chest Pain + Radiation/Sweating
    chest_pain_patterns = [
        r"chest\s*pain", r"chest\s*tightness", r"chest\s*pressure", r"crushing\s*chest",
        r"सीने\s*में\s*(?:तेज\s*)?दर्द", r"छाती\s*में\s*दर्द", r"seene\s*mein\s*dard", r"chhati\s*mein\s*dard",
        r"ఛాతీ\s*నొప్పి", r"గుండె\s*నొప్పి", r"chaati\s*noppi", r"gunde\s*noppi",
    ]
    radiation_sweat_patterns = [
        r"left\s*arm", r"jaw", r"sweat", r"diaphoresis", r"clammy",
        r"बाएं\s*हाथ", r"बायें\s*हाथ", r"पसीना", r"baayen\s*haath", r"paseena", r"pasina",
        r"ఎడమ\s*చేయి", r"చెమట", r"edama\s*cheyi", r"chemata",
    ]
    has_chest_pain = any(re.search(p, combined_l) for p in chest_pain_patterns)
    has_rad_sweat = any(re.search(p, combined_l) for p in radiation_sweat_patterns)
    if has_chest_pain:
        ev = ["Chest pain / tightness detected"]
        if has_rad_sweat:
            ev.append("Associated radiation (left arm/jaw) or profuse sweating")
        red_flags.append(
            ClinicalAlert(
                severity="CRITICAL",
                category="RED_FLAG_SYMPTOM",
                title=_localized_text(
                    language,
                    "RED FLAG: Possible Acute Coronary Syndrome / Heart Attack",
                    "रेड फ्लैग: संभावित हार्ट अटैक / एक्यूट कोरोनरी सिंड्रोम",
                    "రెడ్ ఫ్లాగ్: గుండెపోటు / అక్యూట్ కరోనరీ సిండ్రోమ్ అనుమానం",
                ),
                message=_localized_text(
                    language,
                    "Acute chest pain" + (" with arm/jaw radiation or sweating" if has_rad_sweat else "") + " requires immediate emergency cardiac evaluation (ECG + Troponin within 10 minutes).",
                    "सीने में तेज दर्द (बाएं हाथ में दर्द/पसीने के साथ) संभावित हार्ट अटैक का संकेत है। तुरंत इमरजेंसी ECG और कार्डियक जांच आवश्यक है।",
                    "ఛాతీ నొప్పి (ఎడమ చేతికి పాకడం/చెమటలతో) గుండెపోటుకు సంకేతం కావచ్చు. వెంటనే అత్యవసర ECG మరియు గుండె పరీక్ష అవసరం.",
                ),
                action=_localized_text(
                    language,
                    "Call emergency ambulance (108 / 112) immediately. Keep patient at rest; do NOT drive self.",
                    "तुरंत एम्बुलेंस (108 / 112) बुलाएं। मरीज को आराम की स्थिति में रखें।",
                    "వెంటనే అత్యవసర అంబులెన్స్ (108 / 112) కు కాల్ చేయండి. రోగిని విశ్రాంతిగా ఉంచండి.",
                ),
                matched_evidence=ev,
            )
        )

    # 3b. Stroke FAST
    stroke_patterns = [
        r"facial\s*droop", r"face\s*droop", r"slurred\s*speech", r"arm\s*weakness", r"one[\s-]sided\s*weakness", r"hemiparesis", r"\bstroke\b",
        r"चेहरा\s*टेढ़ा", r"बोलने\s*में\s*दिक्कत", r"लकवा", r"chehra\s*tedha", r"lakwa",
        r"ముఖం\s*వంకర", r"మాట\s*తడబాటు", r"పక్షవాతం", r"pakshavatam",
    ]
    if any(re.search(p, combined_l) for p in stroke_patterns):
        red_flags.append(
            ClinicalAlert(
                severity="CRITICAL",
                category="RED_FLAG_SYMPTOM",
                title=_localized_text(
                    language,
                    "RED FLAG: Possible Acute Stroke (FAST Positive)",
                    "रेड फ्लैग: संभावित स्ट्रोक (लकवा)",
                    "రెడ్ ఫ్లాగ్: అక్యూట్ స్ట్రోక్ (పక్షవాతం) అనుమానం",
                ),
                message=_localized_text(
                    language,
                    "Sudden neurological deficit (facial droop, slurred speech, or unilateral weakness) requires immediate CT brain and stroke team activation.",
                    "चेहरा टेढ़ा होना, बोलने में दिक्कत या एक तरफ कमजोरी स्ट्रोक के संकेत हैं। तुरंत इमरजेंसी स्ट्रोक सेंटर जाएं।",
                    "ముఖం వంకరపోవడం, మాట తడబాటు లేదా ఒక వైపు బలహీనత స్ట్రోక్ లక్షణాలు. వెంటనే అత్యవసర CT స్కాన్ అవసరం.",
                ),
                action=_localized_text(
                    language,
                    "Note exact 'last known well' time and call 108 / 112 immediately.",
                    "लक्षण शुरू होने का सही समय नोट करें और तुरंत 108 / 112 पर कॉल करें।",
                    "లక్షణాలు ప్రారంభమైన సమయాన్ని గుర్తుంచుకుని వెంటనే 108 / 112 కు కాల్ చేయండి.",
                ),
                matched_evidence=["FAST neurological red flag detected"],
            )
        )

    # 3c. Anaphylaxis / Airway swelling
    anaphylaxis_patterns = [
        r"throat\s*swelling", r"tongue\s*swelling", r"anaphylaxis", r"stridor", r"lips?\s*swelling",
        r"गले\s*में\s*सूजन", r"गला\s*बंद", r"gale\s*mein\s*sujan",
        r"గొంతు\s*వాపు", r"నాలుక\s*వాపు", r"gonthu\s*vaapu",
    ]
    if any(re.search(p, combined_l) for p in anaphylaxis_patterns):
        red_flags.append(
            ClinicalAlert(
                severity="CRITICAL",
                category="RED_FLAG_SYMPTOM",
                title=_localized_text(
                    language,
                    "RED FLAG: Possible Anaphylaxis / Airway Compromise",
                    "रेड फ्लैग: संभावित एनाफिलेक्सिस / श्वास मार्ग अवरोध",
                    "రెడ్ ఫ్లాగ్: అనాఫిలాక్సిస్ / శ్వాసనాళం వాపు అనుమానం",
                ),
                message=_localized_text(
                    language,
                    "Throat or tongue swelling indicates imminent airway compromise requiring emergency intramuscular epinephrine and airway support.",
                    "गले या जीभ में सूजन जानलेवा एलर्जी (एनाफिलेक्सिस) का संकेत है।",
                    "గొంతు లేదా నాలుక వాపు ప్రాణాంతక అలెర్జీ (అనాఫిలాక్సిస్) కు సంకేతం.",
                ),
                action=_localized_text(
                    language,
                    "Call 108 / 112 immediately and prepare for emergency airway/epinephrine intervention.",
                    "तुरंत 108 / 112 पर कॉल करें और इमरजेंसी अस्पताल जाएं।",
                    "వెంటనే 108 / 112 కు కాల్ చేసి అత్యవసర చికిత్స పొందండి.",
                ),
                matched_evidence=["Airway/throat swelling symptom detected"],
            )
        )

    # 3d. Severe dyspnea / Hypoxia (SpO2 < 92%)
    dyspnea_patterns = [
        r"severe\s*shortness\s*of\s*breath", r"can'?t\s*breathe", r"difficulty\s*breathing", r"gasping", r"breathless",
        r"सांस\s*लेने\s*में\s*(?:बहुत\s*)?दिक्कत", r"सांस\s*फूल", r"saans\s*lene\s*mein\s*dikkat",
        r"శ్వాస\s*తీసుకోవడంలో\s*ఇబ్బంది", r"ఊపిరి\s*ఆడటం\s*లేదు", r"oopiri\s*aadatam\s*ledu",
    ]
    spo2_vals = _extract_spo2_values(extracted, raw_text)
    low_spo2 = [(v, ev) for v, ev in spo2_vals if v < 92]
    has_dyspnea = any(re.search(p, combined_l) for p in dyspnea_patterns)
    if low_spo2 or has_dyspnea:
        ev = [e for _, e in low_spo2]
        if has_dyspnea:
            ev.append("Severe dyspnea / breathing difficulty reported")
        red_flags.append(
            ClinicalAlert(
                severity="CRITICAL",
                category="RED_FLAG_VITAL" if low_spo2 else "RED_FLAG_SYMPTOM",
                title=_localized_text(
                    language,
                    "RED FLAG: Respiratory Distress / Hypoxia",
                    "रेड फ्लैग: गंभीर श्वास संकट / कम ऑक्सीजन (Hypoxia)",
                    "రెడ్ ఫ్లాగ్: తీవ్ర శ్వాస ఇబ్బంది / తక్కువ ఆక్సిజన్ (Hypoxia)",
                ),
                message=_localized_text(
                    language,
                    "Low oxygen saturation (SpO2 < 92%) or severe breathing difficulty requires immediate supplemental oxygen and emergency evaluation.",
                    "कम ऑक्सीजन (SpO2 < 92%) या सांस लेने में गंभीर दिक्कत के लिए तुरंत ऑक्सीजन और इमरजेंसी जांच आवश्यक है।",
                    "తక్కువ ఆక్సిజన్ (SpO2 < 92%) లేదా తీవ్ర శ్వాస ఇబ్బందికి వెంటనే ఆక్సిజన్ మరియు అత్యవసర చికిత్స అవసరం.",
                ),
                action=_localized_text(
                    language,
                    "Sit patient upright, call 108 / 112 immediately, and administer oxygen if available.",
                    "मरीज को सीधा बैठाएं और तुरंत 108 / 112 एम्बुलेंस बुलाएं।",
                    "రోగిని నిటారుగా కూర్చోబెట్టి, వెంటనే 108 / 112 కు కాల్ చేయండి.",
                ),
                matched_evidence=ev,
            )
        )

    # 3e. Blood Pressure red flags: Hypertensive crisis (>=180/120) or Hypotension (<90/60)
    for sbp, dbp, ev in _extract_bp_values(extracted, raw_text):
        if sbp >= 180 or dbp >= 120:
            red_flags.append(
                ClinicalAlert(
                    severity="CRITICAL",
                    category="RED_FLAG_VITAL",
                    title=_localized_text(
                        language,
                        f"RED FLAG: Hypertensive Crisis ({sbp}/{dbp} mmHg)",
                        f"रेड फ्लैग: अत्यधिक हाई बीपी / हाइपरटेंसिव क्राइसिस ({sbp}/{dbp} mmHg)",
                        f"రెడ్ ఫ్లాగ్: అత్యధిక రక్తపోటు / హైపర్‌టెన్సివ్ క్రైసిస్ ({sbp}/{dbp} mmHg)",
                    ),
                    message=_localized_text(
                        language,
                        f"Blood pressure {sbp}/{dbp} mmHg exceeds the hypertensive crisis threshold (>=180/120 mmHg), risking stroke, myocardial infarction, or end-organ damage.",
                        f"ब्लड प्रेशर {sbp}/{dbp} mmHg खतरनाक स्तर (>=180/120) से ऊपर है, जिससे स्ट्रोक या हार्ट अटैक का गंभीर खतरा है।",
                        f"రక్తపోటు {sbp}/{dbp} mmHg ప్రమాదకర స్థాయి (>=180/120) కంటే ఎక్కువగా ఉంది, ఇది స్ట్రోక్ లేదా గుండెపోటుకు దారితీయవచ్చు.",
                    ),
                    action=_localized_text(
                        language,
                        "Urgent ER evaluation required for controlled IV/monitored BP reduction and end-organ screening.",
                        "तुरंत इमरजेंसी विभाग में जाकर डॉक्टर की निगरानी में बीपी नियंत्रित कराएं।",
                        "వైద్య పర్యవేక్షణలో బీపీని నియంత్రించడానికి వెంటనే అత్యవసర విభాగానికి వెళ్ళండి.",
                    ),
                    matched_evidence=[ev],
                )
            )
        elif sbp < 90 or dbp < 60:
            red_flags.append(
                ClinicalAlert(
                    severity="CRITICAL",
                    category="RED_FLAG_VITAL",
                    title=_localized_text(
                        language,
                        f"RED FLAG: Hypotension / Possible Shock ({sbp}/{dbp} mmHg)",
                        f"रेड फ्लैग: खतरनाक लो बीपी / शॉक ({sbp}/{dbp} mmHg)",
                        f"రెడ్ ఫ్లాగ్: తీవ్ర తక్కువ రక్తపోటు / షాక్ ({sbp}/{dbp} mmHg)",
                    ),
                    message=_localized_text(
                        language,
                        f"Blood pressure {sbp}/{dbp} mmHg indicates significant hypotension with risk of organ hypoperfusion.",
                        f"ब्लड प्रेशर {sbp}/{dbp} mmHg बहुत कम है, जो शॉक का संकेत हो सकता है।",
                        f"రక్తపోటు {sbp}/{dbp} mmHg చాలా తక్కువగా ఉంది, ఇది షాక్‌కు సంకేతం కావచ్చు.",
                    ),
                    action=_localized_text(
                        language,
                        "Lay patient flat, elevate legs if tolerated, and seek immediate emergency care (108 / 112).",
                        "मरीज को सीधा लिटाएं और तुरंत इमरजेंसी सहायता (108 / 112) बुलाएं।",
                        "రోగిని పడుకోబెట్టి వెంటనే అత్యవసర సహాయం (108 / 112) పొందండి.",
                    ),
                    matched_evidence=[ev],
                )
            )

    # 3f. Severe fever (>= 103°F)
    for temp_f, ev in _extract_temp_f(extracted, raw_text):
        if temp_f >= 103.0:
            red_flags.append(
                ClinicalAlert(
                    severity="HIGH",
                    category="RED_FLAG_VITAL",
                    title=_localized_text(
                        language,
                        f"High-Grade Fever ({ev})",
                        f"तेज बुखार ({ev})",
                        f"తీవ్రమైన జ్వరం ({ev})",
                    ),
                    message=_localized_text(
                        language,
                        "High-grade fever (>=103°F / 39.4°C) requires prompt medical evaluation for severe infection or sepsis.",
                        "तेज बुखार (>=103°F) गंभीर संक्रमण का संकेत हो सकता है। तुरंत डॉक्टर से जांच कराएं।",
                        "అధిక జ్వరం (>=103°F) తీవ్రమైన ఇన్ఫెక్షన్‌కు సంకేతం కావచ్చు. వెంటనే వైద్య పరీక్ష చేయించుకోండి.",
                    ),
                    action=_localized_text(
                        language,
                        "Seek prompt clinical assessment and maintain hydration.",
                        "तुरंत डॉक्टर को दिखाएं और शरीर में पानी की कमी न होने दें।",
                        "వెంటనే వైద్యుడిని సంప్రదించి తగినంత ద్రవాలు తీసుకోండి.",
                    ),
                    matched_evidence=[ev],
                )
            )

    # Aggregate severity counts & triage level
    all_alerts = drug_interactions + allergy_conflicts + red_flags
    critical_count = sum(1 for a in all_alerts if a.severity == "CRITICAL")
    high_count = sum(1 for a in all_alerts if a.severity == "HIGH")

    if critical_count > 0:
        triage_level: TriageLevel = "RED_IMMEDIATE"
    elif high_count > 0:
        triage_level = "ORANGE_URGENT"
    elif len(all_alerts) > 0:
        triage_level = "YELLOW_DELAYED"
    else:
        triage_level = "GREEN_STANDARD"

    return SafetyEngineResult(
        triage_level=triage_level,
        drug_interactions=drug_interactions,
        allergy_conflicts=allergy_conflicts,
        red_flags=red_flags,
        normalized_medications=normalized_meds,
        total_alerts=len(all_alerts),
        critical_count=critical_count,
        high_count=high_count,
    )
