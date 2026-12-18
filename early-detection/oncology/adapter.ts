import type {
  OncologyAnalysisInput,
  OncologyAnalysisResult,
} from '@/early-detection/types';

export interface OncologyModelAdapter {
  readonly name: string;
  readonly version: string;
  analyze(input: OncologyAnalysisInput): Promise<OncologyAnalysisResult>;
}

/**
 * Safe adapter used until a labelled oncology model is available.
 * It never invents a cancer-risk prediction.
 */
export class UnconfiguredOncologyModelAdapter implements OncologyModelAdapter {
  readonly name = 'unconfigured-oncology-model';
  readonly version = '0.0.0';

  async analyze(input: OncologyAnalysisInput): Promise<OncologyAnalysisResult> {
    return {
      specialty: 'oncology',
      findings: input.ruleFindings,
      isProvisional: true,
      prediction: {
        modelStatus: 'not_configured',
        riskCategory: 'unknown',
        limitations: [
          'No trained oncology model is configured.',
          'This result is not a learned cancer-risk prediction.',
          'A cancer diagnosis cannot be inferred from this test result.',
        ],
      },
    };
  }
}
