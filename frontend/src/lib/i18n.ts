import { EXTRA_TRANSLATIONS } from "./i18n-extra";
import type { SupportedLanguage } from "./types";

/** Every supported language, in switcher order: code, native name, English name. */
export const LANGUAGE_OPTIONS: { code: SupportedLanguage; native: string; english: string }[] = [
  { code: "en", native: "English", english: "English" },
  { code: "hi", native: "हिन्दी", english: "Hindi" },
  { code: "te", native: "తెలుగు", english: "Telugu" },
  { code: "ta", native: "தமிழ்", english: "Tamil" },
  { code: "kn", native: "ಕನ್ನಡ", english: "Kannada" },
  { code: "ml", native: "മലയാളം", english: "Malayalam" },
  { code: "mr", native: "मराठी", english: "Marathi" },
  { code: "bn", native: "বাংলা", english: "Bengali" },
  { code: "gu", native: "ગુજરાતી", english: "Gujarati" },
];

export function languageLabel(code: string): string {
  return LANGUAGE_OPTIONS.find((o) => o.code === code)?.native ?? code;
}

export const TRANSLATIONS = {
  en: {
    appTitle: "MedBridge",
    appSubtitle: "From Chaos to Action · The Gemini Life Bridge",
    skipToMain: "Skip to main content",
    privacyBadge: "Private · Nothing saved unless you choose",
    healthChecking: "Checking system…",
    healthGeminiLive: "Gemini Live · Ready",
    healthDemoReady: "Demo Ready · Offline Fallback",
    healthUnavailable: "Service Offline",
    themeToggleLabel: "Toggle light or dark theme",

    step1Short: "1. Intake",
    step1Title: "Messy Input Intake",
    step1Desc:
      "Combine handwritten prescriptions, lab reports, voice notes, or panicked messages in English or 8 Indian languages.",
    step2Short: "2. 5-Layer Verify",
    step2Title: "5-Layer Verification Gate",
    step2Desc:
      "Review AI-extracted facts, exact source quotes, independent auditor score, and deterministic safety alerts before unlocking actions.",
    step3Short: "3. Verified Actions",
    step3Title: "Verified Clinical Actions",
    step3Desc:
      "Human-confirmed ER handoff, red-flag alerts, medication checklist, and QR emergency health card.",

    demoSectionTitle: "One-Click Clinical Demo Cases",
    demoSectionHint:
      "Select a realistic multilingual emergency scenario to run the 5-layer pipeline immediately.",
    demoLoading: "Loading demo scenarios…",
    demoRunBtn: "Load & Analyze",
    demoUnavailable: "Could not load demo cases. Ensure the backend server is running.",

    uploadTitle: "Prescription / Lab Report Photos or PDFs",
    uploadDropText: "Drag & drop files here, or",
    uploadBrowseBtn: "Browse Files",
    uploadLimits: "Up to 3 files · Max 5 MB each · JPG, PNG, WEBP, PDF",
    uploadMaxError: "Maximum 3 files allowed. Remove a file to add another.",
    uploadSizeError: "{name} exceeds the 5 MB limit.",
    uploadTypeError: "{name} is not a supported image or PDF format.",
    removeFile: "Remove file",

    voiceTitle: "Voice Note Recorder",
    voiceStart: "Start Recording",
    voiceStop: "Stop Recording",
    voiceClear: "Clear Audio",
    voiceReady: "Record spoken symptoms or medication list in your language.",
    voiceRecording: "Recording in progress…",
    voiceRecorded: "Voice note attached ({duration}).",
    voiceDenied:
      "Microphone access was denied or unavailable. You can still type notes or upload files.",
    voiceUnsupported:
      "Voice recording is not supported in this browser. You can type notes or upload files.",

    notesTitle: "Messy Notes / Messages",
    notesPlaceholder:
      "Paste WhatsApp messages, describe symptoms, list medicines (e.g., Ecosprin, Dolo 650, Augmentin), allergies, or vitals in English, हिन्दी, or తెలుగు…",
    analyzeBtn: "Analyze & Run 5-Layer Verification",
    clearInputBtn: "Clear Inputs",
    inputRequiredError:
      "Please enter medical notes, upload a prescription/lab file, record a voice note, or choose a demo case.",

    loadingStage1: "Running Gemini Pass 1: Extracting structured clinical facts with source quotes…",
    loadingStage2: "Running Layer 2 & 3: Grounding quotes & independent Gemini Auditor verification…",
    loadingStage3: "Running Layer 4: Deterministic Indian/global drug, allergy & red-flag safety engine…",

    matrixTitle: "5-Layer Verification Matrix",
    layer1Name: "Layer 1: Pydantic Schema",
    layer2Name: "Layer 2: Quote Grounding",
    layer3Name: "Layer 3: Gemini Auditor",
    layer4Name: "Layer 4: Clinical Rules",
    layer5Name: "Layer 5: Human Gate",
    statusPass: "VERIFIED",
    statusWarn: "REVIEW NEEDED",
    statusCritical: "CRITICAL ALERT",
    statusLocked: "LOCKED",
    statusConfirmed: "CONFIRMED",
    factsGrounded: "{grounded} / {total} facts grounded",
    trustScoreLabel: "Trust Score: {score}%",
    auditorDiscrepancies: "Auditor Discrepancies",
    auditorMissing: "Missing Critical Info",
    modeLive: "Live Gemini Pipeline",
    modeDemo: "Demo Fallback Mode",

    safetyPreviewTitle: "Deterministic Clinical Safety Findings",
    noSafetyIssues: "No critical drug interactions, allergy conflicts, or red-flag triggers detected.",

    reviewTitle: "Extracted Facts & Source-Quote Verification",
    reviewHint:
      "Every fact is linked to its exact source quote. Edit or remove any medication or allergy before confirming—safety rules will re-run automatically.",
    patientInfoTitle: "Patient & Chief Complaint",
    fieldPatientName: "Patient Name",
    fieldAgeSex: "Age / Sex",
    fieldBloodGroup: "Blood Group",
    fieldEmergencyContact: "Emergency Contact",
    fieldChiefComplaint: "Chief Complaint",
    notProvided: "Not specified",
    sourceQuoteLabel: "Source Quote",
    ungroundedBadge: "Ungrounded",

    medicationsTitle: "Medications",
    addMedicationBtn: "Add Medication",
    medNamePlaceholder: "Medicine name",
    medDosePlaceholder: "Dose (e.g., 75mg)",
    medFreqPlaceholder: "Frequency (e.g., OD)",
    allergiesTitle: "Allergies",
    addAllergyBtn: "Add Allergy",
    allergyNamePlaceholder: "Allergen (e.g., Penicillin)",
    allergyReactionPlaceholder: "Reaction (e.g., Rash)",
    conditionsTitle: "Medical Conditions",
    vitalsLabsTitle: "Vitals & Lab Results",
    symptomsTitle: "Reported Symptoms",
    noneExtracted: "None extracted",
    removeItem: "Remove",
    analysisLangNotice: "These alerts were generated in {lang}. Re-run the analysis to regenerate them in the current language; the confirmed ER handoff will use the current language.",

    gateBannerTitle: "Outputs Locked Until Verified",
    gateBannerDesc:
      "MedBridge never generates unverified ER handoffs or emergency cards. Review all extracted facts, source quotes, and clinical alerts above.",
    gateCheckboxLabel: "I have reviewed the extracted facts, source quotes, and clinical alerts",
    confirmBtn: "Confirm & Unlock Verified Actions",
    confirmingBtn: "Re-running safety check & unlocking…",
    backToIntakeBtn: "Back to Input",

    verifiedBannerTitle: "Verified & Unlocked",
    verifiedAtLabel: "Confirmed (UTC):",
    printBtn: "Print 1-Page Summary",
    wipeBtn: "Start New Case (Wipe Memory)",

    tabAlerts: "Red-Flag Alerts",
    tabHandoff: "ER Handoff (SBAR)",
    tabChecklist: "Med & Allergy Checklist",
    tabQrCard: "QR Health Card",

    emergencyCalloutTitle: "Medical Emergency? Call 108 / 112 Immediately",
    emergencyCalloutDesc:
      "Do not delay emergency care while reviewing digital summaries. Show the ER Handoff and QR Card directly to the triage nurse or paramedic.",
    triageLevelLabel: "Triage Level",
    immediateActionLabel: "Immediate Action",
    noRedFlagsAction:
      "No immediate life-threatening red flags detected. Continue standard clinical evaluation.",

    sbarSituation: "S — Situation",
    sbarBackground: "B — Background",
    sbarAssessment: "A — Assessment",
    sbarRecommendation: "R — Recommendation",
    copySummaryBtn: "Copy Summary",
    copiedFeedback: "Copied to clipboard!",
    saveCaseTitle: "Save a handoff link (optional)",
    saveCaseHint: "Keeps this verified handoff for 24 hours behind a private link the ER team can open. Nothing is saved unless you press Save.",
    saveCaseBtn: "Save handoff link",
    savingCase: "Saving…",
    caseSavedTitle: "Handoff link saved",
    caseExpires: "Expires {time}",
    copyLinkBtn: "Copy link",
    deleteCaseBtn: "Delete now",
    caseDeletedToast: "Saved handoff deleted.",
    recentCasesTitle: "Recent cases on this device",
    recentCasesHint: "Only the links are kept in this browser. Open or forget them any time.",
    openCaseBtn: "Open",
    forgetCaseBtn: "Forget",
    caseLoadFailed: "This handoff link has expired or was deleted.",
    storedInFirestore: "Stored in Google Cloud Firestore · deletes itself automatically",
    storedInMemory: "Stored in server memory · deletes itself automatically",

    checklistHint: "Check off items as you verify them with the clinician or pharmacist.",
    checklistProgress: "{done} of {total} verified",

    qrCardHeader: "EMERGENCY MEDICAL CARD",
    qrCardVerified: "HUMAN-VERIFIED · STATELESS",
    qrCardScanHint: "Scan for instant offline triage summary",
    qrBloodGroup: "Blood Group",
    qrAllergies: "Allergies",
    qrMedications: "Active Meds",
    qrCriticalAlerts: "Critical Alerts",
    qrEmergencyContact: "ICE Contact",
    downloadSvgBtn: "Download QR SVG",
    printCardBtn: "Print Card",

    disclaimerDefault:
      "Clinical Decision Support Only: MedBridge organizes information and checks known safety rules. It does not replace a licensed physician or emergency medical services.",
    statelessNotice:
      "Zero-storage guarantee: processed strictly in RAM and never saved to disk or any database.",
    callEmergencyBtn: "Call 112 now",
    callAmbulanceLabel: "Call 108 ambulance",
    memoryWipedToast: "All session data wiped from browser memory.",
  },

  hi: {
    appTitle: "MedBridge",
    appSubtitle: "अव्यवस्था से त्वरित कार्रवाई · The Gemini Life Bridge",
    skipToMain: "मुख्य सामग्री पर जाएं",
    privacyBadge: "निजी · आपकी मर्ज़ी के बिना कुछ सेव नहीं",
    healthChecking: "सिस्टम जाँच रहे हैं…",
    healthGeminiLive: "Gemini लाइव · तैयार",
    healthDemoReady: "डेमो तैयार · ऑफ़लाइन मोड",
    healthUnavailable: "सेवा उपलब्ध नहीं",
    themeToggleLabel: "लाइट या डार्क थीम बदलें",

    step1Short: "1. इनपुट",
    step1Title: "मेडिकल जानकारी दर्ज करें",
    step1Desc:
      "हाथ से लिखे प्रिस्क्रिप्शन, लैब रिपोर्ट, वॉइस नोट या आपातकालीन संदेश अंग्रेज़ी, हिन्दी या तेलुगु में जोड़ें।",
    step2Short: "2. 5-लेयर सत्यापन",
    step2Title: "5-लेयर सत्यापन गेट",
    step2Desc:
      "कार्रवाई अनलॉक करने से पहले निकाले गए तथ्यों, स्रोत उद्धरण, ऑडिटर स्कोर और सुरक्षा अलर्ट की समीक्षा करें।",
    step3Short: "3. सत्यापित कार्रवाई",
    step3Title: "सत्यापित क्लिनिकल आउटपुट",
    step3Desc: "मानव-सत्यापित ER हैंडऑफ़, रेड-फ़्लैग अलर्ट, दवा चेकलिस्ट और QR इमरजेंसी हेल्थ कार्ड।",

    demoSectionTitle: "वन-क्लिक क्लिनिकल डेमो केस",
    demoSectionHint: "5-लेयर पाइपलाइन तुरंत चलाने के लिए कोई भी बहुभाषी आपातकालीन परिदृश्य चुनें।",
    demoLoading: "डेमो केस लोड हो रहे हैं…",
    demoRunBtn: "लोड और विश्लेषण करें",
    demoUnavailable: "डेमो केस लोड नहीं हो सके। कृपया सुनिश्चित करें कि सर्वर चल रहा है।",

    uploadTitle: "प्रिस्क्रिप्शन / लैब रिपोर्ट फ़ोटो या PDF",
    uploadDropText: "फ़ाइलें यहाँ खींचें और छोड़ें, या",
    uploadBrowseBtn: "फ़ाइल चुनें",
    uploadLimits: "अधिकतम 3 फ़ाइलें · 5 MB प्रति फ़ाइल · JPG, PNG, WEBP, PDF",
    uploadMaxError: "अधिकतम 3 फ़ाइलें ही जोड़ सकते हैं।",
    uploadSizeError: "{name} 5 MB सीमा से बड़ी है।",
    uploadTypeError: "{name} समर्थित इमेज या PDF फ़ॉर्मेट नहीं है।",
    removeFile: "फ़ाइल हटाएं",

    voiceTitle: "वॉइस नोट रिकॉर्डर",
    voiceStart: "रिकॉर्डिंग शुरू करें",
    voiceStop: "रिकॉर्डिंग रोकें",
    voiceClear: "ऑडियो हटाएं",
    voiceReady: "लक्षण या दवाइयों की सूची बोलकर रिकॉर्ड करें (हिन्दी, अंग्रेज़ी या तेलुगु)।",
    voiceRecording: "रिकॉर्डिंग चल रही है…",
    voiceRecorded: "वॉइस नोट जोड़ा गया ({duration})।",
    voiceDenied:
      "माइक्रोफ़ोन अनुमति नहीं मिली। आप नोट्स टाइप कर सकते हैं या फ़ाइल अपलोड कर सकते हैं।",
    voiceUnsupported: "इस ब्राउज़र में वॉइस रिकॉर्डिंग समर्थित नहीं है।",

    notesTitle: "मेडिकल नोट्स / संदेश",
    notesPlaceholder:
      "व्हाट्सएप संदेश, लक्षण, दवाइयाँ (जैसे Ecosprin, Dolo 650, Augmentin), एलर्जी या जांच रिपोर्ट यहाँ लिखें…",
    analyzeBtn: "विश्लेषण करें और 5-लेयर सत्यापन चलाएं",
    clearInputBtn: "इनपुट साफ़ करें",
    inputRequiredError:
      "कृपया नोट्स लिखें, फ़ाइल अपलोड करें, वॉइस नोट रिकॉर्ड करें या डेमो केस चुनें।",

    loadingStage1: "Gemini पास 1: स्रोत उद्धरण के साथ क्लिनिकल तथ्य निकाले जा रहे हैं…",
    loadingStage2: "लेयर 2 व 3: स्रोत उद्धरण जाँच और स्वतंत्र Gemini ऑडिटर सत्यापन…",
    loadingStage3: "लेयर 4: दवा इंटरैक्शन, एलर्जी और रेड-फ़्लैग सुरक्षा इंजन चल रहा है…",

    matrixTitle: "5-लेयर सत्यापन मैट्रिक्स",
    layer1Name: "लेयर 1: Pydantic स्कीमा",
    layer2Name: "लेयर 2: स्रोत उद्धरण जाँच",
    layer3Name: "लेयर 3: Gemini ऑडिटर",
    layer4Name: "लेयर 4: क्लिनिकल सुरक्षा नियम",
    layer5Name: "लेयर 5: मानव पुष्टि गेट",
    statusPass: "सत्यापित",
    statusWarn: "समीक्षा आवश्यक",
    statusCritical: "गंभीर अलर्ट",
    statusLocked: "लॉक है",
    statusConfirmed: "पुष्ट",
    factsGrounded: "{grounded} / {total} तथ्य प्रमाणित",
    trustScoreLabel: "विश्वसनीयता स्कोर: {score}%",
    auditorDiscrepancies: "ऑडिटर द्वारा पाई गई विसंगतियाँ",
    auditorMissing: "गायब महत्वपूर्ण जानकारी",
    modeLive: "लाइव Gemini पाइपलाइन",
    modeDemo: "डेमो फ़ॉलबैक मोड",

    safetyPreviewTitle: "क्लिनिकल सुरक्षा इंजन निष्कर्ष",
    noSafetyIssues: "कोई गंभीर दवा इंटरैक्शन, एलर्जी टकराव या रेड-फ़्लैग नहीं मिला।",

    reviewTitle: "निकाले गए तथ्य और स्रोत उद्धरण सत्यापन",
    reviewHint:
      "हर तथ्य अपने सटीक स्रोत उद्धरण से जुड़ा है। पुष्टि से पहले किसी भी दवा या एलर्जी को संपादित या हटा सकते हैं।",
    patientInfoTitle: "रोगी विवरण और मुख्य समस्या",
    fieldPatientName: "रोगी का नाम",
    fieldAgeSex: "उम्र / लिंग",
    fieldBloodGroup: "ब्लड ग्रुप",
    fieldEmergencyContact: "आपातकालीन संपर्क",
    fieldChiefComplaint: "मुख्य शिकायत",
    notProvided: "उल्लेख नहीं",
    sourceQuoteLabel: "स्रोत उद्धरण",
    ungroundedBadge: "अप्रमाणित",

    medicationsTitle: "दवाइयाँ",
    addMedicationBtn: "दवा जोड़ें",
    medNamePlaceholder: "दवा का नाम",
    medDosePlaceholder: "खुराक (जैसे 75mg)",
    medFreqPlaceholder: "समय (जैसे OD)",
    allergiesTitle: "एलर्जी",
    addAllergyBtn: "एलर्जी जोड़ें",
    allergyNamePlaceholder: "एलर्जेन (जैसे Penicillin)",
    allergyReactionPlaceholder: "प्रतिक्रिया (जैसे चकत्ते)",
    conditionsTitle: "चिकित्सा स्थितियाँ",
    vitalsLabsTitle: "वाइटल्स और लैब रिपोर्ट",
    symptomsTitle: "लक्षण",
    noneExtracted: "कोई जानकारी नहीं मिली",
    removeItem: "हटाएं",
    analysisLangNotice: "ये अलर्ट {lang} में बनाए गए थे। इन्हें मौजूदा भाषा में देखने के लिए विश्लेषण दोबारा चलाएं; पुष्टि के बाद ER हैंडऑफ़ मौजूदा भाषा में बनेगा।",

    gateBannerTitle: "सत्यापन तक आउटपुट लॉक हैं",
    gateBannerDesc:
      "MedBridge बिना मानव समीक्षा के ER हैंडऑफ़ या हेल्थ कार्ड जारी नहीं करता। कृपया ऊपर सभी तथ्य और अलर्ट जांचें।",
    gateCheckboxLabel: "मैंने निकाले गए तथ्यों, स्रोत उद्धरणों और क्लिनिकल अलर्ट की समीक्षा कर ली है",
    confirmBtn: "पुष्टि करें और सत्यापित आउटपुट अनलॉक करें",
    confirmingBtn: "सुरक्षा पुनः जाँच और अनलॉक हो रहा है…",
    backToIntakeBtn: "इनपुट पर वापस जाएं",

    verifiedBannerTitle: "सत्यापित एवं अनलॉक",
    verifiedAtLabel: "पुष्टि समय (UTC):",
    printBtn: "1-पेज सारांश प्रिंट करें",
    wipeBtn: "नया केस शुरू करें (मेमोरी मिटाएं)",

    tabAlerts: "रेड-फ़्लैग अलर्ट",
    tabHandoff: "ER हैंडऑफ़ (SBAR)",
    tabChecklist: "दवा व एलर्जी चेकलिस्ट",
    tabQrCard: "QR हेल्थ कार्ड",

    emergencyCalloutTitle: "मेडिकल इमरजेंसी? तुरंत 108 / 112 पर कॉल करें",
    emergencyCalloutDesc:
      "आपातकालीन इलाज में देरी न करें। ER हैंडऑफ़ और QR कार्ड सीधे डॉक्टर या पैरामेडिक को दिखाएं।",
    triageLevelLabel: "ट्राइएज स्तर",
    immediateActionLabel: "तुरंत कार्रवाई",
    noRedFlagsAction: "कोई तात्कालिक जानलेवा रेड फ़्लैग नहीं मिला। मानक चिकित्सा मूल्यांकन जारी रखें।",

    sbarSituation: "S — स्थिति (Situation)",
    sbarBackground: "B — पृष्ठभूमि (Background)",
    sbarAssessment: "A — आकलन (Assessment)",
    sbarRecommendation: "R — सिफारिश (Recommendation)",
    copySummaryBtn: "सारांश कॉपी करें",
    copiedFeedback: "क्लिपबोर्ड पर कॉपी हो गया!",
    saveCaseTitle: "हैंडऑफ़ लिंक सेव करें (वैकल्पिक)",
    saveCaseHint: "यह सत्यापित हैंडऑफ़ 24 घंटे के लिए एक निजी लिंक पर रहता है जिसे ER टीम खोल सके। Save दबाए बिना कुछ सेव नहीं होता।",
    saveCaseBtn: "हैंडऑफ़ लिंक सेव करें",
    savingCase: "सेव हो रहा है…",
    caseSavedTitle: "हैंडऑफ़ लिंक सेव हुआ",
    caseExpires: "समाप्ति {time}",
    copyLinkBtn: "लिंक कॉपी करें",
    deleteCaseBtn: "अभी हटाएं",
    caseDeletedToast: "सेव किया गया हैंडऑफ़ हटा दिया गया।",
    recentCasesTitle: "इस डिवाइस पर हाल के केस",
    recentCasesHint: "इस ब्राउज़र में केवल लिंक रखे जाते हैं। कभी भी खोलें या भूल जाएं।",
    openCaseBtn: "खोलें",
    forgetCaseBtn: "भूल जाएं",
    caseLoadFailed: "यह हैंडऑफ़ लिंक समाप्त हो गया है या हटा दिया गया है।",
    storedInFirestore: "Google Cloud Firestore में सुरक्षित · अपने-आप हट जाता है",
    storedInMemory: "सर्वर मेमोरी में सुरक्षित · अपने-आप हट जाता है",

    checklistHint: "डॉक्टर या फ़ार्मासिस्ट के साथ जांचते समय आइटम टिक करें।",
    checklistProgress: "{total} में से {done} जांचे गए",

    qrCardHeader: "आपातकालीन मेडिकल कार्ड",
    qrCardVerified: "मानव-सत्यापित · स्टेटलेस",
    qrCardScanHint: "तुरंत ऑफ़लाइन ट्राइएज सारांश के लिए स्कैन करें",
    qrBloodGroup: "ब्लड ग्रुप",
    qrAllergies: "एलर्जी",
    qrMedications: "सक्रिय दवाइयाँ",
    qrCriticalAlerts: "गंभीर अलर्ट",
    qrEmergencyContact: "आपातकालीन नंबर",
    downloadSvgBtn: "QR SVG डाउनलोड करें",
    printCardBtn: "कार्ड प्रिंट करें",

    disclaimerDefault:
      "केवल क्लिनिकल सहायता हेतु: MedBridge जानकारी व्यवस्थित करता है और सुरक्षा नियम जांचता है। यह लाइसेंस प्राप्त डॉक्टर या आपातकालीन सेवा का विकल्प नहीं है।",
    statelessNotice:
      "जीरो-स्टोरेज गारंटी: डेटा केवल RAM में प्रोसेस किया गया और कभी डिस्क या डेटाबेस में सेव नहीं किया गया।",
    callEmergencyBtn: "अभी 112 पर कॉल करें",
    callAmbulanceLabel: "108 एम्बुलेंस को कॉल करें",
    memoryWipedToast: "ब्राउज़र मेमोरी से सारा डेटा सुरक्षित रूप से मिटा दिया गया।",
  },

  te: {
    appTitle: "MedBridge",
    appSubtitle: "గందరగోళం నుండి తక్షణ చర్యకు · The Gemini Life Bridge",
    skipToMain: "ప్రధాన కంటెంట్‌కు వెళ్ళండి",
    privacyBadge: "ప్రైవేట్ · మీరు కోరితే తప్ప ఏదీ సేవ్ కాదు",
    healthChecking: "సిస్టమ్ తనిఖీ చేస్తోంది…",
    healthGeminiLive: "Gemini లైవ్ · సిద్ధంగా ఉంది",
    healthDemoReady: "డెమో సిద్ధం · ఆఫ్‌లైన్ మోడ్",
    healthUnavailable: "సేవ అందుబాటులో లేదు",
    themeToggleLabel: "లైట్ లేదా డార్క్ థీమ్ మార్చండి",

    step1Short: "1. ఇన్‌పుట్",
    step1Title: "వైద్య సమాచారం నమోదు",
    step1Desc:
      "ప్రిస్క్రిప్షన్ ఫోటోలు, ల్యాబ్ రిపోర్టులు, వాయిస్ నోట్స్ లేదా అత్యవసర సందేశాలను ఇంగ్లీష్, హిందీ లేదా తెలుగులో ఇవ్వండి.",
    step2Short: "2. 5-లేయర్ తనిఖీ",
    step2Title: "5-లేయర్ ధృవీకరణ గేట్",
    step2Desc:
      "అవుట్‌పుట్ అన్‌లాక్ చేసే ముందు సేకరించిన వివరాలు, సోర్స్ కోట్స్, ఆడిటర్ స్కోర్ మరియు భద్రతా హెచ్చరికలను పరిశీలించండి.",
    step3Short: "3. ధృవీకరించిన చర్యలు",
    step3Title: "ధృవీకరించిన క్లినికల్ అవుట్‌పుట్‌లు",
    step3Desc: "మానవ-ధృవీకరించిన ER హ్యాండ్‌ఆఫ్, రెడ్-ఫ్లాగ్ అలర్ట్‌లు, మందుల చెక్‌లిస్ట్ మరియు QR హెల్త్ కార్డ్.",

    demoSectionTitle: "వన్-క్లిక్ క్లినికల్ డెమో కేసులు",
    demoSectionHint: "5-లేయర్ పైప్‌లైన్ వెంటనే పరీక్షించడానికి ఒక అత్యవసర ఉదాహరణను ఎంచుకోండి.",
    demoLoading: "డెమో కేసులు లోడ్ అవుతున్నాయి…",
    demoRunBtn: "లోడ్ & విశ్లేషించు",
    demoUnavailable: "డెమో కేసులు లోడ్ కాలేదు. సర్వర్ నడుస్తుందో లేదో తనిఖీ చేయండి.",

    uploadTitle: "ప్రిస్క్రిప్షన్ / ల్యాబ్ రిపోర్ట్ ఫోటోలు లేదా PDF",
    uploadDropText: "ఫైళ్లను ఇక్కడ డ్రాగ్ చేయండి, లేదా",
    uploadBrowseBtn: "ఫైల్ ఎంచుకోండి",
    uploadLimits: "గరిష్టంగా 3 ఫైళ్లు · ఒక్కోటి 5 MB · JPG, PNG, WEBP, PDF",
    uploadMaxError: "గరిష్టంగా 3 ఫైళ్లు మాత్రమే అనుమతించబడతాయి.",
    uploadSizeError: "{name} 5 MB పరిమితిని మించింది.",
    uploadTypeError: "{name} మద్దతు ఉన్న ఇమేజ్ లేదా PDF ఫార్మాట్ కాదు.",
    removeFile: "ఫైల్ తొలగించు",

    voiceTitle: "వాయిస్ నోట్ రికార్డర్",
    voiceStart: "రికార్డింగ్ ప్రారంభించు",
    voiceStop: "రికార్డింగ్ ఆపు",
    voiceClear: "ఆడియో తొలగించు",
    voiceReady: "లక్షణాలు లేదా మందుల వివరాలను మాట్లాడి రికార్డ్ చేయండి (తెలుగు, హిందీ లేదా ఇంగ్లీష్).",
    voiceRecording: "రికార్డింగ్ జరుగుతోంది…",
    voiceRecorded: "వాయిస్ నోట్ జోడించబడింది ({duration}).",
    voiceDenied:
      "మైక్రోఫోన్ అనుమతి నిరాకరించబడింది. మీరు నోట్స్ టైప్ చేయవచ్చు లేదా ఫైళ్లు అప్‌లోడ్ చేయవచ్చు.",
    voiceUnsupported: "ఈ బ్రౌజర్‌లో వాయిస్ రికార్డింగ్ అందుబాటులో లేదు.",

    notesTitle: "వైద్య నోట్స్ / సందేశాలు",
    notesPlaceholder:
      "వాట్సాప్ సందేశాలు, లక్షణాలు, మందులు (ఉదా: Ecosprin, Dolo 650, Septran), అలర్జీలు లేదా ల్యాబ్ విలువలు ఇక్కడ రాయండి…",
    analyzeBtn: "విశ్లేషించి 5-లేయర్ తనిఖీ నడపండి",
    clearInputBtn: "ఇన్‌పుట్ క్లియర్ చేయి",
    inputRequiredError:
      "దయచేసి నోట్స్ రాయండి, ఫైల్ అప్‌లోడ్ చేయండి, వాయిస్ రికార్డ్ చేయండి లేదా డెమో కేస్ ఎంచుకోండి.",

    loadingStage1: "Gemini పాస్ 1: సోర్స్ కోట్‌లతో వైద్య వివరాలను సేకరిస్తోంది…",
    loadingStage2: "లేయర్ 2 & 3: కోట్ గ్రౌండింగ్ మరియు స్వతంత్ర Gemini ఆడిటర్ తనిఖీ…",
    loadingStage3: "లేయర్ 4: మందుల పరస్పర చర్యలు, అలర్జీలు మరియు రెడ్-ఫ్లాగ్ భద్రతా ఇంజిన్…",

    matrixTitle: "5-లేయర్ ధృవీకరణ మ్యాట్రిక్స్",
    layer1Name: "లేయర్ 1: Pydantic స్కీమా",
    layer2Name: "లేయర్ 2: సోర్స్ కోట్ గ్రౌండింగ్",
    layer3Name: "లేయర్ 3: Gemini ఆడిటర్",
    layer4Name: "లేయర్ 4: క్లినికల్ భద్రతా నియమాలు",
    layer5Name: "లేయర్ 5: మానవ ధృవీకరణ గేట్",
    statusPass: "ధృవీకరించబడింది",
    statusWarn: "పరిశీలన అవసరం",
    statusCritical: "తీవ్ర హెచ్చరిక",
    statusLocked: "లాక్ చేయబడింది",
    statusConfirmed: "నిర్ధారించబడింది",
    factsGrounded: "{grounded} / {total} అంశాలు ఆధారసహితం",
    trustScoreLabel: "నమ్మక స్కోర్: {score}%",
    auditorDiscrepancies: "ఆడిటర్ గుర్తించిన తేడాలు",
    auditorMissing: "లోపించిన ముఖ్య సమాచారం",
    modeLive: "లైవ్ Gemini పైప్‌లైన్",
    modeDemo: "డెమో ఫాల్‌బ్యాక్ మోడ్",

    safetyPreviewTitle: "క్లినికల్ భద్రతా ఇంజిన్ ఫలితాలు",
    noSafetyIssues: "తీవ్రమైన మందుల విరుద్ధ చర్యలు, అలర్జీ సమస్యలు లేదా రెడ్-ఫ్లాగ్‌లు గుర్తించబడలేదు.",

    reviewTitle: "సేకరించిన వివరాలు & సోర్స్ కోట్ తనిఖీ",
    reviewHint:
      "ప్రతి అంశం దాని ఖచ్చితమైన సోర్స్ కోట్‌తో జతచేయబడింది. నిర్ధారించే ముందు మందులు లేదా అలర్జీలను సవరించవచ్చు.",
    patientInfoTitle: "రోగి వివరాలు & ప్రధాన సమస్య",
    fieldPatientName: "రోగి పేరు",
    fieldAgeSex: "వయస్సు / లింగం",
    fieldBloodGroup: "బ్లడ్ గ్రూప్",
    fieldEmergencyContact: "అత్యవసర సంప్రదింపు",
    fieldChiefComplaint: "ప్రధాన సమస్య",
    notProvided: "పేర్కొనబడలేదు",
    sourceQuoteLabel: "సోర్స్ కోట్",
    ungroundedBadge: "ఆధారం లేదు",

    medicationsTitle: "మందులు",
    addMedicationBtn: "మందు జోడించు",
    medNamePlaceholder: "మందు పేరు",
    medDosePlaceholder: "డోస్ (ఉదా: 650mg)",
    medFreqPlaceholder: "సమయం (ఉదా: BD)",
    allergiesTitle: "అలర్జీలు",
    addAllergyBtn: "అలర్జీ జోడించు",
    allergyNamePlaceholder: "అలర్జెన్ (ఉదా: Sulfa)",
    allergyReactionPlaceholder: "ప్రతిచర్య (ఉదా: దద్దుర్లు)",
    conditionsTitle: "వైద్య పరిస్థితులు",
    vitalsLabsTitle: "వైటల్స్ & ల్యాబ్ ఫలితాలు",
    symptomsTitle: "లక్షణాలు",
    noneExtracted: "ఏమీ గుర్తించబడలేదు",
    removeItem: "తొలగించు",
    analysisLangNotice: "ఈ హెచ్చరికలు {lang}లో రూపొందించబడ్డాయి. ప్రస్తుత భాషలో చూడటానికి విశ్లేషణను మళ్లీ అమలు చేయండి; నిర్ధారించిన ER హ్యాండ్‌ఆఫ్ ప్రస్తుత భాషలో ఉంటుంది.",

    gateBannerTitle: "ధృవీకరించే వరకు అవుట్‌పుట్‌లు లాక్ చేయబడ్డాయి",
    gateBannerDesc:
      "మానవ సమీక్ష లేకుండా MedBridge ER హ్యాండ్‌ఆఫ్ లేదా హెల్త్ కార్డ్ విడుదల చేయదు. దయచేసి పై వివరాలను పరిశీలించండి.",
    gateCheckboxLabel: "నేను సేకరించిన వివరాలు, సోర్స్ కోట్లు మరియు క్లినికల్ హెచ్చరికలను పరిశీలించాను",
    confirmBtn: "నిర్ధారించి ధృవీకరించిన చర్యలను అన్‌లాక్ చేయండి",
    confirmingBtn: "భద్రత మళ్ళీ తనిఖీ చేసి అన్‌లాక్ చేస్తోంది…",
    backToIntakeBtn: "ఇన్‌పుట్‌కు తిరిగి వెళ్ళు",

    verifiedBannerTitle: "ధృవీకరించబడింది & అన్‌లాక్ చేయబడింది",
    verifiedAtLabel: "నిర్ధారించిన సమయం (UTC):",
    printBtn: "1-పేజీ సారాంశం ప్రింట్ చేయి",
    wipeBtn: "కొత్త కేస్ ప్రారంభించు (మెమరీ తుడిచివేయి)",

    tabAlerts: "రెడ్-ఫ్లాగ్ అలర్ట్‌లు",
    tabHandoff: "ER హ్యాండ్‌ఆఫ్ (SBAR)",
    tabChecklist: "మందుల & అలర్జీ చెక్‌లిస్ట్",
    tabQrCard: "QR హెల్త్ కార్డ్",

    emergencyCalloutTitle: "వైద్య అత్యవసర పరిస్థితి? వెంటనే 108 / 112 కు కాల్ చేయండి",
    emergencyCalloutDesc:
      "అత్యవసర చికిత్సలో ఆలస్యం చేయకండి. ER హ్యాండ్‌ఆఫ్ మరియు QR కార్డ్‌ను నేరుగా డాక్టర్ లేదా నర్స్‌కు చూపించండి.",
    triageLevelLabel: "ట్రయేజ్ స్థాయి",
    immediateActionLabel: "తక్షణ చర్య",
    noRedFlagsAction: "తక్షణ ప్రాణాపాయ రెడ్ ఫ్లాగ్‌లు కనిపించలేదు. సాధారణ వైద్య పరీక్ష కొనసాగించండి.",

    sbarSituation: "S — పరిస్థితి (Situation)",
    sbarBackground: "B — నేపథ్యం (Background)",
    sbarAssessment: "A — అంచనా (Assessment)",
    sbarRecommendation: "R — సిఫార్సు (Recommendation)",
    copySummaryBtn: "సారాంశం కాపీ చేయి",
    copiedFeedback: "క్లిప్‌బోర్డ్‌కు కాపీ చేయబడింది!",
    saveCaseTitle: "హ్యాండ్‌ఆఫ్ లింక్ సేవ్ చేయండి (ఐచ్ఛికం)",
    saveCaseHint: "ఈ ధృవీకరించిన హ్యాండ్‌ఆఫ్ 24 గంటలు ప్రైవేట్ లింక్‌లో ఉంటుంది, ER బృందం తెరవవచ్చు. Save నొక్కకపోతే ఏదీ సేవ్ కాదు.",
    saveCaseBtn: "హ్యాండ్‌ఆఫ్ లింక్ సేవ్ చేయి",
    savingCase: "సేవ్ అవుతోంది…",
    caseSavedTitle: "హ్యాండ్‌ఆఫ్ లింక్ సేవ్ అయింది",
    caseExpires: "గడువు {time}",
    copyLinkBtn: "లింక్ కాపీ చేయి",
    deleteCaseBtn: "ఇప్పుడే తొలగించు",
    caseDeletedToast: "సేవ్ చేసిన హ్యాండ్‌ఆఫ్ తొలగించబడింది.",
    recentCasesTitle: "ఈ పరికరంలో ఇటీవలి కేసులు",
    recentCasesHint: "ఈ బ్రౌజర్‌లో లింక్‌లు మాత్రమే ఉంటాయి. ఎప్పుడైనా తెరవండి లేదా మర్చిపోండి.",
    openCaseBtn: "తెరువు",
    forgetCaseBtn: "మర్చిపో",
    caseLoadFailed: "ఈ హ్యాండ్‌ఆఫ్ లింక్ గడువు ముగిసింది లేదా తొలగించబడింది.",
    storedInFirestore: "Google Cloud Firestore లో భద్రం · దానంతట అదే తొలగిపోతుంది",
    storedInMemory: "సర్వర్ మెమరీలో భద్రం · దానంతట అదే తొలగిపోతుంది",

    checklistHint: "డాక్టర్ లేదా ఫార్మసిస్ట్‌తో నిర్ధారించుకుంటూ అంశాలను టిక్ చేయండి.",
    checklistProgress: "{total} లో {done} ధృవీకరించబడ్డాయి",

    qrCardHeader: "అత్యవసర వైద్య కార్డ్",
    qrCardVerified: "మానవ-ధృవీకరించబడింది · స్టేట్‌లెస్",
    qrCardScanHint: "తక్షణ ఆఫ్‌లైన్ ట్రయేజ్ సారాంశం కోసం స్కాన్ చేయండి",
    qrBloodGroup: "బ్లడ్ గ్రూప్",
    qrAllergies: "అలర్జీలు",
    qrMedications: "ప్రస్తుత మందులు",
    qrCriticalAlerts: "తీవ్ర హెచ్చరికలు",
    qrEmergencyContact: "అత్యవసర నంబర్",
    downloadSvgBtn: "QR SVG డౌన్‌లోడ్ చేయి",
    printCardBtn: "కార్డ్ ప్రింట్ చేయి",

    disclaimerDefault:
      "క్లినికల్ సహాయం మాత్రమే: MedBridge సమాచారాన్ని క్రమబద్ధీకరించి భద్రతా నియమాలను తనిఖీ చేస్తుంది. ఇది లైసెన్స్ పొందిన వైద్యుడు లేదా అత్యవసర సేవలకు ప్రత్యామ్నాయం కాదు.",
    statelessNotice:
      "జీరో-స్టోరేజ్ హామీ: డేటా కేవలం RAM లోనే ప్రాసెస్ చేయబడింది, డిస్క్ లేదా డేటాబేస్‌లో ఎప్పుడూ సేవ్ చేయబడదు.",
    callEmergencyBtn: "ఇప్పుడే 112 కు కాల్ చేయండి",
    callAmbulanceLabel: "108 అంబులెన్స్‌కు కాల్ చేయండి",
    memoryWipedToast: "బ్రౌజర్ మెమరీ నుండి మొత్తం డేటా సురక్షితంగా తొలగించబడింది.",
  },
} as const;

export type TranslationKey = keyof typeof TRANSLATIONS.en;

export function translate(
  lang: SupportedLanguage,
  key: TranslationKey,
  params?: Record<string, string | number>,
): string {
  const dict: Partial<Record<TranslationKey, string>> =
    lang in TRANSLATIONS
      ? TRANSLATIONS[lang as keyof typeof TRANSLATIONS]
      : (EXTRA_TRANSLATIONS[lang as keyof typeof EXTRA_TRANSLATIONS] ?? {});
  let value: string = dict[key] ?? TRANSLATIONS.en[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      value = value.replaceAll(`{${k}}`, String(v));
    }
  }
  return value;
}

export function getApiBase(): string {
  if (process.env.NEXT_PUBLIC_API_BASE) {
    return process.env.NEXT_PUBLIC_API_BASE.replace(/\/+$/, "");
  }
  if (typeof window !== "undefined" && window.location.port === "3000") {
    return "http://127.0.0.1:8000";
  }
  return "";
}
