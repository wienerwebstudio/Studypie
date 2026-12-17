/**
 * Robustes Einlesen von JSON aus Modellantworten.
 * Claude liefert dank output_config.format normalerweise reines JSON – trotzdem
 * verlassen wir uns nicht darauf (Codeblöcke, Einleitungssätze, abgeschnittene Antworten).
 */

export class JsonExtractionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "JsonExtractionError";
  }
}

function stripCodeFence(text: string): string {
  const fenced = /```(?:json|JSON)?\s*\n?([\s\S]*?)```/.exec(text);
  return fenced ? (fenced[1] as string) : text;
}

/** Findet das erste vollständige JSON-Objekt bzw. -Array (Klammern außerhalb von Strings zählen). */
function findBalanced(text: string): string | null {
  const start = text.search(/[{[]/);
  if (start === -1) return null;
  const stack: string[] = [];
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const char = text[i] as string;
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{" || char === "[") stack.push(char === "{" ? "}" : "]");
    else if (char === "}" || char === "]") {
      if (stack.pop() !== char) return null;
      if (stack.length === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

export function extractJson(raw: string): unknown {
  const text = raw.trim();
  if (!text) throw new JsonExtractionError("Die Antwort war leer.");

  const candidates = [text, stripCodeFence(text).trim()];
  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch {
      // nächster Versuch
    }
  }
  const balanced = findBalanced(stripCodeFence(text));
  if (balanced) {
    try {
      return JSON.parse(balanced);
    } catch {
      // fällt unten durch
    }
  }
  throw new JsonExtractionError("Die Antwort enthielt kein gültiges JSON (möglicherweise abgeschnitten).");
}
