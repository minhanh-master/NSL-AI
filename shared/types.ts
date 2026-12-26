export type GradeLevel = 6 | 7 | 8 | 9;
export type NlsLevel = 'TC1' | 'TC2';
export type AiStrand = 'A' | 'B' | 'C' | 'D';
export type RelationStrength = 'truc_tiep' | 'bo_tro' | 'gian_tiep' | 'bo_tro_truc_tiep';
export type VerificationStatus = 'verified' | 'needs_review';

export interface SubSubjectOption {
  id: string;
  label: string;
}

export interface SubjectOption {
  id: string;
  label: string;
  subSubjects?: SubSubjectOption[];
  integrationStrategy: string;
}

export interface NlsIndicator {
  code: string;
  domainId: number;
  domainName: string;
  componentId: string;
  componentName: string;
  level: NlsLevel;
  applicableGrades: GradeLevel[];
  description: string;
  verificationStatus: VerificationStatus;
  reviewNote?: string;
  sourceRef: string;
}

export interface AiCompetencyCode {
  code: string;
  grade: GradeLevel;
  strand: AiStrand;
  subtopic: string;
  isExtended: boolean;
  mappedComponents: string[];
  officialDescription: string | null;
  pedagogicalContext: string;
  verificationStatus: VerificationStatus;
  reviewNote?: string;
  sourceRef: string;
}

export interface ComponentMatrixEntry {
  componentId: string;
  componentName: string;
  domainId: number;
  domainName: string;
  tc1Indicators: NlsIndicator[];
  tc2Indicators: NlsIndicator[];
  relationStrength: RelationStrength;
  aiStrandsSummary: string;
  aiFocus: string;
  aiCodesByGrade: Record<GradeLevel, { core: string[]; extended: string[] }>;
  sourceRef: string;
}

export interface DomainOverview {
  domainId: number;
  domainName: string;
  aiStrands: string;
  relationLabel: string;
  focusSummary: string;
  integrationCaution: string;
}

export interface ParsedDocumentBlock {
  index: number;
  type: 'paragraph' | 'table_cell' | 'heading';
  text: string;
  xmlParagraphIndex: number;
  inTable?: boolean;
  tableIndex?: number;
  rowIndex?: number;
  cellIndex?: number;
  isHeading?: boolean;
  hasFormula?: boolean;
  hasImage?: boolean;
  hasExistingIntegration?: boolean;
}

export interface ParsedActivity {
  id: string;
  title: string;
  blockIndex: number;
  xmlParagraphIndex: number;
  endBlockIndex: number;
  activityKind: 'khoi_dong' | 'hinh_thanh' | 'luyen_tap' | 'van_dung' | 'thuc_hanh' | 'mo_rong' | 'danh_gia' | 'khac';
  snippet: string;
  hasObjectiveSubSection: boolean;
  hasContentSubSection: boolean;
  hasProductSubSection: boolean;
  hasOrganizationSubSection: boolean;
  insertAfterBlockIndex: number;
  insertAfterXmlParagraphIndex: number;
}

export interface RubricCriterionRow {
  criterionName: string;
  weight: string;
  levelExcellent: string;
  levelGood: string;
  levelPass: string;
  levelNeedsWork: string;
}

export interface LessonEndAppendix {
  lessonId: string;
  lessonTitle: string;
  endBlockIndex: number;
  endXmlParagraphIndex: number;
  rubricTitle: string;
  criteria: RubricCriterionRow[];
  storageTitle: string;
  storageUrl: string;
  storageNote: string;
  qrDataUrl?: string;
  enabled: boolean;
}

export interface ParsedLesson {
  id: string;
  title: string;
  periodInfo?: string;
  startBlockIndex: number;
  endBlockIndex: number;
  endXmlParagraphIndex: number;
  objectivesBlockIndex: number | null;
  objectivesXmlParagraphIndex: number | null;
  activities: ParsedActivity[];
}

export interface DocumentIntegrityBaseline {
  paragraphCount: number;
  tableCount: number;
  imageCount: number;
  mediaFiles: Record<string, string>;
  equationCount: number;
  oleObjectCount: number;
  headerCount: number;
  footerCount: number;
  hyperlinkCount: number;
  bookmarkCount: number;
  originalParagraphTexts: string[];
}

export interface ParsedDocumentStructure {
  fileFormat: 'docx' | 'doc' | 'pdf';
  detectedSubject: string | null;
  detectedGrade: GradeLevel | null;
  lessonCount: number;
  lessons: ParsedLesson[];
  blocks: ParsedDocumentBlock[];
  existingIntegrationDetected: boolean;
  existingIntegrationCodes: string[];
  isScannedPdf?: boolean;
  conversionWarnings: string[];
  qualitySufficient: boolean;
  qualityErrorReason?: string;
  baseline: DocumentIntegrityBaseline;
}

export interface IntegrationProposal {
  id: string;
  lessonId: string;
  lessonTitle: string;
  activityId: string;
  activityTitle: string;
  placement: 'objectives' | 'activity';
  targetBlockIndex: number;
  targetXmlParagraphIndex: number;
  insertionPosition: 'after_paragraph' | 'inside_cell_end';
  nlsCode: string;
  nlsDescription: string;
  aiCode: string | null;
  aiContext: string | null;
  aiIsExtended: boolean;
  integrationText: string;
  studentTask: string;
  expectedEvidence: string;
  evaluationCriteria: string;
  deviceFallbackNote: string;
  rationale: string;
  enabled: boolean;
  editedByUser?: boolean;
}

export interface ValidationIssue {
  id: string;
  tier: 1 | 2 | 3 | 4 | 5 | 6;
  severity: 'error' | 'warning' | 'info';
  message: string;
  proposalId?: string;
  autoFixed?: boolean;
}

export interface ValidationTierSummary {
  tier: 1 | 2 | 3 | 4 | 5 | 6;
  name: string;
  passed: boolean;
  checkedCount: number;
  errorCount: number;
  warningCount: number;
  autoFixedCount: number;
  details: string;
}

export interface ValidationReport {
  overallPassed: boolean;
  runAt: string;
  attemptCount: number;
  tiers: ValidationTierSummary[];
  issues: ValidationIssue[];
  originalVsOutputDiff: {
    originalParagraphsPreserved: boolean;
    originalTablesPreserved: boolean;
    originalImagesPreserved: boolean;
    originalEquationsPreserved: boolean;
    originalHeadersFootersPreserved: boolean;
    insertedIntegrationParagraphs: number;
    addedRubricTables?: number;
    addedQrImages?: number;
    styleAppliedCorrectly: boolean;
    docxReadable: boolean;
    pdfReadable: boolean;
  };
}

export interface ProcessingStepState {
  step: number;
  label: string;
  status: 'pending' | 'in_progress' | 'completed' | 'error';
  detail?: string;
  updatedAt?: string;
}

export interface MismatchInfo {
  hasMismatch: boolean;
  selectedSubject: string;
  detectedSubject: string | null;
  selectedGrade: GradeLevel;
  detectedGrade: GradeLevel | null;
  message: string;
  confirmedByUser: boolean;
}

export interface PreviewBlock {
  id: string;
  kind: 'original' | 'original_table_row' | 'integrated' | 'appendix_rubric_qr';
  text: string;
  headingLabel?: string;
  cells?: string[];
  tableIndex?: number;
  isTableHeader?: boolean;
  inTable?: boolean;
  isHeading?: boolean;
  hasFormula?: boolean;
  hasImage?: boolean;
  proposalId?: string;
  nlsCode?: string;
  aiCode?: string | null;
  lessonTitle?: string;
  activityTitle?: string;
  appendix?: LessonEndAppendix;
}

export interface JobSummaryReport {
  subjectLabel: string;
  subSubjectLabel?: string;
  grade: GradeLevel;
  lessonTitles: string[];
  lessonsProcessed: number;
  nlsIndicatorCount: number;
  aiCodeCount: number;
  integratedActivities: string[];
}

export interface JobStateResponse {
  jobId: string;
  originalFileName: string;
  fileFormat: 'docx' | 'doc' | 'pdf';
  fileSize: number;
  subjectId: string;
  subSubjectId?: string;
  grade: GradeLevel;
  status: 'uploaded' | 'needs_mismatch_confirmation' | 'processing' | 'completed' | 'failed';
  currentStep: number;
  steps: ProcessingStepState[];
  mismatchInfo?: MismatchInfo;
  conversionWarnings: string[];
  existingIntegrationDetected: boolean;
  existingIntegrationCodes: string[];
  summary?: JobSummaryReport;
  proposals: IntegrationProposal[];
  appendices: LessonEndAppendix[];
  customStorageUrl?: string;
  previewBlocks: PreviewBlock[];
  validationReport?: ValidationReport;
  docxReady: boolean;
  pdfReady: boolean;
  outputDocxName: string;
  outputPdfName: string;
  expiresAt: string;
  error?: string;
}
