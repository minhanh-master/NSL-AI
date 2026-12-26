import { GoogleGenAI } from '@google/genai';
import QRCode from 'qrcode';
import type {
  GradeLevel,
  IntegrationProposal,
  LessonEndAppendix,
  ParsedDocumentStructure,
  ParsedLesson,
  RubricCriterionRow,
} from '../../shared/types.ts';
import {
  findAiCode,
  findNlsIndicator,
  getDatabasePromptSummary,
  getNlsLevelForGrade,
  getSubjectLabel,
  getSubjectOption,
  GRADE_DIFFERENTIATION,
} from '../data/competencyDatabase.ts';

let sharedAiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('Thiếu khóa API GEMINI_API_KEY trên máy chủ. Vui lòng cấu hình trong mục Settings > Secrets.');
  }
  if (!sharedAiClient) {
    sharedAiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedAiClient;
}

const INTEGRATION_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    detectedSubject: { type: 'string', description: 'Môn học nhận diện được trong đoạn giáo án (hoặc rỗng nếu không rõ).' },
    detectedGrade: { type: 'integer', description: 'Khối lớp nhận diện được (6, 7, 8, 9 hoặc 0 nếu không rõ).' },
    activityProposals: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          activityId: { type: 'string', description: 'Đúng ID hoạt động được cung cấp.' },
          shouldIntegrate: { type: 'boolean', description: 'true nếu hoạt động phù hợp tích hợp, false nếu không nên gượng ép.' },
          nlsCode: { type: 'string', description: 'Mã năng lực số có thật trong cơ sở dữ liệu, đúng mức TC1/TC2.' },
          aiCode: { type: 'string', description: 'Mã YCCD AI phù hợp của đúng khối lớp (hoặc chuỗi rỗng nếu chỉ tích hợp NLS).' },
          aiContext: { type: 'string', description: 'Mô tả ngắn gọn hành động AI phù hợp với bài học.' },
          studentTask: { type: 'string', description: 'Nhiệm vụ học tập cụ thể của học sinh sử dụng công cụ số/AI.' },
          expectedEvidence: { type: 'string', description: 'Sản phẩm học tập hoặc minh chứng quan sát được.' },
          evaluationCriteria: { type: 'string', description: 'Tiêu chí đánh giá bám sát chỉ báo năng lực.' },
          deviceFallbackNote: { type: 'string', description: 'Phương án tổ chức nếu HS không có thiết bị cá nhân hoặc tài khoản AI.' },
          integrationText: {
            type: 'string',
            description:
              'Nội dung tích hợp chuẩn hóa chèn ngay dưới mục tiêu hoạt động (gồm các gạch đầu dòng về mã NLS, mã AI nếu có, nhiệm vụ & minh chứng, đánh giá & phương án thiết bị; không lặp lại dòng tiêu đề "Tích hợp năng lực số và AI").',
          },
          rationale: { type: 'string', description: 'Lý do sư phạm ngắn gọn lựa chọn mã và hoạt động này.' },
        },
        required: [
          'activityId',
          'shouldIntegrate',
          'nlsCode',
          'aiCode',
          'aiContext',
          'studentTask',
          'expectedEvidence',
          'evaluationCriteria',
          'deviceFallbackNote',
          'integrationText',
          'rationale',
        ],
      },
    },
    productRubric: {
      type: 'object',
      description: 'Rubric đánh giá sản phẩm học tập cuối bài tích hợp Năng lực số và AI.',
      properties: {
        rubricTitle: { type: 'string', description: 'Tiêu đề ngắn gọn cho Rubric chấm sản phẩm của bài học.' },
        criteria: {
          type: 'array',
          description: '3 đến 4 tiêu chí đánh giá sản phẩm bám sát kiến thức môn học, NLS và AI (tổng 100%).',
          items: {
            type: 'object',
            properties: {
              criterionName: { type: 'string' },
              weight: { type: 'string', description: 'Ví dụ: 30% (3,0 đ)' },
              levelExcellent: { type: 'string', description: 'Mức Tốt (9-10 đ)' },
              levelGood: { type: 'string', description: 'Mức Khá (7-8 đ)' },
              levelPass: { type: 'string', description: 'Mức Đạt (5-6 đ)' },
              levelNeedsWork: { type: 'string', description: 'Mức Cần cố gắng (< 5 đ)' },
            },
            required: ['criterionName', 'weight', 'levelExcellent', 'levelGood', 'levelPass', 'levelNeedsWork'],
          },
        },
      },
      required: ['rubricTitle', 'criteria'],
    },
  },
  required: ['detectedSubject', 'detectedGrade', 'activityProposals', 'productRubric'],
} as const;

interface GeminiLessonOutput {
  detectedSubject?: string;
  detectedGrade?: number;
  activityProposals?: Array<{
    activityId: string;
    shouldIntegrate: boolean;
    nlsCode: string;
    aiCode: string;
    aiContext: string;
    studentTask: string;
    expectedEvidence: string;
    evaluationCriteria: string;
    deviceFallbackNote: string;
    integrationText: string;
    rationale: string;
  }>;
  productRubric?: {
    rubricTitle?: string;
    criteria?: RubricCriterionRow[];
  };
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < maxAttempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (i < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 800 * Math.pow(2, i)));
      }
    }
  }
  throw lastError;
}

export async function runScannedPdfOcr(pdfBuffer: Buffer): Promise<{ text: string; warnings: string[] }> {
  const ai = getAiClient();
  const base64Pdf = pdfBuffer.toString('base64');

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Bạn là chuyên gia OCR tài liệu giáo dục tiếng Việt. Hãy trích xuất nguyên vẹn toàn bộ văn bản, tiêu đề, mục tiêu, bảng biểu và các hoạt động trong tệp giáo án PDF này theo đúng thứ tự. Giữ nguyên nội dung từng dòng, không tự ý viết lại hoặc lược bỏ kiến thức. Chỉ trả về văn bản thuần có cấu trúc rõ ràng theo từng đoạn.',
      input: [
        {
          type: 'document',
          mime_type: 'application/pdf',
          data: base64Pdf,
        },
        {
          type: 'text',
          text: 'Hãy trích xuất toàn bộ nội dung giáo án từ tài liệu PDF đính kèm.',
        },
      ],
      generation_config: { thinking_level: 'low' },
      store: false,
    }),
  );

  return {
    text: interaction.output_text || '',
    warnings: ['Đã sử dụng nhận diện văn bản đa phương thức cho tệp PDF quét ảnh.'],
  };
}

async function analyzeSingleLessonWithGemini(
  lesson: ParsedLesson,
  subjectId: string,
  subSubjectId: string | undefined,
  grade: GradeLevel,
  existingIntegrationCodes: string[],
): Promise<GeminiLessonOutput> {
  const ai = getAiClient();
  const subjectLabel = getSubjectLabel(subjectId, subSubjectId);
  const subjectOpt = getSubjectOption(subjectId);
  const gradeDiff = GRADE_DIFFERENTIATION[grade];
  const nlsLevel = getNlsLevelForGrade(grade);
  const dbSummary = getDatabasePromptSummary(grade);

  const systemInstruction = `Bạn là chuyên gia Chương trình GDPT 2018 cấp THCS và chuyên gia tích hợp Năng lực số (NLS) – Năng lực AI.
NHIỆM VỤ: Phân tích từng hoạt động của 1 bài học trong giáo án và:
(1) Đề xuất nội dung tích hợp NLS & AI chuẩn hóa đặt ngay tại **mục tiêu riêng của từng hoạt động** (và hệ thống sẽ tổng hợp đồng bộ lên **mục tiêu chung của bài học**);
(2) Thiết kế **Rubric chấm sản phẩm học tập** ở cuối bài học.

NGUYÊN TẮC BẮT BUỘC:
1. Chỉ sử dụng mã NLS (${nlsLevel}) và mã AI (bắt đầu bằng ${grade}.) CÓ THẬT trong Cơ sở dữ liệu dưới đây. Tuyệt đối không tự bịa mã.
2. Không dùng mã AI thay cho mã NLS. Chỉ chọn 1-3 hoạt động phù hợp nhất; nếu chỉ phù hợp NLS thuần túy thì để aiCode = "".
3. Ưu tiên mã AI cốt lõi; chỉ dùng mã MR khi nhiệm vụ thực sự phù hợp.
4. Nhiệm vụ phải do HỌC SINH thực hiện, có sản phẩm/minh chứng cụ thể. Không yêu cầu học sinh cung cấp dữ liệu cá nhân/ảnh nhận diện cho AI; luôn có phương án dùng chung thiết bị.
5. Không thay đổi nội dung kiến thức gốc. Không lặp lại mã đã có trong giáo án gốc (${existingIntegrationCodes.join(', ') || 'chưa có'}).
6. Chuẩn hóa "integrationText" (KHÔNG ghi lặp tiêu đề "Tích hợp năng lực số và AI" vì hệ thống tự đặt tiêu đề này ở trên) theo mẫu gạch đầu dòng gọn gàng:
- Năng lực số (<mã>): <mục tiêu/yêu cầu hành vi cụ thể gắn với bài học>.
- Năng lực AI (<mã>): <mục tiêu/cách dùng và kiểm chứng AI — chỉ ghi nếu có aiCode>.
- Nhiệm vụ & Minh chứng: <nhiệm vụ học sinh thực hiện và sản phẩm nộp/lưu trữ>.
- Phương án thiết bị: <tổ chức khi thiếu thiết bị/tài khoản>.
7. Thiết kế "productRubric" gồm 4 tiêu chí rõ ràng (Tổng 100% / 10 điểm) đánh giá đúng sản phẩm bài học, kỹ năng số (NLS), kiểm chứng/khai báo AI và hợp tác nhóm.`;

  const activitiesContext = lesson.activities
    .map(
      (act, idx) =>
        `--- HOẠT ĐỘNG ${idx + 1} ---\nactivityId: ${act.id}\nTiêu đề: ${act.title}\nLoại: ${act.activityKind}\nNội dung tóm tắt:\n${act.snippet}`,
    )
    .join('\n\n');

  const prompt = `THÔNG TIN ĐẦU VÀO:
- Môn học được chọn: ${subjectLabel}
- Chiến lược tích hợp bộ môn: ${subjectOpt?.integrationStrategy || 'Tích hợp phù hợp đặc trưng môn học.'}
- Khối lớp: Lớp ${grade} (Mức NLS: ${nlsLevel})
- Định hướng phân hóa Lớp ${grade}: ${gradeDiff.focusPoints.join(' ')}
- Bài học: ${lesson.title} ${lesson.periodInfo ? `(${lesson.periodInfo})` : ''}

CƠ SỞ DỮ LIỆU MÃ NĂNG LỰC CHO PHÉP (Lớp ${grade} - ${nlsLevel}):
${dbSummary}

CÁC HOẠT ĐỘNG TRONG BÀI HỌC:
${activitiesContext}

Hãy trả về JSON chuẩn theo schema gồm activityProposals (chọn 1-3 hoạt động phù hợp nhất) và productRubric cho cuối bài học.`;

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: prompt,
      generation_config: { thinking_level: 'medium' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: INTEGRATION_RESPONSE_SCHEMA as unknown as Record<string, unknown>,
      },
      store: false,
    }),
  );

  const raw = interaction.output_text?.trim() || '{}';
  return JSON.parse(raw) as GeminiLessonOutput;
}

function buildFallbackRubricCriteria(
  lessonTitle: string,
  activities: IntegrationProposal[],
): RubricCriterionRow[] {
  const nlsList = Array.from(new Set(activities.map((a) => a.nlsCode))).join(', ') || 'NLS';
  const aiList = Array.from(new Set(activities.map((a) => a.aiCode).filter(Boolean))).join(', ');
  const evidenceHint =
    activities.find((a) => a.expectedEvidence)?.expectedEvidence || 'Sản phẩm học tập của nhóm/cá nhân';

  return [
    {
      criterionName: `Nội dung & kiến thức môn học (${lessonTitle.slice(0, 42)})`,
      weight: '30% (3,0 đ)',
      levelExcellent: 'Đầy đủ, chính xác hoàn toàn kiến thức trọng tâm; lập luận rõ ràng và khoa học.',
      levelGood: 'Đáp ứng đúng kiến thức trọng tâm; còn tối đa 1 sai sót nhỏ về diễn đạt/đơn vị.',
      levelPass: 'Nắm được ý cơ bản; còn thiếu một vài chi tiết hoặc số liệu giải thích chưa chặt.',
      levelNeedsWork: 'Nội dung còn sơ sài, sai lệch kiến thức cơ bản hoặc chưa hoàn thành sản phẩm.',
    },
    {
      criterionName: `Vận dụng Năng lực số (${nlsList})`,
      weight: '30% (3,0 đ)',
      levelExcellent: 'Tổ chức dữ liệu/tìm kiếm/tạo sản phẩm số thành thạo, dẫn nguồn rõ ràng và đúng cấu trúc.',
      levelGood: 'Thực hiện đúng quy trình thao tác số; trích dẫn nguồn tương đối đầy đủ.',
      levelPass: 'Thực hiện được thao tác cơ bản nhưng cấu trúc hoặc dẫn nguồn còn chưa nhất quán.',
      levelNeedsWork: 'Chưa biết tổ chức dữ liệu số hoặc sao chép không kiểm soát nguồn.',
    },
    {
      criterionName: aiList
        ? `Sử dụng AI có trách nhiệm & kiểm chứng (${aiList})`
        : 'Kiểm chứng thông tin & an toàn dữ liệu số',
      weight: '20% (2,0 đ)',
      levelExcellent: 'Có nhật ký kiểm chứng chéo với SGK/thực nghiệm, chỉ rõ điểm đúng–sai và khai báo minh bạch.',
      levelGood: 'Có kiểm chứng thông tin và khai báo sử dụng công cụ số/AI đầy đủ.',
      levelPass: 'Có sử dụng công cụ hỗ trợ nhưng bước đối chiếu, giải thích sai lệch còn chung chung.',
      levelNeedsWork: 'Tin hoàn toàn vào kết quả máy/AI, thiếu kiểm chứng hoặc vi phạm an toàn thông tin.',
    },
    {
      criterionName: `Hình thức trình bày & hợp tác (${evidenceHint.slice(0, 35)})`,
      weight: '20% (2,0 đ)',
      levelExcellent: 'Trình bày khoa học, thẩm mỹ; phân công nhóm rõ ràng, nộp sản phẩm đúng hạn qua mã QR.',
      levelGood: 'Bố cục rõ ràng, dễ theo dõi; các thành viên phối hợp tốt và nộp đúng hạn.',
      levelPass: 'Trình bày đọc được nhưng bố cục chưa cân đối; sự tham gia giữa các thành viên chưa đều.',
      levelNeedsWork: 'Trình bày cẩu thả, thiếu cấu trúc hoặc chưa nộp đủ minh chứng quá trình.',
    },
  ];
}

export async function buildQrDataUrl(targetUrl: string): Promise<string> {
  return QRCode.toDataURL(targetUrl, {
    width: 240,
    margin: 2,
    color: { dark: '#064E3B', light: '#FFFFFF' },
  });
}

export async function buildQrPngBuffer(targetUrl: string): Promise<Buffer> {
  return QRCode.toBuffer(targetUrl, {
    width: 260,
    margin: 2,
    color: { dark: '#064E3B', light: '#FFFFFF' },
  });
}

export async function generateIntegrationResult(
  structure: ParsedDocumentStructure,
  subjectId: string,
  subSubjectId: string | undefined,
  grade: GradeLevel,
  buildStorageUrlForLesson?: (lesson: ParsedLesson) => string,
): Promise<{
  proposals: IntegrationProposal[];
  appendices: LessonEndAppendix[];
}> {
  const allProposals: IntegrationProposal[] = [];
  const appendices: LessonEndAppendix[] = [];

  for (const lesson of structure.lessons) {
    if (lesson.activities.length === 0) continue;

    const aiResult = await analyzeSingleLessonWithGemini(
      lesson,
      subjectId,
      subSubjectId,
      grade,
      structure.existingIntegrationCodes,
    );

    const activityProposalsForLesson: IntegrationProposal[] = [];
    const proposedList = aiResult.activityProposals ?? [];

    for (const item of proposedList) {
      if (!item.shouldIntegrate) continue;
      const matchedActivity = lesson.activities.find((a) => a.id === item.activityId);
      if (!matchedActivity) continue;

      const nlsInfo = findNlsIndicator(item.nlsCode);
      const aiInfo = item.aiCode ? findAiCode(item.aiCode) : undefined;

      if (structure.existingIntegrationCodes.includes(item.nlsCode) && structure.existingIntegrationDetected) {
        continue;
      }

      const propId = `prop_${lesson.id}_${matchedActivity.id}_${activityProposalsForLesson.length + 1}`;
      activityProposalsForLesson.push({
        id: propId,
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        activityId: matchedActivity.id,
        activityTitle: matchedActivity.title,
        placement: 'activity',
        targetBlockIndex: matchedActivity.insertAfterBlockIndex,
        targetXmlParagraphIndex: matchedActivity.insertAfterXmlParagraphIndex,
        insertionPosition: 'after_paragraph',
        nlsCode: item.nlsCode,
        nlsDescription: nlsInfo?.description || '',
        aiCode: item.aiCode && item.aiCode.trim() ? item.aiCode.trim() : null,
        aiContext: item.aiContext || aiInfo?.pedagogicalContext || null,
        aiIsExtended: aiInfo?.isExtended ?? false,
        integrationText: item.integrationText,
        studentTask: item.studentTask,
        expectedEvidence: item.expectedEvidence,
        evaluationCriteria: item.evaluationCriteria,
        deviceFallbackNote: item.deviceFallbackNote,
        rationale: item.rationale,
        enabled: true,
      });
    }

    // Build synchronized Objectives proposal at lesson's Mục tiêu chung -> Năng lực position
    if (
      activityProposalsForLesson.length > 0 &&
      lesson.objectivesBlockIndex !== null &&
      lesson.objectivesXmlParagraphIndex !== null
    ) {
      const uniqueNls = Array.from(new Set(activityProposalsForLesson.map((p) => p.nlsCode)));
      const uniqueAi = Array.from(
        new Set(activityProposalsForLesson.map((p) => p.aiCode).filter((x): x is string => Boolean(x))),
      );

      const objLines: string[] = [];
      for (const nlsCode of uniqueNls) {
        const ind = findNlsIndicator(nlsCode);
        const text = ind
          ? `Học sinh ${ind.description.charAt(0).toLowerCase() + ind.description.slice(1)}`
          : 'Học sinh vận dụng năng lực số phù hợp với nhiệm vụ bài học.';
        objLines.push(`- Năng lực số (${nlsCode}): ${text}`);
      }
      for (const aiCode of uniqueAi) {
        const linked = activityProposalsForLesson.find((p) => p.aiCode === aiCode);
        const aiInfo = findAiCode(aiCode);
        const text =
          aiInfo?.officialDescription ||
          linked?.aiContext ||
          'Học sinh biết sử dụng công cụ AI hỗ trợ học tập và đối chiếu kiểm chứng với nguồn tin cậy.';
        objLines.push(`- Năng lực AI (${aiCode}): ${text}`);
      }

      allProposals.push({
        id: `prop_${lesson.id}_objectives`,
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        activityId: `${lesson.id}_objectives`,
        activityTitle: 'Mục tiêu chung (Năng lực)',
        placement: 'objectives',
        targetBlockIndex: lesson.objectivesBlockIndex,
        targetXmlParagraphIndex: lesson.objectivesXmlParagraphIndex,
        insertionPosition: 'after_paragraph',
        nlsCode: uniqueNls[0],
        nlsDescription: findNlsIndicator(uniqueNls[0])?.description || '',
        aiCode: uniqueAi[0] ?? null,
        aiContext: null,
        aiIsExtended: false,
        integrationText: objLines.join('\n'),
        studentTask: 'Tích hợp vào mục tiêu chung của giáo án.',
        expectedEvidence: 'Thể hiện đồng bộ trong mục tiêu và sản phẩm của các hoạt động.',
        evaluationCriteria: 'Đánh giá thông qua Rubric cuối bài học.',
        deviceFallbackNote: '',
        rationale: 'Bảo đảm đồng bộ mục tiêu chung của giáo án với mục tiêu riêng của từng hoạt động.',
        enabled: true,
      });
    }

    allProposals.push(...activityProposalsForLesson);

    // Build end-of-lesson Rubric + Student Product QR appendix
    const aiRubricCriteria =
      aiResult.productRubric?.criteria && aiResult.productRubric.criteria.length >= 3
        ? aiResult.productRubric.criteria.slice(0, 5)
        : buildFallbackRubricCriteria(lesson.title, activityProposalsForLesson);

    const storageUrl = buildStorageUrlForLesson
      ? buildStorageUrlForLesson(lesson)
      : `https://drive.google.com/?lesson=${encodeURIComponent(lesson.id)}`;
    const qrDataUrl = await buildQrDataUrl(storageUrl);

    appendices.push({
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      endBlockIndex: lesson.endBlockIndex,
      endXmlParagraphIndex: lesson.endXmlParagraphIndex,
      rubricTitle:
        aiResult.productRubric?.rubricTitle?.trim() ||
        `RUBRIC ĐÁNH GIÁ SẢN PHẨM HỌC TẬP TÍCH HỢP NLS & AI – ${lesson.title}`,
      criteria: aiRubricCriteria,
      storageTitle: 'MÃ QR NỘP & LƯU TRỮ SẢN PHẨM CỦA HỌC SINH',
      storageUrl,
      storageNote: 'Học sinh quét mã QR bằng điện thoại/máy tính bảng để truy cập thư mục nộp và lưu trữ sản phẩm học tập của bài học.',
      qrDataUrl,
      enabled: true,
    });
  }

  return { proposals: allProposals, appendices };
}

export async function generateIntegrationProposals(
  structure: ParsedDocumentStructure,
  subjectId: string,
  subSubjectId: string | undefined,
  grade: GradeLevel,
): Promise<IntegrationProposal[]> {
  const res = await generateIntegrationResult(structure, subjectId, subSubjectId, grade);
  return res.proposals;
}
