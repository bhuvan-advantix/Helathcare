export type SupportedReportFormat = 'pdf' | 'image' | 'document';

export type ReportCategory =
  | 'pathology'
  | 'hematology'
  | 'biochemistry'
  | 'radiology'
  | 'oncology'
  | 'other'
  | 'unknown';

export type FactValue = string | number | boolean | null;

export interface SourceReference {
  reportId: string;
  fileName: string;
  page?: number;
  section?: string;
  quote?: string;
}

export interface NormalizedMedicalFact {
  id: string;
  patientId: string;
  name: string;
  value: FactValue;
  unit?: string;
  referenceRange?: string;
  observedAt?: string;
  confidence: number;
  source: SourceReference;
}

export interface NormalizedReport {
  id: string;
  patientId: string;
  fileName: string;
  format: SupportedReportFormat;
  category: ReportCategory;
  reportDate?: string;
  extractedText?: string;
  facts: NormalizedMedicalFact[];
  sourceReferences: SourceReference[];
}

export interface PatientHistorySnapshot {
  patientId: string;
  reports: NormalizedReport[];
  facts: NormalizedMedicalFact[];
}

export type FindingSeverity = 'low' | 'moderate' | 'high' | 'critical' | 'unknown';

export interface RuleFinding {
  id: string;
  title: string;
  description: string;
  severity: FindingSeverity;
  evidence: SourceReference[];
  uncertainty?: string;
}

export interface MlPrediction {
  modelStatus: 'available' | 'not_configured' | 'failed';
  modelName?: string;
  modelVersion?: string;
  riskCategory?: 'low' | 'intermediate' | 'high' | 'unknown';
  confidence?: number;
  explanation?: string;
  limitations: string[];
}

export interface OncologyAnalysisInput {
  report: NormalizedReport;
  history: PatientHistorySnapshot;
  ruleFindings: RuleFinding[];
}

export interface OncologyAnalysisResult {
  specialty: 'oncology';
  prediction: MlPrediction;
  findings: RuleFinding[];
  isProvisional: true;
}

export interface DoctorOrientedAnalysis {
  summary: string;
  normalFindings: string[];
  abnormalFindings: string[];
  historicalComparison: string[];
  possibleExplanations: string[];
  riskIndicators: string[];
  suggestedNextSteps: string[];
  limitations: string[];
  evidence: SourceReference[];
}

export interface ValidatedTestResult {
  resultType: 'AI_TEST_RESULT';
  generatedAt: string;
  oncology: OncologyAnalysisResult;
  doctorAnalysis?: DoctorOrientedAnalysis;
  validationErrors: string[];
  isSafeForTestDisplay: boolean;
}
