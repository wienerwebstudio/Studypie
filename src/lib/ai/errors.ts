/** Fehler mit einer freundlichen, deutschsprachigen Meldung für die Oberfläche. */
export class AppError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status = 400, code = "error") {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
  }
}

export class AiNotConfiguredError extends AppError {
  constructor() {
    super(
      "Pie ist noch nicht mit Claude verbunden. Bitte trage den ANTHROPIC_API_KEY ein (siehe README).",
      503,
      "ai_not_configured",
    );
  }
}

export class BudgetExceededError extends AppError {
  constructor() {
    super(
      "Dein Monatslimit für KI-Anfragen ist erreicht. Du kannst es in den Einstellungen anpassen – Karten lernen und Quiz funktionieren weiterhin. 💗",
      402,
      "budget_exceeded",
    );
  }
}

export class RateLimitedError extends AppError {
  constructor(message = "Das war gerade etwas viel auf einmal. Bitte warte einen Moment und versuch es dann noch einmal.") {
    super(message, 429, "rate_limited");
  }
}

export class AiRefusalError extends AppError {
  constructor() {
    super(
      "Dabei kann Pie leider nicht helfen. Formuliere die Frage bitte anders oder wähle einen anderen Abschnitt.",
      422,
      "ai_refusal",
    );
  }
}

export class AiOutputError extends AppError {
  constructor(message = "Pie hat gerade keine brauchbare Antwort hinbekommen. Bitte versuch es noch einmal.") {
    super(message, 502, "ai_output_invalid");
  }
}
