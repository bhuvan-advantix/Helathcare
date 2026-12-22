'use server';

import { createHash } from 'crypto';

export type DocumentRoute = 'medical-document' | 'ct-image' | 'medical-image-review';

export type MedicalFileValidation = {
    success: boolean;
    error?: string;
    route?: DocumentRoute;
    format?: string;
    confidence?: number;
    reason?: string;
    fingerprint?: string;
};

const MAX_FILE_SIZE = 25 * 1024 * 1024;
const MEDICAL_EXTENSIONS = new Set([
    '.pdf', '.doc', '.docx', '.ppt', '.pptx', '.txt', '.csv', '.xls', '.xlsx',
    '.jpg', '.jpeg', '.png', '.dicom', '.dcm',
]);
const PERSONAL_TERMS = /pan\s*card|driving\s*licen[cs]e|\bdl\b|aadhaar|aadhar|passport|voter\s*(id|card)|identity\s*card|bank\s*statement|salary\s*slip|marksheet|certificate/i;
const MEDICAL_TERMS = /medical|report|hospital|clinic|doctor|patient|laboratory|lab\b|pathology|biopsy|blood|urine|glucose|hemoglobin|haemoglobin|cholesterol|diagnos|prescription|radiology|imaging|x[- ]?ray|ct\b|scan|mri|pet|ultrasound|tumou?r|carcinoma|malignan|metast|lesion|test\s*result|reference\s*range/i;
const CT_TERMS = /\bct\b|computed\s*tomograph|lung|chest|nodule|thorax|radiology|dicom/i;

function extensionOf(name: string) {
    const match = name.toLowerCase().match(/\.[a-z0-9]+$/);
    return match?.[0] || '';
}

function formatFor(extension: string, mimeType: string) {
    if (extension) return extension.slice(1).toUpperCase();
    if (mimeType.includes('pdf')) return 'PDF';
    if (mimeType.startsWith('image/')) return 'IMAGE';
    return mimeType || 'unknown';
}

function hasValidSignature(bytes: Uint8Array, extension: string) {
    if (extension === '.pdf') return bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
    if (extension === '.png') return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    if (extension === '.jpg' || extension === '.jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8;
    if (['.docx', '.pptx', '.xlsx'].includes(extension)) return bytes[0] === 0x50 && bytes[1] === 0x4b;
    return true;
}

/** Validate and classify an upload before it reaches storage or an AI model. */
export async function validateMedicalFile(file: File): Promise<MedicalFileValidation> {
    if (!file || !file.name) return { success: false, error: 'Please select a file.' };
    if (file.size <= 0) return { success: false, error: 'The selected file is empty.' };
    if (file.size > MAX_FILE_SIZE) return { success: false, error: 'Files must be 25 MB or smaller.' };

    const extension = extensionOf(file.name);
    if (!MEDICAL_EXTENSIONS.has(extension)) {
        return { success: false, error: 'Unsupported file format. Upload a medical report, image, spreadsheet, or presentation.' };
    }

    const bytes = new Uint8Array(await file.slice(0, 512).arrayBuffer());
    if (!hasValidSignature(bytes, extension)) {
        return { success: false, error: 'The file extension does not match the file contents.' };
    }

    const fullBytes = Buffer.from(await file.arrayBuffer());
    const sampleBytes = fullBytes.subarray(0, Math.min(fullBytes.length, 512 * 1024));
    let extractedText = '';

    if (extension === '.pdf') {
        try {
            const pdfParse = (await import('pdf-parse')).default;
            const parsed = await pdfParse(fullBytes);
            extractedText = parsed?.text || '';
        } catch {
            extractedText = '';
        }
    } else {
        extractedText = new TextDecoder('utf-8', { fatal: false }).decode(sampleBytes);
    }

    const searchable = extractedText.trim();

    if (searchable && PERSONAL_TERMS.test(searchable)) {
        return { success: false, error: 'This appears to be a personal identity or non-medical document. Upload a valid medical report.' };
    }

    const isImage = extension === '.jpg' || extension === '.jpeg' || extension === '.png' || extension === '.dcm' || extension === '.dicom';
    const fingerprint = createHash('sha256').update(sampleBytes).digest('hex').slice(0, 16);

    if (isImage) {
        const route: DocumentRoute = CT_TERMS.test(`${file.name} ${searchable}`) || extension === '.dcm' || extension === '.dicom'
            ? 'ct-image'
            : 'medical-image-review';
        return {
            success: true,
            route,
            format: formatFor(extension, file.type),
            confidence: route === 'ct-image' ? 0.9 : 0.65,
            reason: route === 'ct-image' ? 'Imaging/CT indicators detected.' : 'Image accepted for medical-image review; modality is not explicit.',
            fingerprint,
        };
    }

    // Scanned PDFs have little or no embedded text; allow them through for downstream OCR/AI extraction.
    if (extension === '.pdf' && searchable.length < 30) {
        return {
            success: true,
            route: 'medical-document',
            format: formatFor(extension, file.type),
            confidence: 0.6,
            reason: 'Scanned PDF accepted for OCR and medical extraction.',
            fingerprint,
        };
    }

    if (!MEDICAL_TERMS.test(searchable)) {
        return { success: false, error: 'This file could not be verified as a medical report. Upload a valid medical document.' };
    }

    return {
        success: true,
        route: 'medical-document',
        format: formatFor(extension, file.type),
        confidence: 0.85,
        reason: 'Medical report indicators detected.',
        fingerprint,
    };
}
