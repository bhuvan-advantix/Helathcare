import type {
  DoctorOrientedAnalysis,
  OncologyAnalysisInput,
  OncologyAnalysisResult,
} from '@/early-detection/types';

export interface ClinicalLlmProvider {
  readonly name: string;
  generateDoctorAnalysis(
    input: OncologyAnalysisInput,
    oncology: OncologyAnalysisResult,
  ): Promise<DoctorOrientedAnalysis>;
}

export function buildDoctorAnalysisPrompt(
  input: OncologyAnalysisInput,
  oncology: OncologyAnalysisResult,
): string {
  return [
    'You are generating a provisional, doctor-oriented oncology report.',
    'Use only the supplied evidence. Do not diagnose cancer, prescribe treatment, or invent missing values.',
    'Return JSON matching the DoctorOrientedAnalysis shape.',
    `Current report: ${JSON.stringify(input.report)}`,
    `Patient history: ${JSON.stringify(input.history)}`,
    `Oncology analysis: ${JSON.stringify(oncology)}`,
  ].join('\n\n');
}
