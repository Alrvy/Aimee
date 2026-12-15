import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import { useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  Eye,
  EyeOff,
  Globe2,
  LockKeyhole,
  Mail,
} from "lucide-react";
import { roleNames } from "./ui";

type Props = {
  en: boolean;
  demo: boolean;
  error: string;
  changed: boolean;
  toggleLanguage: () => void;
  login: (email: string, password?: string, demo?: boolean) => Promise<void>;
};

export function SignIn({
  en,
  demo,
  error,
  changed,
  toggleLanguage,
  login,
}: Props) {
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const t = (fr: string, eng: string) => (en ? eng : fr);
  async function submit(email: string, password?: string, demoLogin = false) {
    if (pending) return;
    setPending(true);
    try {
      await login(email.trim(), password, demoLogin);
    } finally {
      setPending(false);
    }
  }
  return (
    <main className="signIn">
      <div className="signInFrame">
        <div className="schoolLockup">
          <img src="/aimee-logo.jpg" alt="" width="86" height="70" />
          <div>
            <span>{t("Groupe scolaire", "School group")}</span>
            <strong>Aimée</strong>
          </div>
        </div>
        <p className="signInMotto">
          {t(
            "L’éveil aujourd’hui, la réussite demain.",
            "Learning today, thriving tomorrow.",
          )}
        </p>
        <div className="signInPanel">
          <div className="signInBody">
            <div className="signInHeader">
              <h1>{t("Connexion", "Sign in")}</h1>
              <button
                type="button"
                className="signInLanguage"
                lang={en ? "fr" : "en"}
                onClick={toggleLanguage}
              >
                <Globe2 size={15} />
                {en ? "Français" : "English"}
              </button>
            </div>
            {changed && (
              <p role="status" className="signInSuccess">
                {t(
                  "Mot de passe modifié. Connectez-vous avec votre nouveau mot de passe.",
                  "Password updated. Sign in with your new password.",
                )}
              </p>
            )}
            <form
              aria-busy={pending}
              onSubmit={(e) => {
                e.preventDefault();
                const fields = new FormData(e.currentTarget);
                void submit(
                  String(fields.get("email")),
                  String(fields.get("password")),
                );
              }}
            >
              <label htmlFor="login-email">
                {t("Adresse e-mail", "Email address")}
              </label>
              <div className="signInField">
                <Mail size={18} aria-hidden="true" />
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder={t("nom@exemple.com", "name@example.com")}
                  required
                />
              </div>
              <label htmlFor="login-password">
                {t("Mot de passe", "Password")}
              </label>
              <div className="signInField">
                <LockKeyhole size={18} aria-hidden="true" />
                <input
                  id="login-password"
                  name="password"
                  type={visible ? "text" : "password"}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  aria-label={
                    visible
                      ? t("Masquer le mot de passe", "Hide password")
                      : t("Afficher le mot de passe", "Show password")
                  }
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <button className="signInSubmit" disabled={pending}>
                {pending
                  ? t("Connexion en cours…", "Signing in…")
                  : t("Se connecter", "Sign in")}
                <ArrowRight size={18} />
              </button>
            </form>
            {demo && (
              <details className="signInDemo">
                <summary>
                  {t("Espaces de démonstration", "Demo workspaces")}
                  <ChevronDown size={15} />
                </summary>
                <div className="demoList">
                  {Object.entries(roleNames).map(([role, names]) => (
                    <button
                      className="softBtn"
                      key={role}
                      disabled={pending}
                      onClick={() =>
                        submit(role + "@demo.aimee.test", undefined, true)
                      }
                    >
                      {names[en ? 1 : 0]}
                    </button>
                  ))}
                </div>
              </details>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
