import type {
  NormalizedMedicalFact,
  RuleFinding,
} from '@/early-detection/types';

function parseRange(range: string): { low?: number; high?: number } | null {
  const normalized = range.replace(/[–—]/g, '-').trim();
  const between = normalized.match(/^(-?\d+(?:\.\d+)?)\s*(?:-|to)\s*(-?\d+(?:\.\d+)?)$/i);
  if (between) return { low: Number(between[1]), high: Number(between[2]) };

  const lessThan = normalized.match(/^<\s*(-?\d+(?:\.\d+)?)$/);
  if (lessThan) return { high: Number(lessThan[1]) };

  const greaterThan = normalized.match(/^>\s*(-?\d+(?:\.\d+)?)$/);
  if (greaterThan) return { low: Number(greaterThan[1]) };

  return null;
}

export function findOutOfRangeFacts(facts: NormalizedMedicalFact[]): RuleFinding[] {
  return facts.flatMap((fact) => {
    if (typeof fact.value !== 'number' || !fact.referenceRange) return [];
    const range = parseRange(fact.referenceRange);
    if (!range) return [];

    const isLow = range.low !== undefined && fact.value < range.low;
    const isHigh = range.high !== undefined && fact.value > range.high;
    if (!isLow && !isHigh) return [];

    return [{
      id: `out-of-range-${fact.id}`,
      title: `${fact.name} is outside the supplied reference range`,
      description: `${fact.name} was recorded as ${fact.value}${fact.unit ? ` ${fact.unit}` : ''}; the source report gives a reference range of ${fact.referenceRange}.`,
      severity: 'unknown',
      evidence: [fact.source],
      uncertainty: 'An isolated abnormal value does not establish a diagnosis or cancer risk.',
    }];
  });
}
