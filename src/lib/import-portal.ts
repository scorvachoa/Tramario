import {
  catalogSchema,
  type Catalog,
  type Course,
  type Meeting,
  type Section,
  singleBlock,
} from "./domain";
type RemoteSection = {
  nrc: string;
  teacher: string;
  code: string;
  candidates: string[];
};
export async function importPortal(
  cookie: string,
  term: string,
  signal: AbortSignal,
  report: (message: string) => void,
): Promise<{ catalog: Catalog; warnings: string[] }> {
  async function post<T>(body: object): Promise<T> {
    const response = await fetch("/api/portal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, cookie, term }),
      signal,
    });
    const data = await response.json();
    if (!response.ok)
      throw new Error(data.error || "No se pudo consultar el portal.");
    return data as T;
  }
  report("Consultando tus cursos recomendados…");
  const { courses } = await post<{ courses: Course[] }>({ action: "courses" });
  if (!courses.length)
    throw new Error(
      "El portal no devolvió cursos recomendados. Comprueba la cookie y tu oferta académica.",
    );
  const warnings: string[] = [];
  let completed = 0,
    cursor = 0;
  // Three independent courses at a time; each request remains small and retryable.
  async function worker() {
    while (cursor < courses.length) {
      const course = courses[cursor++];
      try {
        const { sections } = await post<{ sections: RemoteSection[] }>({
          action: "sections",
          subject: course.subject,
          course: course.code,
        });
        const normalized: Section[] = [];
        if (!sections.length)
          warnings.push(
            `${course.name}: el portal no devolvió secciones para este periodo.`,
          );
        for (const section of sections) {
          const code = section.code.trim().toUpperCase();
          const block = singleBlock(term)
            ? "A"
            : /(?:AB|A\+B|A\/B)$/.test(code) || /^\d{2}$/.test(code)
              ? "AB"
              : code.endsWith("A")
                ? "A"
                : code.endsWith("B")
                  ? "B"
                  : null;
          if (!block || !section.nrc) {
            warnings.push(
              `${course.name}: sección ${section.code || "sin bloque"} no compatible.`,
            );
            continue;
          }
          if (!singleBlock(term) && /^\d{2}$/.test(code))
            warnings.push(
              `${course.name}: sección ${section.code} sin indicador A/B; se importó como periodo completo. Revisa su duración.`,
            );
          const meetings = new Map<string, Meeting>();
          for (const nrc of section.candidates) {
            const result = await post<{ meetings: Meeting[] }>({
              action: "schedules",
              subject: course.subject,
              course: course.code,
              nrc,
              section: section.code,
            });
            for (const meeting of result.meetings)
              meetings.set(JSON.stringify(meeting), meeting);
          }
          if (!meetings.size)
            warnings.push(
              `${course.name}: NRC ${section.nrc} sin horarios; no se puede seleccionar.`,
            );
          normalized.push({
            id: `${section.nrc}:${section.code}`,
            nrc: section.nrc,
            block,
            teacher: section.teacher,
            meetings: [...meetings.values()],
          });
        }
        course.sections = [
          ...new Map(normalized.map((s) => [s.id, s])).values(),
        ];
      } catch (error) {
        if (signal.aborted) throw error;
        warnings.push(
          `${course.name}: ${error instanceof Error ? error.message : "No se pudo cargar."}`,
        );
      }
      completed++;
      report(
        `Cursos procesados: ${completed} de ${courses.length} · ${course.name}`,
      );
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  if (!courses.some((c) => c.sections.some((s) => s.meetings.length)))
    throw new Error(
      "No se recuperaron horarios. Tu catálogo anterior sigue disponible; revisa la sesión e inténtalo otra vez.",
    );
  return {
    catalog: catalogSchema.parse({
      id: crypto.randomUUID(),
      term,
      importedAt: new Date().toISOString(),
      courses,
    }),
    warnings,
  };
}
