"""Brand-to-generic drug catalogue (Indian and global brands) and the drug classes the safety rules use.

Pure data plus a deterministic lookup: no network, no model. Extend BRAND_TO_GENERICS to support more brands.
"""

from __future__ import annotations

import re

# Brand / alias -> (list of generic active ingredients, drug class)
BRAND_TO_GENERICS: dict[str, tuple[list[str], str]] = {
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


_BRANDS_BY_LENGTH = sorted(BRAND_TO_GENERICS.items(), key=lambda kv: -len(kv[0]))


def _lookup_brand(cleaned: str) -> list[tuple[list[str], str]]:
    """Match a cleaned medication string to brand entries: exact, then per-token, then longest substring."""
    if cleaned in BRAND_TO_GENERICS:
        return [BRAND_TO_GENERICS[cleaned]]
    token_hits = [BRAND_TO_GENERICS[tok] for tok in cleaned.split() if tok in BRAND_TO_GENERICS]
    if token_hits:
        return token_hits
    # Longest keys first to avoid partial collisions like 'pan' in 'pantoprazole'
    for key, entry in _BRANDS_BY_LENGTH:
        if len(key) >= 4 and key in cleaned:
            return [entry]
    return []


def normalize_medication_name(raw_name: str, existing_generic: str = "") -> tuple[list[str], str]:
    """Normalize a brand or generic medication string into generic active ingredient(s) and drug class."""
    found_generics: list[str] = []
    found_class = ""
    for text in (raw_name or "", existing_generic or ""):
        cleaned = re.sub(r"[^a-zA-Z\s]", " ", text.lower()).strip()
        if not cleaned:
            continue
        for gens, dclass in _lookup_brand(cleaned):
            found_generics.extend(g for g in gens if g not in found_generics)
            found_class = found_class or dclass

    if not found_generics:
        found_generics = [(existing_generic or raw_name or "unknown").strip().lower()]
    return found_generics, found_class
