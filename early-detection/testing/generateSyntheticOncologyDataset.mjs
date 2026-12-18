import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const seed = 20261216;
let state = seed;
const rand = () => {
  state = (1664525 * state + 1013904223) >>> 0;
  return state / 4294967296;
};
const pick = (values) => values[Math.floor(rand() * values.length)];
const int = (min, max) => Math.floor(rand() * (max - min + 1)) + min;
const chance = (probability) => rand() < probability;
const csv = (value) => {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

const cancerTypes = [
  { name: 'gastric', sex: ['female', 'male'], marker: 'CA19-9', histology: 'adenocarcinoma' },
  { name: 'breast', sex: ['female'], marker: 'CA15-3', histology: 'invasive carcinoma' },
  { name: 'lung', sex: ['female', 'male'], marker: 'CEA', histology: 'adenocarcinoma' },
  { name: 'colorectal', sex: ['female', 'male'], marker: 'CEA', histology: 'adenocarcinoma' },
  { name: 'prostate', sex: ['male'], marker: 'PSA', histology: 'acinar adenocarcinoma' },
  { name: 'kidney', sex: ['female', 'male'], marker: 'none', histology: 'renal cell carcinoma' },
];

const headers = [
  'data_origin', 'synthetic_patient_id', 'synthetic_case_id', 'report_type', 'report_date',
  'age', 'sex', 'family_history', 'smoking_status', 'bmi', 'symptom_duration_days',
  'previous_report_exists', 'previous_cancer_history', 'previous_risk_category',
  'primary_cancer_type', 'histology', 'pathology_finding', 'tumor_size_mm', 'grade', 'stage',
  'tnm_t', 'tnm_n', 'tnm_m', 'metastasis_status', 'biomarker_name', 'biomarker_value',
  'hemoglobin_g_dl', 'white_cell_count', 'platelet_count', 'crp_mg_l', 'glucose_mg_dl',
  'creatinine_mg_dl', 'pet_primary_site_finding', 'pet_fdg_uptake', 'pet_lymph_nodes',
  'pet_omental_peritoneal_spread', 'pet_ascites', 'pet_adrenal_findings', 'pet_bone_findings',
  'pet_mediastinal_nodes', 'cancer_status', 'current_disease_state', 'risk_category',
  'label_source', 'data_split',
];

function makeRow(index, type, scenario) {
  const isControl = scenario === 'control';
  const isSuspicious = scenario === 'suspicious';
  const age = type.name === 'breast' ? int(35, 78) : type.name === 'prostate' ? int(52, 84) : int(38, 82);
  const sex = pick(type.sex);
  const confirmedState = pick(['newly_detected', 'known_stable', 'recurrent', 'progressive']);
  const currentDiseaseState = isControl ? 'not_present' : isSuspicious ? 'under_investigation' : confirmedState;
  const stage = isControl ? 'not_applicable' : isSuspicious ? 'unknown' : pick(['I', 'II', 'III', 'IV']);
  const grade = isControl ? 'not_applicable' : isSuspicious ? 'unknown' : pick(['I', 'II', 'III']);
  const metastasis = isControl ? 'absent' : isSuspicious ? pick(['absent', 'unknown']) : stage === 'IV' || confirmedState === 'progressive' ? 'present' : 'absent';
  const status = isControl ? 'no_evidence' : isSuspicious ? 'indeterminate' : 'confirmed';
  const risk = isControl ? 'low' : isSuspicious ? pick(['moderate', 'high']) : (stage === 'IV' || confirmedState === 'progressive' ? 'high' : pick(['moderate', 'high']));
  const biomarkerValue = type.marker === 'PSA' ? (isControl ? int(1, 5) : int(8, 90)) : type.marker === 'none' ? 'not_applicable' : (isControl ? int(5, 25) : int(30, 950));
  const pathology = isControl ? 'No malignant cells identified; benign or non-neoplastic findings.' : isSuspicious ? 'Atypical or suspicious finding; definitive malignancy not established.' : `${type.histology}; malignant features identified in the specimen.`;
  const tumorSize = isControl ? 'not_applicable' : isSuspicious ? int(4, 18) : int(8, 86);

  return {
    data_origin: 'demo',
    synthetic_patient_id: `SYN-P-${String(Math.floor(index / 1) + 1).padStart(5, '0')}`,
    synthetic_case_id: `SYN-C-${String(index).padStart(5, '0')}`,
    report_type: pick(['pathology', 'laboratory', 'pet_ct']),
    report_date: `202${int(2, 6)}-${String(int(1, 12)).padStart(2, '0')}-${String(int(1, 28)).padStart(2, '0')}`,
    age,
    sex,
    family_history: chance(isControl ? 0.12 : 0.32) ? 'present' : 'absent',
    smoking_status: pick(type.name === 'lung' ? ['current', 'former', 'never'] : ['never', 'former', 'current']),
    bmi: (int(185, 335) / 10).toFixed(1),
    symptom_duration_days: isControl ? 0 : int(7, 240),
    previous_report_exists: chance(0.45) ? 'yes' : 'no',
    previous_cancer_history: isControl ? 'no' : (confirmedState === 'recurrent' || confirmedState === 'known_stable' ? 'yes' : 'no'),
    previous_risk_category: isControl ? pick(['low', 'unknown']) : chance(0.35) ? 'high' : 'unknown',
    primary_cancer_type: isControl ? 'none' : type.name,
    histology: isControl ? 'not_applicable' : isSuspicious ? 'not_confirmed' : type.histology,
    pathology_finding: pathology,
    tumor_size_mm: tumorSize,
    grade,
    stage,
    tnm_t: isControl || isSuspicious ? 'unknown' : pick(['T1', 'T2', 'T3', 'T4']),
    tnm_n: isControl || isSuspicious ? 'unknown' : pick(['N0', 'N1', 'N2']),
    tnm_m: isControl ? 'M0' : metastasis === 'present' ? 'M1' : isSuspicious ? 'unknown' : 'M0',
    metastasis_status: metastasis,
    biomarker_name: type.marker,
    biomarker_value: biomarkerValue,
    hemoglobin_g_dl: (int(82, 155) / 10).toFixed(1),
    white_cell_count: int(3800, 14200),
    platelet_count: int(120000, 480000),
    crp_mg_l: isControl ? int(1, 12) : int(4, 145),
    glucose_mg_dl: int(78, 220),
    creatinine_mg_dl: (int(6, 20) / 10).toFixed(2),
    pet_primary_site_finding: isControl ? 'no_suspicious_primary_lesion' : isSuspicious ? 'indeterminate_lesion' : `${type.name}_lesion`,
    pet_fdg_uptake: isControl ? 'physiologic_or_low' : isSuspicious ? 'mild_or_indeterminate' : (stage === 'IV' ? 'high' : 'moderate'),
    pet_lymph_nodes: isControl ? 'none_suspicious' : isSuspicious ? 'indeterminate' : (stage === 'III' || stage === 'IV' ? 'metastatic_or_suspicious' : 'none_or_reactive'),
    pet_omental_peritoneal_spread: isControl ? 'absent' : isSuspicious ? 'unknown' : (type.name === 'gastric' && stage === 'IV' ? 'present' : 'absent'),
    pet_ascites: isControl ? 'absent' : isSuspicious ? 'unknown' : (type.name === 'gastric' && stage === 'IV' ? 'present' : 'absent'),
    pet_adrenal_findings: isControl ? 'absent' : isSuspicious ? 'unknown' : (stage === 'IV' && chance(0.2) ? 'suspicious' : 'absent'),
    pet_bone_findings: isControl ? 'absent' : isSuspicious ? 'unknown' : (stage === 'IV' && chance(0.25) ? 'suspicious' : 'absent'),
    pet_mediastinal_nodes: isControl ? 'absent' : isSuspicious ? 'unknown' : (type.name === 'lung' && chance(0.5) ? 'suspicious' : 'absent'),
    cancer_status: status,
    current_disease_state: currentDiseaseState,
    risk_category: risk,
    label_source: 'demo_scenario_rule',
    data_split: index % 20 < 14 ? 'train' : index % 20 < 17 ? 'validation' : 'test',
  };
}

const rows = [];
let index = 1;
for (const type of cancerTypes) {
  for (let i = 0; i < 300; i += 1) rows.push(makeRow(index++, type, 'confirmed'));
  for (let i = 0; i < 50; i += 1) rows.push(makeRow(index++, type, 'suspicious'));
  for (let i = 0; i < 50; i += 1) rows.push(makeRow(index++, type, 'control'));
}

const outDir = path.resolve('usecase/oncology-dataset/synthetic');
await mkdir(outDir, { recursive: true });
const outPath = path.join(outDir, 'synthetic_oncology_training.csv');
const lines = [headers.join(','), ...rows.map((row) => headers.map((header) => csv(row[header])).join(','))];
await writeFile(outPath, `${lines.join('\n')}\n`, 'utf8');
console.log(`Generated ${rows.length} rows at ${outPath}`);
