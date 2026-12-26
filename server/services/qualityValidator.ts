import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { DOMParser } from '@xmldom/xmldom';
import JSZip from 'jszip';
import type {
  GradeLevel,
  IntegrationProposal,
  ParsedDocumentStructure,
  ValidationIssue,
  ValidationReport,
  ValidationTierSummary,
} from '../../shared/types.ts';
import {
  areNlsAndAiCompatible,
  COMPONENT_MATRIX,
  findAiCode,
  findNlsIndicator,
  getNlsLevelForGrade,
  isValidAiCodeForGrade,
  isValidNlsCodeForGrade,
} from '../data/competencyDatabase.ts';
import { parseDocxArchive } from './documentParser.ts';

const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

function sanitizeIntegrationText(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function pickFallbackNlsCode(grade: GradeLevel, activityTitle: string): string {
  const level = getNlsLevelForGrade(grade);
  const lower = activityTitle.toLowerCase();
  if (/khởi động|mở đầu/.test(lower)) return `1.1.${level}b`;
  if (/vận dụng|dự án|sáng tạo/.test(lower)) return `3.1.${level}a`;
  if (/thực hành|thí nghiệm/.test(lower)) return `1.2.${level}b`;
  if (/đánh giá/.test(lower)) return `6.3.${level}a`;
  return `1.2.${level}a`;
}

function pickCompatibleCoreAiCode(nlsCode: string, grade: GradeLevel): string | null {
  const ind = findNlsIndicator(nlsCode);
  if (!ind) return null;
  const comp = COMPONENT_MATRIX.find((c) => c.componentId === ind.componentId);
  if (!comp) return null;
  const group = comp.aiCodesByGrade[grade];
  return group.core[0] ?? null;
}

export function validateAndRepairProposals(
  proposals: IntegrationProposal[],
  structure: ParsedDocumentStructure,
  grade: GradeLevel,
  autoRepair = true,
): {
  repairedProposals: IntegrationProposal[];
  tiers: ValidationTierSummary[];
  issues: ValidationIssue[];
} {
  const working: IntegrationProposal[] = proposals.map((p) => ({ ...p }));
  const issues: ValidationIssue[] = [];

  // =========================================================
  // TẦNG 1: Kiểm tra dữ liệu năng lực
  // =========================================================
  let t1Errors = 0;
  let t1Warnings = 0;
  let t1AutoFixed = 0;
  const seenActivityKeys = new Set<string>();

  for (const prop of working) {
    if (!prop.enabled) continue;

    // 1.1 Validate NLS code existence & TC1/TC2 grade alignment
    if (!isValidNlsCodeForGrade(prop.nlsCode, grade)) {
      if (autoRepair) {
        const ind = findNlsIndicator(prop.nlsCode);
        const expectedLevel = getNlsLevelForGrade(grade);
        let replacement = pickFallbackNlsCode(grade, prop.activityTitle);
        if (ind) {
          const sameComp = COMPONENT_MATRIX.find((c) => c.componentId === ind.componentId);
          const candidateList = expectedLevel === 'TC1' ? sameComp?.tc1Indicators : sameComp?.tc2Indicators;
          if (candidateList && candidateList.length > 0) replacement = candidateList[0].code;
        }
        const repInd = findNlsIndicator(replacement)!;
        issues.push({
          id: `t1_nls_${prop.id}`,
          tier: 1,
          severity: 'warning',
          message: `Đã tự động hiệu chỉnh mã NLS "${prop.nlsCode}" sang "${replacement}" để đúng mức ${expectedLevel} (Khối ${grade}).`,
          proposalId: prop.id,
          autoFixed: true,
        });
        prop.nlsCode = replacement;
        prop.nlsDescription = repInd.description;
        t1AutoFixed++;
      } else {
        issues.push({
          id: `t1_nls_${prop.id}`,
          tier: 1,
          severity: 'error',
          message: `Mã NLS "${prop.nlsCode}" không tồn tại hoặc không thuộc mức ${getNlsLevelForGrade(grade)} của Khối ${grade}.`,
          proposalId: prop.id,
        });
        t1Errors++;
      }
    } else {
      const ind = findNlsIndicator(prop.nlsCode)!;
      if (prop.nlsDescription !== ind.description) {
        prop.nlsDescription = ind.description;
      }
    }

    // 1.2 Prevent duplicating codes already existing in the uploaded lesson plan
    if (structure.existingIntegrationCodes.includes(prop.nlsCode) && prop.placement === 'activity') {
      issues.push({
        id: `t1_exist_${prop.id}`,
        tier: 1,
        severity: 'info',
        message: `Giáo án gốc đã có đề cập mã ${prop.nlsCode}; đã kiểm tra tránh chèn lặp nội dung trùng.`,
        proposalId: prop.id,
      });
    }

    // 1.3 Validate AI code existence, grade prefix, and matrix compatibility (only 1:1 compatibility on individual activities; objectives aggregates across activities)
    if (prop.aiCode) {
      const gradeValid = isValidAiCodeForGrade(prop.aiCode, grade);
      const pairCompatible =
        prop.placement === 'objectives' ? true : areNlsAndAiCompatible(prop.nlsCode, prop.aiCode, grade);
      if (!gradeValid || !pairCompatible) {
        if (autoRepair) {
          const fallbackAi = pickCompatibleCoreAiCode(prop.nlsCode, grade);
          issues.push({
            id: `t1_ai_${prop.id}`,
            tier: 1,
            severity: 'warning',
            message: fallbackAi
              ? `Đã hiệu chỉnh mã AI "${prop.aiCode}" sang mã cốt lõi "${fallbackAi}" phù hợp với Khối ${grade} và mã NLS ${prop.nlsCode}.`
              : `Đã gỡ mã AI "${prop.aiCode}" vì không tương thích với Khối ${grade} / mã NLS ${prop.nlsCode}.`,
            proposalId: prop.id,
            autoFixed: true,
          });
          prop.aiCode = fallbackAi;
          prop.aiIsExtended = false;
          t1AutoFixed++;
        } else {
          issues.push({
            id: `t1_ai_${prop.id}`,
            tier: 1,
            severity: 'error',
            message: `Mã AI "${prop.aiCode}" không hợp lệ cho Khối ${grade} hoặc không khớp bảng đối chiếu với ${prop.nlsCode}.`,
            proposalId: prop.id,
          });
          t1Errors++;
        }
      } else {
        const aiInfo = findAiCode(prop.aiCode)!;
        prop.aiIsExtended = aiInfo.isExtended;
        if (aiInfo.verificationStatus === 'needs_review') {
          t1Warnings++;
        }
      }
    }

    // 1.4 Deduplicate same activity + same NLS code
    if (prop.placement === 'activity') {
      const key = `${prop.lessonId}::${prop.activityId}::${prop.nlsCode}`;
      if (seenActivityKeys.has(key)) {
        if (autoRepair) {
          prop.enabled = false;
          t1AutoFixed++;
          issues.push({
            id: `t1_dup_${prop.id}`,
            tier: 1,
            severity: 'warning',
            message: `Đã loại bỏ đề xuất trùng lặp mã ${prop.nlsCode} tại ${prop.activityTitle}.`,
            proposalId: prop.id,
            autoFixed: true,
          });
        } else {
          t1Errors++;
        }
      } else {
        seenActivityKeys.add(key);
      }
    }
  }

  const t1Summary: ValidationTierSummary = {
    tier: 1,
    name: 'Tầng 1 · Kiểm tra dữ liệu năng lực',
    passed: t1Errors === 0,
    checkedCount: working.filter((p) => p.enabled).length,
    errorCount: t1Errors,
    warningCount: t1Warnings,
    autoFixedCount: t1AutoFixed,
    details: `Kiểm tra tồn tại mã NLS/AI trong cơ sở dữ liệu nguồn, đối chiếu mức ${getNlsLevelForGrade(grade)} (Khối ${grade}) và loại bỏ mã trùng lặp.`,
  };

  // =========================================================
  // TẦNG 2: Kiểm tra tính khoa học và sư phạm
  // =========================================================
  let t2Errors = 0;
  let t2Warnings = 0;
  let t2AutoFixed = 0;

  const piiActionRegex =
    /(?:nhập|cung\s+cấp|gửi|tải\s+lên|chia\s+sẻ)\s+(?:[a-zA-ZÀ-ỹ0-9_]+\s+){0,2}(?:số\s+điện\s+thoại|địa\s+chỉ\s+nhà|căn\s+cước|cccd|ảnh\s+khuôn\s+mặt|dữ\s+liệu\s+cá\s+nhân|thông\s+tin\s+định\s+danh\s+cá\s+nhân)|tải\s+ảnh\s+cá\s+nhân\s+lên\s+ai/gi;
  const negationPrefixRegex = /(?:không|tránh|cấm|đừng|nghiêm\s+cấm|hạn\s+chế|bảo\s+vệ|bảo\s+mật|tuyệt\s+đối\s+không)(?:\s+(?:được|nên|phép|tự\s+ý))?\s*$/i;
  const redactAffirmativePii = (text: string): { updated: string; matchedAffirmative: boolean } => {
    let matchedAffirmative = false;
    const updated = text.replace(piiActionRegex, (match, offset: number) => {
      const before = text.slice(Math.max(0, offset - 45), offset);
      const lastClauseStart = Math.max(
        before.lastIndexOf('.'),
        before.lastIndexOf(','),
        before.lastIndexOf(';'),
        before.lastIndexOf(':'),
        before.lastIndexOf('('),
        before.lastIndexOf('\n'),
      );
      const clausePrefix = lastClauseStart >= 0 ? before.slice(lastClauseStart + 1) : before;
      if (negationPrefixRegex.test(clausePrefix.trimEnd())) {
        return match; // Keep protective guidance intact (e.g. "không nhập dữ liệu cá nhân")
      }
      matchedAffirmative = true;
      return 'sử dụng dữ liệu học tập ẩn danh do giáo viên cung cấp';
    });
    return { updated, matchedAffirmative };
  };
  const teacherOnlyToolPattern = /^(?:giáo viên\s+(?:chiếu|trình chiếu)\s+powerpoint|gv\s+dùng\s+máy\s+chiếu)\.?$/i;

  for (const prop of working) {
    if (!prop.enabled || prop.placement !== 'activity') continue;

    const taskScan = redactAffirmativePii(prop.studentTask);
    const textScan = redactAffirmativePii(prop.integrationText);
    if (taskScan.matchedAffirmative || textScan.matchedAffirmative) {
      if (autoRepair) {
        prop.studentTask = taskScan.updated;
        prop.integrationText = textScan.updated;
        t2AutoFixed++;
        issues.push({
          id: `t2_pii_${prop.id}`,
          tier: 2,
          severity: 'warning',
          message: `Đã tự động loại bỏ yêu cầu cung cấp dữ liệu cá nhân/nhạy cảm cho công cụ AI tại ${prop.activityTitle}.`,
          proposalId: prop.id,
          autoFixed: true,
        });
      } else {
        t2Errors++;
      }
    }

    if (teacherOnlyToolPattern.test(prop.studentTask.trim())) {
      t2Warnings++;
      issues.push({
        id: `t2_passive_${prop.id}`,
        tier: 2,
        severity: 'warning',
        message: `Nhiệm vụ tại ${prop.activityTitle} cần mô tả hoạt động thực hành của học sinh thay vì chỉ thao tác trình chiếu của giáo viên.`,
        proposalId: prop.id,
      });
    }

    if (!prop.studentTask.trim() || !prop.expectedEvidence.trim() || !prop.evaluationCriteria.trim()) {
      if (autoRepair) {
        if (!prop.studentTask.trim()) {
          prop.studentTask = 'Học sinh thực hiện nhiệm vụ số theo nhóm, đối chiếu kết quả với sách giáo khoa và ghi nhận nguồn tham khảo.';
        }
        if (!prop.expectedEvidence.trim()) {
          prop.expectedEvidence = 'Phiếu học tập có ghi chú nguồn số/kết quả kiểm chứng thông tin.';
        }
        if (!prop.evaluationCriteria.trim()) {
          prop.evaluationCriteria = 'Đánh giá qua mức độ chính xác của thông tin đã kiểm chứng và tính hợp tác nhóm.';
        }
        t2AutoFixed++;
      } else {
        t2Errors++;
      }
    }

    if (!prop.deviceFallbackNote.trim()) {
      if (autoRepair) {
        prop.deviceFallbackNote =
          'Nếu học sinh không có thiết bị cá nhân, giáo viên tổ chức làm việc theo nhóm dùng chung thiết bị hoặc trình chiếu trực tiếp trên màn hình lớp học.';
        t2AutoFixed++;
      } else {
        t2Warnings++;
      }
    }
  }

  const t2Summary: ValidationTierSummary = {
    tier: 2,
    name: 'Tầng 2 · Kiểm tra tính khoa học và sư phạm',
    passed: t2Errors === 0,
    checkedCount: working.filter((p) => p.enabled && p.placement === 'activity').length,
    errorCount: t2Errors,
    warningCount: t2Warnings,
    autoFixedCount: t2AutoFixed,
    details: 'Xác minh nhiệm vụ học sinh rõ ràng, có sản phẩm/minh chứng đánh giá, bảo mật dữ liệu cá nhân và có phương án thiết bị dùng chung.',
  };

  // =========================================================
  // TẦNG 3: Kiểm tra tính thống nhất (Mục tiêu ↔ Hoạt động ↔ Minh chứng ↔ Đánh giá)
  // =========================================================
  let t3Errors = 0;
  let t3Warnings = 0;
  let t3AutoFixed = 0;

  const lessonIds = Array.from(new Set(working.map((p) => p.lessonId)));
  for (const lId of lessonIds) {
    const activeActivities = working.filter((p) => p.enabled && p.lessonId === lId && p.placement === 'activity');
    const objProposals = working.filter((p) => p.lessonId === lId && p.placement === 'objectives');

    const activityNlsCodes = Array.from(new Set(activeActivities.map((a) => a.nlsCode)));
    const activityAiCodes = Array.from(new Set(activeActivities.map((a) => a.aiCode).filter((x): x is string => Boolean(x))));

    if (activeActivities.length === 0) {
      for (const obj of objProposals) {
        if (obj.enabled) {
          if (autoRepair) {
            obj.enabled = false;
            t3AutoFixed++;
          } else {
            t3Errors++;
          }
        }
      }
      continue;
    }

    // Rebuild or verify objectives alignment so Mục tiêu matches 100% of active activities
    if (objProposals.length > 0) {
      const primaryObj = objProposals[0];
      const existingNlsInObj: string[] = primaryObj.integrationText.match(/\b[1-6]\.[1-4]\.TC[12][a-d]\b/g) ?? [];
      const existingAiInObj: string[] = primaryObj.integrationText.match(/\b[6-9]\.[A-D][1-5]\.(?:MR)?\d+\b/g) ?? [];

      const nlsMismatch =
        activityNlsCodes.some((c) => !existingNlsInObj.includes(c)) ||
        existingNlsInObj.some((c) => !activityNlsCodes.includes(c));
      const aiMismatch =
        activityAiCodes.some((c) => !existingAiInObj.includes(c)) ||
        existingAiInObj.some((c) => !activityAiCodes.includes(c));

      if (nlsMismatch || aiMismatch) {
        if (autoRepair) {
          const lines: string[] = [];
          for (const code of activityNlsCodes) {
            const ind = findNlsIndicator(code);
            lines.push(`- Năng lực số (${code}): Học sinh ${ind ? ind.description.charAt(0).toLowerCase() + ind.description.slice(1) : 'vận dụng kỹ năng số phù hợp nhiệm vụ bài học.'}`);
          }
          for (const aiCode of activityAiCodes) {
            const matchedAct = activeActivities.find((a) => a.aiCode === aiCode);
            const aiInfo = findAiCode(aiCode);
            const desc =
              aiInfo?.officialDescription ||
              matchedAct?.aiContext ||
              'Biết sử dụng công cụ AI hỗ trợ học tập và đối chiếu kiểm chứng với nguồn tin cậy.';
            lines.push(`- Năng lực AI (${aiCode}): ${desc}`);
          }
          primaryObj.integrationText = lines.join('\n');
          primaryObj.nlsCode = activityNlsCodes[0];
          primaryObj.aiCode = activityAiCodes[0] ?? null;
          primaryObj.aiIsExtended = primaryObj.aiCode ? Boolean(findAiCode(primaryObj.aiCode)?.isExtended) : false;
          primaryObj.enabled = true;
          for (let extra = 1; extra < objProposals.length; extra++) {
            objProposals[extra].enabled = false;
          }
          t3AutoFixed++;
          issues.push({
            id: `t3_sync_${lId}`,
            tier: 3,
            severity: 'info',
            message: `Đã đồng bộ phần Mục tiêu của "${activeActivities[0].lessonTitle}" khớp hoàn toàn với các hoạt động học đã tích hợp.`,
            proposalId: primaryObj.id,
            autoFixed: true,
          });
        } else {
          t3Errors++;
          issues.push({
            id: `t3_mismatch_${lId}`,
            tier: 3,
            severity: 'error',
            message: `Mã năng lực ở phần Mục tiêu chưa khớp với các hoạt động dạy học trong "${activeActivities[0].lessonTitle}".`,
          });
        }
      } else {
        // Keep primary objective metadata synchronized even when text already matches
        primaryObj.nlsCode = activityNlsCodes[0];
        primaryObj.aiCode = activityAiCodes[0] ?? null;
        primaryObj.aiIsExtended = primaryObj.aiCode ? Boolean(findAiCode(primaryObj.aiCode)?.isExtended) : false;
      }
    }
  }

  const t3Summary: ValidationTierSummary = {
    tier: 3,
    name: 'Tầng 3 · Kiểm tra tính thống nhất toàn bài',
    passed: t3Errors === 0,
    checkedCount: lessonIds.length,
    errorCount: t3Errors,
    warningCount: t3Warnings,
    autoFixedCount: t3AutoFixed,
    details: 'Đối chiếu nhất quán chuỗi Mục tiêu → Mã năng lực → Hoạt động học → Nhiệm vụ → Sản phẩm → Minh chứng → Đánh giá.',
  };

  // =========================================================
  // TẦNG 4: Kiểm tra ngôn ngữ (chỉ phần tích hợp)
  // =========================================================
  let t4Errors = 0;
  let t4Warnings = 0;
  let t4AutoFixed = 0;
  const placeholderRegex = /\b(?:undefined|null|NaN|TODO|FIXME)\b/;

  for (const prop of working) {
    if (!prop.enabled) continue;
    const before = prop.integrationText;
    let cleaned = sanitizeIntegrationText(before);

    if (placeholderRegex.test(cleaned)) {
      if (autoRepair) {
        cleaned = cleaned.replace(placeholderRegex, '').replace(/\s{2,}/g, ' ').trim();
        t4AutoFixed++;
      } else {
        t4Errors++;
      }
    }

    // Deduplicate consecutive identical lines inside integrationText & strip redundant header line
    const headingLineRegex = /^tích\s*hợp\s*năng\s*lực\s*số\s*(?:và|&)\s*ai\s*[:.\-–]?$/i;
    const rawLines = cleaned.split('\n');
    const dedupLines: string[] = [];
    for (const l of rawLines) {
      const trimmedLine = l.trim();
      if (headingLineRegex.test(trimmedLine)) continue;
      if (dedupLines[dedupLines.length - 1] !== l) dedupLines.push(l);
    }
    cleaned = dedupLines.join('\n').trim();

    if (cleaned !== before) {
      prop.integrationText = cleaned;
      t4AutoFixed++;
    }

    if (prop.integrationText.length < 15) {
      t4Warnings++;
      issues.push({
        id: `t4_short_${prop.id}`,
        tier: 4,
        severity: 'warning',
        message: `Nội dung tích hợp tại "${prop.activityTitle}" còn ngắn, nên bổ sung mô tả cụ thể hơn.`,
        proposalId: prop.id,
      });
    }
  }

  const t4Summary: ValidationTierSummary = {
    tier: 4,
    name: 'Tầng 4 · Kiểm tra ngôn ngữ và diễn đạt',
    passed: t4Errors === 0,
    checkedCount: working.filter((p) => p.enabled).length,
    errorCount: t4Errors,
    warningCount: t4Warnings,
    autoFixedCount: t4AutoFixed,
    details: 'Rà soát chính tả, ngắt câu, trùng lặp và thuật ngữ sư phạm trong nội dung tích hợp (không chỉnh sửa văn bản gốc của giáo viên).',
  };

  return {
    repairedProposals: working,
    tiers: [t1Summary, t2Summary, t3Summary, t4Summary],
    issues,
  };
}

export async function validateGeneratedFiles(
  workingDocxPath: string,
  outputDocxPath: string,
  outputPdfPath: string,
  baselineStructure: ParsedDocumentStructure,
  tier1to4Tiers: ValidationTierSummary[],
  priorIssues: ValidationIssue[],
  attemptCount: number,
  expectedAddedTables = 0,
  expectedAddedQrImages = 0,
): Promise<ValidationReport> {
  const issues: ValidationIssue[] = [...priorIssues];
  let t5Errors = 0;
  let t5Warnings = 0;
  let t6Errors = 0;

  let styleAppliedCorrectly = false;
  let docxReadable = false;
  let pdfReadable = false;
  let insertedIntegrationParagraphs = 0;

  // =========================================================
  // TẦNG 5: Kiểm tra định dạng tài liệu (DOCX + PDF thực tế)
  // =========================================================
  try {
    const outBuf = await fs.readFile(outputDocxPath);
    const outZip = await JSZip.loadAsync(outBuf);
    const stylesXml = await outZip.file('word/styles.xml')?.async('string');
    const docXml = await outZip.file('word/document.xml')?.async('string');

    if (stylesXml && docXml) {
      docxReadable = true;
      const parser = new DOMParser();
      const stylesDoc = parser.parseFromString(stylesXml, 'application/xml');
      const styleEls = stylesDoc.getElementsByTagNameNS(WORD_NS, 'style');
      let hasStyleDef = false;
      for (let i = 0; i < styleEls.length; i++) {
        const sId = styleEls[i].getAttribute('w:styleId') || styleEls[i].getAttribute('styleId');
        if (sId === 'NLS_AI_Integration') {
          hasStyleDef = true;
          break;
        }
      }

      const outDoc = parser.parseFromString(docXml, 'application/xml');
      const pEls = outDoc.getElementsByTagNameNS(WORD_NS, 'p');
      let allStyledRunsValid = true;
      for (let i = 0; i < pEls.length; i++) {
        const p = pEls[i];
        const pStyles = p.getElementsByTagNameNS(WORD_NS, 'pStyle');
        const isInt =
          pStyles.length > 0 &&
          (pStyles[0].getAttribute('w:val') === 'NLS_AI_Integration' ||
            pStyles[0].getAttribute('val') === 'NLS_AI_Integration');
        if (!isInt) continue;
        insertedIntegrationParagraphs++;

        const rPrs = p.getElementsByTagNameNS(WORD_NS, 'rPr');
        if (rPrs.length === 0) {
          allStyledRunsValid = false;
          continue;
        }
        const rPr = rPrs[0];
        const rFonts = rPr.getElementsByTagNameNS(WORD_NS, 'rFonts');
        const color = rPr.getElementsByTagNameNS(WORD_NS, 'color');
        const sz = rPr.getElementsByTagNameNS(WORD_NS, 'sz');
        const italic = rPr.getElementsByTagNameNS(WORD_NS, 'i');

        const fontOk = rFonts.length > 0 && rFonts[0].getAttribute('w:ascii') === 'Times New Roman';
        const colorOk = color.length > 0 && color[0].getAttribute('w:val') === '008000';
        const sizeOk = sz.length > 0 && sz[0].getAttribute('w:val') === '24';
        const italicOk = italic.length > 0;

        if (!fontOk || !colorOk || !sizeOk || !italicOk) {
          allStyledRunsValid = false;
        }
      }

      styleAppliedCorrectly = hasStyleDef && (insertedIntegrationParagraphs === 0 || allStyledRunsValid);
      if (!hasStyleDef) {
        t5Errors++;
        issues.push({
          id: 't5_missing_style',
          tier: 5,
          severity: 'error',
          message: 'Thiếu định nghĩa kiểu NLS_AI_Integration trong word/styles.xml của tệp DOCX đầu ra.',
        });
      }
      if (!allStyledRunsValid) {
        t5Errors++;
        issues.push({
          id: 't5_run_format',
          tier: 5,
          severity: 'error',
          message: 'Một số đoạn tích hợp chưa đúng chuẩn Times New Roman 12pt in nghiêng màu #008000.',
        });
      }
    } else {
      t5Errors++;
      issues.push({
        id: 't5_docx_corrupt',
        tier: 5,
        severity: 'error',
        message: 'Tệp DOCX đầu ra thiếu cấu trúc XML hợp lệ.',
      });
    }
  } catch (err) {
    t5Errors++;
    issues.push({
      id: 't5_docx_open_err',
      tier: 5,
      severity: 'error',
      message: `Không thể mở kiểm tra tệp DOCX đầu ra: ${(err as Error).message}`,
    });
  }

  try {
    const pdfStat = await fs.stat(outputPdfPath);
    const fd = await fs.open(outputPdfPath, 'r');
    const hdr = Buffer.alloc(8);
    await fd.read(hdr, 0, 8, 0);
    await fd.close();
    pdfReadable = pdfStat.size > 400 && hdr.subarray(0, 5).toString('ascii') === '%PDF-';
    if (!pdfReadable) {
      t5Errors++;
      issues.push({
        id: 't5_pdf_invalid',
        tier: 5,
        severity: 'error',
        message: 'Tệp PDF xuất ra không hợp lệ hoặc bị rỗng.',
      });
    }
  } catch {
    t5Errors++;
    issues.push({
      id: 't5_pdf_missing',
      tier: 5,
      severity: 'error',
      message: 'Không tìm thấy tệp PDF đầu ra.',
    });
  }

  const t5Summary: ValidationTierSummary = {
    tier: 5,
    name: 'Tầng 5 · Kiểm tra định dạng tài liệu',
    passed: t5Errors === 0,
    checkedCount: insertedIntegrationParagraphs,
    errorCount: t5Errors,
    warningCount: t5Warnings,
    autoFixedCount: 0,
    details: `Kiểm tra Style NLS_AI_Integration (Times New Roman, 12pt, Italic, #008000) trên ${insertedIntegrationParagraphs} đoạn chèn và khả năng mở tệp DOCX/PDF.`,
  };

  // =========================================================
  // TẦNG 6: So sánh tài liệu gốc với tài liệu đầu ra
  // =========================================================
  let originalParagraphsPreserved = false;
  let originalTablesPreserved = false;
  let originalImagesPreserved = false;
  let originalEquationsPreserved = false;
  let originalHeadersFootersPreserved = false;

  try {
    const outputParsed = await parseDocxArchive(outputDocxPath, baselineStructure.fileFormat);
    const base = baselineStructure.baseline;
    const out = outputParsed.baseline;

    // Verify every non-empty original paragraph exists in order in output
    const outTexts = outputParsed.blocks
      .filter((b) => !b.hasExistingIntegration)
      .map((b) => b.text);

    let cursor = 0;
    let allFoundInOrder = true;
    for (const origTxt of base.originalParagraphTexts) {
      if (!origTxt) continue;
      let found = false;
      while (cursor < outTexts.length) {
        if (outTexts[cursor] === origTxt) {
          found = true;
          cursor++;
          break;
        }
        cursor++;
      }
      if (!found) {
        allFoundInOrder = false;
        break;
      }
    }

    originalParagraphsPreserved = allFoundInOrder;
    originalTablesPreserved = out.tableCount === base.tableCount + expectedAddedTables;
    originalEquationsPreserved = out.equationCount === base.equationCount && out.oleObjectCount === base.oleObjectCount;
    originalHeadersFootersPreserved =
      out.headerCount === base.headerCount &&
      out.footerCount === base.footerCount &&
      out.hyperlinkCount === base.hyperlinkCount &&
      out.bookmarkCount === base.bookmarkCount;

    // Check binary hash of every original media asset while accounting for appended QR PNG images
    const mediaKeys = Object.keys(base.mediaFiles);
    const mediaHashesMatch = mediaKeys.every((k) => out.mediaFiles[k] === base.mediaFiles[k]);
    originalImagesPreserved = out.imageCount === base.imageCount + expectedAddedQrImages && mediaHashesMatch;

    if (!originalParagraphsPreserved) {
      t6Errors++;
      issues.push({
        id: 't6_para_diff',
        tier: 6,
        severity: 'error',
        message: 'Phát hiện sai lệch thứ tự hoặc nội dung đoạn văn bản gốc trong tệp đầu ra.',
      });
    }
    if (!originalTablesPreserved) {
      t6Errors++;
      issues.push({
        id: 't6_tbl_diff',
        tier: 6,
        severity: 'error',
        message: `Số lượng bảng biểu thay đổi bất thường (Gốc: ${base.tableCount}, Dự kiến Rubric: +${expectedAddedTables}, Đầu ra: ${out.tableCount}).`,
      });
    }
    if (!originalImagesPreserved) {
      t6Errors++;
      issues.push({
        id: 't6_img_diff',
        tier: 6,
        severity: 'error',
        message: `Phát hiện thay đổi số lượng hoặc mã toàn vẹn của hình ảnh/hình vẽ gốc (Gốc: ${base.imageCount}, QR mới: +${expectedAddedQrImages}, Đầu ra: ${out.imageCount}).`,
      });
    }
    if (!originalEquationsPreserved) {
      t6Errors++;
      issues.push({
        id: 't6_eq_diff',
        tier: 6,
        severity: 'error',
        message: 'Phát hiện thay đổi số lượng công thức Toán/Khoa học hoặc đối tượng nhúng.',
      });
    }
    if (!originalHeadersFootersPreserved) {
      t6Errors++;
      issues.push({
        id: 't6_hf_diff',
        tier: 6,
        severity: 'error',
        message: 'Phát hiện thay đổi Header/Footer, Hyperlink hoặc Bookmark gốc.',
      });
    }
  } catch (err) {
    t6Errors++;
    issues.push({
      id: 't6_compare_err',
      tier: 6,
      severity: 'error',
      message: `Lỗi đối chiếu toàn vẹn tài liệu gốc: ${(err as Error).message}`,
    });
  }

  const t6Summary: ValidationTierSummary = {
    tier: 6,
    name: 'Tầng 6 · Đối chiếu nguyên vẹn tài liệu gốc',
    passed: t6Errors === 0,
    checkedCount: 5,
    errorCount: t6Errors,
    warningCount: 0,
    autoFixedCount: 0,
    details: `So sánh cấu trúc XML, văn bản gốc, bảng biểu (+${expectedAddedTables} bảng Rubric), hình ảnh SHA-256 (+${expectedAddedQrImages} mã QR), công thức OMML/OLE và header/footer.`,
  };

  const allTiers = [...tier1to4Tiers, t5Summary, t6Summary];
  const overallPassed = allTiers.every((t) => t.passed) && baselineStructure.qualitySufficient;

  return {
    overallPassed,
    runAt: new Date().toISOString(),
    attemptCount,
    tiers: allTiers,
    issues,
    originalVsOutputDiff: {
      originalParagraphsPreserved,
      originalTablesPreserved,
      originalImagesPreserved,
      originalEquationsPreserved,
      originalHeadersFootersPreserved,
      insertedIntegrationParagraphs,
      addedRubricTables: expectedAddedTables,
      addedQrImages: expectedAddedQrImages,
      styleAppliedCorrectly,
      docxReadable,
      pdfReadable,
    },
  };
}
