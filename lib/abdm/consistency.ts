import { db } from '@/db';
import {
    fhirResourceRecords,
    patients,
    labReports,
    medications,
    prescriptions,
} from '@/db/schema';
import { eq } from 'drizzle-orm';

export interface ConsistencyIssue {
    resourceType: string;
    resourceId: string;
    sourceTable: string;
    sourceRecordId: string;
    reason: string;
}

export interface ConsistencyReport {
    checked: number;
    consistent: number;
    issues: ConsistencyIssue[];
}

export async function checkFhirPayloadConsistency(): Promise<ConsistencyReport> {
    const records = await db.select().from(fhirResourceRecords);
    const issues: ConsistencyIssue[] = [];
    let consistent = 0;

    for (const rec of records) {
        const sourceTable = rec.sourceTable;
        const sourceId = rec.sourceRecordId;
        if (!sourceTable || !sourceId) {
            issues.push({
                resourceType: rec.resourceType,
                resourceId: rec.resourceId,
                sourceTable: sourceTable || 'unknown',
                sourceRecordId: sourceId || 'unknown',
                reason: 'Missing source_table or source_record_id',
            });
            continue;
        }

        let exists = false;
        if (sourceTable === 'patients') {
            const [row] = await db.select({ id: patients.id }).from(patients).where(eq(patients.id, sourceId)).limit(1);
            exists = !!row;
        } else if (sourceTable === 'lab_reports') {
            const [row] = await db.select({ id: labReports.id }).from(labReports).where(eq(labReports.id, sourceId)).limit(1);
            exists = !!row;
        } else if (sourceTable === 'medications') {
            const [row] = await db.select({ id: medications.id }).from(medications).where(eq(medications.id, sourceId)).limit(1);
            exists = !!row;
        } else if (sourceTable === 'prescriptions') {
            const [row] = await db.select({ id: prescriptions.id }).from(prescriptions).where(eq(prescriptions.id, sourceId)).limit(1);
            exists = !!row;
        } else {
            consistent++;
            continue;
        }

        if (!exists) {
            issues.push({
                resourceType: rec.resourceType,
                resourceId: rec.resourceId,
                sourceTable,
                sourceRecordId: sourceId,
                reason: `Source record ${sourceTable}/${sourceId} not found`,
            });
        } else {
            consistent++;
        }
    }

    return {
        checked: records.length,
        consistent,
        issues,
    };
}
