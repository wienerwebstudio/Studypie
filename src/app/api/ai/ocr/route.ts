import { z } from "zod";
import { callClaude } from "@/lib/ai/client";
import { MODELS } from "@/lib/ai/models";
import { OCR_SYSTEM_PROMPT } from "@/lib/ai/prompts";
import { assertWithinBudget, logUsage } from "@/lib/ai/usage";
import { jsonOk, parseBody, withUser } from "@/lib/api";

export const maxDuration = 60;

const bodySchema = z.object({
  /** Base64 ohne data:-Präfix. Der Browser verkleinert Bilder vorher auf max. 1568 px Kantenlänge. */
  image: z
    .string()
    .min(100, { error: "Das Bild ist leer." })
    .max(5_500_000, { error: "Das Bild ist zu groß." })
    .regex(/^[A-Za-z0-9+/]+=*$/, { error: "Ungültige Bilddaten." }),
  mediaType: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]),
  documentTitle: z.string().max(200).optional(),
  page: z.number().int().min(1).optional(),
});

/** Texterkennung für Bilder und gescannte PDF-Seiten über Claude Vision. */
export const POST = withUser("ocr", async ({ supabase, user, request }) => {
  const body = await parseBody(request, bodySchema);
  await assertWithinBudget(supabase, user.id);

  const hint = [
    body.documentTitle ? `Dokument: „${body.documentTitle}“` : null,
    body.page ? `Seite ${body.page}` : null,
  ]
    .filter(Boolean)
    .join(", ");

  const model = MODELS.ocr;
  const result = await callClaude({
    model,
    system: OCR_SYSTEM_PROMPT,
    maxTokens: 6000,
    effort: "low",
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: body.mediaType, data: body.image } },
          { type: "text", text: `Transkribiere diese Seite vollständig.${hint ? ` (${hint})` : ""}` },
        ],
      },
    ],
    signal: request.signal,
  });
  await logUsage(supabase, { feature: "ocr", model: result.model || model, usage: result.usage });

  const text = result.text.trim();
  return jsonOk({ text: /^\[LEER\]$/i.test(text) ? "" : text });
});
