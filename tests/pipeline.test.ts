import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DOMParser } from '@xmldom/xmldom';
import { Document, Header, Footer, Packer, Paragraph, Table, TableCell, TableRow, TextRun } from 'docx';
import JSZip from 'jszip';
import type { GradeLevel, IntegrationProposal, LessonEndAppendix } from '../shared/types.ts';
import {
  ALL_AI_CODES,
  ALL_NLS_INDICATORS,
  areNlsAndAiCompatible,
  COMPONENT_MATRIX,
  DOMAIN_OVERVIEWS,
  isValidAiCodeForGrade,
  isValidNlsCodeForGrade,
  SUBJECT_OPTIONS,
} from '../server/data/competencyDatabase.ts';
import { buildQrDataUrl } from '../server/services/aiEngine.ts';
import { parseDocxArchive, prepareWorkingDocx, validateUploadedFile } from '../server/services/documentParser.ts';
import {
  applyIntegrationsToDocx,
  buildDocumentPreviewBlocks,
  STANDARD_INTEGRATION_HEADING,
} from '../server/services/docxProcessor.ts';
import {
  addStudentSubmission,
  ensureStudentPortalFolder,
  getStudentPortalData,
} from '../server/services/jobStore.ts';
import { exportDocxToPdf } from '../server/services/pdfExporter.ts';
import { validateAndRepairProposals, validateGeneratedFiles } from '../server/services/qualityValidator.ts';
import { generateSampleDocxBuffer } from '../server/services/sampleGenerator.ts';

test('Competency Database contains full 6 domains, 24 components, 14 subjects, and strict grade/TC rules', () => {
  assert.equal(DOMAIN_OVERVIEWS.length, 6);
  assert.equal(COMPONENT_MATRIX.length, 24);
  assert.equal(SUBJECT_OPTIONS.length, 14);

  // TC1 belongs strictly to Grades 6 & 7; TC2 to Grades 8 & 9
  assert.equal(isValidNlsCodeForGrade('1.2.TC1a', 6), true);
  assert.equal(isValidNlsCodeForGrade('1.2.TC1a', 7), true);
  assert.equal(isValidNlsCodeForGrade('1.2.TC1a', 8), false);
  assert.equal(isValidNlsCodeForGrade('1.2.TC2a', 8), true);
  assert.equal(isValidNlsCodeForGrade('1.2.TC2a', 9), true);
  assert.equal(isValidNlsCodeForGrade('1.2.TC2a', 6), false);

  // Non-existent fabricated code must fail
  assert.equal(isValidNlsCodeForGrade('9.9.TC1z', 6), false);

  // AI codes must match exact grade prefix
  assert.equal(isValidAiCodeForGrade('6.A1.3', 6), true);
  assert.equal(isValidAiCodeForGrade('6.A1.3', 8), false);
  assert.equal(isValidAiCodeForGrade('8.A1.2', 8), true);
  assert.equal(areNlsAndAiCompatible('1.2.TC1a', '6.A1.3', 6), true);
  assert.equal(areNlsAndAiCompatible('1.2.TC1a', '8.A1.2', 6), false);

  // Incomplete entries and unverified AI descriptions are flagged needs_review
  const reviewNls = ALL_NLS_INDICATORS.filter((i) => i.verificationStatus === 'needs_review');
  assert.ok(reviewNls.some((i) => i.code === '4.3.TC1b'));
  assert.ok(reviewNls.some((i) => i.code === '5.2.TC2a'));
  assert.ok(ALL_AI_CODES.some((a) => a.verificationStatus === 'needs_review'));
});

test('File validation rejects corrupt, empty, and spoofed files', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nls-test-val-'));
  try {
    const emptyFile = path.join(tmpDir, 'empty.docx');
    await fs.writeFile(emptyFile, Buffer.alloc(0));
    await assert.rejects(() => validateUploadedFile(emptyFile, 'empty.docx'), /rỗng/);

    const spoofedDocx = path.join(tmpDir, 'fake.docx');
    await fs.writeFile(spoofedDocx, Buffer.from('not a zip file'));
    await assert.rejects(() => validateUploadedFile(spoofedDocx, 'fake.docx'), /không phải tài liệu Word OOXML/);

    const badExt = path.join(tmpDir, 'script.exe');
    await fs.writeFile(badExt, Buffer.from('MZ...'));
    await assert.rejects(() => validateUploadedFile(badExt, 'script.exe'), /Định dạng tệp không hợp lệ/);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('Full DOCX preservation + NLS_AI_Integration styling + 6-tier QA + PDF export on KHTN 8, Math 7, English 6, and multi-lesson docs', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nls-test-e2e-'));
  try {
    const cases: Array<{ id: string; grade: GradeLevel; nlsCode: string; aiCode: string }> = [
      { id: 'tieng_anh_6', grade: 6, nlsCode: '1.2.TC1a', aiCode: '6.A1.3' },
      { id: 'toan_7', grade: 7, nlsCode: '1.2.TC1b', aiCode: '7.C4.1' },
      { id: 'khtn_8', grade: 8, nlsCode: '1.2.TC2a', aiCode: '8.A1.2' },
    ];

    for (const c of cases) {
      const sample = await generateSampleDocxBuffer(c.id);
      const inPath = path.join(tmpDir, sample.fileName);
      const outDocx = path.join(tmpDir, `${c.id}_out.docx`);
      const outPdf = path.join(tmpDir, `${c.id}_out.pdf`);
      await fs.writeFile(inPath, sample.buffer);

      const structure = await parseDocxArchive(inPath, 'docx');
      assert.equal(structure.qualitySufficient, true);
      assert.ok(structure.lessons.length >= 1);
      assert.ok(structure.lessons[0].activities.length >= 2);

      const act = structure.lessons[0].activities[1];
      const proposals: IntegrationProposal[] = [
        {
          id: `obj_${c.id}`,
          lessonId: structure.lessons[0].id,
          lessonTitle: structure.lessons[0].title,
          activityId: `${structure.lessons[0].id}_objectives`,
          activityTitle: 'Mục tiêu bài học',
          placement: 'objectives',
          targetBlockIndex: structure.lessons[0].objectivesBlockIndex ?? 0,
          targetXmlParagraphIndex: structure.lessons[0].objectivesXmlParagraphIndex ?? 0,
          insertionPosition: 'after_paragraph',
          nlsCode: c.nlsCode,
          nlsDescription: '',
          aiCode: c.aiCode,
          aiContext: null,
          aiIsExtended: false,
          integrationText: `Năng lực số: ${c.nlsCode} – Học sinh thực hiện đánh giá nguồn thông tin.\nNăng lực AI: ${c.aiCode} – Kiểm chứng kết quả gợi ý từ AI.`,
          studentTask: 'Đối chiếu kết quả học tập.',
          expectedEvidence: 'Phiếu học tập.',
          evaluationCriteria: 'Độ chính xác sau đối chiếu.',
          deviceFallbackNote: 'Dùng chung thiết bị theo nhóm.',
          rationale: 'Phù hợp hoạt động thực hành.',
          enabled: true,
        },
        {
          id: `act_${c.id}`,
          lessonId: structure.lessons[0].id,
          lessonTitle: structure.lessons[0].title,
          activityId: act.id,
          activityTitle: act.title,
          placement: 'activity',
          targetBlockIndex: act.insertAfterBlockIndex,
          targetXmlParagraphIndex: act.insertAfterXmlParagraphIndex,
          insertionPosition: 'after_paragraph',
          nlsCode: c.nlsCode,
          nlsDescription: '',
          aiCode: c.aiCode,
          aiContext: 'Kiểm chứng thông tin AI gợi ý với sách giáo khoa.',
          aiIsExtended: false,
          integrationText: `Tích hợp NLS (${c.nlsCode}) & AI (${c.aiCode}): Học sinh thực hiện nhiệm vụ đối chiếu số liệu thực nghiệm và kiểm chứng kết quả AI với SGK; sản phẩm là bảng đối chiếu và khai báo sử dụng AI.`,
          studentTask: 'Đối chiếu số liệu và kiểm chứng câu trả lời AI.',
          expectedEvidence: 'Bảng đối chiếu nguồn và nhật ký kiểm chứng.',
          evaluationCriteria: 'Phát hiện và sửa được điểm sai lệch.',
          deviceFallbackNote: 'Thực hiện theo nhóm 4 học sinh dùng chung 1 thiết bị hoặc GV trình chiếu.',
          rationale: 'Tạo minh chứng kép NLS và AI.',
          enabled: true,
        },
      ];

      const t14 = validateAndRepairProposals(proposals, structure, c.grade, true);
      const storageUrl = `http://localhost:3000/?san-pham=test_${c.id}`;
      const appendix: LessonEndAppendix = {
        lessonId: structure.lessons[0].id,
        lessonTitle: structure.lessons[0].title,
        endBlockIndex: structure.lessons[0].endBlockIndex,
        endXmlParagraphIndex: structure.lessons[0].endXmlParagraphIndex,
        rubricTitle: `RUBRIC ĐÁNH GIÁ SẢN PHẨM – ${structure.lessons[0].title}`,
        criteria: [
          {
            criterionName: 'Kiến thức bài học',
            weight: '40% (4,0 đ)',
            levelExcellent: 'Chính xác hoàn toàn.',
            levelGood: 'Đúng phần lớn.',
            levelPass: 'Đạt mức cơ bản.',
            levelNeedsWork: 'Còn sai sót nhiều.',
          },
          {
            criterionName: `Năng lực số (${c.nlsCode}) & AI (${c.aiCode})`,
            weight: '60% (6,0 đ)',
            levelExcellent: 'Thực hiện chuẩn xác, có đối chiếu kiểm chứng.',
            levelGood: 'Thực hiện đúng quy trình.',
            levelPass: 'Có thao tác cơ bản.',
            levelNeedsWork: 'Chưa đạt yêu cầu.',
          },
        ],
        storageTitle: 'MÃ QR NỘP & LƯU TRỮ SẢN PHẨM CỦA HỌC SINH',
        storageUrl,
        storageNote: 'HS quét mã QR để nộp và lưu trữ sản phẩm.',
        qrDataUrl: await buildQrDataUrl(storageUrl),
        enabled: true,
      };

      const applied = await applyIntegrationsToDocx(inPath, outDocx, t14.repairedProposals, [appendix]);
      assert.equal(applied.addedRubricTables, 1);
      assert.equal(applied.addedQrImages, 1);
      await exportDocxToPdf(outDocx, outPdf);

      const report = await validateGeneratedFiles(
        inPath,
        outDocx,
        outPdf,
        structure,
        t14.tiers,
        t14.issues,
        1,
        applied.addedRubricTables,
        applied.addedQrImages,
      );
      assert.equal(report.overallPassed, true, `Expected QA pass for ${c.id}: ${JSON.stringify(report.issues)}`);
      assert.equal(report.originalVsOutputDiff.originalParagraphsPreserved, true);
      assert.equal(report.originalVsOutputDiff.originalTablesPreserved, true);
      assert.equal(report.originalVsOutputDiff.originalImagesPreserved, true);
      assert.equal(report.originalVsOutputDiff.addedRubricTables, 1);
      assert.equal(report.originalVsOutputDiff.addedQrImages, 1);
      assert.equal(report.originalVsOutputDiff.styleAppliedCorrectly, true);
      assert.equal(report.originalVsOutputDiff.docxReadable, true);
      assert.equal(report.originalVsOutputDiff.pdfReadable, true);
    }
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('Multi-lesson Grade 9 document with Headers/Footers, Tables, and pre-existing NLS codes preserves order and avoids duplicate codes', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nls-test-multi-'));
  try {
    const doc = new Document({
      sections: [
        {
          headers: { default: new Header({ children: [new Paragraph('Trường THCS Mẫu · Tổ KHXH')] }) },
          footers: { default: new Footer({ children: [new Paragraph('Trang 1')] }) },
          children: [
            new Paragraph({ children: [new TextRun({ text: 'KẾ HOẠCH BÀI DẠY LỊCH SỬ VÀ ĐỊA LÍ LỚP 9', bold: true })] }),
            new Paragraph('Bài 1: Việt Nam từ năm 1945 đến 1954 (Tiết 1)'),
            new Paragraph('I. MỤC TIÊU'),
            new Paragraph('2. Năng lực: Năng lực tìm hiểu lịch sử. Đã tích hợp sẵn: Năng lực số 1.2.TC2a.'),
            new Paragraph('Hoạt động 1: Khởi động'),
            new Paragraph('GV nêu câu hỏi, HS quan sát lược đồ.'),
            new Paragraph('Bài 2: Việt Nam từ năm 1954 đến 1975 (Tiết 2)'),
            new Paragraph('I. MỤC TIÊU'),
            new Paragraph('2. Năng lực: Phân tích tư liệu lịch sử.'),
            new Paragraph('Hoạt động 1: Hình thành kiến thức'),
            new Table({
              rows: [
                new TableRow({
                  children: [
                    new TableCell({ children: [new Paragraph('GV giao phiếu tư liệu')] }),
                    new TableCell({ children: [new Paragraph('Bảng tổng hợp sự kiện')] }),
                  ],
                }),
              ],
            }),
          ],
        },
      ],
    });

    const multiPath = path.join(tmpDir, 'multi_9.docx');
    await fs.writeFile(multiPath, await Packer.toBuffer(doc));

    const parsed = await parseDocxArchive(multiPath, 'docx');
    assert.equal(parsed.detectedGrade, 9);
    assert.equal(parsed.lessonCount, 2);
    assert.equal(parsed.existingIntegrationDetected, true);
    assert.ok(parsed.existingIntegrationCodes.includes('1.2.TC2a'));
    assert.equal(parsed.baseline.headerCount, 1);
    assert.equal(parsed.baseline.footerCount, 1);
    assert.equal(parsed.baseline.tableCount, 1);

    // Check Tier 1 auto-repair fixes wrong grade code (e.g. TC1 on Grade 9) and invalid AI code
    const badProposal: IntegrationProposal = {
      id: 'p_bad',
      lessonId: parsed.lessons[1].id,
      lessonTitle: parsed.lessons[1].title,
      activityId: parsed.lessons[1].activities[0].id,
      activityTitle: parsed.lessons[1].activities[0].title,
      placement: 'activity',
      targetBlockIndex: parsed.lessons[1].activities[0].insertAfterBlockIndex,
      targetXmlParagraphIndex: parsed.lessons[1].activities[0].insertAfterXmlParagraphIndex,
      insertionPosition: 'after_paragraph',
      nlsCode: '1.1.TC1b', // Wrong level for Grade 9!
      nlsDescription: '',
      aiCode: '6.A1.3', // Wrong grade for Grade 9!
      aiContext: null,
      aiIsExtended: false,
      integrationText: 'Học sinh sử dụng bản đồ số để đối chiếu tư liệu lịch sử.',
      studentTask: 'Tìm và đối chiếu 2 nguồn tư liệu lịch sử.',
      expectedEvidence: 'Bảng đối chiếu tư liệu.',
      evaluationCriteria: 'Nêu được nguồn gốc và độ tin cậy.',
      deviceFallbackNote: 'Dùng chung thiết bị theo nhóm.',
      rationale: 'Kiểm chứng tư liệu lịch sử.',
      enabled: true,
    };

    const repaired = validateAndRepairProposals([badProposal], parsed, 9, true);
    assert.equal(repaired.repairedProposals[0].nlsCode.includes('TC2'), true);
    assert.ok(
      repaired.repairedProposals[0].aiCode === null || repaired.repairedProposals[0].aiCode.startsWith('9.'),
    );
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('Insufficient scanned/corrupt PDF fails cleanly with warning rather than silent empty output', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nls-test-pdf-'));
  try {
    const emptyPdfPath = path.join(tmpDir, 'blank_scan.pdf');
    // Minimal valid %PDF- header with zero extractable text
    await fs.writeFile(
      emptyPdfPath,
      Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n', 'ascii'),
    );
    const result = await prepareWorkingDocx(emptyPdfPath, 'pdf', tmpDir);
    assert.equal(result.structure.qualitySufficient, false);
    assert.ok(result.structure.qualityErrorReason?.includes('Word (.docx)'));
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('Output DOCX XML explicitly embeds NLS_AI_Integration style with Times New Roman 12pt Italic #008000', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nls-test-xml-'));
  try {
    const sample = await generateSampleDocxBuffer('khtn_8');
    const inPath = path.join(tmpDir, 'in.docx');
    const outPath = path.join(tmpDir, 'out.docx');
    await fs.writeFile(inPath, sample.buffer);

    const parsed = await parseDocxArchive(inPath, 'docx');
    const act = parsed.lessons[0].activities[0];
    await applyIntegrationsToDocx(inPath, outPath, [
      {
        id: 'p1',
        lessonId: parsed.lessons[0].id,
        lessonTitle: parsed.lessons[0].title,
        activityId: act.id,
        activityTitle: act.title,
        placement: 'activity',
        targetBlockIndex: act.insertAfterBlockIndex,
        targetXmlParagraphIndex: act.insertAfterXmlParagraphIndex,
        insertionPosition: 'after_paragraph',
        nlsCode: '1.2.TC2a',
        nlsDescription: '',
        aiCode: '8.A1.2',
        aiContext: null,
        aiIsExtended: false,
        integrationText: 'Nội dung tích hợp thử nghiệm',
        studentTask: 'Nhiệm vụ',
        expectedEvidence: 'Minh chứng',
        evaluationCriteria: 'Đánh giá',
        deviceFallbackNote: 'Dùng chung',
        rationale: 'Phù hợp',
        enabled: true,
      },
    ]);

    const zip = await JSZip.loadAsync(await fs.readFile(outPath));
    const stylesXml = await zip.file('word/styles.xml')!.async('string');
    assert.ok(stylesXml.includes('NLS_AI_Integration'));
    assert.ok(stylesXml.includes('008000'));
    assert.ok(stylesXml.includes('Times New Roman'));

    const docXml = await zip.file('word/document.xml')!.async('string');
    const doc = new DOMParser().parseFromString(docXml, 'application/xml');
    const pStyles = doc.getElementsByTagName('w:pStyle');
    let foundStyleRef = false;
    for (let i = 0; i < pStyles.length; i++) {
      if (pStyles[i].getAttribute('w:val') === 'NLS_AI_Integration') foundStyleRef = true;
    }
    assert.equal(foundStyleRef, true);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('Objectives anchor stops at 3. Về phẩm chất, Tier 1/3 preserves multi-activity codes, and Tier 2 ignores negated PII warnings', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nls-test-regressions-'));
  try {
    const sample = await generateSampleDocxBuffer('khtn_8');
    const inPath = path.join(tmpDir, 'khtn8.docx');
    await fs.writeFile(inPath, sample.buffer);

    const parsed = await parseDocxArchive(inPath, 'docx');
    assert.equal(parsed.lessons[0].activities.length, 4);
    const objIdx = parsed.lessons[0].objectivesBlockIndex!;
    assert.ok(parsed.blocks[objIdx].text.startsWith('2. Về năng lực'));
    assert.ok(parsed.blocks[objIdx + 1].text.startsWith('3. Về phẩm chất'));

    const act1 = parsed.lessons[0].activities[1];
    const act2 = parsed.lessons[0].activities[2];
    const proposals: IntegrationProposal[] = [
      {
        id: 'obj_multi',
        lessonId: parsed.lessons[0].id,
        lessonTitle: parsed.lessons[0].title,
        activityId: `${parsed.lessons[0].id}_objectives`,
        activityTitle: 'Mục tiêu bài học (Năng lực)',
        placement: 'objectives',
        targetBlockIndex: objIdx,
        targetXmlParagraphIndex: parsed.lessons[0].objectivesXmlParagraphIndex!,
        insertionPosition: 'after_paragraph',
        nlsCode: '1.3.TC2b',
        nlsDescription: '',
        aiCode: '8.A1.2',
        aiContext: null,
        aiIsExtended: false,
        integrationText:
          '- Năng lực số (1.3.TC2b): Tổ chức dữ liệu thí nghiệm.\n- Năng lực số (1.1.TC2b): Tổ chức tìm kiếm nguồn số.\n- Năng lực AI (8.A1.2): Kiểm chứng độ tin cậy.',
        studentTask: 'Tổng hợp mục tiêu',
        expectedEvidence: 'Mục tiêu',
        evaluationCriteria: 'Đạt',
        deviceFallbackNote: 'Dùng chung',
        rationale: 'Tổng hợp đa hoạt động',
        enabled: true,
      },
      {
        id: 'act_safe_pii',
        lessonId: parsed.lessons[0].id,
        lessonTitle: parsed.lessons[0].title,
        activityId: act1.id,
        activityTitle: act1.title,
        placement: 'activity',
        targetBlockIndex: act1.insertAfterBlockIndex,
        targetXmlParagraphIndex: act1.insertAfterXmlParagraphIndex,
        insertionPosition: 'after_paragraph',
        nlsCode: '1.3.TC2b',
        nlsDescription: '',
        aiCode: '8.B2.1',
        aiContext: null,
        aiIsExtended: false,
        integrationText: 'HS lập bảng số liệu (tuyệt đối không nhập dữ liệu cá nhân vào AI).',
        studentTask: 'Không nhập dữ liệu cá nhân; chỉ dùng số liệu đo từ cân và bình chia độ.',
        expectedEvidence: 'Bảng số liệu',
        evaluationCriteria: 'Đầy đủ',
        deviceFallbackNote: 'Nhóm 4 HS',
        rationale: 'An toàn dữ liệu',
        enabled: true,
      },
      {
        id: 'act_affirmative_pii',
        lessonId: parsed.lessons[0].id,
        lessonTitle: parsed.lessons[0].title,
        activityId: act2.id,
        activityTitle: act2.title,
        placement: 'activity',
        targetBlockIndex: act2.insertAfterBlockIndex,
        targetXmlParagraphIndex: act2.insertAfterXmlParagraphIndex,
        insertionPosition: 'after_paragraph',
        nlsCode: '1.1.TC2b',
        nlsDescription: '',
        aiCode: '8.A1.2',
        aiContext: null,
        aiIsExtended: false,
        integrationText: 'HS nhập số điện thoại và dữ liệu cá nhân vào AI để tra cứu.',
        studentTask: 'Yêu cầu HS nhập số điện thoại vào AI.',
        expectedEvidence: 'Phiếu đối chiếu',
        evaluationCriteria: 'Chính xác',
        deviceFallbackNote: 'Dùng chung thiết bị',
        rationale: 'Tìm kiếm',
        enabled: true,
      },
    ];

    const res = validateAndRepairProposals(proposals, parsed, 8, true);
    const repairedObj = res.repairedProposals.find((p) => p.id === 'obj_multi')!;
    const safeAct = res.repairedProposals.find((p) => p.id === 'act_safe_pii')!;
    const redactedAct = res.repairedProposals.find((p) => p.id === 'act_affirmative_pii')!;

    // Tier 1 should NOT emit a mutation warning on objectives aggregating across activities
    assert.equal(res.issues.some((i) => i.id === 't1_ai_obj_multi'), false);
    // Tier 3 keeps objectives codes in sync with activities
    assert.ok(repairedObj.integrationText.includes('8.B2.1'));
    assert.ok(repairedObj.integrationText.includes('8.A1.2'));

    // Tier 2 keeps protective negated instruction intact and redacts affirmative PII request
    assert.ok(safeAct.integrationText.includes('tuyệt đối không nhập dữ liệu cá nhân vào AI'));
    assert.ok(redactedAct.integrationText.includes('sử dụng dữ liệu học tập ẩn danh'));
    assert.equal(redactedAct.integrationText.includes('số điện thoại'), false);

    // Table preview groups rows cleanly into original_table_row
    const previewBlocks = buildDocumentPreviewBlocks(parsed, res.repairedProposals);
    const tableRows = previewBlocks.filter((b) => b.kind === 'original_table_row');
    assert.equal(tableRows.length, 2);
    assert.equal(tableRows[0].cells?.length, 2);
    assert.equal(tableRows[0].isTableHeader, true);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('Standardized activity objectives anchor, heading injection, Rubric table, QR media embedding, and Student Portal storage', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nls-test-rubric-qr-'));
  try {
    const sample = await generateSampleDocxBuffer('khtn_8');
    const inPath = path.join(tmpDir, 'in.docx');
    const outPath = path.join(tmpDir, 'out.docx');
    await fs.writeFile(inPath, sample.buffer);

    const parsed = await parseDocxArchive(inPath, 'docx');
    // Activity 2 ("Hoạt động 2") must anchor at "a) Mục tiêu:" BEFORE "b) Nội dung:"
    const act2 = parsed.lessons[0].activities[1];
    assert.ok(parsed.blocks[act2.insertAfterBlockIndex].text.startsWith('a) Mục tiêu'));

    const storageUrl = 'http://localhost:3000/?san-pham=unit_test_portal';
    const appendix: LessonEndAppendix = {
      lessonId: parsed.lessons[0].id,
      lessonTitle: parsed.lessons[0].title,
      endBlockIndex: parsed.lessons[0].endBlockIndex,
      endXmlParagraphIndex: parsed.lessons[0].endXmlParagraphIndex,
      rubricTitle: 'RUBRIC ĐÁNH GIÁ SẢN PHẨM – Bài 13',
      criteria: [
        {
          criterionName: 'Số liệu thực nghiệm',
          weight: '50%',
          levelExcellent: 'Chính xác tuyệt đối',
          levelGood: 'Đúng cơ bản',
          levelPass: 'Cần bổ sung',
          levelNeedsWork: 'Thiếu số liệu',
        },
      ],
      storageTitle: 'MÃ QR NỘP & LƯU TRỮ SẢN PHẨM CỦA HỌC SINH',
      storageUrl,
      storageNote: 'Quét mã QR để nộp sản phẩm.',
      qrDataUrl: await buildQrDataUrl(storageUrl),
      enabled: true,
    };

    const proposals: IntegrationProposal[] = [
      {
        id: 'obj_1',
        lessonId: parsed.lessons[0].id,
        lessonTitle: parsed.lessons[0].title,
        activityId: `${parsed.lessons[0].id}_objectives`,
        activityTitle: 'Mục tiêu chung (Năng lực)',
        placement: 'objectives',
        targetBlockIndex: parsed.lessons[0].objectivesBlockIndex!,
        targetXmlParagraphIndex: parsed.lessons[0].objectivesXmlParagraphIndex!,
        insertionPosition: 'after_paragraph',
        nlsCode: '1.3.TC2b',
        nlsDescription: '',
        aiCode: '8.B2.1',
        aiContext: null,
        aiIsExtended: false,
        integrationText: '- Năng lực số (1.3.TC2b): Tổ chức số liệu thí nghiệm.\n- Năng lực AI (8.B2.1): Bảo vệ dữ liệu khi dùng AI.',
        studentTask: 'Tổng hợp mục tiêu',
        expectedEvidence: 'Mục tiêu',
        evaluationCriteria: 'Đạt',
        deviceFallbackNote: 'Dùng chung',
        rationale: 'Đồng bộ',
        enabled: true,
      },
      {
        id: 'act_2',
        lessonId: parsed.lessons[0].id,
        lessonTitle: parsed.lessons[0].title,
        activityId: act2.id,
        activityTitle: act2.title,
        placement: 'activity',
        targetBlockIndex: act2.insertAfterBlockIndex,
        targetXmlParagraphIndex: act2.insertAfterXmlParagraphIndex,
        insertionPosition: 'after_paragraph',
        nlsCode: '1.3.TC2b',
        nlsDescription: '',
        aiCode: '8.B2.1',
        aiContext: null,
        aiIsExtended: false,
        integrationText: '- Năng lực số (1.3.TC2b): Lập bảng dữ liệu đo.\n- Năng lực AI (8.B2.1): Không nhập thông tin cá nhân.',
        studentTask: 'Lập bảng',
        expectedEvidence: 'Bảng số liệu',
        evaluationCriteria: 'Đúng chuẩn',
        deviceFallbackNote: 'Nhóm 4 HS',
        rationale: 'Gắn hoạt động 2',
        enabled: true,
      },
    ];

    const applied = await applyIntegrationsToDocx(inPath, outPath, proposals, [appendix]);
    assert.equal(applied.addedRubricTables, 1);
    assert.equal(applied.addedQrImages, 1);

    const zip = await JSZip.loadAsync(await fs.readFile(outPath));
    const docXml = await zip.file('word/document.xml')!.async('string');
    const relsXml = await zip.file('word/_rels/document.xml.rels')!.async('string');
    const contentTypesXml = await zip.file('[Content_Types].xml')!.async('string');

    // Standard heading appears twice (Objectives + Activity 2)
    const headingMatches = docXml.match(new RegExp(STANDARD_INTEGRATION_HEADING, 'g')) ?? [];
    assert.equal(headingMatches.length, 2);
    // Activity 2 integration sits right before "b) Nội dung"
    assert.ok(docXml.indexOf(STANDARD_INTEGRATION_HEADING, docXml.indexOf('Hoạt động 2')) < docXml.indexOf('b) Nội dung: Các nhóm đo 3 thỏi'));
    // QR PNG + drawing + content type exist
    assert.ok(relsXml.includes('media/qr_lesson_1_1.png'));
    assert.ok(contentTypesXml.includes('Extension="png"'));
    assert.ok(zip.file('word/media/qr_lesson_1_1.png'));

    // PreviewBlocks emit headingLabel + appendix_rubric_qr
    const preview = buildDocumentPreviewBlocks(parsed, proposals, [appendix]);
    const intBlocks = preview.filter((b) => b.kind === 'integrated');
    assert.equal(intBlocks.length, 2);
    assert.equal(intBlocks[0].headingLabel, STANDARD_INTEGRATION_HEADING);
    assert.equal(intBlocks[1].headingLabel, STANDARD_INTEGRATION_HEADING);
    const appxBlocks = preview.filter((b) => b.kind === 'appendix_rubric_qr');
    assert.equal(appxBlocks.length, 1);
    assert.equal(appxBlocks[0].appendix?.storageUrl, storageUrl);

    // Student portal persistence roundtrip
    const testKey = `ut_${Date.now()}`;
    await ensureStudentPortalFolder(testKey, {
      storageKey: testKey,
      lessonTitle: 'Bài 13: Khối lượng riêng',
      subjectLabel: 'Khoa học tự nhiên (Vật lí)',
      grade: 8,
      fileName: 'test.docx',
    });
    await addStudentSubmission(testKey, {
      studentName: 'Nhóm 1',
      className: '8A1',
      note: 'Đã kiểm chứng số liệu',
      linkUrl: 'https://example.com/product',
    });
    const loaded = await getStudentPortalData(testKey);
    assert.equal(loaded.submissions.length, 1);
    assert.equal(loaded.submissions[0].studentName, 'Nhóm 1');
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('API router handles single upload, chunked upload, and always returns JSON errors (never HTML)', async () => {
  const express = (await import('express')).default;
  const apiRouter = (await import('../server/routes/api.ts')).default;
  const app = express();
  app.use(express.json());
  app.use('/api', apiRouter);

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address();
  const baseUrl =
    address && typeof address === 'object' ? `http://127.0.0.1:${address.port}` : 'http://127.0.0.1:0';

  try {
    const sample = await generateSampleDocxBuffer('khtn_8');

    // 1. Single-request upload returns valid JSON job
    const singleForm = new FormData();
    singleForm.append('file', new Blob([new Uint8Array(sample.buffer)]), sample.fileName);
    singleForm.append('subjectId', 'khtn');
    singleForm.append('subSubjectId', 'vat_li');
    singleForm.append('grade', '8');
    const singleRes = await fetch(`${baseUrl}/api/upload`, {
      method: 'POST',
      headers: { 'x-session-id': 'test_session_upload_123' },
      body: singleForm,
    });
    assert.equal(singleRes.status, 200);
    const singleJson = (await singleRes.json()) as { job: { jobId: string; fileFormat: string } };
    assert.ok(singleJson.job.jobId);
    assert.equal(singleJson.job.fileFormat, 'docx');

    // 2. Chunked upload lifecycle returns valid JSON job
    const chunkHalf = Math.ceil(sample.buffer.length / 2);
    const initRes = await fetch(`${baseUrl}/api/upload/init`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-session-id': 'test_session_chunk_123' },
      body: JSON.stringify({ fileName: sample.fileName, totalSize: sample.buffer.length, totalChunks: 2 }),
    });
    assert.equal(initRes.status, 200);
    const initJson = (await initRes.json()) as { uploadId: string };
    assert.ok(initJson.uploadId);

    for (let idx = 0; idx < 2; idx++) {
      const part = sample.buffer.subarray(idx * chunkHalf, (idx + 1) * chunkHalf);
      const cf = new FormData();
      cf.append('uploadId', initJson.uploadId);
      cf.append('chunkIndex', String(idx));
      cf.append('chunk', new Blob([new Uint8Array(part)]), `chunk_${idx}.part`);
      const cRes = await fetch(`${baseUrl}/api/upload/chunk`, {
        method: 'POST',
        headers: { 'x-session-id': 'test_session_chunk_123' },
        body: cf,
      });
      assert.equal(cRes.status, 200);
    }

    const compRes = await fetch(`${baseUrl}/api/upload/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-session-id': 'test_session_chunk_123' },
      body: JSON.stringify({ uploadId: initJson.uploadId, subjectId: 'khtn', subSubjectId: 'vat_li', grade: 8 }),
    });
    assert.equal(compRes.status, 200);
    const compJson = (await compRes.json()) as { job: { jobId: string } };
    assert.ok(compJson.job.jobId);

    // 3. Unknown /api route and invalid multer upload field return JSON, never HTML
    const notFoundRes = await fetch(`${baseUrl}/api/non-existent-endpoint`);
    assert.equal(notFoundRes.status, 404);
    assert.match(notFoundRes.headers.get('content-type') || '', /application\/json/);
    const nfJson = (await notFoundRes.json()) as { error?: string };
    assert.ok(nfJson.error);

    const wrongFieldForm = new FormData();
    wrongFieldForm.append('wrong_field', new Blob([new Uint8Array(sample.buffer)]), 'test.docx');
    const badMulterRes = await fetch(`${baseUrl}/api/upload`, { method: 'POST', body: wrongFieldForm });
    assert.equal(badMulterRes.status, 400);
    assert.match(badMulterRes.headers.get('content-type') || '', /application\/json/);
    const bmJson = (await badMulterRes.json()) as { error?: string };
    assert.ok(bmJson.error);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
