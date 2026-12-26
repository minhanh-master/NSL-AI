import fs from 'node:fs/promises';
import { DOMParser, XMLSerializer, type Document as XmlDocument, type Element as XmlElement, type Node as XmlNode } from '@xmldom/xmldom';
import JSZip from 'jszip';
import type {
  IntegrationProposal,
  LessonEndAppendix,
  ParsedDocumentStructure,
  PreviewBlock,
  RubricCriterionRow,
} from '../../shared/types.ts';
import { buildQrPngBuffer } from './aiEngine.ts';

export const STANDARD_INTEGRATION_HEADING = 'Tích hợp năng lực số và AI';

const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const XML_NS = 'http://www.w3.org/XML/1998/namespace';
const REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const IMG_REL_TYPE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image';
const WP_NS = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
const A_NS = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const PIC_NS = 'http://schemas.openxmlformats.org/drawingml/2006/picture';
const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

function createWordElement(doc: XmlDocument, localName: string): XmlElement {
  return doc.createElementNS(WORD_NS, `w:${localName}`);
}

function ensureIntegrationStyleInStylesXml(stylesXml: string): string {
  const parser = new DOMParser();
  const stylesDoc = parser.parseFromString(stylesXml, 'application/xml');
  const root = stylesDoc.documentElement;
  if (!root) return stylesXml;

  const existingStyles = root.getElementsByTagNameNS(WORD_NS, 'style');
  for (let i = 0; i < existingStyles.length; i++) {
    const styleId = existingStyles[i].getAttribute('w:styleId') || existingStyles[i].getAttribute('styleId');
    if (styleId === 'NLS_AI_Integration') {
      root.removeChild(existingStyles[i]);
      break;
    }
  }

  const styleEl = createWordElement(stylesDoc, 'style');
  styleEl.setAttribute('w:type', 'paragraph');
  styleEl.setAttribute('w:customStyle', '1');
  styleEl.setAttribute('w:styleId', 'NLS_AI_Integration');

  const nameEl = createWordElement(stylesDoc, 'name');
  nameEl.setAttribute('w:val', 'NLS_AI_Integration');
  styleEl.appendChild(nameEl);

  const basedOnEl = createWordElement(stylesDoc, 'basedOn');
  basedOnEl.setAttribute('w:val', 'Normal');
  styleEl.appendChild(basedOnEl);

  const qFormatEl = createWordElement(stylesDoc, 'qFormat');
  styleEl.appendChild(qFormatEl);

  const pPr = createWordElement(stylesDoc, 'pPr');
  const spacing = createWordElement(stylesDoc, 'spacing');
  spacing.setAttribute('w:before', '80');
  spacing.setAttribute('w:after', '80');
  spacing.setAttribute('w:line', '276');
  spacing.setAttribute('w:lineRule', 'auto');
  pPr.appendChild(spacing);
  styleEl.appendChild(pPr);

  const rPr = createWordElement(stylesDoc, 'rPr');
  const rFonts = createWordElement(stylesDoc, 'rFonts');
  rFonts.setAttribute('w:ascii', 'Times New Roman');
  rFonts.setAttribute('w:hAnsi', 'Times New Roman');
  rFonts.setAttribute('w:cs', 'Times New Roman');
  rPr.appendChild(rFonts);

  const italic = createWordElement(stylesDoc, 'i');
  const italicCs = createWordElement(stylesDoc, 'iCs');
  rPr.appendChild(italic);
  rPr.appendChild(italicCs);

  const color = createWordElement(stylesDoc, 'color');
  color.setAttribute('w:val', '008000');
  rPr.appendChild(color);

  const sz = createWordElement(stylesDoc, 'sz');
  sz.setAttribute('w:val', '24'); // 12pt
  const szCs = createWordElement(stylesDoc, 'szCs');
  szCs.setAttribute('w:val', '24');
  rPr.appendChild(sz);
  rPr.appendChild(szCs);

  styleEl.appendChild(rPr);
  root.appendChild(styleEl);

  return new XMLSerializer().serializeToString(stylesDoc);
}

function buildMinimalStylesXml(): string {
  return ensureIntegrationStyleInStylesXml(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<w:styles xmlns:w="${WORD_NS}">` +
      `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>` +
      `</w:styles>`,
  );
}

function createStyledIntegrationParagraph(
  doc: XmlDocument,
  lines: string[],
  boldFirstLine = false,
): XmlElement[] {
  const created: XmlElement[] = [];
  let lineIdx = 0;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const isHeadingLine =
      (lineIdx === 0 && boldFirstLine) ||
      trimmed === STANDARD_INTEGRATION_HEADING;

    const p = createWordElement(doc, 'p');
    const pPr = createWordElement(doc, 'pPr');

    const pStyle = createWordElement(doc, 'pStyle');
    pStyle.setAttribute('w:val', 'NLS_AI_Integration');
    pPr.appendChild(pStyle);

    const spacing = createWordElement(doc, 'spacing');
    spacing.setAttribute('w:before', isHeadingLine ? '120' : '40');
    spacing.setAttribute('w:after', '60');
    spacing.setAttribute('w:line', '276');
    spacing.setAttribute('w:lineRule', 'auto');
    pPr.appendChild(spacing);

    p.appendChild(pPr);

    const r = createWordElement(doc, 'r');
    const rPr = createWordElement(doc, 'rPr');

    const rFonts = createWordElement(doc, 'rFonts');
    rFonts.setAttribute('w:ascii', 'Times New Roman');
    rFonts.setAttribute('w:hAnsi', 'Times New Roman');
    rFonts.setAttribute('w:cs', 'Times New Roman');
    rPr.appendChild(rFonts);

    if (isHeadingLine) {
      rPr.appendChild(createWordElement(doc, 'b'));
      rPr.appendChild(createWordElement(doc, 'bCs'));
    }

    rPr.appendChild(createWordElement(doc, 'i'));
    rPr.appendChild(createWordElement(doc, 'iCs'));

    const color = createWordElement(doc, 'color');
    color.setAttribute('w:val', '008000');
    rPr.appendChild(color);

    const sz = createWordElement(doc, 'sz');
    sz.setAttribute('w:val', '24');
    const szCs = createWordElement(doc, 'szCs');
    szCs.setAttribute('w:val', '24');
    rPr.appendChild(sz);
    rPr.appendChild(szCs);

    r.appendChild(rPr);

    const t = createWordElement(doc, 't');
    t.setAttributeNS(XML_NS, 'xml:space', 'preserve');
    t.appendChild(doc.createTextNode(trimmed));
    r.appendChild(t);

    p.appendChild(r);
    created.push(p);
    lineIdx++;
  }
  return created;
}

export function formatProposalBodyLines(proposal: IntegrationProposal): string[] {
  const headingStripRegex = /^tích\s*hợp\s*năng\s*lực\s*số\s*(?:và|&)\s*ai\s*[:.\-–]?$/i;
  if (proposal.placement === 'objectives') {
    const lines: string[] = [];
    if (proposal.integrationText.trim()) {
      for (const l of proposal.integrationText.split(/\r?\n/)) {
        const t = l.trim();
        if (t && !headingStripRegex.test(t)) lines.push(t);
      }
    } else {
      lines.push(`- Năng lực số (${proposal.nlsCode}): ${proposal.nlsDescription}`);
      if (proposal.aiCode) {
        lines.push(`- Năng lực AI (${proposal.aiCode}): ${proposal.aiContext || 'Thực hiện và kiểm chứng kết quả AI hỗ trợ học tập.'}`);
      }
    }
    return lines;
  }

  const lines: string[] = [];
  if (proposal.integrationText.trim()) {
    for (const l of proposal.integrationText.split(/\r?\n/)) {
      const t = l.trim();
      if (t && !headingStripRegex.test(t)) lines.push(t);
    }
  } else {
    lines.push(`- Năng lực số (${proposal.nlsCode}): ${proposal.nlsDescription}`);
    if (proposal.aiCode) {
      lines.push(`- Năng lực AI (${proposal.aiCode}): ${proposal.aiContext || 'Sử dụng và kiểm chứng kết quả AI.'}`);
    }
    if (proposal.studentTask) lines.push(`- Nhiệm vụ & Minh chứng: ${proposal.studentTask} → ${proposal.expectedEvidence}`);
    if (proposal.evaluationCriteria) lines.push(`- Đánh giá: ${proposal.evaluationCriteria}`);
    if (proposal.deviceFallbackNote) lines.push(`- Phương án thiết bị: ${proposal.deviceFallbackNote}`);
  }
  return lines;
}

export function formatProposalLines(proposal: IntegrationProposal): string[] {
  return [STANDARD_INTEGRATION_HEADING, ...formatProposalBodyLines(proposal)];
}

function buildTableCell(
  doc: XmlDocument,
  text: string,
  widthDxa: number,
  options: { bold?: boolean; shadedHeader?: boolean; subText?: string },
): XmlElement {
  const tc = createWordElement(doc, 'tc');
  const tcPr = createWordElement(doc, 'tcPr');

  const tcW = createWordElement(doc, 'tcW');
  tcW.setAttribute('w:w', String(widthDxa));
  tcW.setAttribute('w:type', 'dxa');
  tcPr.appendChild(tcW);

  if (options.shadedHeader) {
    const shd = createWordElement(doc, 'shd');
    shd.setAttribute('w:val', 'clear');
    shd.setAttribute('w:color', 'auto');
    shd.setAttribute('w:fill', 'ECFDF5');
    tcPr.appendChild(shd);
  }

  const tcMar = createWordElement(doc, 'tcMar');
  for (const side of ['top', 'bottom', 'left', 'right']) {
    const m = createWordElement(doc, side);
    m.setAttribute('w:w', side === 'left' || side === 'right' ? '100' : '80');
    m.setAttribute('w:type', 'dxa');
    tcMar.appendChild(m);
  }
  tcPr.appendChild(tcMar);
  tc.appendChild(tcPr);

  const addCellPara = (line: string, isBold: boolean, colorHex: string) => {
    const p = createWordElement(doc, 'p');
    const pPr = createWordElement(doc, 'pPr');
    const sp = createWordElement(doc, 'spacing');
    sp.setAttribute('w:before', '20');
    sp.setAttribute('w:after', '20');
    sp.setAttribute('w:line', '240');
    sp.setAttribute('w:lineRule', 'auto');
    pPr.appendChild(sp);
    p.appendChild(pPr);

    const r = createWordElement(doc, 'r');
    const rPr = createWordElement(doc, 'rPr');
    const rFonts = createWordElement(doc, 'rFonts');
    rFonts.setAttribute('w:ascii', 'Times New Roman');
    rFonts.setAttribute('w:hAnsi', 'Times New Roman');
    rFonts.setAttribute('w:cs', 'Times New Roman');
    rPr.appendChild(rFonts);
    if (isBold) {
      rPr.appendChild(createWordElement(doc, 'b'));
      rPr.appendChild(createWordElement(doc, 'bCs'));
    }
    const col = createWordElement(doc, 'color');
    col.setAttribute('w:val', colorHex);
    rPr.appendChild(col);
    const sz = createWordElement(doc, 'sz');
    sz.setAttribute('w:val', '20'); // 10pt compact readable table text
    const szCs = createWordElement(doc, 'szCs');
    szCs.setAttribute('w:val', '20');
    rPr.appendChild(sz);
    rPr.appendChild(szCs);
    r.appendChild(rPr);

    const t = createWordElement(doc, 't');
    t.setAttributeNS(XML_NS, 'xml:space', 'preserve');
    t.appendChild(doc.createTextNode(line));
    r.appendChild(t);
    p.appendChild(r);
    tc.appendChild(p);
  };

  addCellPara(text, Boolean(options.bold), options.shadedHeader ? '064E3B' : '111827');
  if (options.subText) {
    addCellPara(options.subText, false, '475569');
  }

  return tc;
}

function buildRubricTableElement(doc: XmlDocument, criteria: RubricCriterionRow[]): XmlElement {
  const tbl = createWordElement(doc, 'tbl');
  const colWidths = [1900, 1900, 1900, 1900, 1900]; // total 9500 dxa
  const totalWidth = colWidths.reduce((a, b) => a + b, 0);

  const tblPr = createWordElement(doc, 'tblPr');
  const tblW = createWordElement(doc, 'tblW');
  tblW.setAttribute('w:w', String(totalWidth));
  tblW.setAttribute('w:type', 'dxa');
  tblPr.appendChild(tblW);

  const tblBorders = createWordElement(doc, 'tblBorders');
  for (const edge of ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']) {
    const b = createWordElement(doc, edge);
    b.setAttribute('w:val', 'single');
    b.setAttribute('w:sz', '4');
    b.setAttribute('w:space', '0');
    b.setAttribute('w:color', 'CBD5E1');
    tblBorders.appendChild(b);
  }
  tblPr.appendChild(tblBorders);
  tbl.appendChild(tblPr);

  const tblGrid = createWordElement(doc, 'tblGrid');
  for (const w of colWidths) {
    const gc = createWordElement(doc, 'gridCol');
    gc.setAttribute('w:w', String(w));
    tblGrid.appendChild(gc);
  }
  tbl.appendChild(tblGrid);

  // Header row
  const headers = [
    'Tiêu chí đánh giá',
    'Mức Tốt (9–10 đ)',
    'Mức Khá (7–8 đ)',
    'Mức Đạt (5–6 đ)',
    'Cần cố gắng (< 5 đ)',
  ];
  const headerTr = createWordElement(doc, 'tr');
  headers.forEach((h, i) => {
    headerTr.appendChild(buildTableCell(doc, h, colWidths[i], { bold: true, shadedHeader: true }));
  });
  tbl.appendChild(headerTr);

  for (const row of criteria) {
    const tr = createWordElement(doc, 'tr');
    tr.appendChild(
      buildTableCell(doc, row.criterionName, colWidths[0], {
        bold: true,
        subText: `Trọng số: ${row.weight}`,
      }),
    );
    tr.appendChild(buildTableCell(doc, row.levelExcellent, colWidths[1], {}));
    tr.appendChild(buildTableCell(doc, row.levelGood, colWidths[2], {}));
    tr.appendChild(buildTableCell(doc, row.levelPass, colWidths[3], {}));
    tr.appendChild(buildTableCell(doc, row.levelNeedsWork, colWidths[4], {}));
    tbl.appendChild(tr);
  }

  return tbl;
}

function buildQrDrawingParagraph(doc: XmlDocument, relId: string, docPrId: number, imgName: string): XmlElement {
  const cx = '1143000'; // ~1.25 inches (~3.2 cm) square
  const cy = '1143000';

  const p = createWordElement(doc, 'p');
  const pPr = createWordElement(doc, 'pPr');
  const jc = createWordElement(doc, 'jc');
  jc.setAttribute('w:val', 'center');
  pPr.appendChild(jc);
  const sp = createWordElement(doc, 'spacing');
  sp.setAttribute('w:before', '80');
  sp.setAttribute('w:after', '120');
  pPr.appendChild(sp);
  p.appendChild(pPr);

  const r = createWordElement(doc, 'r');
  const drawing = createWordElement(doc, 'drawing');
  const inline = doc.createElementNS(WP_NS, 'wp:inline');
  inline.setAttribute('distT', '0');
  inline.setAttribute('distB', '0');
  inline.setAttribute('distL', '0');
  inline.setAttribute('distR', '0');

  const extent = doc.createElementNS(WP_NS, 'wp:extent');
  extent.setAttribute('cx', cx);
  extent.setAttribute('cy', cy);
  inline.appendChild(extent);

  const docPr = doc.createElementNS(WP_NS, 'wp:docPr');
  docPr.setAttribute('id', String(docPrId));
  docPr.setAttribute('name', imgName);
  inline.appendChild(docPr);

  const graphic = doc.createElementNS(A_NS, 'a:graphic');
  const graphicData = doc.createElementNS(A_NS, 'a:graphicData');
  graphicData.setAttribute('uri', PIC_NS);

  const pic = doc.createElementNS(PIC_NS, 'pic:pic');
  const nvPicPr = doc.createElementNS(PIC_NS, 'pic:nvPicPr');
  const cNvPr = doc.createElementNS(PIC_NS, 'pic:cNvPr');
  cNvPr.setAttribute('id', String(docPrId));
  cNvPr.setAttribute('name', imgName);
  nvPicPr.appendChild(cNvPr);
  nvPicPr.appendChild(doc.createElementNS(PIC_NS, 'pic:cNvPicPr'));
  pic.appendChild(nvPicPr);

  const blipFill = doc.createElementNS(PIC_NS, 'pic:blipFill');
  const blip = doc.createElementNS(A_NS, 'a:blip');
  blip.setAttributeNS(R_NS, 'r:embed', relId);
  blipFill.appendChild(blip);
  const stretch = doc.createElementNS(A_NS, 'a:stretch');
  stretch.appendChild(doc.createElementNS(A_NS, 'a:fillRect'));
  blipFill.appendChild(stretch);
  pic.appendChild(blipFill);

  const spPr = doc.createElementNS(PIC_NS, 'pic:spPr');
  const xfrm = doc.createElementNS(A_NS, 'a:xfrm');
  const off = doc.createElementNS(A_NS, 'a:off');
  off.setAttribute('x', '0');
  off.setAttribute('y', '0');
  const ext = doc.createElementNS(A_NS, 'a:ext');
  ext.setAttribute('cx', cx);
  ext.setAttribute('cy', cy);
  xfrm.appendChild(off);
  xfrm.appendChild(ext);
  spPr.appendChild(xfrm);
  const prstGeom = doc.createElementNS(A_NS, 'a:prstGeom');
  prstGeom.setAttribute('prst', 'rect');
  prstGeom.appendChild(doc.createElementNS(A_NS, 'a:avLst'));
  spPr.appendChild(prstGeom);
  pic.appendChild(spPr);

  graphicData.appendChild(pic);
  graphic.appendChild(graphicData);
  inline.appendChild(graphic);
  drawing.appendChild(inline);
  r.appendChild(drawing);
  p.appendChild(r);

  return p;
}

async function ensurePngContentTypeAndRelationships(
  zip: JSZip,
  qrEntries: Array<{ relId: string; target: string; pngBuffer: Buffer }>,
): Promise<void> {
  if (qrEntries.length === 0) return;

  for (const entry of qrEntries) {
    zip.file(`word/${entry.target}`, entry.pngBuffer);
  }

  // Ensure PNG default extension in [Content_Types].xml
  const ctFile = zip.file('[Content_Types].xml');
  if (ctFile) {
    const ctXml = await ctFile.async('string');
    const ctDoc = new DOMParser().parseFromString(ctXml, 'application/xml');
    const defaults = ctDoc.getElementsByTagName('Default');
    let hasPng = false;
    for (let i = 0; i < defaults.length; i++) {
      if ((defaults[i].getAttribute('Extension') || '').toLowerCase() === 'png') {
        hasPng = true;
        break;
      }
    }
    if (!hasPng && ctDoc.documentElement) {
      const def = ctDoc.createElementNS(ctDoc.documentElement.namespaceURI || null, 'Default');
      def.setAttribute('Extension', 'png');
      def.setAttribute('ContentType', 'image/png');
      ctDoc.documentElement.appendChild(def);
      zip.file('[Content_Types].xml', new XMLSerializer().serializeToString(ctDoc));
    }
  }

  // Add image relationships to word/_rels/document.xml.rels
  const relsPath = 'word/_rels/document.xml.rels';
  const existingRels = await zip.file(relsPath)?.async('string');
  const relsDoc = new DOMParser().parseFromString(
    existingRels || `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${REL_NS}"/>`,
    'application/xml',
  );
  const relRoot = relsDoc.documentElement;
  if (relRoot) {
    for (const entry of qrEntries) {
      const rel = relsDoc.createElementNS(REL_NS, 'Relationship');
      rel.setAttribute('Id', entry.relId);
      rel.setAttribute('Type', IMG_REL_TYPE);
      rel.setAttribute('Target', entry.target);
      relRoot.appendChild(rel);
    }
    zip.file(relsPath, new XMLSerializer().serializeToString(relsDoc));
  }
}

export async function applyIntegrationsToDocx(
  workingDocxPath: string,
  outputDocxPath: string,
  proposals: IntegrationProposal[],
  appendices: LessonEndAppendix[] = [],
): Promise<{ insertedParagraphs: number; addedRubricTables: number; addedQrImages: number }> {
  const buf = await fs.readFile(workingDocxPath);
  const zip = await JSZip.loadAsync(buf);

  const docXmlFile = zip.file('word/document.xml');
  if (!docXmlFile) {
    throw new Error('Không tìm thấy word/document.xml khi tạo tệp Word đầu ra.');
  }

  // 1. Update or create word/styles.xml with NLS_AI_Integration style
  const stylesFile = zip.file('word/styles.xml');
  if (stylesFile) {
    const updatedStyles = ensureIntegrationStyleInStylesXml(await stylesFile.async('string'));
    zip.file('word/styles.xml', updatedStyles);
  } else {
    zip.file('word/styles.xml', buildMinimalStylesXml());
  }

  // 2. Parse word/document.xml and collect body paragraphs in original order
  const docXml = await docXmlFile.async('string');
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(docXml, 'application/xml');
  if (xmlDoc.documentElement) {
    if (!xmlDoc.documentElement.getAttribute('xmlns:wp')) xmlDoc.documentElement.setAttribute('xmlns:wp', WP_NS);
    if (!xmlDoc.documentElement.getAttribute('xmlns:a')) xmlDoc.documentElement.setAttribute('xmlns:a', A_NS);
    if (!xmlDoc.documentElement.getAttribute('xmlns:pic')) xmlDoc.documentElement.setAttribute('xmlns:pic', PIC_NS);
    if (!xmlDoc.documentElement.getAttribute('xmlns:r')) xmlDoc.documentElement.setAttribute('xmlns:r', R_NS);
  }

  const bodyList = xmlDoc.getElementsByTagNameNS(WORD_NS, 'body');
  const body = bodyList.length > 0 ? bodyList[0] : xmlDoc.getElementsByTagName('w:body')[0];
  if (!body) throw new Error('word/document.xml thiếu thẻ w:body.');

  const allParagraphs: XmlElement[] = [];
  const collectParagraphs = (node: XmlNode) => {
    if (node.nodeType !== 1) return;
    const el = node as XmlElement;
    const local = el.localName || el.nodeName.split(':').pop();
    if (local === 'p') {
      allParagraphs.push(el);
      return;
    }
    for (let i = 0; i < el.childNodes.length; i++) {
      collectParagraphs(el.childNodes[i]);
    }
  };
  collectParagraphs(body);

  // 3. Insert active proposals at their targetXmlParagraphIndex
  const activeProposals = proposals.filter((p) => p.enabled);
  const groupedByTarget = new Map<number, IntegrationProposal[]>();
  for (const prop of activeProposals) {
    const clampedIdx = Math.max(0, Math.min(prop.targetXmlParagraphIndex, allParagraphs.length - 1));
    const list = groupedByTarget.get(clampedIdx) ?? [];
    list.push(prop);
    groupedByTarget.set(clampedIdx, list);
  }

  let insertedParagraphs = 0;

  for (const [targetIdx, list] of groupedByTarget.entries()) {
    const targetP = allParagraphs[targetIdx];
    if (!targetP || !targetP.parentNode) continue;

    let anchor: XmlNode = targetP;
    for (const prop of list) {
      const lines = formatProposalLines(prop);
      const newNodes = createStyledIntegrationParagraph(xmlDoc, lines, true);
      for (const newP of newNodes) {
        anchor.parentNode!.insertBefore(newP, anchor.nextSibling);
        anchor = newP;
        insertedParagraphs++;
      }
    }
  }

  // 4. Insert Rubric + QR Storage appendix at the end of each lesson (directly in w:body)
  const activeAppendices = appendices.filter((a) => a.enabled);
  const qrEntries: Array<{ relId: string; target: string; pngBuffer: Buffer }> = [];
  let addedRubricTables = 0;
  let addedQrImages = 0;

  // Determine a collision-free base suffix for rId
  const existingRelsXml = await zip.file('word/_rels/document.xml.rels')?.async('string');
  const usedRelIds = new Set<string>();
  if (existingRelsXml) {
    const rDoc = parser.parseFromString(existingRelsXml, 'application/xml');
    const relEls = rDoc.getElementsByTagName('Relationship');
    for (let i = 0; i < relEls.length; i++) {
      const id = relEls[i].getAttribute('Id');
      if (id) usedRelIds.add(id);
    }
  }
  const allocRelId = (idx: number): string => {
    let n = 900 + idx;
    while (usedRelIds.has(`rId${n}`)) n++;
    const candidate = `rId${n}`;
    usedRelIds.add(candidate);
    return candidate;
  };

  for (let idx = 0; idx < activeAppendices.length; idx++) {
    const appx = activeAppendices[idx];
    const clampedEnd = Math.max(0, Math.min(appx.endXmlParagraphIndex, allParagraphs.length - 1));
    const endP = allParagraphs[clampedEnd];
    if (!endP) continue;

    // Walk up until parentNode === body so Rubric table & QR sit directly in w:body (never nested inside an existing table cell)
    let bodyAnchor: XmlNode = endP;
    while (bodyAnchor.parentNode && bodyAnchor.parentNode !== body) {
      bodyAnchor = bodyAnchor.parentNode;
    }
    if (bodyAnchor.parentNode !== body) continue;

    // Advance past any integration paragraphs already inserted right after bodyAnchor
    let cursor: XmlNode = bodyAnchor;
    while (cursor.nextSibling && cursor.nextSibling.nodeType === 1) {
      const sib = cursor.nextSibling as XmlElement;
      const sibStyle = sib.getElementsByTagNameNS(WORD_NS, 'pStyle')[0];
      const val = sibStyle?.getAttribute('w:val') || sibStyle?.getAttribute('val');
      if (val === 'NLS_AI_Integration') {
        cursor = sib;
      } else {
        break;
      }
    }

    const insertAfterCursor = (node: XmlNode) => {
      body.insertBefore(node, cursor.nextSibling);
      cursor = node;
    };

    // Rubric Heading
    const rubricHeadNodes = createStyledIntegrationParagraph(xmlDoc, [appx.rubricTitle], true);
    for (const n of rubricHeadNodes) {
      insertAfterCursor(n);
      insertedParagraphs++;
    }

    // Rubric Table
    const rubricTable = buildRubricTableElement(xmlDoc, appx.criteria);
    insertAfterCursor(rubricTable);
    addedRubricTables++;

    // QR Storage Heading + Instruction
    const qrHeadNodes = createStyledIntegrationParagraph(
      xmlDoc,
      [appx.storageTitle, appx.storageNote, `Liên kết thư mục lưu trữ sản phẩm: ${appx.storageUrl}`],
      true,
    );
    for (const n of qrHeadNodes) {
      insertAfterCursor(n);
      insertedParagraphs++;
    }

    // QR Image Drawing
    const relId = allocRelId(idx);
    const pngBuffer = await buildQrPngBuffer(appx.storageUrl);
    const safeKey = appx.lessonId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const target = `media/qr_${safeKey}_${idx + 1}.png`;
    qrEntries.push({ relId, target, pngBuffer });

    const qrPara = buildQrDrawingParagraph(xmlDoc, relId, 8000 + idx, `QR_${safeKey}`);
    insertAfterCursor(qrPara);
    addedQrImages++;
  }

  await ensurePngContentTypeAndRelationships(zip, qrEntries);

  const serializedDocXml = new XMLSerializer().serializeToString(xmlDoc);
  zip.file('word/document.xml', serializedDocXml);

  const outBuf = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  await fs.writeFile(outputDocxPath, outBuf);

  return { insertedParagraphs, addedRubricTables, addedQrImages };
}

export function buildDocumentPreviewBlocks(
  structure: ParsedDocumentStructure,
  proposals: IntegrationProposal[],
  appendices: LessonEndAppendix[] = [],
): PreviewBlock[] {
  const activeByBlock = new Map<number, IntegrationProposal[]>();
  for (const prop of proposals) {
    if (!prop.enabled) continue;
    const clamped = Math.max(0, Math.min(prop.targetBlockIndex, Math.max(0, structure.blocks.length - 1)));
    const list = activeByBlock.get(clamped) ?? [];
    list.push(prop);
    activeByBlock.set(clamped, list);
  }

  const appendixByBlock = new Map<number, LessonEndAppendix[]>();
  for (const appx of appendices) {
    if (!appx.enabled) continue;
    const clamped = Math.max(0, Math.min(appx.endBlockIndex, Math.max(0, structure.blocks.length - 1)));
    const list = appendixByBlock.get(clamped) ?? [];
    list.push(appx);
    appendixByBlock.set(clamped, list);
  }

  const preview: PreviewBlock[] = [];
  let i = 0;
  while (i < structure.blocks.length) {
    const block = structure.blocks[i];

    if (block.inTable && block.tableIndex !== undefined && block.rowIndex !== undefined) {
      const tIdx = block.tableIndex;
      const rIdx = block.rowIndex;
      const rowBlocks: typeof structure.blocks = [];
      let j = i;
      while (
        j < structure.blocks.length &&
        structure.blocks[j].inTable &&
        structure.blocks[j].tableIndex === tIdx &&
        structure.blocks[j].rowIndex === rIdx
      ) {
        rowBlocks.push(structure.blocks[j]);
        j++;
      }

      const cellMap = new Map<number, string[]>();
      let maxCellIdx = 0;
      let rowHasFormula = false;
      let rowHasImage = false;
      const rowProposals: IntegrationProposal[] = [];
      const rowAppendices: LessonEndAppendix[] = [];

      for (const rb of rowBlocks) {
        const cIdx = rb.cellIndex ?? 0;
        if (cIdx > maxCellIdx) maxCellIdx = cIdx;
        if (rb.hasFormula) rowHasFormula = true;
        if (rb.hasImage) rowHasImage = true;

        if (rb.text.trim().length > 0 || rb.hasFormula || rb.hasImage) {
          const displayText =
            rb.text.trim() ||
            (rb.hasFormula ? '[Công thức Toán/Khoa học được bảo toàn]' : '[Hình ảnh/Sơ đồ được bảo toàn]');
          const existing = cellMap.get(cIdx) ?? [];
          existing.push(displayText);
          cellMap.set(cIdx, existing);
        }

        const attached = activeByBlock.get(rb.index);
        if (attached) rowProposals.push(...attached);
        const attachedAppx = appendixByBlock.get(rb.index);
        if (attachedAppx) rowAppendices.push(...attachedAppx);
      }

      const cells: string[] = [];
      for (let c = 0; c <= maxCellIdx; c++) {
        cells.push((cellMap.get(c) ?? []).join('\n'));
      }

      if (cells.some((c) => c.trim().length > 0)) {
        preview.push({
          id: `orig_row_${tIdx}_${rIdx}_${block.index}`,
          kind: 'original_table_row',
          text: cells.join(' | '),
          cells,
          tableIndex: tIdx,
          isTableHeader: rIdx === 0,
          hasFormula: rowHasFormula,
          hasImage: rowHasImage,
        });
      }

      for (const prop of rowProposals) {
        const bodyLines = formatProposalBodyLines(prop);
        preview.push({
          id: `int_${prop.id}`,
          kind: 'integrated',
          headingLabel: STANDARD_INTEGRATION_HEADING,
          text: bodyLines.join('\n'),
          inTable: true,
          tableIndex: tIdx,
          proposalId: prop.id,
          nlsCode: prop.nlsCode,
          aiCode: prop.aiCode,
          lessonTitle: prop.lessonTitle,
          activityTitle: prop.activityTitle,
        });
      }

      for (const appx of rowAppendices) {
        preview.push({
          id: `appendix_${appx.lessonId}`,
          kind: 'appendix_rubric_qr',
          text: appx.rubricTitle,
          lessonTitle: appx.lessonTitle,
          appendix: appx,
        });
      }

      i = j;
      continue;
    }

    if (block.text.trim().length > 0 || block.hasFormula || block.hasImage) {
      const displayText =
        block.text.trim() ||
        (block.hasFormula ? '[Công thức Toán/Khoa học được bảo toàn]' : '[Hình ảnh/Sơ đồ được bảo toàn]');
      preview.push({
        id: `orig_${block.index}`,
        kind: 'original',
        text: displayText,
        isHeading: block.isHeading,
        hasFormula: block.hasFormula,
        hasImage: block.hasImage,
      });
    }

    const attached = activeByBlock.get(i);
    if (attached) {
      for (const prop of attached) {
        const bodyLines = formatProposalBodyLines(prop);
        preview.push({
          id: `int_${prop.id}`,
          kind: 'integrated',
          headingLabel: STANDARD_INTEGRATION_HEADING,
          text: bodyLines.join('\n'),
          proposalId: prop.id,
          nlsCode: prop.nlsCode,
          aiCode: prop.aiCode,
          lessonTitle: prop.lessonTitle,
          activityTitle: prop.activityTitle,
        });
      }
    }

    const attachedAppx = appendixByBlock.get(i);
    if (attachedAppx) {
      for (const appx of attachedAppx) {
        preview.push({
          id: `appendix_${appx.lessonId}`,
          kind: 'appendix_rubric_qr',
          text: appx.rubricTitle,
          lessonTitle: appx.lessonTitle,
          appendix: appx,
        });
      }
    }

    i++;
  }

  return preview;
}
