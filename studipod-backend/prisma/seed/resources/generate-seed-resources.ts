// Builds the ten StudiPod team study documents seeded into the Resource library, from the
// words in seed-content.ts, into prisma/seed-assets/resources/. Run it again after changing
// the words:
//
//   pnpm exec tsx prisma/seed/resources/generate-seed-resources.ts
//
// The files are committed, so the API never needs these libraries at run time. Fixed
// document dates keep the output stable between runs.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
  type ParagraphChild,
} from 'docx';
import PDFDocument from 'pdfkit';
import PptxGenJS from 'pptxgenjs';
import { SEED_DOCUMENTS, type SeedDocument, type SeedSection } from './seed-content';

const OUT_DIR = join(process.cwd(), 'prisma', 'seed-assets', 'resources');
const FIXED_DATE = new Date('2026-12-25T09:00:00.000Z');
const BRAND = '1F5EFF';
const INK = '1B1F2A';
const MUTED = '5B6475';
const AUTHOR = 'StudiPod team';
const CLOSING_HEADING = 'Before you rely on this';

/** The note every document ends with: kept on the last page or slide, not a page of its own. */
function isClosingNote(section: SeedSection): boolean {
  return section.heading === CLOSING_HEADING;
}

function pdf(document: SeedDocument): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 64, bottom: 64, left: 64, right: 64 },
      info: {
        Title: document.title,
        Author: AUTHOR,
        Subject: document.subtitle,
        CreationDate: FIXED_DATE,
        ModDate: FIXED_DATE,
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.fillColor(`#${BRAND}`).font('Helvetica-Bold').fontSize(10).text(AUTHOR.toUpperCase());
    doc.moveDown(0.6);
    doc.fillColor(`#${INK}`).fontSize(22).text(document.title);
    doc.moveDown(0.3);
    doc.fillColor(`#${MUTED}`).font('Helvetica').fontSize(12).text(document.subtitle);
    document.sections.forEach((section, index) => {
      // Sections after the first start on a new page; the closing note follows the last one.
      if (index > 0 && !isClosingNote(section)) doc.addPage();
      else doc.moveDown(1.2);
      doc.fillColor(`#${BRAND}`).font('Helvetica-Bold').fontSize(15).text(section.heading);
      doc.moveDown(0.6);
      doc.fillColor(`#${INK}`).font('Helvetica').fontSize(11);
      for (const paragraph of section.paragraphs ?? []) {
        doc.text(paragraph, { lineGap: 3 });
        doc.moveDown(0.6);
      }
      for (const bullet of section.bullets ?? []) {
        doc.text(`\u2022  ${bullet}`, { indent: 0, lineGap: 3 });
        doc.moveDown(0.4);
      }
      section.questions?.forEach((item, index) => {
        doc.font('Helvetica-Bold').text(`Question ${index + 1}. ${item.q}`, { lineGap: 3 });
        doc.moveDown(0.2);
        doc.font('Helvetica').fillColor(`#${MUTED}`).text(`Answer: ${item.a}`, { lineGap: 3 });
        doc.fillColor(`#${INK}`);
        doc.moveDown(0.7);
      });
    });
    doc.end();
  });
}

function docxSection(section: SeedSection): Paragraph[] {
  const runs = (text: string, bold = false): ParagraphChild[] => [new TextRun({ text, bold })];
  return [
    new Paragraph({ heading: HeadingLevel.HEADING_1, children: runs(section.heading) }),
    ...(section.paragraphs ?? []).map(
      (text) => new Paragraph({ children: runs(text), spacing: { after: 160 } }),
    ),
    ...(section.bullets ?? []).map(
      (text) => new Paragraph({ children: runs(text), bullet: { level: 0 } }),
    ),
    ...(section.questions ?? []).flatMap((item, index) => [
      new Paragraph({ children: runs(`Question ${index + 1}. ${item.q}`, true) }),
      new Paragraph({ children: runs(`Answer: ${item.a}`), spacing: { after: 200 } }),
    ]),
  ];
}

async function docx(document: SeedDocument): Promise<Buffer> {
  const pages = document.sections.filter((section) => !isClosingNote(section));
  const closing = document.sections.filter(isClosingNote);
  const doc = new Document({
    creator: AUTHOR,
    title: document.title,
    description: document.subtitle,
    sections: pages.map((section, index) => ({
      children: [
        ...(index === 0
          ? [
              new Paragraph({
                heading: HeadingLevel.TITLE,
                alignment: AlignmentType.LEFT,
                children: [new TextRun({ text: document.title })],
              }),
              new Paragraph({
                children: [new TextRun({ text: document.subtitle, italics: true })],
                spacing: { after: 320 },
              }),
            ]
          : []),
        ...docxSection(section),
        ...(index === pages.length - 1 ? closing.flatMap(docxSection) : []),
      ],
    })),
  });
  return Buffer.from(await Packer.toBuffer(doc));
}

function slideLines(section: SeedSection): string[] {
  return [
    ...(section.paragraphs ?? []),
    ...(section.bullets ?? []),
    ...(section.questions ?? []).flatMap((item, index) => [
      `Q${index + 1}. ${item.q}`,
      `Answer: ${item.a}`,
    ]),
  ];
}

async function pptx(document: SeedDocument): Promise<Buffer> {
  const deck = new PptxGenJS();
  deck.layout = 'LAYOUT_WIDE';
  deck.author = AUTHOR;
  deck.company = 'StudiPod';
  deck.title = document.title;
  const cover = deck.addSlide();
  cover.background = { color: 'FFFFFF' };
  cover.addText(AUTHOR.toUpperCase(), {
    x: 0.7,
    y: 0.6,
    w: 11,
    h: 0.4,
    fontSize: 14,
    bold: true,
    color: BRAND,
  });
  cover.addText(document.title, {
    x: 0.7,
    y: 2.2,
    w: 11.9,
    h: 1.4,
    fontSize: 36,
    bold: true,
    color: INK,
  });
  cover.addText(document.subtitle, { x: 0.7, y: 3.7, w: 11.9, h: 0.9, fontSize: 18, color: MUTED });
  const note = document.sections.find(isClosingNote)?.paragraphs?.join(' ') ?? '';
  cover.addText(note, { x: 0.7, y: 6.2, w: 11.9, h: 0.8, fontSize: 11, color: MUTED });
  for (const section of document.sections.filter((item) => !isClosingNote(item))) {
    const slide = deck.addSlide();
    slide.addText(section.heading, {
      x: 0.6,
      y: 0.4,
      w: 12.1,
      h: 0.8,
      fontSize: 28,
      bold: true,
      color: BRAND,
    });
    slide.addText(
      slideLines(section).map((text) => ({
        text,
        options: { bullet: !section.paragraphs?.includes(text), breakLine: true },
      })),
      {
        x: 0.6,
        y: 1.4,
        w: 12.1,
        h: 5.6,
        fontSize: 16,
        color: INK,
        valign: 'top',
        paraSpaceAfter: 8,
      },
    );
  }
  const output = await deck.write({ outputType: 'nodebuffer', compression: true });
  return Buffer.from(output as ArrayBuffer);
}

async function main(): Promise<void> {
  mkdirSync(OUT_DIR, { recursive: true });
  let total = 0;
  for (const document of SEED_DOCUMENTS) {
    const body =
      document.format === 'pdf'
        ? await pdf(document)
        : document.format === 'docx'
          ? await docx(document)
          : await pptx(document);
    writeFileSync(join(OUT_DIR, document.file), body);
    total += body.length;
    process.stdout.write(`${document.file}  ${(body.length / 1024).toFixed(1)} KB\n`);
  }
  process.stdout.write(`Total ${(total / 1024).toFixed(1)} KB\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
  );
  process.exitCode = 1;
});
