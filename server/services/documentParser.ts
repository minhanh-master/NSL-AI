import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { DOMParser, type Document as XmlDocument, type Element as XmlElement, type Node as XmlNode } from '@xmldom/xmldom';
import { Document as DocxDocument, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import JSZip from 'jszip';
import { PDFParse } from 'pdf-parse';
import WordExtractor from 'word-extractor';
import type {
  DocumentIntegrityBaseline,
  GradeLevel,
  ParsedActivity,
  ParsedDocumentBlock,
  ParsedDocumentStructure,
  ParsedLesson,
} from '../../shared/types.ts';
import { SUBJECT_OPTIONS } from '../data/competencyDatabase.ts';

const execFileAsync = promisify(execFile);

export const MAX_FILE_SIZE_BYTES = 500 * 1024 * 1024; // 500 MB
const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const MATH_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math';

export interface ValidatedFileInfo {
  format: 'docx' | 'doc' | 'pdf';
  size: number;
}

export async function validateUploadedFile(filePath: string, originalName: string): Promise<ValidatedFileInfo> {
  const stat = await fs.stat(filePath);
  if (stat.size <= 0) {
    throw new Error('Tệp tải lên bị rỗng (0 byte). Vui lòng kiểm tra lại tệp giáo án.');
  }
  if (stat.size > MAX_FILE_SIZE_BYTES) {
    throw new Error('Dung lượng tệp vượt quá giới hạn tối đa 500 MB.');
  }

  const ext = path.extname(originalName).toLowerCase();
  if (!['.docx', '.doc', '.pdf'].includes(ext)) {
    throw new Error('Định dạng tệp không hợp lệ. Hệ thống chỉ chấp nhận tệp .doc, .docx hoặc .pdf.');
  }

  const fd = await fs.open(filePath, 'r');
  const headerBuf = Buffer.alloc(16);
  await fd.read(headerBuf, 0, 16, 0);
  await fd.close();

  const isZip = headerBuf[0] === 0x50 && headerBuf[1] === 0x4b && headerBuf[2] === 0x03 && headerBuf[3] === 0x04;
  const isOle2 =
    headerBuf[0] === 0xd0 &&
    headerBuf[1] === 0xcf &&
    headerBuf[2] === 0x11 &&
    headerBuf[3] === 0xe0 &&
    headerBuf[4] === 0xa1 &&
    headerBuf[5] === 0xb1 &&
    headerBuf[6] === 0x1a &&
    headerBuf[7] === 0xe1;
  const isPdf = headerBuf.subarray(0, 5).toString('ascii') === '%PDF-';

  if (ext === '.docx') {
    if (!isZip) {
      throw new Error('Tệp có đuôi .docx nhưng cấu trúc nhị phân không phải tài liệu Word OOXML hợp lệ.');
    }
    const buf = await fs.readFile(filePath);
    let zip: JSZip;
    try {
      zip = await JSZip.loadAsync(buf);
    } catch {
      throw new Error('Không thể giải nén tệp .docx. Tệp có thể bị hỏng.');
    }
    if (!zip.file('word/document.xml') || !zip.file('[Content_Types].xml')) {
      throw new Error('Tệp .docx thiếu thành phần cấu trúc bắt buộc (word/document.xml).');
    }
    if (zip.file('word/vbaProject.bin')) {
      throw new Error('Từ chối xử lý tài liệu có chứa macro VBA (word/vbaProject.bin) để bảo đảm an toàn.');
    }
    return { format: 'docx', size: stat.size };
  }

  if (ext === '.doc') {
    if (!isOle2) {
      if (isZip) {
        throw new Error('Tệp có đuôi .doc nhưng thực chất là định dạng .docx. Vui lòng đổi đúng đuôi .docx và tải lại.');
      }
      throw new Error('Tệp .doc không đúng chuẩn nhị phân Microsoft Word 97–2003 (OLE2).');
    }
    return { format: 'doc', size: stat.size };
  }

  if (!isPdf) {
    throw new Error('Tệp .pdf không hợp lệ (thiếu chữ ký chuẩn %PDF-).');
  }
  return { format: 'pdf', size: stat.size };
}

function getParagraphText(pNode: XmlElement): string {
  const parts: string[] = [];
  const walk = (node: XmlNode) => {
    if (node.nodeType === 1) {
      const el = node as XmlElement;
      const local = el.localName || el.nodeName.split(':').pop();
      if (local === 't') {
        parts.push(el.textContent || '');
        return;
      }
      if (local === 'tab') {
        parts.push(' ');
        return;
      }
      if (local === 'br' || local === 'cr') {
        parts.push('\n');
        return;
      }
    }
    for (let i = 0; i < node.childNodes.length; i++) {
      walk(node.childNodes[i]);
    }
  };
  walk(pNode);
  return parts.join('').replace(/\s+/g, ' ').trim();
}

function getParagraphStyleId(pNode: XmlElement): string | null {
  const pPr = Array.from(pNode.childNodes).find(
    (n) => n.nodeType === 1 && ((n as XmlElement).localName === 'pPr' || n.nodeName === 'w:pPr'),
  ) as XmlElement | undefined;
  if (!pPr) return null;
  const pStyle = Array.from(pPr.childNodes).find(
    (n) => n.nodeType === 1 && ((n as XmlElement).localName === 'pStyle' || n.nodeName === 'w:pStyle'),
  ) as XmlElement | undefined;
  if (!pStyle) return null;
  return pStyle.getAttribute('w:val') || pStyle.getAttribute('val') || null;
}

function hasDescendantLocalName(el: XmlElement, localNames: string[]): boolean {
  const stack: XmlNode[] = [el];
  while (stack.length > 0) {
    const curr = stack.pop()!;
    if (curr.nodeType === 1) {
      const local = (curr as XmlElement).localName || curr.nodeName.split(':').pop() || '';
      if (localNames.includes(local)) return true;
    }
    for (let i = 0; i < curr.childNodes.length; i++) {
      stack.push(curr.childNodes[i]);
    }
  }
  return false;
}

function countElementsByLocalName(doc: XmlDocument, localNames: string[]): number {
  let count = 0;
  for (const name of localNames) {
    const nsMatches =
      name === 'oMath' || name === 'oMathPara'
        ? doc.getElementsByTagNameNS(MATH_NS, name)
        : doc.getElementsByTagNameNS(WORD_NS, name);
    if (nsMatches.length > 0) {
      count += nsMatches.length;
    } else {
      count += doc.getElementsByTagName(name).length;
    }
  }
  return count;
}

export async function parseDocxArchive(
  docxPath: string,
  sourceFormat: 'docx' | 'doc' | 'pdf' = 'docx',
  conversionWarnings: string[] = [],
  isScannedPdf = false,
): Promise<ParsedDocumentStructure> {
  const buffer = await fs.readFile(docxPath);
  const zip = await JSZip.loadAsync(buffer);
  const docXmlFile = zip.file('word/document.xml');
  if (!docXmlFile) {
    throw new Error('Không tìm thấy word/document.xml trong tài liệu.');
  }
  const docXml = await docXmlFile.async('string');
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(docXml, 'application/xml');

  const bodyList = xmlDoc.getElementsByTagNameNS(WORD_NS, 'body');
  const body = bodyList.length > 0 ? bodyList[0] : xmlDoc.getElementsByTagName('w:body')[0];
  if (!body) {
    throw new Error('Tài liệu Word không có thẻ w:body hợp lệ.');
  }

  // Collect all <w:p> inside w:body in exact document order
  const allParagraphs: XmlElement[] = [];
  const collectParagraphs = (node: XmlNode, inTable: boolean, tableIdx: number) => {
    if (node.nodeType !== 1) return;
    const el = node as XmlElement;
    const local = el.localName || el.nodeName.split(':').pop();
    if (local === 'p') {
      allParagraphs.push(el);
      return; // do not recurse nested paragraphs in textboxes for insertion target indexing
    }
    for (let i = 0; i < el.childNodes.length; i++) {
      collectParagraphs(el.childNodes[i], inTable || local === 'tbl', tableIdx);
    }
  };
  collectParagraphs(body, false, -1);

  // Build blocks with exact mapping to xmlParagraphIndex and table cell metadata
  const blocks: ParsedDocumentBlock[] = [];
  const existingCodes = new Set<string>();
  let existingIntegrationDetected = false;
  const codePattern = /\b([1-6]\.[1-4]\.TC[12][a-d]|[6-9]\.[A-D][1-5]\.(?:MR)?\d+)\b/g;

  const findTableAncestorInfo = (
    pEl: XmlElement,
  ): { inTable: boolean; tableIndex?: number; rowIndex?: number; cellIndex?: number } => {
    let curr: XmlNode | null = pEl.parentNode;
    let tcEl: XmlElement | null = null;
    let trEl: XmlElement | null = null;
    let tblEl: XmlElement | null = null;
    while (curr) {
      if (curr.nodeType === 1) {
        const el = curr as XmlElement;
        const local = el.localName || el.nodeName.split(':').pop();
        if (local === 'tc' && !tcEl) tcEl = el;
        if (local === 'tr' && !trEl) trEl = el;
        if (local === 'tbl') {
          tblEl = el;
          break;
        }
      }
      curr = curr.parentNode;
    }
    if (!tblEl) return { inTable: false };

    const allTables = body.getElementsByTagNameNS(WORD_NS, 'tbl');
    let tableIndex: number | undefined;
    for (let i = 0; i < allTables.length; i++) {
      if (allTables[i] === tblEl) {
        tableIndex = i;
        break;
      }
    }

    let rowIndex: number | undefined;
    if (trEl) {
      const trs = Array.from(tblEl.childNodes).filter(
        (n) => n.nodeType === 1 && (((n as XmlElement).localName || n.nodeName.split(':').pop()) === 'tr'),
      );
      const idx = trs.indexOf(trEl);
      if (idx >= 0) rowIndex = idx;
    }

    let cellIndex: number | undefined;
    if (trEl && tcEl) {
      const tcs = Array.from(trEl.childNodes).filter(
        (n) => n.nodeType === 1 && (((n as XmlElement).localName || n.nodeName.split(':').pop()) === 'tc'),
      );
      const idx = tcs.indexOf(tcEl);
      if (idx >= 0) cellIndex = idx;
    }

    return { inTable: true, tableIndex, rowIndex, cellIndex };
  };

  const originalParagraphTexts: string[] = [];

  allParagraphs.forEach((pEl, xmlIdx) => {
    const text = getParagraphText(pEl);
    originalParagraphTexts.push(text);
    const styleId = getParagraphStyleId(pEl);
    const hasFormula = hasDescendantLocalName(pEl, ['oMath', 'oMathPara', 'object']);
    const hasImage = hasDescendantLocalName(pEl, ['drawing', 'pict', 'imagedata']);
    const tableInfo = findTableAncestorInfo(pEl);

    const isExistingStyle = styleId === 'NLS_AI_Integration';
    if (isExistingStyle) existingIntegrationDetected = true;

    const matches = text.match(codePattern);
    if (matches && matches.length > 0) {
      for (const m of matches) existingCodes.add(m);
      if (/năng lực số|năng lực ai/i.test(text)) {
        existingIntegrationDetected = true;
      }
    }

    const isHeading =
      Boolean(styleId && /heading|title|subtitle/i.test(styleId)) ||
      /^(bài|chủ đề|tiết|i+\.|[1-4]\.|hoạt động\s+\d+|mục tiêu|tiến trình)/i.test(text);

    blocks.push({
      index: blocks.length,
      type: tableInfo.inTable ? 'table_cell' : isHeading ? 'heading' : 'paragraph',
      text,
      xmlParagraphIndex: xmlIdx,
      inTable: tableInfo.inTable,
      tableIndex: tableInfo.tableIndex,
      rowIndex: tableInfo.rowIndex,
      cellIndex: tableInfo.cellIndex,
      isHeading,
      hasFormula,
      hasImage,
      hasExistingIntegration: isExistingStyle,
    });
  });

  // Compute media hashes & structural integrity baseline
  const mediaFiles: Record<string, string> = {};
  let headerCount = 0;
  let footerCount = 0;
  zip.forEach((relPath, fileObj) => {
    if (!fileObj.dir && relPath.startsWith('word/media/')) {
      mediaFiles[relPath] = '';
    }
    if (/^word\/header\d*\.xml$/i.test(relPath)) headerCount++;
    if (/^word\/footer\d*\.xml$/i.test(relPath)) footerCount++;
  });
  for (const mediaPath of Object.keys(mediaFiles)) {
    const mediaBuf = await zip.file(mediaPath)!.async('nodebuffer');
    mediaFiles[mediaPath] = crypto.createHash('sha256').update(mediaBuf).digest('hex');
  }

  const baseline: DocumentIntegrityBaseline = {
    paragraphCount: allParagraphs.length,
    tableCount: countElementsByLocalName(xmlDoc, ['tbl']),
    imageCount: countElementsByLocalName(xmlDoc, ['drawing', 'pict']),
    mediaFiles,
    equationCount: countElementsByLocalName(xmlDoc, ['oMathPara', 'oMath']),
    oleObjectCount: countElementsByLocalName(xmlDoc, ['object']),
    headerCount,
    footerCount,
    hyperlinkCount: countElementsByLocalName(xmlDoc, ['hyperlink']),
    bookmarkCount: countElementsByLocalName(xmlDoc, ['bookmarkStart']),
    originalParagraphTexts,
  };

  const structure = analyzeParsedBlocks(
    blocks,
    sourceFormat,
    baseline,
    existingIntegrationDetected,
    Array.from(existingCodes),
    conversionWarnings,
    isScannedPdf,
  );

  return structure;
}

export function detectSubjectAndGradeFromText(fullText: string): {
  detectedSubject: string | null;
  detectedGrade: GradeLevel | null;
} {
  const sample = fullText.slice(0, 6000);
  const lower = sample.toLowerCase();

  let detectedGrade: GradeLevel | null = null;
  const gradeMatch = sample.match(/(?:lớp|khối)\s*([6-9])\b/i) || sample.match(/\b([6-9])[a-z]?\b(?=.*(?:tiết|bài|môn))/i);
  if (gradeMatch) {
    const num = Number(gradeMatch[1]);
    if (num === 6 || num === 7 || num === 8 || num === 9) {
      detectedGrade = num as GradeLevel;
    }
  } else {
    // Check common textbook hints e.g. "Toán 7", "Tiếng Anh 6", "KHTN 8", "Ngữ văn 9"
    const subjectGradeMatch = sample.match(
      /(?:toán|ngữ văn|văn|tiếng anh|anh|khtn|khoa học tự nhiên|vật lí|hóa học|sinh học|lịch sử|địa lí|tin học|công nghệ|gdcd|giáo dục công dân|âm nhạc|mĩ thuật|thể dục)\s*([6-9])\b/i,
    );
    if (subjectGradeMatch) {
      const num = Number(subjectGradeMatch[1]);
      if (num === 6 || num === 7 || num === 8 || num === 9) detectedGrade = num as GradeLevel;
    }
  }

  let detectedSubject: string | null = null;
  const subjectPatterns: Array<{ id: string; regex: RegExp }> = [
    { id: 'khtn', regex: /\b(?:khoa học tự nhiên|khtn|vật lí|vật lý|hóa học|sinh học)\b/i },
    { id: 'lich_su_dia_li', regex: /\b(?:lịch sử và địa lí|lịch sử và địa lý|phân môn lịch sử|phân môn địa lí|môn lịch sử|môn địa lí)\b/i },
    { id: 'tieng_anh', regex: /\b(?:tiếng anh|english|unit\s+\d+|global success|friends plus|i-learn smart world)\b/i },
    { id: 'toan', regex: /\b(?:môn\s*toán|toán học|toán\s*[6-9]|hình học|đại số|phương trình|tam giác)\b/i },
    { id: 'ngu_van', regex: /\b(?:ngữ văn|môn văn|văn bản|đọc hiểu văn bản|tập làm văn)\b/i },
    { id: 'gdcd', regex: /\b(?:giáo dục công dân|gdcd)\b/i },
    { id: 'tin_hoc', regex: /\b(?:tin học|thuật toán|lập trình|scratch|python)\b/i },
    { id: 'cong_nghe', regex: /\b(?:môn công nghệ|công nghệ\s*[6-9])\b/i },
    { id: 'gdtc', regex: /\b(?:giáo dục thể chất|gdtc)\b/i },
    { id: 'am_nhac', regex: /\b(?:âm nhạc|thanh nhạc|nhạc cụ)\b/i },
    { id: 'mi_thuat', regex: /\b(?:mĩ thuật|mỹ thuật|hội họa)\b/i },
    { id: 'hdtn_hn', regex: /\b(?:hoạt động trải nghiệm|hướng nghiệp|hđtn)\b/i },
    { id: 'gddp', regex: /\b(?:giáo dục địa phương|giáo dục của địa phương)\b/i },
  ];

  for (const pat of subjectPatterns) {
    if (pat.regex.test(lower)) {
      const found = SUBJECT_OPTIONS.find((s) => s.id === pat.id);
      detectedSubject = found ? found.label : pat.id;
      break;
    }
  }

  return { detectedSubject, detectedGrade };
}

function classifyActivityKind(title: string): ParsedActivity['activityKind'] {
  const lower = title.toLowerCase();
  if (/khởi động|mở đầu|warm[\s-]?up|lead[\s-]?in/.test(lower)) return 'khoi_dong';
  if (/hình thành kiến thức|kiến thức mới|khám phá|tìm hiểu|presentation|reading|listening|speaking|writing/.test(lower)) {
    return 'hinh_thanh';
  }
  if (/luyện tập|thực hành|practice/.test(lower)) {
    return /thực hành|thí nghiệm|experiment/.test(lower) ? 'thuc_hanh' : 'luyen_tap';
  }
  if (/vận dụng|production|project/.test(lower)) return 'van_dung';
  if (/mở rộng|tìm tòi/.test(lower)) return 'mo_rong';
  if (/đánh giá|kiểm tra/.test(lower)) return 'danh_gia';
  return 'khac';
}

export function analyzeParsedBlocks(
  blocks: ParsedDocumentBlock[],
  fileFormat: 'docx' | 'doc' | 'pdf',
  baseline: DocumentIntegrityBaseline,
  existingIntegrationDetected = false,
  existingIntegrationCodes: string[] = [],
  conversionWarnings: string[] = [],
  isScannedPdf = false,
): ParsedDocumentStructure {
  const nonEmptyBlocks = blocks.filter((b) => b.text.trim().length > 0);
  const fullText = nonEmptyBlocks.map((b) => b.text).join('\n');
  const { detectedSubject, detectedGrade } = detectSubjectAndGradeFromText(fullText);

  // Detect lesson boundaries (Bài 1, Bài 2, Chủ đề, Unit, Tiết...)
  const lessonStarts: Array<{ blockIndex: number; title: string; periodInfo?: string }> = [];
  const specificLessonHeaderRegex = /^(?:bài\s*\d+|bài\s*học\s*\d+|chủ\s*đề\s*\d+|unit\s*\d+|tiết\s*\d+\s*[:.\-–])\b/i;

  for (let i = 0; i < blocks.length; i++) {
    const txt = blocks[i].text.trim();
    if (!txt || txt.length > 180) continue;
    if (specificLessonHeaderRegex.test(txt)) {
      const prev = lessonStarts[lessonStarts.length - 1];
      if (prev && i - prev.blockIndex <= 2 && !/^bài\s*\d+/i.test(txt)) {
        continue;
      }
      const periodMatch = txt.match(/tiết\s*[\d,\s\-–]+/i);
      lessonStarts.push({
        blockIndex: i,
        title: txt,
        periodInfo: periodMatch ? periodMatch[0].trim() : undefined,
      });
    }
  }

  if (lessonStarts.length === 0 && nonEmptyBlocks.length > 0) {
    const firstTitle =
      nonEmptyBlocks.find((b) => /^kế hoạch bài dạy/i.test(b.text))?.text ??
      nonEmptyBlocks.find((b) => b.text.length >= 6 && b.text.length <= 140)?.text ??
      'Kế hoạch bài dạy';
    lessonStarts.push({ blockIndex: 0, title: firstTitle });
  } else if (lessonStarts.length > 0) {
    // Include preamble blocks before the first explicit lesson if lesson 1 is near the top
    lessonStarts[0].blockIndex = 0;
  }

  const lessons: ParsedLesson[] = [];
  const activityRegex =
    /^(?:hoạt động\s+(?:\d+|[a-e](?=[:.\s–-])|khởi động|mở đầu|hình thành|khám phá|luyện tập|thực hành|vận dụng|mở rộng|tổng kết)|hđ\s*\d+|\d+\.\s*hoạt động|activity\s*\d+|warm[\s-]?up|khởi động|mở đầu|hình thành kiến thức|luyện tập|vận dụng|thực hành)\b/i;
  const objectivesRegex = /^(?:i+\.\s*mục tiêu|mục tiêu|objectives|\d+\.\s*(?:về\s*)?năng lực|năng lực)\b/i;
  const nangLucHeadingRegex = /^(?:\d+\.\s*(?:về\s*)?năng lực|[-•+]?\s*năng lực)\b/i;

  for (let lIdx = 0; lIdx < lessonStarts.length; lIdx++) {
    const start = lessonStarts[lIdx].blockIndex;
    const end = lIdx + 1 < lessonStarts.length ? lessonStarts[lIdx + 1].blockIndex - 1 : blocks.length - 1;

    let objectivesBlockIndex: number | null = null;
    let objectivesXmlParagraphIndex: number | null = null;
    let foundNangLuc = false;

    const activityIndices: number[] = [];

    for (let i = start; i <= end; i++) {
      const txt = blocks[i].text.trim();
      if (!txt) continue;

      if (
        ((nangLucHeadingRegex.test(txt) && txt.length < 320) || (/\bnăng lực\b/i.test(txt) && txt.length < 90)) &&
        !foundNangLuc &&
        activityIndices.length === 0
      ) {
        objectivesBlockIndex = i;
        objectivesXmlParagraphIndex = blocks[i].xmlParagraphIndex;
        foundNangLuc = true;
      } else if (objectivesRegex.test(txt) && objectivesBlockIndex === null && activityIndices.length === 0) {
        objectivesBlockIndex = i;
        objectivesXmlParagraphIndex = blocks[i].xmlParagraphIndex;
      }

      const isTableColumnHeader = Boolean(blocks[i].inTable && blocks[i].rowIndex === 0);
      if (
        !isTableColumnHeader &&
        !/^hoạt động\s+của\s+(?:giáo viên|gv|học sinh|hs)/i.test(txt) &&
        activityRegex.test(txt) &&
        txt.length < 160
      ) {
        activityIndices.push(i);
      }
    }

    // Refine objectives insertion point: place at end of "Năng lực" block before "Phẩm chất" or next major Roman numeral
    if (objectivesBlockIndex !== null) {
      let cursor = objectivesBlockIndex;
      const limit = activityIndices.length > 0 ? activityIndices[0] - 1 : Math.min(end, objectivesBlockIndex + 15);
      for (let k = objectivesBlockIndex + 1; k <= limit; k++) {
        const nextTxt = blocks[k].text.trim();
        if (
          /^(?:\d+\.\s*(?:về\s*)?phẩm chất|[-•+]?\s*(?:về\s*)?phẩm chất|ii+\.\s*|iii+\.\s*|thiết bị dạy học)/i.test(
            nextTxt,
          )
        ) {
          break;
        }
        if (nextTxt.length > 0) {
          cursor = k;
        }
      }
      objectivesBlockIndex = cursor;
      objectivesXmlParagraphIndex = blocks[cursor].xmlParagraphIndex;
    } else if (blocks[start]) {
      objectivesBlockIndex = start;
      objectivesXmlParagraphIndex = blocks[start].xmlParagraphIndex;
    }

    const activities: ParsedActivity[] = [];
    for (let aIdx = 0; aIdx < activityIndices.length; aIdx++) {
      const aStart = activityIndices[aIdx];
      const aEnd = aIdx + 1 < activityIndices.length ? activityIndices[aIdx + 1] - 1 : end;
      const actBlocks = blocks.slice(aStart, aEnd + 1).filter((b) => b.text.trim().length > 0);
      const snippet = actBlocks
        .map((b) => b.text)
        .join(' ')
        .slice(0, 900);

      // Anchor integration directly inside the activity's objective ("a) Mục tiêu" / "Mục tiêu")
      // subsection, before "b) Nội dung" / "c) Sản phẩm" / "d) Tổ chức thực hiện" / table rows.
      let insertBlock = blocks[aStart];
      const actObjStartRegex = /^(?:a\s*[\).]|[-•+]?\s*mục\s*tiêu\b|objectives?\b)/i;
      const nextSubSectionRegex = /^(?:b\s*[\).]|[-•+]?\s*nội\s*dung\b|c\s*[\).]|[-•+]?\s*sản\s*phẩm\b|d\s*[\).]|[-•+]?\s*tổ\s*chức\s*thực\s*hiện\b|hoạt\s*động\s*của\s*(?:gv|giáo\s*viên)\b)/i;

      let objStartIdx: number | null = null;
      for (let j = aStart + 1; j <= aEnd; j++) {
        const t = blocks[j].text.trim();
        if (!t) continue;
        if (blocks[j].inTable || nextSubSectionRegex.test(t)) break;
        if (actObjStartRegex.test(t)) {
          objStartIdx = j;
          break;
        }
      }

      if (objStartIdx !== null) {
        insertBlock = blocks[objStartIdx];
        for (let k = objStartIdx + 1; k <= aEnd; k++) {
          const t = blocks[k].text.trim();
          if (blocks[k].inTable || nextSubSectionRegex.test(t)) break;
          if (t.length > 0 && !blocks[k].hasExistingIntegration) {
            insertBlock = blocks[k];
          }
        }
      } else {
        // If no explicit "a) Mục tiêu", insert immediately after the activity heading block
        insertBlock = blocks[aStart];
      }

      activities.push({
        id: `lesson_${lIdx + 1}_act_${aIdx + 1}`,
        title: blocks[aStart].text.trim(),
        blockIndex: aStart,
        xmlParagraphIndex: blocks[aStart].xmlParagraphIndex,
        endBlockIndex: aEnd,
        activityKind: classifyActivityKind(blocks[aStart].text.trim()),
        snippet,
        hasObjectiveSubSection: actBlocks.some((b) => /^(?:a[\).]|mục tiêu)/i.test(b.text)),
        hasContentSubSection: actBlocks.some((b) => /^(?:b[\).]|nội dung)/i.test(b.text)),
        hasProductSubSection: actBlocks.some((b) => /^(?:c[\).]|sản phẩm)/i.test(b.text)),
        hasOrganizationSubSection: actBlocks.some((b) => /^(?:d[\).]|tổ chức thực hiện)/i.test(b.text)),
        insertAfterBlockIndex: insertBlock.index,
        insertAfterXmlParagraphIndex: insertBlock.xmlParagraphIndex,
      });
    }

    // Fallback if a lesson plan had no explicit "Hoạt động" headings
    if (activities.length === 0) {
      const contentBlocks = blocks.slice(start, end + 1).filter((b) => b.text.trim().length > 15);
      const anchor = contentBlocks[0] ?? blocks[start];
      if (anchor) {
        activities.push({
          id: `lesson_${lIdx + 1}_act_1`,
          title: 'Tiến trình hoạt động dạy học',
          blockIndex: start,
          xmlParagraphIndex: blocks[start]?.xmlParagraphIndex ?? 0,
          endBlockIndex: end,
          activityKind: 'hinh_thanh',
          snippet: contentBlocks.map((b) => b.text).join(' ').slice(0, 900),
          hasObjectiveSubSection: false,
          hasContentSubSection: false,
          hasProductSubSection: false,
          hasOrganizationSubSection: false,
          insertAfterBlockIndex: anchor.index,
          insertAfterXmlParagraphIndex: anchor.xmlParagraphIndex,
        });
      }
    }

    // Determine exact end anchor of the lesson (last non-empty block inside [start..end])
    let lessonEndBlock = blocks[end] ?? blocks[start];
    for (let j = end; j >= start; j--) {
      if (blocks[j] && (blocks[j].text.trim().length > 0 || blocks[j].hasImage || blocks[j].hasFormula)) {
        lessonEndBlock = blocks[j];
        break;
      }
    }

    lessons.push({
      id: `lesson_${lIdx + 1}`,
      title: lessonStarts[lIdx].title,
      periodInfo: lessonStarts[lIdx].periodInfo,
      startBlockIndex: start,
      endBlockIndex: lessonEndBlock ? lessonEndBlock.index : end,
      endXmlParagraphIndex: lessonEndBlock ? lessonEndBlock.xmlParagraphIndex : 0,
      objectivesBlockIndex,
      objectivesXmlParagraphIndex,
      activities,
    });
  }

  const qualitySufficient = nonEmptyBlocks.length >= 2 && fullText.trim().length >= 30;
  const qualityErrorReason = qualitySufficient
    ? undefined
    : 'Không trích xuất được nội dung văn bản giáo án đạt yêu cầu. Vui lòng cung cấp tệp Word (.docx) gốc.';

  return {
    fileFormat,
    detectedSubject,
    detectedGrade,
    lessonCount: lessons.length,
    lessons,
    blocks,
    existingIntegrationDetected,
    existingIntegrationCodes,
    isScannedPdf,
    conversionWarnings,
    qualitySufficient,
    qualityErrorReason,
    baseline,
  };
}

async function hasLibreOffice(): Promise<boolean> {
  try {
    await execFileAsync('which', ['soffice']);
    return true;
  } catch {
    return false;
  }
}

async function buildDocxFromParagraphs(lines: string[], outputPath: string): Promise<void> {
  const paragraphs = lines
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => {
      const isHeading = /^(?:bài\s*\d+|chủ đề|i+\.\s*|ii+\.\s*|iii+\.\s*|hoạt động\s*\d+|kế hoạch bài dạy)/i.test(line);
      return new Paragraph({
        heading: isHeading ? HeadingLevel.HEADING_2 : undefined,
        spacing: { after: 100, line: 276 },
        children: [
          new TextRun({
            text: line,
            font: 'Times New Roman',
            size: 24,
            bold: isHeading,
          }),
        ],
      });
    });

  const doc = new DocxDocument({
    sections: [{ children: paragraphs.length > 0 ? paragraphs : [new Paragraph('')] }],
  });
  const buf = await Packer.toBuffer(doc);
  await fs.writeFile(outputPath, buf);
}

export async function prepareWorkingDocx(
  uploadedPath: string,
  format: 'docx' | 'doc' | 'pdf',
  workDir: string,
  ocrCallback?: (pdfBuffer: Buffer) => Promise<{ text: string; warnings: string[] }>,
): Promise<{
  workingDocxPath: string;
  structure: ParsedDocumentStructure;
}> {
  const workingDocxPath = path.join(workDir, 'working_base.docx');
  const conversionWarnings: string[] = [];
  let isScannedPdf = false;

  if (format === 'docx') {
    await fs.copyFile(uploadedPath, workingDocxPath);
    const structure = await parseDocxArchive(workingDocxPath, 'docx', conversionWarnings, false);
    return { workingDocxPath, structure };
  }

  if (format === 'doc') {
    if (await hasLibreOffice()) {
      await execFileAsync('soffice', ['--headless', '--convert-to', 'docx', '--outdir', workDir, uploadedPath], {
        timeout: 60000,
      });
      const convertedName = `${path.basename(uploadedPath, path.extname(uploadedPath))}.docx`;
      const convertedPath = path.join(workDir, convertedName);
      await fs.rename(convertedPath, workingDocxPath);
      conversionWarnings.push('Tệp .doc đã được chuyển đổi sang .docx qua LibreOffice.');
    } else {
      const extractor = new WordExtractor();
      const extracted = await extractor.extract(uploadedPath);
      const bodyText = extracted.getBody() || '';
      const lines = bodyText.split(/\r?\n/).filter((l: string) => l.trim().length > 0);
      if (lines.length === 0) {
        throw new Error('Không thể đọc nội dung văn bản từ tệp .doc cũ. Vui lòng lưu tệp dưới dạng .docx trong Microsoft Word rồi tải lại.');
      }
      conversionWarnings.push(
        'Môi trường máy chủ hiện không có LibreOffice; hệ thống đã trích xuất văn bản từ tệp .doc sang .docx. Nếu giáo án .doc gốc có công thức MathType/hình vẽ nhúng phức tạp, khuyến nghị lưu lại dưới dạng .docx để bảo toàn 100% đối tượng.',
      );
      await buildDocxFromParagraphs(lines, workingDocxPath);
    }
    const structure = await parseDocxArchive(workingDocxPath, 'doc', conversionWarnings, false);
    return { workingDocxPath, structure };
  }

  // format === 'pdf'
  if (await hasLibreOffice()) {
    try {
      await execFileAsync(
        'soffice',
        ['--headless', '--infilter=writer_pdf_import', '--convert-to', 'docx', '--outdir', workDir, uploadedPath],
        { timeout: 60000 },
      );
      const convertedName = `${path.basename(uploadedPath, path.extname(uploadedPath))}.docx`;
      const convertedPath = path.join(workDir, convertedName);
      const stat = await fs.stat(convertedPath);
      if (stat.size > 0) {
        await fs.rename(convertedPath, workingDocxPath);
        conversionWarnings.push('Tệp PDF đã được chuyển đổi sang .docx qua LibreOffice.');
        const structure = await parseDocxArchive(workingDocxPath, 'pdf', conversionWarnings, false);
        if (structure.qualitySufficient) return { workingDocxPath, structure };
      }
    } catch {
      // fall through to pdf-parse + OCR pipeline
    }
  }

  const pdfBuffer = await fs.readFile(uploadedPath);
  let extractedText = '';
  let numPages = 1;
  try {
    const parser = new PDFParse({ data: new Uint8Array(pdfBuffer) });
    const parsed = await parser.getText();
    extractedText = (parsed?.text || '').trim();
    numPages = parsed?.total || parsed?.pages?.length || 1;
    await parser.destroy();
  } catch {
    extractedText = '';
  }

  const charsPerPage = numPages > 0 ? extractedText.length / numPages : extractedText.length;
  if (charsPerPage < 60) {
    isScannedPdf = true;
    if (ocrCallback && pdfBuffer.length <= 20 * 1024 * 1024) {
      const ocrResult = await ocrCallback(pdfBuffer);
      extractedText = ocrResult.text.trim();
      conversionWarnings.push(...ocrResult.warnings);
    }
  }

  const lines = extractedText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2 || extractedText.length < 40) {
    // Do NOT silently output an empty document as success (§8)
    await buildDocxFromParagraphs(['[CẢNH BÁO: KHÔNG ĐỌC ĐƯỢC ĐẦY ĐỦ NỘI DUNG PDF]'], workingDocxPath);
    const structure = await parseDocxArchive(workingDocxPath, 'pdf', conversionWarnings, isScannedPdf);
    structure.qualitySufficient = false;
    structure.qualityErrorReason = isScannedPdf
      ? 'Tệp PDF được nhận diện là bản quét ảnh hoặc chứa nhiều công thức/bảng biểu phức tạp không thể chuyển sang DOCX đạt chất lượng. Vui lòng cung cấp bản Word (.docx) gốc để bảo toàn toàn vẹn giáo án.'
      : 'Không thể trích xuất nội dung giáo án đạt yêu cầu từ tệp PDF này. Vui lòng cung cấp bản Word (.docx) gốc.';
    return { workingDocxPath, structure };
  }

  conversionWarnings.push(
    isScannedPdf
      ? 'Tệp PDF dạng ảnh quét đã được nhận diện OCR. Vui lòng kiểm tra lại các công thức, bảng biểu và ký hiệu khoa học trước khi xuất bản chính thức.'
      : 'Tệp PDF văn bản đã được chuyển đổi cấu trúc sang .docx để chèn nội dung tích hợp. Nếu giáo án gốc có công thức toán/hình vẽ phức tạp, nên dùng tệp .docx gốc để bảo toàn nguyên trạng.',
  );

  await buildDocxFromParagraphs(lines, workingDocxPath);
  const structure = await parseDocxArchive(workingDocxPath, 'pdf', conversionWarnings, isScannedPdf);
  return { workingDocxPath, structure };
}
