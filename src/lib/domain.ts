import { z } from "zod";

export const days = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
  "Domingo",
];
export const meetingSchema = z
  .object({
    day: z.number().int().min(1).max(7),
    start: z.number().int().min(0).max(1439),
    end: z.number().int().min(1).max(1440),
    modality: z.string().max(80),
  })
  .refine((m) => m.end > m.start, "La hora final debe ser posterior al inicio");
export const sectionSchema = z.object({
  id: z.string().min(1).max(200),
  nrc: z.string().min(1).max(40),
  block: z.enum(["A", "B", "AB"]),
  teacher: z.string().max(300),
  meetings: z.array(meetingSchema).max(100),
});
export const courseSchema = z
  .object({
    id: z.string().min(1).max(200),
    name: z.string().min(1).max(300),
    subject: z.string().max(40),
    code: z.string().max(40),
    credits: z.number().int().min(0).max(40),
    sections: z.array(sectionSchema).max(500),
  })
  .superRefine((course, ctx) => {
    if (
      new Set(course.sections.map((s) => s.id)).size !== course.sections.length
    )
      ctx.addIssue({ code: "custom", message: "Hay secciones duplicadas" });
  });
export const selectionSchema = z.object({
  courseId: z.string(),
  sectionId: z.string(),
});
export const catalogSchema = z
  .object({
    id: z.string().min(1),
    term: z.string().regex(/^\d{6}$/),
    importedAt: z.string(),
    courses: z.array(courseSchema).max(300),
    demo: z.boolean().optional(),
  })
  .superRefine((catalog, ctx) => {
    if (
      new Set(catalog.courses.map((c) => c.id)).size !== catalog.courses.length
    )
      ctx.addIssue({ code: "custom", message: "Hay cursos duplicados" });
  });
export const savedSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(80),
  createdAt: z.string(),
  catalog: catalogSchema,
  selections: z.array(selectionSchema).max(300),
});
export const workspaceSchema = z.object({
  schemaVersion: z.literal(1),
  catalog: catalogSchema.nullable(),
  selections: z.array(selectionSchema).max(300),
  saved: z.array(savedSchema).max(40),
});
export type Meeting = z.infer<typeof meetingSchema>;
export type Section = z.infer<typeof sectionSchema>;
export type Block = "A" | "B";
export const singleBlock = (term?: string) => !!term?.endsWith("00");
export const periodBlocks = (term?: string): Block[] =>
  singleBlock(term) ? ["A"] : ["A", "B"];
export const blockLabel = (block: Section["block"], term?: string) =>
  singleBlock(term) ? "Bloque único" : block === "AB" ? "A + B" : block;
export const inBlock = (section: Section, block: Block, term?: string) =>
  singleBlock(term)
    ? block === "A"
    : section.block === block || section.block === "AB";
export type Course = z.infer<typeof courseSchema>;
export type Selection = z.infer<typeof selectionSchema>;
export type Catalog = z.infer<typeof catalogSchema>;
export type Workspace = z.infer<typeof workspaceSchema>;
export type Chosen = { course: Course; section: Section };
export const emptyWorkspace = (): Workspace => ({
  schemaVersion: 1,
  catalog: null,
  selections: [],
  saved: [],
});

export function dayNumber(text: string): number {
  const value = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
  const short: Record<string, number> = {
    l: 1,
    m: 2,
    x: 3,
    j: 4,
    v: 5,
    s: 6,
    d: 7,
  };
  return (
    short[value] ??
    [
      "lunes",
      "martes",
      "miercoles",
      "jueves",
      "viernes",
      "sabado",
      "domingo",
    ].findIndex((d) => d === value) + 1
  );
}
export function minutes(text: string): number {
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(text.trim());
  if (!match) return NaN;
  const hour = Number(match[1]),
    minute = Number(match[2]);
  if (hour === 24 && minute === 0) return 1440;
  return hour < 24 && minute < 60 ? hour * 60 + minute : NaN;
}
export const timeLabel = (value: number) =>
  `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
export function overlaps(a: Section, b: Section, term?: string): boolean {
  return (
    (singleBlock(term) ||
      a.block === b.block ||
      a.block === "AB" ||
      b.block === "AB") &&
    a.meetings.some((x) =>
      b.meetings.some(
        (y) => x.day === y.day && x.start < y.end && y.start < x.end,
      ),
    )
  );
}
export function sectionOccupied(
  courseId: string,
  section: Section,
  chosen: Chosen[],
  term?: string,
): boolean {
  return chosen.some(
    (item) =>
      item.course.id !== courseId && overlaps(section, item.section, term),
  );
}
export function resolve(
  catalog: Catalog | null,
  selections: Selection[],
): { chosen: Chosen[]; missing: Selection[] } {
  const chosen: Chosen[] = [],
    missing: Selection[] = [],
    seen = new Set<string>();
  for (const selection of selections) {
    const course = catalog?.courses.find((c) => c.id === selection.courseId);
    const section = course?.sections.find((s) => s.id === selection.sectionId);
    if (!course || !section || seen.has(course.id)) {
      missing.push(selection);
      continue;
    }
    seen.add(course.id);
    chosen.push({
      course,
      section: singleBlock(catalog?.term)
        ? { ...section, block: "A" }
        : section,
    });
  }
  return { chosen, missing };
}
export function conflicts(chosen: Chosen[]): [Chosen, Chosen][] {
  return chosen.flatMap((a, i) =>
    chosen
      .slice(i + 1)
      .filter((b) => overlaps(a.section, b.section))
      .map((b) => [a, b] as [Chosen, Chosen]),
  );
}

export type SolverInput = {
  courses: Course[];
  courseIds: string[];
  allowedDays: number[];
  target: number;
  allowLess: boolean;
  budgetMs?: number;
  term?: string;
};
export type SolverResult = {
  selections: Selection[];
  creditsA: number;
  creditsB: number;
  exhausted: boolean;
  visited: number;
};
export function solve(
  input: SolverInput,
  progress?: (visited: number) => void,
): SolverResult {
  const started = Date.now();
  let visited = 0,
    exhausted = false;
  const selections: Selection[] = [],
    used = new Set<string>();
  const totals = { A: 0, B: 0 };
  const previouslyChosen: Chosen[] = [];
  for (const block of periodBlocks(input.term)) {
    const groups = input.courses
      .filter((c) => input.courseIds.includes(c.id) && !used.has(c.id))
      .map((course) => ({
        course,
        sections: course.sections.filter(
          (s) =>
            inBlock(s, block, input.term) &&
            s.meetings.length > 0 &&
            s.meetings.every((m) => input.allowedDays.includes(m.day)),
        ),
      }))
      .filter((g) => g.sections.length)
      .sort((a, b) => a.sections.length - b.sections.length);
    const remaining = new Array<number>(groups.length + 1).fill(0);
    for (let i = groups.length - 1; i >= 0; i--)
      remaining[i] = remaining[i + 1] + groups[i].course.credits;
    const carried =
      block === "B"
        ? previouslyChosen
            .filter((c) => c.section.block === "AB")
            .reduce((sum, c) => sum + c.course.credits, 0)
        : 0;
    if (block === "B") totals.B = carried;
    let best: Chosen[] = [],
      bestCredits = carried;
    const search = (index: number, chosen: Chosen[], credits: number): void => {
      visited++;
      if (visited === 1 || visited % 512 === 0) {
        progress?.(visited);
        if (Date.now() - started > (input.budgetMs ?? 2500)) exhausted = true;
      }
      if (exhausted || bestCredits === input.target || credits > input.target)
        return;
      if (credits > bestCredits) {
        bestCredits = credits;
        best = [...chosen];
      }
      if (index >= groups.length || credits + remaining[index] <= bestCredits)
        return;
      const group = groups[index];
      for (const section of group.sections) {
        const fullCredits =
          block === "B"
            ? chosen
                .filter((c) => c.section.block === "AB")
                .reduce((sum, c) => sum + c.course.credits, 0) +
              (section.block === "AB" ? group.course.credits : 0)
            : 0;
        if (
          totals.A + fullCredits <= input.target &&
          ![...previouslyChosen, ...chosen].some((c) =>
            overlaps(section, c.section, input.term),
          )
        )
          search(
            index + 1,
            [...chosen, { course: group.course, section }],
            credits + group.course.credits,
          );
      }
      search(index + 1, chosen, credits);
    };
    search(0, [], carried);
    if (input.allowLess || bestCredits === input.target) {
      totals[block] = bestCredits;
      for (const item of best) {
        previouslyChosen.push(item);
        if (block === "B" && item.section.block === "AB")
          totals.A += item.course.credits;
        selections.push({
          courseId: item.course.id,
          sectionId: item.section.id,
        });
        used.add(item.course.id);
      }
    }
    if (exhausted) break;
  }
  return {
    selections,
    creditsA: previouslyChosen
      .filter((c) => inBlock(c.section, "A", input.term))
      .reduce((sum, c) => sum + c.course.credits, 0),
    creditsB: singleBlock(input.term)
      ? 0
      : previouslyChosen
          .filter((c) => inBlock(c.section, "B", input.term))
          .reduce((sum, c) => sum + c.course.credits, 0),
    exhausted,
    visited,
  };
}
