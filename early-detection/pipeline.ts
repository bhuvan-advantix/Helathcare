import type {
  NormalizedReport,
  PatientHistorySnapshot,
  RuleFinding,
  ValidatedTestResult,
} from '@/early-detection/types';
import { findOutOfRangeFacts } from '@/early-detection/oncology/rules';
import {
  UnconfiguredOncologyModelAdapter,
  type OncologyModelAdapter,
} from '@/early-detection/oncology/adapter';

export interface EarlyDetectionPipelineDependencies {
  oncologyModel?: OncologyModelAdapter;
}

export async function runEarlyDetectionTestPipeline(
  report: NormalizedReport,
  history: PatientHistorySnapshot,
  dependencies: EarlyDetectionPipelineDependencies = {},
): Promise<ValidatedTestResult> {
  const ruleFindings: RuleFinding[] = findOutOfRangeFacts(report.facts);
  const adapter = dependencies.oncologyModel ?? new UnconfiguredOncologyModelAdapter();
  const oncology = await adapter.analyze({ report, history, ruleFindings });

  return {
    resultType: 'AI_TEST_RESULT',
    generatedAt: new Date().toISOString(),
    oncology,
    validationErrors: [],
    isSafeForTestDisplay: true,
  };
}
