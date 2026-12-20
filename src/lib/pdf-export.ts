import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import {
  blockLabel,
  conflicts,
  days,
  inBlock,
  periodBlocks,
  resolve,
  singleBlock,
  timeLabel,
  type Catalog,
  type Chosen,
  type Selection,
} from "./domain";

type Fonts = { regular: Uint8Array; bold: Uint8Array };
export type PdfInput = {
  catalog: Catalog;
  selections: Selection[];
  fonts: Fonts;
  name?: string;
  generatedAt?: Date;
};
const WIDTH = 841.89,
  HEIGHT = 595.28,
  MARGIN = 24;
const color = (hex: string) =>
  rgb(
    ...(hex.match(/../g)!.map((value) => parseInt(value, 16) / 255) as [
      number,
      number,
      number,
    ]),
  );
const INK = color("261536"),
  MUTED = color("70637c"),
  PURPLE = color("6802c1"),
  LINE = color("e4d9ee"),
  ERROR = color("a23049");
const FILLS = ["eee5f8", "e3edbc", "e8def1", "e0e7fa"].map(color);
const EDGES = ["6802c1", "738b20", "9b6abf", "647caf"].map(color);

export function wrapPdfText(
  value: string,
  font: PDFFont,
  size: number,
  width: number,
): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of value.split(/\s+/).filter(Boolean)) {
    if (
      font.widthOfTextAtSize(line ? `${line} ${word}` : word, size) <= width
    ) {
      line = line ? `${line} ${word}` : word;
      continue;
    }
    if (line) {
      lines.push(line);
      line = "";
    }
    if (font.widthOfTextAtSize(word, size) <= width) {
      line = word;
      continue;
    }
    for (const character of word) {
      if (line && font.widthOfTextAtSize(line + character, size) > width) {
        lines.push(line);
        line = "";
      }
      line += character;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

type Event = {
  item: Chosen;
  index: number;
  day: number;
  start: number;
  end: number;
  modality: string;
};
type Positioned = Event & { lane: number; lanes: number };
export function layoutPdfEvents(events: Event[]): Positioned[] {
  const result: Positioned[] = [];
  for (let day = 1; day <= 7; day++) {
    const sorted = events
      .filter((e) => e.day === day)
      .sort((a, b) => a.start - b.start || a.end - b.end);
    let cluster: Event[] = [],
      clusterEnd = -1;
    const flush = () => {
      const ends: number[] = [];
      const placed = cluster.map((event) => {
        let lane = ends.findIndex((end) => end <= event.start);
        if (lane < 0) lane = ends.length;
        ends[lane] = event.end;
        return { ...event, lane, lanes: 1 };
      });
      result.push(...placed.map((event) => ({ ...event, lanes: ends.length })));
      cluster = [];
    };
    for (const event of sorted) {
      if (cluster.length && event.start >= clusterEnd) flush();
      if (!cluster.length) clusterEnd = event.end;
      else clusterEnd = Math.max(clusterEnd, event.end);
      cluster.push(event);
    }
    flush();
  }
  return result;
}

export async function createSchedulePdf(input: PdfInput): Promise<Uint8Array> {
  const { chosen, missing } = resolve(input.catalog, input.selections);
  if (!chosen.length)
    throw new Error("Selecciona al menos un curso antes de exportar.");
  if (missing.length)
    throw new Error("Resuelve las selecciones pendientes antes de exportar.");
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const regular = await doc.embedFont(input.fonts.regular, { subset: true });
  const bold = await doc.embedFont(input.fonts.bold, { subset: true });
  const boldCharacters = new Set(bold.getCharacterSet());
  const characters = new Set(
    regular.getCharacterSet().filter((c) => boldCharacters.has(c)),
  );
  const safe = (value: string) =>
    [...value.normalize("NFC").replace(/\s+/g, " ")]
      .map((character) =>
        characters.has(character.codePointAt(0)!) ? character : "?",
      )
      .join("");
  const text = (
    page: PDFPage,
    value: string,
    x: number,
    y: number,
    size = 9,
    strong = false,
    fill = INK,
  ) => {
    page.drawText(safe(value), {
      x,
      y,
      size,
      font: strong ? bold : regular,
      color: fill,
    });
  };
  const clipped = (
    value: string,
    font: PDFFont,
    size: number,
    width: number,
  ) => {
    const result = safe(value);
    if (font.widthOfTextAtSize(result, size) <= width) return result;
    let low = 0,
      high = result.length;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (
        font.widthOfTextAtSize(result.slice(0, middle) + "...", size) <= width
      )
        low = middle;
      else high = middle - 1;
    }
    return low ? result.slice(0, low) + "..." : "";
  };
  doc.setTitle(
    (input.name?.trim() || "Mi horario") + " - Tramario " + input.catalog.term,
  );
  doc.setAuthor("Tramario");
  doc.setCreator("Tramario");
  doc.setLanguage("es-PE");
  if (input.generatedAt) doc.setCreationDate(input.generatedAt);
  const conflicted = new Set(
    conflicts(chosen).flatMap((pair) => pair.map((item) => item.course.id)),
  );

  for (const block of periodBlocks(input.catalog.term)) {
    const events: Event[] = chosen.flatMap((item, index) =>
      inBlock(item.section, block, input.catalog.term)
        ? item.section.meetings.map((meeting) => ({ ...meeting, index, item }))
        : [],
    );
    const page = doc.addPage([WIDTH, HEIGHT]);
    const heading = singleBlock(input.catalog.term)
      ? "Verano · Bloque único"
      : "Bloque " + block;
    text(page, heading, MARGIN, HEIGHT - 35, 16, true, PURPLE);
    const label = "Tramario · " + input.catalog.term;
    text(
      page,
      label,
      WIDTH - MARGIN - regular.widthOfTextAtSize(label, 10),
      HEIGHT - 33,
      10,
      false,
      MUTED,
    );

    let start = events.length
      ? Math.floor(Math.min(...events.map((e) => e.start)) / 60) * 60
      : 8 * 60;
    const end = events.length
      ? Math.min(
          1440,
          Math.max(
            Math.ceil(Math.max(...events.map((e) => e.end)) / 60) * 60,
            start + 180,
          ),
        )
      : 18 * 60;
    if (end - start < 180) start = Math.max(0, end - 180);
    const shownDays = Math.max(5, ...events.map((e) => e.day));
    const x0 = MARGIN + 38,
      yTop = HEIGHT - 77,
      yBottom = 30;
    const gridWidth = WIDTH - MARGIN - x0,
      col = gridWidth / shownDays;
    const scale = (yTop - yBottom) / (end - start);
    page.drawRectangle({
      x: x0,
      y: yBottom,
      width: gridWidth,
      height: yTop - yBottom,
      color: rgb(1, 1, 1),
      borderColor: LINE,
      borderWidth: 0.6,
    });
    for (let minute = start; minute < end; minute += 60) {
      const y = yTop - (minute - start) * scale;
      if ((minute / 60) % 2 === 0)
        page.drawRectangle({
          x: x0,
          y: Math.max(yBottom, y - 60 * scale),
          width: gridWidth,
          height: Math.min(60 * scale, y - yBottom),
          color: color("faf7fd"),
        });
    }
    page.drawRectangle({
      x: x0,
      y: yTop,
      width: gridWidth,
      height: 26,
      color: color("eee5f8"),
    });
    for (let day = 0; day < shownDays; day++) {
      const dayName = days[day];
      text(
        page,
        dayName,
        x0 + col * day + (col - bold.widthOfTextAtSize(dayName, 10)) / 2,
        yTop + 9,
        10,
        true,
        PURPLE,
      );
      page.drawLine({
        start: { x: x0 + col * day, y: yBottom },
        end: { x: x0 + col * day, y: yTop },
        color: LINE,
        thickness: 0.5,
      });
    }
    for (let minute = start; minute <= end; minute += 60) {
      const y = yTop - (minute - start) * scale;
      text(page, timeLabel(minute), MARGIN, y - 3, 8, false, MUTED);
      page.drawLine({
        start: { x: x0, y },
        end: { x: x0 + gridWidth, y },
        color: LINE,
        thickness: 0.5,
      });
    }
    for (const event of layoutPdfEvents(events)) {
      const laneWidth = col / event.lanes,
        gap = Math.min(2.5, laneWidth * 0.1);
      const x = x0 + (event.day - 1) * col + event.lane * laneWidth + gap;
      const width = Math.max(0.1, laneWidth - gap * 2);
      const top = yTop - (event.start - start) * scale;
      const height = Math.max(0.5, (event.end - event.start) * scale - 1.5);
      const edge = conflicted.has(event.item.course.id)
        ? ERROR
        : EDGES[event.index % EDGES.length];
      page.drawRectangle({
        x,
        y: top - height,
        width,
        height,
        color: FILLS[event.index % FILLS.length],
        borderColor: edge,
        borderWidth: 0.5,
      });
      page.drawRectangle({
        x,
        y: top - height,
        width: Math.min(2, width),
        height,
        color: edge,
      });
      if (width < 18 || height < 11) continue;
      const padding = Math.min(6, width * 0.12),
        available = width - padding * 2;
      const size = height < 30 || width < 65 ? 7 : 9;
      const lineHeight = size + 3;
      const capacity = Math.max(0, Math.floor((height - 6) / lineHeight));
      if (!capacity) continue;
      const name = safe(event.item.course.name);
      const wrappedName = wrapPdfText(name, bold, size, available);
      const nameCount = Math.min(3, Math.max(1, capacity - 3));
      const nameLines = wrappedName.slice(0, nameCount);
      if (wrappedName.length > nameCount)
        nameLines[nameLines.length - 1] = clipped(
          wrappedName.slice(nameCount - 1).join(" "),
          bold,
          size,
          available,
        );
      const lines = [
        ...nameLines.map((value) => ({ value, strong: true })),
        {
          value: timeLabel(event.start) + "-" + timeLabel(event.end),
          strong: false,
        },
        { value: "NRC " + event.item.section.nrc, strong: false },
        { value: event.modality, strong: false },
      ];
      lines.slice(0, capacity).forEach((line, index) => {
        const value = clipped(
          line.value,
          line.strong ? bold : regular,
          size,
          available,
        );
        if (value)
          text(
            page,
            value,
            x + padding,
            top - size - 4 - index * lineHeight,
            size,
            line.strong,
          );
      });
    }
    if (!events.length) {
      const message = "Sin horarios en este bloque";
      text(
        page,
        message,
        x0 + (gridWidth - regular.widthOfTextAtSize(message, 12)) / 2,
        (yTop + yBottom) / 2,
        12,
        false,
        MUTED,
      );
    }
  }
  let summary: PDFPage;
  let cursor = 0;
  const totalCredits = chosen.reduce(
    (sum, item) => sum + item.course.credits,
    0,
  );
  const newSummary = () => {
    summary = doc.addPage([WIDTH, HEIGHT]);
    text(summary, "Resumen de cursos", MARGIN, HEIGHT - 35, 16, true, PURPLE);
    const label = "Tramario · " + input.catalog.term;
    text(
      summary,
      label,
      WIDTH - MARGIN - regular.widthOfTextAtSize(label, 10),
      HEIGHT - 33,
      10,
      false,
      MUTED,
    );
    const totals = periodBlocks(input.catalog.term).map((block) => {
      const credits = chosen
        .filter((item) => inBlock(item.section, block, input.catalog.term))
        .reduce((sum, item) => sum + item.course.credits, 0);
      return (
        (singleBlock(input.catalog.term) ? "Verano" : "Bloque " + block) +
        ": " +
        credits +
        " créditos"
      );
    });
    text(
      summary,
      chosen.length +
        " cursos · " +
        totalCredits +
        " créditos en total · " +
        totals.join(" · "),
      MARGIN,
      HEIGHT - 57,
      9,
      false,
      MUTED,
    );
    summary.drawLine({
      start: { x: MARGIN, y: HEIGHT - 70 },
      end: { x: WIDTH - MARGIN, y: HEIGHT - 70 },
      color: LINE,
      thickness: 0.7,
    });
    cursor = HEIGHT - 92;
  };
  newSummary();
  chosen.forEach((item, index) => {
    if (cursor < 130) newSummary();
    const reference = String(index + 1).padStart(2, "0");
    const paragraph = (
      value: string,
      size: number,
      strong = false,
      fill = INK,
    ) => {
      for (const line of wrapPdfText(
        safe(value),
        strong ? bold : regular,
        size,
        WIDTH - MARGIN * 2 - 16,
      )) {
        if (cursor < 40) {
          newSummary();
          text(
            summary,
            "Curso " + reference + " · continuación",
            MARGIN + 8,
            cursor,
            9,
            true,
            PURPLE,
          );
          cursor -= 20;
        }
        text(summary, line, MARGIN + 8, cursor, size, strong, fill);
        cursor -= size + 4;
      }
    };
    paragraph(reference + " · " + item.course.name, 11, true, PURPLE);
    paragraph(
      "NRC " +
        item.section.nrc +
        " · " +
        blockLabel(item.section.block, input.catalog.term) +
        " · " +
        item.course.credits +
        " créditos",
      9,
      true,
    );
    paragraph(
      "Docente: " + (item.section.teacher || "Sin docente asignado"),
      9,
    );
    if (!item.section.meetings.length)
      paragraph("Sin horarios disponibles", 9, false, MUTED);
    item.section.meetings.forEach((meeting) =>
      paragraph(
        days[meeting.day - 1] +
          " · " +
          timeLabel(meeting.start) +
          "-" +
          timeLabel(meeting.end) +
          " · " +
          (meeting.modality || "Modalidad no informada"),
        9,
        false,
        MUTED,
      ),
    );
    cursor -= 8;
    if (cursor > 34)
      summary.drawLine({
        start: { x: MARGIN, y: cursor },
        end: { x: WIDTH - MARGIN, y: cursor },
        color: LINE,
        thickness: 0.5,
      });
    cursor -= 22;
  });
  return doc.save();
}

export async function downloadSchedulePdf(
  input: Omit<PdfInput, "fonts">,
): Promise<void> {
  const getFont = async (path: string) => {
    const response = await fetch(path);
    if (!response.ok)
      throw new Error(
        "No se pudo cargar la fuente del PDF. Revisa tu conexión e inténtalo otra vez.",
      );
    return new Uint8Array(await response.arrayBuffer());
  };
  const [regular, bold] = await Promise.all([
    getFont("/fonts/manrope-regular.woff"),
    getFont("/fonts/manrope-bold.woff"),
  ]);
  const bytes = await createSchedulePdf({ ...input, fonts: { regular, bold } });
  const url = URL.createObjectURL(
    new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `tramario-${input.catalog.term}.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
