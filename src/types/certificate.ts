export type MedicalType = 'HOSPITALIZATION' | 'EXTREME_EMERGENCY' | 'CHRONIC_DISEASE';
export type CertificateStatus =
  | 'PENDING_HC'
  | 'APPROVED_HC'
  | 'REJECTED_HC'
  // Additional documents only: no Health Center review, straight to the DSA.
  | 'NOT_REQUIRED_HC'
  | 'APPROVED_DSA'
  | 'REJECTED_DSA';

export interface CertificateFileInfo {
  id: number;
  fileName: string;
  fileType: string;
  // Supporting document (visa, ...). The backend only sends these to the DSA and the submitting student.
  additional?: boolean | null;
}

export const MAX_CERTIFICATE_FILES = 5;
export const MAX_ADDITIONAL_FILES = 5;
export const MAX_CERTIFICATE_FILE_BYTES = 10 * 1024 * 1024;

/** A downloadable file of a certificate: `path` is relative to the certificates API. */
export interface CertificateDownload {
  key: string;
  path: string;
  fileName: string;
}

const toDownload = (cert: AbsenceCertificate, f: CertificateFileInfo): CertificateDownload =>
  ({ key: String(f.id), path: `${cert.id}/files/${f.id}`, fileName: f.fileName });

/** Medical certificate files, falling back to the legacy single file for old submissions. */
export const certificateDownloads = (cert: AbsenceCertificate): CertificateDownload[] =>
  cert.files && cert.files.some(f => !f.additional)
    ? cert.files.filter(f => !f.additional).map(f => toDownload(cert, f))
    : cert.certificateFileName
      ? [{ key: 'legacy', path: `${cert.id}/file`, fileName: cert.certificateFileName }]
      : [];

/** Additional documents (visa, ...): only present in responses sent to the DSA or the submitting student. */
export const additionalDownloads = (cert: AbsenceCertificate): CertificateDownload[] =>
  (cert.files ?? []).filter(f => f.additional).map(f => toDownload(cert, f));

export interface AbsenceCertificate {
  id: number;

  // Student submission
  studentName: string;
  studentEmail: string;
  studentIdNum: string | null;
  submissionDate: string; // ISO datetime
  // Null when only additional documents were submitted.
  certificateFileName: string | null;
  certificateFileType: string | null;
  // Every document of the submission (1..5). Empty on submissions made before
  // multi-file upload; those only have certificateFileName above.
  files?: CertificateFileInfo[];

  // Health center review
  medicalType: MedicalType | null;
  medicalStartDate: string | null;
  medicalEndDate: string | null;
  healthCenterStatus: CertificateStatus;
  healthCenterReviewerName: string | null;
  healthCenterSignature: string | null;
  healthCenterReviewDate: string | null;
  healthCenterRejectionReason?: HcRejectionReason | null;
  healthCenterComments?: string | null;

  // DSA review — legacy fields, no longer set by new submissions (decisions
  // are now per absence selection below), kept only for type compatibility
  // with old rows.
  appealReason: string | null;
  course: string | null;
  professor: string | null;
  absence1: boolean;
  absence2: boolean;
  absence3: boolean;
  absence4: boolean;
  absence5: boolean;
  absence6: boolean;
  absence7: boolean;
  absence8: boolean;
  absence9: boolean;
  dsaStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | null;

  dsaReviewer: string | null;
  dsaReviewDate: string | null;
  absenceSelections: CertificateAbsenceSelection[];
}

export type AppealReason = 'REINSTATEMENT' | 'QUIZ_EXAM_MISSING';
// NO_WF is shown to the DSA as "Pending": reinstatement requested but the student
// has no WF in any course. It is a decision (the student is told automatically);
// PENDING means not decided yet.
export type DsaDecision = 'PENDING' | 'APPROVED' | 'REJECTED' | 'NO_WF';
export type DsaChoice = Exclude<DsaDecision, 'PENDING'>;

export type HcRejectionReason = 'ANTIDATED_CERTIFICATE' | 'INVALID_DOCUMENTS' | 'ADDITIONAL_DOCUMENTS_REQUIRED';

export const HC_REJECTION_REASON_LABELS: Record<HcRejectionReason, string> = {
  ANTIDATED_CERTIFICATE: 'Anti-dated medical certificate',
  INVALID_DOCUMENTS: 'Invalid documents',
  ADDITIONAL_DOCUMENTS_REQUIRED: 'Additional supporting documents required',
};

// A WF grade from TmsEPrd.student_crs_hist (crsCde looks like "AAA  1234 56").
export interface WfCourse {
  crsCde: string;
  yrCde: string | null;
  trmCde: string | null;
  gradeCde: string;
}

// "FA26-AAA123456" -> "AAA  1234 56" (student_crs_hist / section_master layout),
// same conversion as the backend's toSectionMasterCode.
export function toCrsCde(courseSisId: string | null): string | null {
  if (!courseSisId) return null;
  const code = courseSisId.trim().slice(courseSisId.trim().indexOf('-') + 1);
  const m = /^([A-Za-z]+)(\d{4})(\d{2})$/.exec(code);
  return m ? `${m[1].toUpperCase().padEnd(5, ' ')}${m[2]} ${m[3]}` : code;
}

// Whitespace-insensitive course match ("AAA  1234 56" vs "AAA 1234 56").
export const sameCourse = (a: string | null, b: string | null) =>
  !!a && !!b && a.replace(/\s+/g, '').toUpperCase() === b.replace(/\s+/g, '').toUpperCase();

// One absence the student ticked at submission time, with the reason they
// gave for it and the DSA's decision on that specific absence.
export interface CertificateAbsenceSelection {
  id: number;
  attendanceRecordId: number | null;
  courseSisId: string | null;
  courseName: string | null;
  instructorName: string | null;
  professorId: string | null;
  markedAt: string | null;
  markedTime: string | null;
  attendanceStatus: string | null;
  appealReason: AppealReason;
  // Date of the missed quiz/exam; set when appealReason is QUIZ_EXAM_MISSING.
  quizDate: string | null;
  dsaDecision: DsaDecision;
}

export interface AbsenceCertificateSubmitPayload {
  studentName: string;
  studentEmail: string;
}

export interface HCReviewPayload {
  medicalType: MedicalType;
  medicalStartDate: string;
  medicalEndDate: string;
  healthCenterStatus: 'APPROVED_HC' | 'REJECTED_HC';
  healthCenterReviewerName: string;
  healthCenterSignature: string;
  healthCenterRejectionReason: HcRejectionReason | null;
  healthCenterComments: string;
}

// One attendance record from attendance.aui.ma's /api/v1/attendance/filter
// (proxied via the gateway). Field names match the API's snake_case JSON.
export interface AttendanceFilterRecord {
  id: number;
  student_sis_id: string;
  course_sis_id: string;
  course_name: string | null;
  marked_by_sis_id: string | null;
  instructor_name: string | null;
  status: string | null;        // e.g. "absent"
  session_type: string | null;  // e.g. "morning"
  session_date: string | null;  // e.g. "2026-09-15"
}

// One course of the student, with or without absences (gateway /api/attendance/courses).
export interface StudentCourse {
  courseSisId: string;
  courseName: string;
  instructorName: string | null;
  professorId: string | null;
  absences: number;
}

export interface DsaReviewPayload {
  dsaReviewer: string;
  decisions: { selectionId: number; dsaDecision: DsaChoice }[];
}

// One course the student picked (one entry per course), ready to send back on submission.
export interface SelectedAbsencePayload {
  attendanceRecordId: number | null;
  courseSisId: string | null;
  courseName: string | null;
  instructorName: string | null;
  professorId: string | null;
  markedAt: string | null;
  markedTime: string | null;
  attendanceStatus: string | null;
  appealReason: AppealReason;
  quizDate: string | null;
}

// Rolls up each absence's own DSA decision into one summary for list/badge
// display — decisions are per absence, but a certificate row needs one status.
export function summarizeDsaDecisions(cert: AbsenceCertificate): 'PENDING' | 'APPROVED' | 'REJECTED' | 'NO_WF' | 'MIXED' | null {
  if (!cert.absenceSelections || cert.absenceSelections.length === 0) return null;
  const decisions = cert.absenceSelections.map(s => s.dsaDecision);
  if (decisions.some(d => d === 'PENDING')) return 'PENDING';
  if (decisions.every(d => d === 'APPROVED')) return 'APPROVED';
  if (decisions.every(d => d === 'REJECTED')) return 'REJECTED';
  if (decisions.every(d => d === 'NO_WF')) return 'NO_WF';
  return 'MIXED';
}

// True once the Health Center step is behind (approved) or was never needed
// (additional documents only).
export const isHcCleared = (cert: AbsenceCertificate): boolean =>
  cert.healthCenterStatus === 'APPROVED_HC' || cert.healthCenterStatus === 'NOT_REQUIRED_HC';

// When the request reached the DSA: HC review date, or submission if HC review was not needed.
export const dsaReceivedDate = (cert: AbsenceCertificate): string | null =>
  cert.healthCenterStatus === 'NOT_REQUIRED_HC' ? cert.submissionDate : cert.healthCenterReviewDate;

// A certificate is only actionable by the DSA once the Health Center step is
// cleared; from then on each absence selection is decided individually.
// "Pending" = HC-cleared with at least one absence still undecided.
export function isDsaPending(cert: AbsenceCertificate): boolean {
  return isHcCleared(cert)
    && (cert.absenceSelections ?? []).some(s => s.dsaDecision === 'PENDING');
}

// "Decided" (history) = HC-cleared, has absences, and none left undecided.
export function isDsaDecided(cert: AbsenceCertificate): boolean {
  const sels = cert.absenceSelections ?? [];
  return isHcCleared(cert)
    && sels.length > 0
    && sels.every(s => s.dsaDecision !== 'PENDING');
}
