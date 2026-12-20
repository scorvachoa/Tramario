import { emptyWorkspace, workspaceSchema, type Workspace } from "./domain";
import { z } from "zod";
export const STORAGE_KEY = "tramario:workspace:v1";
const MAX_BYTES = 2 * 1024 * 1024;
function withoutExamples(workspace: Workspace): Workspace {
  const example = workspace.catalog?.demo === true;
  return {
    ...workspace,
    catalog: example ? null : workspace.catalog,
    selections: example ? [] : workspace.selections,
    saved: workspace.saved.filter((item) => item.catalog.demo !== true),
  };
}
export function parseWorkspace(text: string, current?: Workspace): Workspace {
  if (new TextEncoder().encode(text).length > MAX_BYTES)
    throw new Error("El respaldo supera 2 MiB. Exporta menos alternativas.");
  const raw: unknown = JSON.parse(text);
  const legacySelection = z.object({
    course_key: z.string(),
    nrc: z.string(),
    block: z.enum(["A", "B"]),
  });
  const legacy = z
    .object({
      bloque_a: z.array(legacySelection),
      bloque_b: z.array(legacySelection),
    })
    .safeParse(raw);
  if (legacy.success) {
    if (!current?.catalog)
      throw new Error(
        "Este JSON antiguo solo contiene selecciones. Carga primero la oferta del mismo periodo y vuelve a importarlo.",
      );
    const selections = [...legacy.data.bloque_a, ...legacy.data.bloque_b].map(
      (s) => ({
        courseId: s.course_key,
        sectionId:
          current
            .catalog!.courses.find((c) => c.id === s.course_key)
            ?.sections.find(
              (section) => section.nrc === s.nrc && section.block === s.block,
            )?.id ?? `pendiente:${s.nrc}:${s.block}`,
      }),
    );
    return withoutExamples(workspaceSchema.parse({ ...current, selections }));
  }
  return withoutExamples(workspaceSchema.parse(raw));
}
export function readWorkspace(
  storage: Pick<Storage, "getItem"> & Partial<Pick<Storage, "setItem">>,
): Workspace {
  const text = storage.getItem(STORAGE_KEY);
  if (!text) return emptyWorkspace();
  const next = parseWorkspace(text);
  const previous = workspaceSchema.parse(JSON.parse(text));
  if (
    previous.catalog?.demo ||
    previous.saved.some((item) => item.catalog.demo)
  ) {
    storage.setItem?.(STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}
export function writeWorkspace(
  storage: Pick<Storage, "setItem">,
  value: Workspace,
) {
  const text = JSON.stringify(withoutExamples(workspaceSchema.parse(value)));
  if (new TextEncoder().encode(text).length > MAX_BYTES)
    throw new Error(
      "No hay espacio para guardar todas las alternativas. Descarga tu respaldo JSON.",
    );
  storage.setItem(STORAGE_KEY, text);
}
export function downloadWorkspace(workspace: Workspace) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(workspace, null, 2)], {
      type: "application/json",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "tramario-respaldo.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
