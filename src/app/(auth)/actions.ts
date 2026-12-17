"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface AuthFormState {
  error?: string;
  success?: string;
  fieldErrors?: Partial<Record<"email" | "password" | "displayName" | "passwordConfirm", string>>;
  values?: { email?: string; displayName?: string };
}

const emailSchema = z
  .string({ error: "Bitte gib deine E-Mail-Adresse ein." })
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: "Das sieht nicht nach einer gültigen E-Mail-Adresse aus." }));

const passwordSchema = z
  .string({ error: "Bitte gib ein Passwort ein." })
  .min(8, { error: "Das Passwort braucht mindestens 8 Zeichen." })
  .max(72, { error: "Das Passwort darf höchstens 72 Zeichen haben." });

function safeNextPath(value: FormDataEntryValue | null): string {
  if (typeof value !== "string") return "/";
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/";
  return value;
}

async function getOrigin(): Promise<string> {
  if (publicEnv.siteUrl) return publicEnv.siteUrl;
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

function translateAuthError(code: string | undefined, message: string): string {
  const key = `${code ?? ""} ${message}`.toLowerCase();
  if (key.includes("invalid_credentials") || key.includes("invalid login")) {
    return "E-Mail oder Passwort stimmt nicht. Probier es noch einmal.";
  }
  if (key.includes("email_not_confirmed") || key.includes("not confirmed")) {
    return "Bitte bestätige zuerst deine E-Mail-Adresse (schau in dein Postfach).";
  }
  if (key.includes("user_already_exists") || key.includes("already registered")) {
    return "Mit dieser E-Mail gibt es schon ein Konto. Melde dich einfach an.";
  }
  if (key.includes("weak_password")) {
    return "Das Passwort ist zu schwach. Nimm bitte ein längeres mit Zahlen oder Sonderzeichen.";
  }
  if (key.includes("signup_disabled") || key.includes("signups not allowed")) {
    return "Neue Registrierungen sind gerade deaktiviert.";
  }
  if (key.includes("rate_limit") || key.includes("too many")) {
    return "Das waren zu viele Versuche. Bitte warte kurz und probier es dann erneut.";
  }
  if (key.includes("same_password")) {
    return "Das neue Passwort muss sich vom alten unterscheiden.";
  }
  if (key.includes("fetch failed") || key.includes("network")) {
    return "Der Server ist gerade nicht erreichbar. Bitte versuch es gleich noch einmal.";
  }
  return "Das hat leider nicht geklappt. Bitte versuch es noch einmal.";
}

export async function signInAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = z
    .object({ email: emailSchema, password: z.string().min(1, { error: "Bitte gib dein Passwort ein." }) })
    .safeParse({ email: formData.get("email"), password: formData.get("password") });

  const email = typeof formData.get("email") === "string" ? String(formData.get("email")) : "";
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error).fieldErrors;
    return { fieldErrors: { email: flat.email?.[0], password: flat.password?.[0] }, values: { email } };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    return { error: translateAuthError(error.code, error.message), values: { email } };
  }
  redirect(safeNextPath(formData.get("weiter")));
}

export async function signUpAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const raw = {
    displayName: formData.get("displayName"),
    email: formData.get("email"),
    password: formData.get("password"),
    passwordConfirm: formData.get("passwordConfirm"),
  };
  const values = {
    email: typeof raw.email === "string" ? raw.email : "",
    displayName: typeof raw.displayName === "string" ? raw.displayName : "",
  };

  const parsed = z
    .object({
      displayName: z
        .string()
        .trim()
        .min(1, { error: "Wie darf Pie dich nennen?" })
        .max(60, { error: "Bitte höchstens 60 Zeichen." }),
      email: emailSchema,
      password: passwordSchema,
      passwordConfirm: z.string(),
    })
    .refine((v) => v.password === v.passwordConfirm, {
      path: ["passwordConfirm"],
      error: "Die beiden Passwörter stimmen nicht überein.",
    })
    .safeParse(raw);

  if (!parsed.success) {
    const flat = z.flattenError(parsed.error).fieldErrors;
    return {
      fieldErrors: {
        displayName: flat.displayName?.[0],
        email: flat.email?.[0],
        password: flat.password?.[0],
        passwordConfirm: flat.passwordConfirm?.[0],
      },
      values,
    };
  }

  const origin = await getOrigin();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { display_name: parsed.data.displayName },
      emailRedirectTo: `${origin}/auth/callback?next=/`,
    },
  });
  if (error) {
    return { error: translateAuthError(error.code, error.message), values };
  }
  if (data.session) {
    redirect("/");
  }
  return {
    success:
      "Fast geschafft! Wir haben dir eine E-Mail geschickt. Klick auf den Link darin, um dein Konto zu bestätigen. 💌",
    values,
  };
}

export async function requestPasswordResetAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = emailSchema.safeParse(formData.get("email"));
  const email = typeof formData.get("email") === "string" ? String(formData.get("email")) : "";
  if (!parsed.success) {
    return { fieldErrors: { email: parsed.error.issues[0]?.message }, values: { email } };
  }
  const origin = await getOrigin();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${origin}/auth/callback?next=/passwort-neu`,
  });
  if (error && (error.code ?? "").includes("rate_limit")) {
    return { error: translateAuthError(error.code, error.message), values: { email } };
  }
  // Bewusst immer dieselbe Antwort – so verrät die Seite nicht, welche Adressen registriert sind.
  return {
    success:
      "Wenn es ein Konto mit dieser Adresse gibt, ist gleich eine E-Mail mit einem Link zum Zurücksetzen bei dir. 📬",
  };
}

export async function updatePasswordAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = z
    .object({ password: passwordSchema, passwordConfirm: z.string() })
    .refine((v) => v.password === v.passwordConfirm, {
      path: ["passwordConfirm"],
      error: "Die beiden Passwörter stimmen nicht überein.",
    })
    .safeParse({ password: formData.get("password"), passwordConfirm: formData.get("passwordConfirm") });

  if (!parsed.success) {
    const flat = z.flattenError(parsed.error).fieldErrors;
    return { fieldErrors: { password: flat.password?.[0], passwordConfirm: flat.passwordConfirm?.[0] } };
  }

  const supabase = await createSupabaseServerClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    return { error: "Der Link ist abgelaufen. Bitte fordere einen neuen an." };
  }
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return { error: translateAuthError(error.code, error.message) };
  }
  redirect("/?hinweis=passwort-geaendert");
}

export async function signOutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}
