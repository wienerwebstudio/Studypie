"use client";

import Link from "next/link";
import { useActionState, useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import {
  requestPasswordResetAction,
  signInAction,
  signUpAction,
  updatePasswordAction,
  type AuthFormState,
} from "@/app/(auth)/actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldError, FieldHint, Input, Label } from "@/components/ui/input";

const initialState: AuthFormState = {};

function PasswordField({
  name,
  label,
  autoComplete,
  error,
  hint,
}: {
  name: string;
  label: string;
  autoComplete: string;
  error?: string;
  hint?: string;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="pr-12"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute right-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-xl text-muted-foreground hover:bg-muted"
          aria-label={visible ? "Passwort verbergen" : "Passwort anzeigen"}
          aria-pressed={visible}
        >
          {visible ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
        </button>
      </div>
      {hint && !error ? <FieldHint>{hint}</FieldHint> : null}
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </div>
  );
}

function EmailField({ defaultValue, error }: { defaultValue?: string; error?: string }) {
  const id = useId();
  return (
    <div>
      <Label htmlFor={id}>E-Mail</Label>
      <Input
        id={id}
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        required
        defaultValue={defaultValue}
        placeholder="du@beispiel.at"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </div>
  );
}

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(signInAction, initialState);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {next ? <input type="hidden" name="weiter" value={next} /> : null}
      {state.error ? <Alert variant="error">{state.error}</Alert> : null}
      <EmailField defaultValue={state.values?.email} error={state.fieldErrors?.email} />
      <PasswordField
        name="password"
        label="Passwort"
        autoComplete="current-password"
        error={state.fieldErrors?.password}
      />
      <Button type="submit" size="lg" loading={pending} className="mt-1 w-full">
        Anmelden
      </Button>
      <div className="flex flex-col items-center gap-2 pt-1 text-sm">
        <Link href="/passwort-vergessen" className="font-medium text-primary underline-offset-4 hover:underline dark:text-pink-300">
          Passwort vergessen?
        </Link>
        <p className="text-muted-foreground">
          Noch kein Konto?{" "}
          <Link href="/registrieren" className="font-semibold text-primary underline-offset-4 hover:underline dark:text-pink-300">
            Jetzt registrieren
          </Link>
        </p>
      </div>
    </form>
  );
}

export function RegisterForm() {
  const [state, action, pending] = useActionState(signUpAction, initialState);
  const nameId = useId();
  if (state.success) {
    return (
      <div className="flex flex-col gap-4">
        <Alert variant="success">{state.success}</Alert>
        <Button asChild variant="secondary" className="w-full">
          <Link href="/login">Zur Anmeldung</Link>
        </Button>
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {state.error ? <Alert variant="error">{state.error}</Alert> : null}
      <div>
        <Label htmlFor={nameId}>Dein Name</Label>
        <Input
          id={nameId}
          name="displayName"
          autoComplete="given-name"
          required
          maxLength={60}
          defaultValue={state.values?.displayName}
          placeholder="Wie darf Pie dich nennen?"
          aria-invalid={state.fieldErrors?.displayName ? true : undefined}
        />
        <FieldError>{state.fieldErrors?.displayName}</FieldError>
      </div>
      <EmailField defaultValue={state.values?.email} error={state.fieldErrors?.email} />
      <PasswordField
        name="password"
        label="Passwort"
        autoComplete="new-password"
        hint="Mindestens 8 Zeichen."
        error={state.fieldErrors?.password}
      />
      <PasswordField
        name="passwordConfirm"
        label="Passwort wiederholen"
        autoComplete="new-password"
        error={state.fieldErrors?.passwordConfirm}
      />
      <Button type="submit" size="lg" loading={pending} className="mt-1 w-full">
        Konto erstellen
      </Button>
      <p className="text-center text-xs leading-relaxed text-muted-foreground">
        Mit der Registrierung akzeptierst du die{" "}
        <Link href="/datenschutz" className="underline underline-offset-2">
          Datenschutzhinweise
        </Link>
        .
      </p>
      <p className="text-center text-sm text-muted-foreground">
        Schon ein Konto?{" "}
        <Link href="/login" className="font-semibold text-primary underline-offset-4 hover:underline dark:text-pink-300">
          Anmelden
        </Link>
      </p>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordResetAction, initialState);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {state.error ? <Alert variant="error">{state.error}</Alert> : null}
      {state.success ? <Alert variant="success">{state.success}</Alert> : null}
      <EmailField defaultValue={state.values?.email} error={state.fieldErrors?.email} />
      <Button type="submit" size="lg" loading={pending} className="mt-1 w-full">
        Link zum Zurücksetzen senden
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        <Link href="/login" className="font-semibold text-primary underline-offset-4 hover:underline dark:text-pink-300">
          Zurück zur Anmeldung
        </Link>
      </p>
    </form>
  );
}

export function NewPasswordForm() {
  const [state, action, pending] = useActionState(updatePasswordAction, initialState);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {state.error ? <Alert variant="error">{state.error}</Alert> : null}
      <PasswordField
        name="password"
        label="Neues Passwort"
        autoComplete="new-password"
        hint="Mindestens 8 Zeichen."
        error={state.fieldErrors?.password}
      />
      <PasswordField
        name="passwordConfirm"
        label="Neues Passwort wiederholen"
        autoComplete="new-password"
        error={state.fieldErrors?.passwordConfirm}
      />
      <Button type="submit" size="lg" loading={pending} className="mt-1 w-full">
        Passwort speichern
      </Button>
    </form>
  );
}
