export type SupportedLanguage = "en" | "hi" | "te" | "ta" | "kn" | "ml" | "mr" | "bn" | "gu";
export type SeverityLevel = "CRITICAL" | "HIGH" | "MODERATE" | "LOW" | "INFO";
export type TriageLevel = "RED_IMMEDIATE" | "ORANGE_URGENT" | "YELLOW_DELAYED" | "GREEN_STANDARD";

export interface HealthResponse {
  status: string;
  service: string;
  model: string;
  gemini_configured: boolean;
  stateless: boolean;
  storage?: "firestore" | "memory";
  languages: SupportedLanguage[];
}

export interface DemoCaseItem {
  id: string;
  language: SupportedLanguage;
  title: string;
  subtitle: string;
  input_text: string;
  input_type: string;
}

export interface MedicationItem {
  name: string;
  generic_name: string;
  dose: string;
  frequency: string;
  source_quote: string;
}

export interface AllergyItem {
  substance: string;
  reaction: string;
  severity: string;
  source_quote: string;
}

export interface ConditionItem {
  name: string;
  status: string;
  source_quote: string;
}

export interface VitalOrLabItem {
  name: string;
  value: string;
  unit: string;
  flag: string;
  source_quote: string;
}

export interface SymptomItem {
  description: string;
  onset: string;
  severity: string;
  source_quote: string;
}

export interface ExtractedMedicalData {
  patient_name: string;
  age_sex: string;
  blood_group: string;
  chief_complaint: string;
  chief_complaint_quote: string;
  medications: MedicationItem[];
  allergies: AllergyItem[];
  conditions: ConditionItem[];
  vitals_and_labs: VitalOrLabItem[];
  symptoms: SymptomItem[];
  emergency_contact: string;
}

export interface QuoteGroundingResult {
  passed: boolean;
  grounded_count: number;
  total_facts: number;
  ungrounded_items: string[];
}

export interface AuditorResult {
  passed: boolean;
  trust_score: number;
  summary: string;
  discrepancies: string[];
  missing_critical_info: string[];
}

export interface ClinicalAlert {
  severity: SeverityLevel;
  category: string;
  title: string;
  message: string;
  action: string;
  matched_evidence: string[];
}

export interface SafetyEngineResult {
  triage_level: TriageLevel;
  drug_interactions: ClinicalAlert[];
  allergy_conflicts: ClinicalAlert[];
  red_flags: ClinicalAlert[];
  total_alerts: number;
  critical_count: number;
  high_count: number;
}

export interface VerificationReport {
  layer1_schema_valid: boolean;
  layer2_quote_grounding: QuoteGroundingResult;
  layer3_gemini_auditor: AuditorResult;
  layer4_safety_engine: SafetyEngineResult;
  layer5_user_confirmed: boolean;
}

export interface AnalyzeResponse {
  analysis_id: string;
  language: SupportedLanguage;
  detected_input_language: string;
  mode: "gemini_live" | "demo_fallback";
  locked: boolean;
  confirmation_token: string;
  extracted: ExtractedMedicalData;
  verification: VerificationReport;
  disclaimer: string;
}

export interface ERHandoffSummary {
  triage_level: TriageLevel;
  situation: string;
  background: string;
  assessment: string;
  recommendation: string;
  plain_text: string;
}

export interface ChecklistItem {
  id: string;
  category: "ALLERGY" | "MEDICATION" | "ALERT" | "VITAL_LAB";
  priority: SeverityLevel;
  item: string;
  detail: string;
  source_quote: string;
  checked: boolean;
}

export interface QRHealthCard {
  qr_svg_data_uri: string;
  compact_payload_text: string;
  card_fields: {
    patient_name?: string;
    age_sex?: string;
    blood_group?: string;
    allergies?: string[] | string;
    medications?: string[] | string;
    critical_alerts?: string[] | string;
    emergency_contact?: string;
    verified_at_utc?: string;
    [key: string]: unknown;
  };
}

export interface ConfirmResponse {
  confirmed: boolean;
  confirmed_at_utc: string;
  language: SupportedLanguage;
  er_handoff_summary: ERHandoffSummary;
  medication_allergy_checklist: ChecklistItem[];
  red_flag_alerts: ClinicalAlert[];
  qr_health_card: QRHealthCard;
  safety_recheck: SafetyEngineResult;
  stateless_notice: string;
}

export interface SavedCaseResponse {
  case_id: string;
  delete_token: string;
  saved_at_utc: string;
  expires_at_utc: string;
  storage_backend: "firestore" | "memory";
}

export interface StoredCaseResponse {
  case_id: string;
  saved_at_utc: string;
  expires_at_utc: string;
  storage_backend: "firestore" | "memory";
  result: ConfirmResponse;
}
