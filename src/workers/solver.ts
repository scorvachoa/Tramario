import { solve, type SolverInput } from "../lib/domain";
self.onmessage = (event: MessageEvent<SolverInput>) => {
  try {
    const result = solve(event.data, (visited) =>
      self.postMessage({ type: "progress", visited }),
    );
    self.postMessage({ type: "result", result });
  } catch {
    self.postMessage({
      type: "error",
      message: "No se pudo completar la búsqueda.",
    });
  }
};
