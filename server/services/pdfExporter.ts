import { execFile } from 'node:child_process';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { DOMParser, type Element as XmlElement, type Node as XmlNode } from '@xmldom/xmldom';
import JSZip from 'jszip';
import PDFDocument from 'pdfkit';

const execFileAsync = promisify(execFile);

const LIBERATION_SERIF_DIR = '/usr/share/fonts/truetype/liberation';
const FONT_PATHS = {
  regular: path.join(LIBERATION_SERIF_DIR, 'LiberationSerif-Regular.ttf'),
  bold: path.join(LIBERATION_SERIF_DIR, 'LiberationSerif-Bold.ttf'),
  italic: path.join(LIBERATION_SERIF_DIR, 'LiberationSerif-Italic.ttf'),
  boldItalic: path.join(LIBERATION_SERIF_DIR, 'LiberationSerif-BoldItalic.ttf'),
};

interface ExtractedPdfRun {
  text: string;
  bold: boolean;
  italic: boolean;
  colorHex: string | null;
  fontSizePt: number;
}

interface ExtractedPdfParagraph {
  runs: ExtractedPdfRun[];
  isIntegration: boolean;
  isHeading: boolean;
  inTableRow?: boolean;
  shadedFill?: string | null;
  centered?: boolean;
  imageRelIds: string[];
  hasEquation: boolean;
}

type ExtractedDocElement =
  | { kind: 'paragraph'; paragraph: ExtractedPdfParagraph }
  | { kind: 'table'; rows: ExtractedPdfParagraph[][] };

function getChildByLocalName(parent: XmlNode, localName: string): XmlElement | undefined {
  for (let i = 0; i < parent.childNodes.length; i++) {
    const child = parent.childNodes[i];
    if (child.nodeType === 1) {
      const el = child as XmlElement;
      const ln = el.localName || el.nodeName.split(':').pop();
      if (ln === localName) return el;
    }
  }
  return undefined;
}

function getChildrenByLocalName(parent: XmlNode, localName: string): XmlElement[] {
  const result: XmlElement[] = [];
  for (let i = 0; i < parent.childNodes.length; i++) {
    const child = parent.childNodes[i];
    if (child.nodeType === 1) {
      const el = child as XmlElement;
      const ln = el.localName || el.nodeName.split(':').pop();
      if (ln === localName) result.push(el);
    }
  }
  return result;
}

function extractParagraphModel(pEl: XmlElement): ExtractedPdfParagraph {
  const pPr = getChildByLocalName(pEl, 'pPr');
  const pStyle = pPr ? getChildByLocalName(pPr, 'pStyle') : undefined;
  const styleVal = pStyle?.getAttribute('w:val') || pStyle?.getAttribute('val') || '';
  const isIntegration = styleVal === 'NLS_AI_Integration';
  const isHeading = /heading|title|subtitle/i.test(styleVal);
  const jcEl = pPr ? getChildByLocalName(pPr, 'jc') : undefined;
  const jcVal = jcEl?.getAttribute('w:val') || jcEl?.getAttribute('val') || '';
  const centered = jcVal === 'center';

  const runs: ExtractedPdfRun[] = [];
  const imageRelIds: string[] = [];
  let hasEquation = false;

  const collectTextFromRun = (rEl: XmlElement) => {
    const rPr = getChildByLocalName(rEl, 'rPr');
    const bold = Boolean(rPr && (getChildByLocalName(rPr, 'b') || getChildByLocalName(rPr, 'bCs')));
    const italic = isIntegration || Boolean(rPr && getChildByLocalName(rPr, 'i'));
    const colorEl = rPr ? getChildByLocalName(rPr, 'color') : undefined;
    const rawColor = colorEl?.getAttribute('w:val') || colorEl?.getAttribute('val') || null;
    const colorHex = isIntegration
      ? '#008000'
      : rawColor && /^[0-9a-fA-F]{6}$/.test(rawColor)
        ? `#${rawColor}`
        : null;

    const szEl = rPr ? getChildByLocalName(rPr, 'sz') : undefined;
    const szHalfPts = Number(szEl?.getAttribute('w:val') || szEl?.getAttribute('val') || 0);
    const fontSizePt = isIntegration ? 12 : szHalfPts > 0 ? Math.max(9, Math.min(24, szHalfPts / 2)) : isHeading ? 13 : 11.5;

    let textBuf = '';
    const walkRunChildren = (node: XmlNode) => {
      for (let i = 0; i < node.childNodes.length; i++) {
        const ch = node.childNodes[i];
        if (ch.nodeType !== 1) continue;
        const chEl = ch as XmlElement;
        const ln = chEl.localName || chEl.nodeName.split(':').pop();
        if (ln === 't') {
          textBuf += chEl.textContent || '';
        } else if (ln === 'tab') {
          textBuf += '   ';
        } else if (ln === 'br' || ln === 'cr') {
          textBuf += '\n';
        } else if (ln === 'drawing' || ln === 'pict') {
          const blips = chEl.getElementsByTagName('*');
          for (let b = 0; b < blips.length; b++) {
            const blip = blips[b];
            const bName = blip.localName || blip.nodeName.split(':').pop();
            if (bName === 'blip') {
              const rId = blip.getAttribute('r:embed') || blip.getAttribute('embed');
              if (rId) imageRelIds.push(rId);
            }
          }
        } else if (ln === 'object') {
          hasEquation = true;
        }
      }
    };
    walkRunChildren(rEl);

    if (textBuf.length > 0) {
      runs.push({ text: textBuf, bold, italic, colorHex, fontSizePt });
    }
  };

  for (let i = 0; i < pEl.childNodes.length; i++) {
    const ch = pEl.childNodes[i];
    if (ch.nodeType !== 1) continue;
    const chEl = ch as XmlElement;
    const ln = chEl.localName || chEl.nodeName.split(':').pop();
    if (ln === 'r') {
      collectTextFromRun(chEl);
    } else if (ln === 'hyperlink') {
      const innerRuns = getChildrenByLocalName(chEl, 'r');
      for (const ir of innerRuns) collectTextFromRun(ir);
    } else if (ln === 'oMath' || ln === 'oMathPara') {
      hasEquation = true;
      const mathTexts: string[] = [];
      const allNodes = chEl.getElementsByTagName('*');
      for (let m = 0; m < allNodes.length; m++) {
        const mln = allNodes[m].localName || allNodes[m].nodeName.split(':').pop();
        if (mln === 't' && allNodes[m].textContent) mathTexts.push(allNodes[m].textContent!);
      }
      if (mathTexts.length > 0) {
        runs.push({
          text: ` ${mathTexts.join('')} `,
          bold: false,
          italic: true,
          colorHex: '#1E293B',
          fontSizePt: 11.5,
        });
      }
    }
  }

  return { runs, isIntegration, isHeading, centered, imageRelIds, hasEquation };
}

async function hasLibreOffice(): Promise<boolean> {
  try {
    await execFileAsync('which', ['soffice']);
    return true;
  } catch {
    return false;
  }
}

export async function exportDocxToPdf(outputDocxPath: string, outputPdfPath: string): Promise<void> {
  if (await hasLibreOffice()) {
    const outDir = path.dirname(outputPdfPath);
    await execFileAsync('soffice', ['--headless', '--convert-to', 'pdf', '--outdir', outDir, outputDocxPath], {
      timeout: 60000,
    });
    const generated = path.join(outDir, `${path.basename(outputDocxPath, path.extname(outputDocxPath))}.pdf`);
    if (generated !== outputPdfPath) {
      await fs.rename(generated, outputPdfPath);
    }
    return;
  }

  // Pure Node OOXML -> Unicode PDF renderer with LiberationSerif (Times New Roman metric equivalent)
  const docxBuf = await fs.readFile(outputDocxPath);
  const zip = await JSZip.loadAsync(docxBuf);
  const docXmlStr = await zip.file('word/document.xml')?.async('string');
  if (!docXmlStr) throw new Error('Không tìm thấy word/document.xml để xuất PDF.');

  // Load relationships for embedded images
  const relMap = new Map<string, string>();
  const relsXmlStr = await zip.file('word/_rels/document.xml.rels')?.async('string');
  if (relsXmlStr) {
    const relsDoc = new DOMParser().parseFromString(relsXmlStr, 'application/xml');
    const rels = relsDoc.getElementsByTagName('Relationship');
    for (let i = 0; i < rels.length; i++) {
      const id = rels[i].getAttribute('Id');
      const target = rels[i].getAttribute('Target');
      if (id && target) relMap.set(id, target.startsWith('word/') ? target : `word/${target.replace(/^\/+/, '')}`);
    }
  }

  const xmlDoc = new DOMParser().parseFromString(docXmlStr, 'application/xml');
  const body = xmlDoc.documentElement ? getChildByLocalName(xmlDoc.documentElement, 'body') : undefined;
  if (!body) throw new Error('word/document.xml không có phần thân (w:body).');

  const elements: ExtractedDocElement[] = [];
  for (let i = 0; i < body.childNodes.length; i++) {
    const node = body.childNodes[i];
    if (node.nodeType !== 1) continue;
    const el = node as XmlElement;
    const ln = el.localName || el.nodeName.split(':').pop();
    if (ln === 'p') {
      elements.push({ kind: 'paragraph', paragraph: extractParagraphModel(el) });
    } else if (ln === 'tbl') {
      const trs = getChildrenByLocalName(el, 'tr');
      const rows: ExtractedPdfParagraph[][] = [];
      for (const tr of trs) {
        const tcs = getChildrenByLocalName(tr, 'tc');
        const rowCells: ExtractedPdfParagraph[] = [];
        for (const tc of tcs) {
          const tcPr = getChildByLocalName(tc, 'tcPr');
          const shdEl = tcPr ? getChildByLocalName(tcPr, 'shd') : undefined;
          const fillVal = shdEl?.getAttribute('w:fill') || shdEl?.getAttribute('fill') || '';
          const shadedFill = /^[0-9a-fA-F]{6}$/.test(fillVal) ? `#${fillVal}` : null;

          const ps = getChildrenByLocalName(tc, 'p');
          const mergedRuns: ExtractedPdfRun[] = [];
          const mergedImgs: string[] = [];
          let anyIntegration = false;
          let anyEquation = false;
          ps.forEach((p, idx) => {
            const pm = extractParagraphModel(p);
            if (pm.isIntegration) anyIntegration = true;
            if (pm.hasEquation) anyEquation = true;
            mergedImgs.push(...pm.imageRelIds);
            if (idx > 0 && pm.runs.length > 0 && mergedRuns.length > 0) {
              mergedRuns.push({
                text: '\n',
                bold: false,
                italic: pm.isIntegration,
                colorHex: pm.isIntegration ? '#008000' : null,
                fontSizePt: 10.5,
              });
            }
            mergedRuns.push(...pm.runs);
          });
          rowCells.push({
            runs: mergedRuns,
            isIntegration: anyIntegration,
            isHeading: false,
            inTableRow: true,
            shadedFill,
            imageRelIds: mergedImgs,
            hasEquation: anyEquation,
          });
        }
        if (rowCells.length > 0) rows.push(rowCells);
      }
      if (rows.length > 0) elements.push({ kind: 'table', rows });
    }
  }

  await new Promise<void>(async (resolve, reject) => {
    const pdf = new PDFDocument({
      size: 'A4',
      margins: { top: 54, bottom: 54, left: 60, right: 54 },
      bufferPages: true,
      info: {
        Title: 'Giáo án tích hợp Năng lực số và Năng lực AI',
        Creator: 'TÍCH HỢP NĂNG LỰC SỐ - AI',
      },
    });

    const outStream = fsSync.createWriteStream(outputPdfPath);
    outStream.on('finish', resolve);
    outStream.on('error', reject);
    pdf.on('error', reject);
    pdf.pipe(outStream);

    const hasCustomFonts =
      fsSync.existsSync(FONT_PATHS.regular) &&
      fsSync.existsSync(FONT_PATHS.bold) &&
      fsSync.existsSync(FONT_PATHS.italic) &&
      fsSync.existsSync(FONT_PATHS.boldItalic);

    if (hasCustomFonts) {
      pdf.registerFont('Serif-Regular', FONT_PATHS.regular);
      pdf.registerFont('Serif-Bold', FONT_PATHS.bold);
      pdf.registerFont('Serif-Italic', FONT_PATHS.italic);
      pdf.registerFont('Serif-BoldItalic', FONT_PATHS.boldItalic);
    }

    const pickFont = (bold: boolean, italic: boolean) => {
      if (!hasCustomFonts) {
        if (bold && italic) return 'Times-BoldItalic';
        if (bold) return 'Times-Bold';
        if (italic) return 'Times-Italic';
        return 'Times-Roman';
      }
      if (bold && italic) return 'Serif-BoldItalic';
      if (bold) return 'Serif-Bold';
      if (italic) return 'Serif-Italic';
      return 'Serif-Regular';
    };

    const usableWidth = pdf.page.width - pdf.page.margins.left - pdf.page.margins.right;

    const renderParagraph = async (pm: ExtractedPdfParagraph, x: number, width: number) => {
      const fullText = pm.runs.map((r) => r.text).join('');
      if (fullText.trim().length > 0) {
        const primaryRun = pm.runs[0];
        const fontName = pickFont(
          primaryRun.bold || pm.isHeading,
          pm.isIntegration ? true : primaryRun.italic,
        );
        const fontSize = pm.isIntegration ? 12 : primaryRun.fontSizePt || 11.5;
        const color = pm.isIntegration ? '#008000' : primaryRun.colorHex || '#111827';

        pdf.font(fontName).fontSize(fontSize).fillColor(color);
        pdf.text(fullText, x, pdf.y, {
          width,
          align: pm.centered ? 'center' : 'left',
          lineGap: 3,
        });
        pdf.moveDown(0.25);
      }

      for (const rId of pm.imageRelIds) {
        const mediaTarget = relMap.get(rId);
        if (!mediaTarget) continue;
        const mediaFile = zip.file(mediaTarget);
        if (!mediaFile) continue;
        if (!/\.(png|jpe?g)$/i.test(mediaTarget)) continue;
        try {
          const imgBuf = await mediaFile.async('nodebuffer');
          const isQr = /qr_/i.test(mediaTarget);
          const maxBox = isQr ? 130 : 180;
          if (pdf.y > pdf.page.height - (maxBox + 36)) pdf.addPage();
          const drawX = pm.centered || isQr ? x + Math.max(0, (width - maxBox) / 2) : x;
          pdf.image(imgBuf, drawX, pdf.y, { fit: [Math.min(width, isQr ? maxBox : 380), maxBox] });
          pdf.y += maxBox + 10;
        } catch {
          // ignore unsupported embedded image subtype in PDF fallback
        }
      }
    };

    for (const elem of elements) {
      if (elem.kind === 'paragraph') {
        if (pdf.y > pdf.page.height - 80) pdf.addPage();
        await renderParagraph(elem.paragraph, pdf.page.margins.left, usableWidth);
      } else if (elem.kind === 'table') {
        for (const row of elem.rows) {
          const colCount = row.length;
          const colWidth = usableWidth / Math.max(1, colCount);
          const defaultCellPt = colCount >= 4 ? 9.5 : 11;
          const pad = colCount >= 4 ? 5 : 6;

          // Estimate row height cleanly
          let maxCellHeight = 22;
          for (const cell of row) {
            const cellText = cell.runs.map((r) => r.text).join('').trim();
            if (!cellText) continue;
            const firstRun = cell.runs[0];
            const fontName = pickFont(firstRun?.bold ?? false, cell.isIntegration || (firstRun?.italic ?? false));
            pdf.font(fontName).fontSize(cell.isIntegration ? 11.5 : defaultCellPt);
            const h = pdf.heightOfString(cellText, { width: Math.max(24, colWidth - pad * 2), lineGap: 2 }) + pad * 2;
            if (h > maxCellHeight) maxCellHeight = h;
          }

          if (pdf.y + maxCellHeight > pdf.page.height - pdf.page.margins.bottom) {
            pdf.addPage();
          }

          const startY = pdf.y;
          for (let c = 0; c < colCount; c++) {
            const cell = row[c];
            const cellX = pdf.page.margins.left + c * colWidth;

            if (cell.shadedFill) {
              pdf
                .save()
                .fillColor(cell.shadedFill)
                .rect(cellX, startY, colWidth, maxCellHeight)
                .fill()
                .restore();
            }

            pdf
              .save()
              .lineWidth(0.5)
              .strokeColor('#CBD5E1')
              .rect(cellX, startY, colWidth, maxCellHeight)
              .stroke()
              .restore();

            const cellText = cell.runs.map((r) => r.text).join('').trim();
            if (cellText) {
              const firstRun = cell.runs[0];
              const fontName = pickFont(
                firstRun?.bold ?? false,
                cell.isIntegration ? true : firstRun?.italic ?? false,
              );
              const color = cell.isIntegration ? '#008000' : firstRun?.colorHex || '#111827';
              pdf
                .font(fontName)
                .fontSize(cell.isIntegration ? 11.5 : defaultCellPt)
                .fillColor(color)
                .text(cellText, cellX + pad, startY + pad, {
                  width: Math.max(24, colWidth - pad * 2),
                  lineGap: 2,
                });
            }
          }
          pdf.y = startY + maxCellHeight;
        }
        pdf.moveDown(0.5);
      }
    }

    pdf.end();
  });
}
