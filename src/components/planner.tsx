"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  catalogSchema,
  conflicts,
  days,
  emptyWorkspace,
  resolve,
  sectionOccupied,
  singleBlock,
  periodBlocks,
  blockLabel,
  type Section,
  timeLabel,
  type Catalog,
  type SolverResult,
  type Workspace,
} from "@/lib/domain";
import { importPortal } from "@/lib/import-portal";
import {
  downloadWorkspace,
  parseWorkspace,
  readWorkspace,
  STORAGE_KEY,
  writeWorkspace,
} from "@/lib/storage";
import Calendar from "./calendar";
import { normalizeCookie, MAX_COOKIE_FILE_BYTES } from "@/lib/cookies";

type Tab = "planificador" | "automatico" | "docentes" | "guardados";
const tabs: [Tab, string][] = [
  ["planificador", "Planificador"],
  ["automatico", "Generar horario"],
  ["docentes", "Docentes"],
  ["guardados", "Mis horarios"],
];

export default function Planner() {
  const [workspace, setWorkspace] = useState<Workspace>(emptyWorkspace);
  const [ready, setReady] = useState(false),
    [tab, setTab] = useState<Tab>("planificador");
  const [notice, setNotice] = useState(""),
    [search, setSearch] = useState("");
  const [blocked, setBlocked] = useState(false),
    [external, setExternal] = useState(false);
  const [cookieOpen, setCookieOpen] = useState(false),
    [cookie, setCookie] = useState(""),
    [term, setTerm] = useState("");
  const [busy, setBusy] = useState(false),
    [progress, setProgress] = useState("");
  const [candidate, setCandidate] = useState<{
    catalog: Catalog;
    warnings: string[];
  } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [name, setName] = useState(""),
    [target, setTarget] = useState(12),
    [allowLess, setAllowLess] = useState(true);
  const [allowedDays, setAllowedDays] = useState([1, 2, 3, 4, 5, 6, 7]);
  const [autoIds, setAutoIds] = useState<string[]>([]),
    [solving, setSolving] = useState(false),
    [visited, setVisited] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null),
    fileInput = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null),
    worker = useRef<Worker | null>(null);
  const lastStored = useRef<string | null>(null);
  const cookieReadVersion = useRef(0);
  const latestWorkspace = useRef(workspace);
  latestWorkspace.current = workspace;
  const latestCommit = useRef<(next: Workspace, success?: string) => void>(
    () => {},
  );

  useEffect(() => {
    try {
      // Remove the credential saved by the previous application on this origin.
      localStorage.removeItem("cs_cookie");
      const saved = readWorkspace(localStorage);
      lastStored.current = localStorage.getItem(STORAGE_KEY);
      setWorkspace(saved);
      if (saved.catalog) setTerm(saved.catalog.term);
    } catch {
      setBlocked(true);
      setNotice(
        "No pudimos leer el guardado local. Puedes descargar los horarios que crees aquí e importar un respaldo. Los datos anteriores no se sobrescribirán.",
      );
    }
    const initial = new URLSearchParams(window.location.search).get("tab");
    if (tabs.some(([id]) => id === initial)) setTab(initial as Tab);
    setReady(true);
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) {
        setExternal(true);
        setBlocked(true);
        setNotice(
          "Otra pestaña cambió los datos. Carga esa versión antes de seguir guardando; descarga tu respaldo si quieres conservar esta.",
        );
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("storage", onStorage);
      controller.current?.abort();
      worker.current?.terminate();
    };
  }, []);
  useEffect(() => {
    if (cookieOpen) dialog.current?.showModal();
    else dialog.current?.close();
  }, [cookieOpen]);

  function commit(next: Workspace, success?: string) {
    latestWorkspace.current = next;
    setWorkspace(next);
    if (blocked) {
      setNotice(
        "Tus cambios solo están disponibles en esta pestaña. Descarga un respaldo JSON antes de cerrarla. El guardado local está pausado para proteger tus datos.",
      );
      return;
    }
    try {
      if (localStorage.getItem(STORAGE_KEY) !== lastStored.current) {
        setBlocked(true);
        setExternal(true);
        setNotice(
          "El guardado cambió en otra pestaña. Descarga tu respaldo o carga la otra versión.",
        );
        return;
      }
      writeWorkspace(localStorage, next);
      lastStored.current = localStorage.getItem(STORAGE_KEY);
      if (success) setNotice(success);
    } catch {
      setNotice(
        "No se pudo guardar en este navegador. Tus cambios siguen en pantalla; descarga un respaldo JSON antes de salir.",
      );
    }
  }
  latestCommit.current = commit;
  function stopSolver() {
    worker.current?.terminate();
    worker.current = null;
    setSolving(false);
  }
  function replaceCatalog(catalog: Catalog) {
    stopSolver();
    setAutoIds(catalog.courses.map((c) => c.id));
    commit(
      { ...workspace, catalog, selections: [] },
      "Tus cursos están listos. Elige la sección (NRC) de cada curso que quieras incluir.",
    );
    setTab("planificador");
  }
  function closeImport() {
    cookieReadVersion.current++;
    controller.current?.abort();
    setBusy(false);
    setCookie("");
    setCandidate(null);
    setCookieOpen(false);
  }
  async function loadCookieFile(file?: File) {
    if (!file) return;
    const version = ++cookieReadVersion.current;
    try {
      if (file.size > MAX_COOKIE_FILE_BYTES)
        throw new Error("El archivo de cookies debe pesar menos de 128 KiB.");
      const normalized = normalizeCookie(await file.text());
      if (version !== cookieReadVersion.current) return;
      setCookie(normalized);
      setProgress(
        "Cookies del portal cargadas. Revisa el periodo y pulsa Importar cursos.",
      );
    } catch (error) {
      if (version !== cookieReadVersion.current) return;
      setCookie("");
      setProgress(
        error instanceof Error
          ? error.message
          : "No se pudo leer el archivo de cookies.",
      );
    }
  }
  async function loadPortal() {
    if (!/^\d{6}$/.test(term) || cookie.trim().length < 5) {
      setProgress("Ingresa un periodo de 6 dígitos y una cookie válida.");
      return;
    }
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    setCandidate(null);
    try {
      setCandidate(
        await importPortal(
          normalizeCookie(cookie),
          term,
          abort.signal,
          setProgress,
        ),
      );
      setProgress("Revisa el resultado antes de reemplazar tu catálogo.");
    } catch (error) {
      if (!abort.signal.aborted)
        setProgress(
          error instanceof Error ? error.message : "No se pudo importar.",
        );
    } finally {
      if (controller.current === abort) setBusy(false);
    }
  }
  async function loadFile(file?: File) {
    if (!file) return;
    try {
      if (file.size > 2 * 1024 * 1024)
        throw new Error("El respaldo debe pesar menos de 2 MiB.");
      const next = parseWorkspace(await file.text(), latestWorkspace.current);
      if (
        !window.confirm(
          "El respaldo reemplazará el espacio de trabajo actual. Descarga antes una copia si quieres conservarlo. ¿Continuar?",
        )
      )
        return;
      stopSolver();
      commit(next, "Respaldo importado.");
      setAutoIds(next.catalog?.courses.map((c) => c.id) ?? []);
    } catch (error) {
      setNotice(
        error instanceof Error && !error.message.startsWith("[")
          ? error.message
          : "El archivo no es un respaldo válido de Tramario.",
      );
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  }
  async function exportPdf() {
    if (!workspace.catalog || !chosen.length || missing.length || exporting)
      return;
    setExporting(true);
    try {
      const { downloadSchedulePdf } = await import("@/lib/pdf-export");
      await downloadSchedulePdf({
        catalog: workspace.catalog,
        selections: workspace.selections,
        name,
      });
      setNotice(
        "PDF descargado. Incluye calendarios por bloque y resumen de cursos.",
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "No se pudo generar el PDF. Inténtalo otra vez.",
      );
    } finally {
      setExporting(false);
    }
  }
  function saveSchedule() {
    if (!workspace.catalog || !chosen.length) {
      setNotice("Selecciona al menos un curso antes de guardar.");
      return;
    }
    if (missing.length) {
      setNotice("Resuelve las selecciones pendientes antes de guardar.");
      return;
    }
    if (workspace.saved.length >= 40) {
      setNotice(
        "Ya tienes 40 alternativas. Descarga un respaldo y elimina una para guardar otra.",
      );
      return;
    }
    const entry = {
      id: crypto.randomUUID(),
      name: name.trim() || `Mi horario ${workspace.saved.length + 1}`,
      createdAt: new Date().toISOString(),
      catalog: workspace.catalog,
      selections: workspace.selections,
    };
    commit(
      { ...workspace, saved: [...workspace.saved, entry] },
      `“${entry.name}” guardado en este navegador.`,
    );
    setName("");
  }
  function generate() {
    if (
      !workspace.catalog ||
      !autoIds.length ||
      !allowedDays.length ||
      !Number.isInteger(target) ||
      target < 1 ||
      target > 40
    ) {
      setNotice(
        "Elige al menos un curso y un día disponible. El objetivo de créditos debe ser un número entero entre 1 y 40.",
      );
      return;
    }
    stopSolver();
    setSolving(true);
    setVisited(0);
    const sourceCatalog = workspace.catalog.id;
    const task = new Worker(new URL("../workers/solver.ts", import.meta.url));
    worker.current = task;
    task.onmessage = (
      event: MessageEvent<{
        type: string;
        visited?: number;
        result?: SolverResult;
        message?: string;
      }>,
    ) => {
      if (event.data.type === "progress") {
        setVisited(event.data.visited ?? 0);
        return;
      }
      stopSolver();
      if (event.data.type === "error") {
        setNotice(event.data.message ?? "No se pudo generar.");
        return;
      }
      const result = event.data.result;
      if (!result) return;
      const current = latestWorkspace.current;
      if (current.catalog?.id !== sourceCatalog) return;
      if (!result.selections.length) {
        setNotice(
          result.exhausted
            ? "Se agotó el tiempo de búsqueda. Prueba con menos cursos o un objetivo menor."
            : "No se encontró una combinación con estos filtros. Prueba más días u otro objetivo.",
        );
        return;
      }
      latestCommit.current(
        { ...current, selections: result.selections },
        `${result.exhausted ? "Mejor resultado antes del límite de búsqueda" : "Combinación encontrada"}: ${singleBlock(current.catalog?.term) ? `${result.creditsA} créditos en el bloque único` : `${result.creditsA} cr en A y ${result.creditsB} cr en B`}. Puedes ajustar el resultado.`,
      );
      setTab("planificador");
    };
    task.onerror = () => {
      stopSolver();
      setNotice(
        "El generador no pudo iniciarse. Puedes seguir planificando manualmente.",
      );
    };
    task.postMessage({
      courses: workspace.catalog.courses,
      courseIds: autoIds,
      allowedDays,
      target,
      allowLess,
      term: workspace.catalog.term,
    });
  }

  const catalog = workspace.catalog;
  const { chosen, missing } = resolve(catalog, workspace.selections);
  const clashes = conflicts(chosen);
  const filtered =
    catalog?.courses.filter(
      (c) =>
        c.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()) ||
        c.id.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
    ) ?? [];
  const totalCredits = chosen.reduce(
    (sum, item) => sum + item.course.credits,
    0,
  );
  const teachers = new Map<
    string,
    { course: string; nrc: string; block: string; times: string[] }[]
  >();
  for (const course of catalog?.courses ?? [])
    for (const section of course.sections) {
      const teacher = section.teacher.trim() || "Sin docente asignado";
      if (!teachers.has(teacher)) teachers.set(teacher, []);
      teachers.get(teacher)!.push({
        course: course.name,
        nrc: section.nrc,
        block: blockLabel(section.block, catalog?.term),
        times: section.meetings.map(
          (m) =>
            `${days[m.day - 1]} ${timeLabel(m.start)}–${timeLabel(m.end)} · ${m.modality}`,
        ),
      });
    }

  return (
    <>
      <main id="contenido" className="shell">
        <div className="workspace-title">
          <div>
            <p className="eyebrow">TU ESPACIO DE TRABAJO</p>
            <h1>Planifica tu ciclo.</h1>
          </div>
          <button
            className="button"
            disabled={!ready || solving}
            onClick={() => {
              setProgress("");
              setCookieOpen(true);
            }}
          >
            Importar mis cursos ↗
          </button>
        </div>
        <div className="workspace-bar">
          <div className="tabs" role="tablist" aria-label="Espacio de trabajo">
            {tabs.map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id}
                aria-controls={`panel-${id}`}
                id={`tab-${id}`}
                onClick={() => {
                  setTab(id);
                  setSearch("");
                }}
                className={tab === id ? "active" : ""}
              >
                {label}
                {id === "guardados" && workspace.saved.length > 0 && (
                  <span className="count">{workspace.saved.length}</span>
                )}
              </button>
            ))}
          </div>
          <span className="workspace-caption">
            {catalog
              ? `PERIODO ${catalog.term}`
              : "TU PRÓXIMO CICLO EMPIEZA AQUÍ"}
          </span>
        </div>
        {notice && (
          <div className="notice" role="status">
            <span>{notice}</span>
            <button
              className="icon-button"
              onClick={() => setNotice("")}
              aria-label="Cerrar aviso"
            >
              ×
            </button>
          </div>
        )}
        {external && (
          <button
            className="button secondary"
            onClick={() => {
              try {
                const next = readWorkspace(localStorage);
                stopSolver();
                setWorkspace(next);
                setAutoIds(next.catalog?.courses.map((c) => c.id) ?? []);
                lastStored.current = localStorage.getItem(STORAGE_KEY);
                setBlocked(false);
                setExternal(false);
                setNotice("Versión de la otra pestaña cargada.");
              } catch {
                setNotice(
                  "Ese guardado no se pudo leer. Descarga tu respaldo antes de recuperar otro archivo.",
                );
              }
            }}
          >
            Cargar versión de la otra pestaña
          </button>
        )}
        {blocked && (
          <button
            className="text-button"
            onClick={() => {
              if (
                !window.confirm(
                  "Esta versión reemplazará el guardado local anterior. Descarga un respaldo si quieres conservarlo. ¿Guardar esta versión?",
                )
              )
                return;
              try {
                writeWorkspace(localStorage, workspace);
                lastStored.current = localStorage.getItem(STORAGE_KEY);
                setBlocked(false);
                setExternal(false);
                setNotice("Versión actual guardada.");
              } catch {
                setNotice(
                  "El navegador no permite guardar. Descarga tu respaldo JSON.",
                );
              }
            }}
          >
            Guardar esta versión y reactivar guardado local
          </button>
        )}
        <section
          id={`panel-${tab}`}
          role="tabpanel"
          aria-labelledby={`tab-${tab}`}
        >
          {!ready ? (
            <div className="empty-state">
              <p>Cargando tu espacio…</p>
            </div>
          ) : !catalog && tab !== "guardados" ? (
            <div className="empty-state">
              <span className="empty-icon" aria-hidden="true">
                ✳
              </span>
              <p className="eyebrow">IMPORTA TUS CURSOS PARA EMPEZAR</p>
              <h2>Todo empieza con tus cursos.</h2>
              <p>
                Importa tus cursos del Portal del Estudiante o carga un respaldo
                JSON de Tramario.
                <br />
                Después, selecciona las secciones para armar tu horario.
              </p>
              <button
                className="button secondary"
                onClick={() => setCookieOpen(true)}
              >
                Importar mis cursos →
              </button>
            </div>
          ) : tab === "planificador" ? (
            <>
              <div className="planner-heading">
                <div>
                  <p className="eyebrow">ELIGE TUS CURSOS Y SECCIONES</p>
                  <h2>Arma tu horario de clases.</h2>
                </div>
                <div className="summary">
                  <strong>
                    {chosen.length}
                    <small>cursos</small>
                  </strong>
                  <strong>
                    {totalCredits}
                    <small>créditos</small>
                  </strong>
                  <strong className={clashes.length ? "has-conflict" : ""}>
                    {clashes.length
                      ? `${clashes.length} ${clashes.length === 1 ? "cruce" : "cruces"}`
                      : "Sin cruces"}
                    <small>en tus selecciones</small>
                  </strong>
                </div>
              </div>
              <div className="planner-layout">
                <aside className="catalog-panel">
                  <div className="panel-heading">
                    <h3>
                      Tus cursos <span>{catalog?.courses.length}</span>
                    </h3>
                    <button
                      className="text-button small"
                      onClick={() =>
                        commit(
                          { ...workspace, selections: [] },
                          "Se quitaron todos los cursos de tu horario.",
                        )
                      }
                      disabled={!chosen.length}
                    >
                      Limpiar
                    </button>
                  </div>
                  <label className="search">
                    <span aria-hidden="true">⌕</span>
                    <input
                      aria-label="Buscar cursos"
                      placeholder="Busca un curso…"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </label>
                  <div className="course-list">
                    {filtered.map((course) => {
                      const selected =
                        workspace.selections.find(
                          (s) => s.courseId === course.id,
                        )?.sectionId ?? "";
                      return (
                        <article
                          className={`course-card ${selected ? "selected" : ""}`}
                          key={course.id}
                        >
                          <div className="course-title">
                            <h4>{course.name}</h4>
                            <span>{course.credits} cr</span>
                          </div>
                          <p className="course-code">
                            {course.subject} {course.code}
                          </p>
                          <label
                            className="sr-only"
                            htmlFor={`select-${course.id}`}
                          >
                            Sección de {course.name}
                          </label>
                          <select
                            id={`select-${course.id}`}
                            value={selected}
                            onChange={(e) => {
                              const section = course.sections.find(
                                (s) => s.id === e.target.value,
                              );
                              if (
                                section &&
                                (!section.meetings.length ||
                                  sectionOccupied(
                                    course.id,
                                    section,
                                    chosen,
                                    catalog?.term,
                                  ))
                              ) {
                                setNotice(
                                  "Ese horario ya está ocupado. Elige otra sección.",
                                );
                                return;
                              }
                              commit({
                                ...workspace,
                                selections: [
                                  ...workspace.selections.filter(
                                    (s) => s.courseId !== course.id,
                                  ),
                                  ...(e.target.value
                                    ? [
                                        {
                                          courseId: course.id,
                                          sectionId: e.target.value,
                                        },
                                      ]
                                    : []),
                                ],
                              });
                            }}
                          >
                            <option value="">
                              {singleBlock(catalog?.term)
                                ? "Elegir NRC"
                                : "Elegir bloque y NRC"}
                            </option>
                            {course.sections.map((section) => (
                              <option
                                key={section.id}
                                value={section.id}
                                disabled={
                                  !section.meetings.length ||
                                  (section.id !== selected &&
                                    sectionOccupied(
                                      course.id,
                                      section,
                                      chosen,
                                      catalog?.term,
                                    ))
                                }
                              >
                                {blockLabel(section.block, catalog?.term)} · NRC{" "}
                                {section.nrc} ·{" "}
                                {section.teacher || "Sin docente"}
                                {!section.meetings.length
                                  ? " · Sin horarios"
                                  : section.id !== selected &&
                                      sectionOccupied(
                                        course.id,
                                        section,
                                        chosen,
                                        catalog?.term,
                                      )
                                    ? " · Horario ocupado"
                                    : ""}
                              </option>
                            ))}
                          </select>
                          {selected && !singleBlock(catalog?.term) && (
                            <label className="duration-label">
                              Duración de la sección
                              <select
                                aria-label={`Duración de ${course.name}`}
                                value={
                                  course.sections.find((s) => s.id === selected)
                                    ?.block
                                }
                                onChange={(e) => {
                                  const block = e.target
                                    .value as Section["block"];
                                  const section = course.sections.find(
                                    (s) => s.id === selected,
                                  )!;
                                  if (
                                    sectionOccupied(
                                      course.id,
                                      { ...section, block },
                                      chosen,
                                      catalog?.term,
                                    )
                                  ) {
                                    setNotice(
                                      "La nueva duración se cruza con otro curso. Libera ese horario primero.",
                                    );
                                    return;
                                  }
                                  stopSolver();
                                  if (catalog)
                                    commit({
                                      ...workspace,
                                      catalog: {
                                        ...catalog,
                                        courses: catalog.courses.map((c) =>
                                          c.id === course.id
                                            ? {
                                                ...c,
                                                sections: c.sections.map((s) =>
                                                  s.id === selected
                                                    ? { ...s, block }
                                                    : s,
                                                ),
                                              }
                                            : c,
                                        ),
                                      },
                                    });
                                }}
                              >
                                <option value="A">Solo bloque A</option>
                                <option value="B">Solo bloque B</option>
                                <option value="AB">
                                  Periodo completo (A + B)
                                </option>
                              </select>
                            </label>
                          )}
                          {selected && (
                            <div className="course-details">
                              {course.sections
                                .find((s) => s.id === selected)
                                ?.meetings.map((m, i) => (
                                  <span key={i}>
                                    {days[m.day - 1]} {timeLabel(m.start)}–
                                    {timeLabel(m.end)}{" "}
                                    <small>· {m.modality}</small>
                                  </span>
                                ))}
                            </div>
                          )}
                        </article>
                      );
                    })}
                    {!filtered.length && <p>No hay cursos con esa búsqueda.</p>}
                  </div>
                </aside>
                <div className="schedule-panel">
                  <div className="panel-heading">
                    <div>
                      <h3>Tu horario semanal</h3>
                      <p>Elige una sección (NRC) para ver sus clases aquí.</p>
                    </div>
                    <span className="pill">
                      {singleBlock(catalog?.term)
                        ? "Verano · bloque único"
                        : "A + B"}
                    </span>
                  </div>
                  {missing.length > 0 && (
                    <div className="conflict-box">
                      Hay {missing.length} selecciones que no pertenecen al
                      catálogo o están duplicadas. Revisa el respaldo o{" "}
                      <button
                        className="text-button"
                        onClick={() =>
                          commit({
                            ...workspace,
                            selections: chosen.map((c) => ({
                              courseId: c.course.id,
                              sectionId: c.section.id,
                            })),
                          })
                        }
                      >
                        quitar pendientes
                      </button>
                      .
                    </div>
                  )}
                  {clashes.length > 0 && (
                    <div className="conflict-box" role="alert">
                      <strong>Estos cursos se cruzan</strong>
                      {clashes.map(([a, b], i) => (
                        <p key={i}>
                          {singleBlock(catalog?.term)
                            ? "Bloque único"
                            : "Bloques compartidos"}
                          : {a.course.name} y {b.course.name}. Revisa los días y
                          horas antes de elegir.
                        </p>
                      ))}
                    </div>
                  )}
                  {periodBlocks(catalog?.term).map((block) => (
                    <Calendar
                      key={block}
                      chosen={chosen}
                      block={block}
                      term={catalog?.term}
                    />
                  ))}
                  <div className="save-bar">
                    <label>
                      Nombre de esta alternativa
                      <input
                        maxLength={80}
                        placeholder="Mi semana ideal"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </label>
                    <button
                      className="button"
                      onClick={saveSchedule}
                      disabled={!chosen.length || !!missing.length}
                    >
                      Guardar horario <span aria-hidden="true">↗</span>
                    </button>
                  </div>
                </div>
              </div>
            </>
          ) : tab === "automatico" ? (
            <div className="auto-layout">
              <div>
                <p className="eyebrow">GENERA UN HORARIO SIN CRUCES</p>
                <h2>
                  Encuentra un horario
                  <br />
                  con tus preferencias.
                </h2>
                <p>
                  Elige los cursos a considerar y los días en que puedes
                  asistir. Tramario buscará una combinación sin cruces
                  {singleBlock(catalog?.term)
                    ? " en el bloque único."
                    : ", primero para A y después para B."}
                </p>
                <p className="muted">
                  {singleBlock(catalog?.term)
                    ? "El objetivo corresponde a todo el periodo."
                    : "El objetivo es por bloque. Los cursos A + B reservan horario en ambos y se cuentan una sola vez en el total."}
                </p>
              </div>
              <div className="settings-card">
                <fieldset disabled={solving}>
                  <legend>01 · ¿Qué cursos quieres considerar?</legend>
                  {catalog?.courses.map((c) => (
                    <label className="check-row" key={c.id}>
                      <input
                        type="checkbox"
                        checked={autoIds.includes(c.id)}
                        onChange={(e) =>
                          setAutoIds(
                            e.target.checked
                              ? [...autoIds, c.id]
                              : autoIds.filter((id) => id !== c.id),
                          )
                        }
                      />
                      <span>{c.name}</span>
                      <small>{c.credits} cr</small>
                    </label>
                  ))}
                </fieldset>
                <fieldset disabled={solving}>
                  <legend>02 · ¿Qué días puedes asistir a clases?</legend>
                  <div className="day-options">
                    {days.map((d, i) => (
                      <label
                        key={d}
                        className={allowedDays.includes(i + 1) ? "checked" : ""}
                      >
                        <input
                          type="checkbox"
                          checked={allowedDays.includes(i + 1)}
                          onChange={(e) =>
                            setAllowedDays(
                              e.target.checked
                                ? [...allowedDays, i + 1]
                                : allowedDays.filter((day) => day !== i + 1),
                            )
                          }
                        />
                        <span>{d.slice(0, 3)}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <fieldset disabled={solving}>
                  <legend>03 · ¿Cuántos créditos quieres llevar?</legend>
                  <label className="field-inline">
                    {singleBlock(catalog?.term)
                      ? "Créditos del periodo"
                      : "Créditos por bloque"}
                    <input
                      type="number"
                      min={1}
                      max={40}
                      value={Number.isNaN(target) ? "" : target}
                      onChange={(e) => setTarget(e.target.valueAsNumber)}
                    />
                  </label>
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={allowLess}
                      onChange={(e) => setAllowLess(e.target.checked)}
                    />
                    Aceptar menos créditos si no se alcanza el objetivo
                  </label>
                </fieldset>
                <button
                  className="button"
                  disabled={solving}
                  onClick={generate}
                >
                  {solving
                    ? `Explorando ${visited.toLocaleString("es-PE")} opciones…`
                    : "Generar horario ↗"}
                </button>
                {solving && (
                  <button
                    className="text-button"
                    onClick={() => {
                      stopSolver();
                      setNotice(
                        "Búsqueda cancelada. Tu selección anterior se conserva.",
                      );
                    }}
                  >
                    Cancelar búsqueda
                  </button>
                )}
              </div>
            </div>
          ) : tab === "docentes" ? (
            <>
              <div className="planner-heading">
                <div>
                  <p className="eyebrow">CONOCE LAS OPCIONES</p>
                  <h2>Consulta los docentes de tus cursos.</h2>
                </div>
                <label className="search">
                  <input
                    aria-label="Buscar docentes o cursos"
                    placeholder="Busca docente o curso…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
              </div>
              <div className="teachers-grid">
                {[...teachers]
                  .sort(([a], [b]) => a.localeCompare(b))
                  .filter(([teacher, offerings]) =>
                    `${teacher} ${offerings.map((o) => o.course).join(" ")}`
                      .toLowerCase()
                      .includes(search.toLowerCase()),
                  )
                  .map(([teacher, offerings]) => (
                    <article className="teacher-card" key={teacher}>
                      <span className="avatar">
                        {teacher
                          .split(" ")
                          .slice(0, 2)
                          .map((n) => n[0])
                          .join("")}
                      </span>
                      <h3>{teacher}</h3>
                      {offerings.map((o, i) => (
                        <div className="teacher-offering" key={i}>
                          <span className="pill">
                            {o.block} · NRC {o.nrc}
                          </span>
                          <h4>{o.course}</h4>
                          {o.times.length ? (
                            o.times.map((t, j) => <p key={j}>{t}</p>)
                          ) : (
                            <p>Horario no disponible</p>
                          )}
                        </div>
                      ))}
                    </article>
                  ))}
              </div>
              {![...teachers].some(([teacher, offerings]) =>
                `${teacher} ${offerings.map((o) => o.course).join(" ")}`
                  .toLowerCase()
                  .includes(search.toLowerCase()),
              ) && <p>No encontramos docentes con esa búsqueda.</p>}
            </>
          ) : (
            <>
              <div className="planner-heading">
                <div>
                  <p className="eyebrow">TUS HORARIOS EN ESTE NAVEGADOR</p>
                  <h2>Tus horarios guardados.</h2>
                </div>
                <span className="pill">En este navegador</span>
              </div>
              {!workspace.saved.length ? (
                <div className="empty-state">
                  <h3>Aún no tienes horarios guardados.</h3>
                  <p>Selecciona cursos y guarda tu primer horario.</p>
                </div>
              ) : (
                <div className="saved-grid">
                  {workspace.saved.map((item) => (
                    <article className="saved-card" key={item.id}>
                      <span className="pill">{item.catalog.term}</span>
                      <h3>{item.name}</h3>
                      <p>
                        {item.selections.length} cursos ·{" "}
                        {new Date(item.createdAt).toLocaleDateString("es-PE")}
                      </p>
                      <div className="saved-actions">
                        <button
                          className="button secondary"
                          disabled={solving}
                          onClick={() => {
                            stopSolver();
                            commit(
                              {
                                ...workspace,
                                catalog: item.catalog,
                                selections: item.selections,
                              },
                              `Horario “${item.name}” cargado.`,
                            );
                            setAutoIds(item.catalog.courses.map((c) => c.id));
                            setTab("planificador");
                          }}
                        >
                          Abrir horario →
                        </button>
                        <button
                          className="text-button"
                          onClick={() => {
                            if (window.confirm(`¿Eliminar “${item.name}”?`))
                              commit({
                                ...workspace,
                                saved: workspace.saved.filter(
                                  (s) => s.id !== item.id,
                                ),
                              });
                          }}
                        >
                          Eliminar
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
        <div className="backup-bar">
          <p>
            <strong>Descarga una copia de tus horarios.</strong>
            <span>Guarda un respaldo para llevar tus horarios contigo.</span>
          </p>
          <div>
            <button
              className="text-button"
              onClick={() => downloadWorkspace(workspace)}
              disabled={!ready}
            >
              Descargar respaldo JSON ↓
            </button>
            <button
              className="text-button"
              onClick={() => fileInput.current?.click()}
              disabled={!ready || solving}
            >
              Importar respaldo ↑
            </button>
            <button
              className="text-button"
              disabled={!chosen.length || !!missing.length || exporting}
              onClick={() => void exportPdf()}
            >
              {exporting ? "Generando PDF…" : "Descargar PDF ↓"}
            </button>
          </div>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            aria-label="Archivo de respaldo JSON"
            hidden
            onChange={(e) => void loadFile(e.target.files?.[0])}
          />
        </div>
      </main>
      <footer className="footer">
        <span className="wordmark">Tramario.</span>
        <p>Organiza tus cursos y planifica tu horario.</p>
        <span>Proyecto independiente · Sin afiliación oficial con UC</span>
      </footer>
      <div className="print-only">
        <h1>Tramario · {catalog?.term}</h1>
        <p>
          {clashes.length
            ? `Atención: ${clashes.length} cruces de horario`
            : "Sin cruces de horario"}
        </p>
        {periodBlocks(catalog?.term).map((block) => (
          <Calendar
            key={block}
            chosen={chosen}
            block={block}
            term={catalog?.term}
          />
        ))}
        <h2>Resumen</h2>
        {chosen.map((c) => (
          <p key={c.course.id}>
            {c.course.name} ·{" "}
            {singleBlock(catalog?.term)
              ? "Bloque único"
              : `Bloque ${blockLabel(c.section.block)}`}{" "}
            · NRC {c.section.nrc} · {c.section.teacher} · {c.course.credits} cr
          </p>
        ))}
      </div>
      <dialog
        ref={dialog}
        onCancel={closeImport}
        onClose={() => {
          if (cookieOpen) closeImport();
        }}
        aria-labelledby="import-title"
      >
        <div className="dialog-header">
          <span className="eyebrow">TU OFERTA ACADÉMICA</span>
          <button
            className="icon-button"
            onClick={closeImport}
            aria-label="Cerrar importación"
          >
            ×
          </button>
        </div>
        <h2 id="import-title">
          Importa tus cursos
          <br />
          <em>del Portal del Estudiante.</em>
        </h2>
        <p>
          Usa tu sesión activa del Portal del Estudiante. La cookie solo se usa
          durante esta importación.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadPortal();
          }}
        >
          <label>
            Periodo académico
            <input
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              placeholder="Ej. 202610"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              disabled={busy || !!candidate}
            />
          </label>
          <p className="welcome-block-note">
            Los periodos terminados en 00 corresponden a los cursos de verano y
            se organizan en un solo bloque.
          </p>
          <label className="cookie-file-label">
            Archivo de Get cookies.txt LOCALLY
            <input
              type="file"
              accept=".txt,.json,text/plain,application/json"
              disabled={busy || !!candidate}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                void loadCookieFile(file);
              }}
            />
            <small>
              Usa la extensión LOCALLY en el portal para exportar las cookies en
              formato Netscape (.txt) o JSON (.json). También puedes pegar el
              contenido abajo.
            </small>
          </label>
          <label>
            Cookie del portal
            <textarea
              value={cookie}
              onChange={(e) => {
                cookieReadVersion.current++;
                setCookie(e.target.value);
              }}
              required
              minLength={5}
              placeholder="Pega el valor de Cookie o el contenido del archivo .txt o .json de LOCALLY"
              autoComplete="off"
              spellCheck={false}
              disabled={busy || !!candidate}
            />
          </label>
          <Link href="/cookie-guide" target="_blank" className="text-button">
            ¿Dónde encuentro mi cookie? ↗
          </Link>
          <p className="import-progress" role="status">
            {progress}
          </p>
          {candidate ? (
            <div className="import-result">
              <strong>
                {candidate.catalog.courses.length} cursos ·{" "}
                {candidate.catalog.courses.reduce(
                  (s, c) => s + c.sections.length,
                  0,
                )}{" "}
                secciones
              </strong>
              {candidate.warnings.length > 0 && (
                <>
                  <p>
                    La importación tiene {candidate.warnings.length}{" "}
                    advertencias. Puedes aceptarla como catálogo parcial o
                    conservar el catálogo anterior y volver a intentarlo.
                  </p>
                  <details>
                    <summary>Ver advertencias</summary>
                    <ul>
                      {candidate.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </details>
                </>
              )}
              <p>
                Al usar este catálogo, se reemplazan tus cursos disponibles y tu
                selección actual. Tus alternativas guardadas se conservan.
              </p>
              <button
                type="button"
                className="button"
                onClick={() => {
                  replaceCatalog(catalogSchema.parse(candidate.catalog));
                  closeImport();
                }}
              >
                Usar este catálogo →
              </button>
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  setCandidate(null);
                  setProgress("Puedes volver a intentar la importación.");
                }}
              >
                Volver a intentar
              </button>
            </div>
          ) : (
            <button className="button" type="submit" disabled={busy}>
              {busy ? "Importando tus cursos…" : "Importar cursos ↗"}
            </button>
          )}
          {busy && (
            <button type="button" className="text-button" onClick={closeImport}>
              Cancelar importación
            </button>
          )}
        </form>
      </dialog>
    </>
  );
}
