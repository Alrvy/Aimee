"use client";
import { useState, useEffect, useRef } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { DialogHeader } from "../../../packages/ui/dialog";
import * as Dialog from "@radix-ui/react-dialog";
import { useForm } from "react-hook-form";
import { NextIntlClientProvider } from "next-intl";
import {
  KeyRound,
  ChevronDown,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Bell,
  Sun,
  Moon,
  Languages,
  LogOut,
  CalendarDays,
  ListFilter,
  Plus,
  X,
  ShieldCheck,
  ArrowLeft,
} from "lucide-react";
import { api } from "./net";
import { SignIn } from "./sign-in";
import { Dashboard } from "./dashboard";
import { ExtraPanels } from "./extras";
import { Modules } from "./modules";
import {
  AppContext,
  Avatar,
  Brand,
  FormSpec,
  Section,
  sections,
  roleNames,
  can,
} from "./ui";
import type { Workspace, Member } from "../../../packages/types/view";
const client = new QueryClient({
  defaultOptions: {
    queries: { retry: false, staleTime: 10000, refetchOnWindowFocus: false },
  },
});
function App() {
  const [user, setUser] = useState<Member | null>(null),
    [busy, setBusy] = useState(true),
    [demo, setDemo] = useState(false),
    [err, setErr] = useState(""),
    [en, english] = useState(false),
    [dark, setDark] = useState(false);
  const [section, select] = useState<Section>("dashboard"),
    [year, setYear] = useState(""),
    [period, setPeriod] = useState(""),
    [child, setChild] = useState(""),
    [mobile, setMobile] = useState(false),
    [collapsed, setCollapsed] = useState(false),
    [profile, setProfile] = useState(false),
    [form, setForm] = useState<FormSpec | null>(null),
    [notice, notify] = useState(""),
    [reminderDismissed, dismissReminder] = useState(false),
    [passwordChanged, setPasswordChanged] = useState(false);
  const qc = useQueryClient();
  const t = (fr: string, eng: string) => (en ? eng : fr);
  const forms = useRef(new Map<string, FormSpec>());
  const [hasPrevious, setHasPrevious] = useState(false);

  function go(s: Section) {
    if (!user || !can(s, user.role)) return;
    if (s === section) {
      if (history.state?.overlay) history.back();
      return;
    }
    // Choosing a destination from a drawer replaces the drawer's entry.
    const state = { workspaceUser: user.id, hasPrevious: true };
    if (history.state?.overlay) history.replaceState(state, "", "#" + s);
    else history.pushState(state, "", "#" + s);
    select(s);
    setHasPrevious(true);
    setMobile(false);
    setProfile(false);
    setForm(null);
    window.scrollTo(0, 0);
  }
  function openOverlay(overlay: "menu" | "profile" | "form", spec?: FormSpec) {
    const formId = spec ? crypto.randomUUID() : undefined;
    if (formId && spec) forms.current.set(formId, spec);
    history.pushState(
      { workspaceUser: user?.id, hasPrevious, overlay, formId },
      "",
    );
    setMobile(overlay === "menu");
    setProfile(overlay === "profile");
    setForm(spec ?? null);
  }
  function closeOverlay() {
    if (history.state?.overlay) history.back();
  }
  function back() {
    if (hasPrevious || history.state?.overlay) history.back();
    else go("dashboard");
  }
  function session(u: Member) {
    qc.clear();
    setUser(u);
    setProfile(false);
    setYear("");
    setPeriod("");
    setChild("");
    setErr("");
    history.replaceState({ workspaceUser: u.id }, "", "#dashboard");
    select("dashboard");
    setHasPrevious(false);
  }
  async function login(email: string, password?: string, demo = false) {
    try {
      const u = await api<Member>("auth/login", { email, password, demo });
      localStorage.removeItem("aimee-logout");
      localStorage.setItem("aimee-session-change", crypto.randomUUID());
      sessionStorage.removeItem("aimee-password-reminder");
      dismissReminder(false);
      setPasswordChanged(false);
      session(u);
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  async function logout() {
    await api("auth/logout", {});
    endSession();
  }
  function endSession() {
    localStorage.setItem("aimee-logout", "1");
    localStorage.setItem("aimee-session-change", crypto.randomUUID());
    qc.clear();
    forms.current.clear();
    history.replaceState(null, "", location.pathname + location.search);
    setForm(null);
    setMobile(false);
    setUser(null);
    setProfile(false);
    setErr("");
  }
  useEffect(() => {
    const syncSession = (event: StorageEvent) => {
      if (event.key === "aimee-session-change") window.location.reload();
    };
    window.addEventListener("storage", syncSession);
    english(localStorage.getItem("aimee-lang") === "en");
    setDark(localStorage.getItem("aimee-theme") === "dark");
    let alive = true;
    (async () => {
      try {
        const m = await api<{ demo: boolean }>("auth/mode");
        if (!alive) return;
        setDemo(m.demo);
        let u: Member | null = null;
        try {
          u = await api<Member>("auth/me");
        } catch (e) {
          if ((e as { status: number }).status !== 401) throw e;
          if (m.demo && !localStorage.getItem("aimee-logout"))
            u = await api<Member>("auth/login", {
              email: "admin@demo.aimee.test",
              demo: true,
            });
        }
        if (alive) {
          dismissReminder(
            !!u && sessionStorage.getItem("aimee-password-reminder") === u.id,
          );
          setUser(u);
        }
      } catch (e) {
        if (alive) setErr((e as Error).message);
      } finally {
        if (alive) setBusy(false);
      }
    })();
    return () => {
      alive = false;
      window.removeEventListener("storage", syncSession);
    };
  }, []);
  useEffect(() => {
    if (!user) return;
    const { id, role } = user;
    function restore() {
      const state = history.state;
      const owned = state?.workspaceUser === id;
      const route = sections.find(
        ([key]) => key === location.hash.slice(1),
      )?.[0];
      const dest = route && can(route, role) ? route : "dashboard";
      if (!owned) {
        history.replaceState({ workspaceUser: id }, "", "#dashboard");
        if (!state?.workspaceUser && dest !== "dashboard") {
          history.pushState(
            { workspaceUser: id, hasPrevious: true },
            "",
            "#" + dest,
          );
        }
      }
      const current = history.state;
      const valid = owned || !state?.workspaceUser;
      select(valid ? dest : "dashboard");
      setHasPrevious(!!current?.hasPrevious);
      setMobile(current?.overlay === "menu");
      setProfile(current?.overlay === "profile");
      setForm(forms.current.get(current?.formId) ?? null);
      if (current?.overlay === "form" && !forms.current.has(current.formId))
        history.back();
      window.scrollTo(0, 0);
    }
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [user]);
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "fr";
    document.cookie =
      "aimee_lang=" +
      (en ? "en" : "fr") +
      "; Path=/; SameSite=Lax; Max-Age=31536000";
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [en, dark]);
  useEffect(() => {
    if (!notice) return;
    const to = setTimeout(() => notify(""), 4500);
    return () => clearTimeout(to);
  }, [notice]);
  const query = useQuery({
    queryKey: ["workspace", user?.id, year, period, child],
    queryFn: () =>
      api<Workspace>(
        "workspace?" + new URLSearchParams({ year, period, child }),
      ),
    enabled: !!user,
  });
  const d = query.data;
  const goLang = () => {
    english(!en);
    localStorage.setItem("aimee-lang", en ? "fr" : "en");
  };
  const theme = () => {
    setDark(!dark);
    localStorage.setItem("aimee-theme", dark ? "light" : "dark");
  };
  async function save(path: string, data: unknown) {
    if (path === "auth/password") {
      await api(path, data);
      endSession();
      setPasswordChanged(true);
      return;
    }
    let result: unknown;
    if (path === "files") {
      const form = new FormData();
      for (const [k, v] of Object.entries(data as Record<string, unknown>))
        form.set(k, v instanceof FileList ? v[0] : String(v));
      const r = await fetch("/api/v1/files", {
        method: "POST",
        headers: { "x-aimee-request": "1" },
        body: form,
      });
      if (!r.ok) throw Error((await r.json()).message);
    } else result = await api(path, data);
    await qc.invalidateQueries();
    notify(t("Modification enregistrée", "Changes saved"));
    return result;
  }
  if (busy || (user && query.isPending))
    return (
      <main className="loadScreen">
        <Brand />
        <div className="loading" />
        <p>{t("Chargement de votre espace…", "Loading workspace…")}</p>
      </main>
    );
  if (!user)
    return (
      <SignIn
        en={en}
        demo={demo}
        login={login}
        error={err}
        changed={passwordChanged}
        toggleLanguage={goLang}
      />
    );
  if (!d)
    return (
      <main className="loadScreen">
        <Brand />
        <p role="alert">{query.error?.message}</p>
        <button className="primary" onClick={() => query.refetch()}>
          {t("Réessayer", "Retry")}
        </button>
        <button className="softBtn" onClick={logout}>
          {t("Connexion", "Sign in")}
        </button>
      </main>
    );
  const nav = (ids: Section[]) =>
    sections
      .filter((s) => ids.includes(s[0]) && can(s[0], user.role))
      .map(([k, fr, eng, Icon]) => (
        <button
          key={k}
          title={t(fr, eng)}
          aria-label={t(fr, eng)}
          aria-current={section === k ? "page" : undefined}
          className={section === k ? "navItem selected" : "navItem"}
          onClick={() => go(k)}
        >
          <Icon size={17} strokeWidth={1.75} />
          <span>{t(fr, eng)}</span>
          {section === k && <i />}
        </button>
      ));
  const menuLabel = collapsed
    ? t("Développer le menu", "Expand menu")
    : t("Réduire le menu", "Collapse menu");
  const currentSection = sections.find((entry) => entry[0] === section)!;
  const SectionIcon = currentSection[3];
  const title = currentSection[en ? 2 : 1],
    unread = d.news.filter((n) => !n.notifications.some((x) => x.read)).length;
  const money = (n: number) =>
    new Intl.NumberFormat(en ? "en-GB" : "fr-FR").format(n) + " XOF";
  const ctx = {
    d,
    en,
    t,
    go,
    form: (spec: FormSpec) => openOverlay("form", spec),
    act: async (path: string, v: unknown) => {
      try {
        await save(path, v);
      } catch (e) {
        notify((e as Error).message);
      }
    },
    money,
    period,
    child,
  };
  const changePassword = () =>
    openOverlay("form", {
      title: t("Changer le mot de passe", "Change password"),
      path: "auth/password",
      fields: [
        {
          name: "oldPassword",
          type: "password",
          autoComplete: "current-password",
          label: t("Mot de passe actuel", "Current password"),
        },
        {
          name: "password",
          type: "password",
          autoComplete: "new-password",
          minLength: 12,
          maxLength: 72,
          label: t(
            "Nouveau mot de passe (12 caractères minimum)",
            "New password (at least 12 characters)",
          ),
        },
      ],
    });
  const enroll = () =>
    openOverlay("form", {
      title: t("Inscrire un élève", "Enrol student"),
      path: "enrollments",
      fields: [
        { name: "firstName", label: t("Prénom", "First name") },
        { name: "lastName", label: t("Nom", "Last name") },
        {
          name: "birthDate",
          label: t("Date de naissance", "Date of birth"),
          type: "date",
          optional: true,
        },
        {
          name: "classId",
          label: t("Classe", "Class"),
          options: d.classes.map((c) => [c.id, c.name]),
        },
        {
          name: "discount",
          type: "number",
          min: 0,
          optional: true,
          label: t("Remise ou bourse (XOF)", "Discount or scholarship (XOF)"),
        },
        {
          name: "parentId",
          label: t("Parent associé", "Linked parent"),
          optional: true,
          options: d.guardians.map((u) => [u.id, u.name]),
        },
      ],
    });
  return (
    <NextIntlClientProvider
      locale={en ? "en" : "fr"}
      messages={{}}
      timeZone="Africa/Bamako"
    >
      <AppContext.Provider value={ctx}>
        <div
          className={
            "appShell" +
            (collapsed ? " collapsed" : "") +
            (mobile ? " mobileOpen" : "")
          }
        >
          {mobile && (
            <button
              className="scrim"
              aria-label="Fermer le menu"
              onClick={closeOverlay}
            />
          )}
          <aside id="main-sidebar">
            <Brand />
            <nav aria-label={t("Navigation principale", "Main navigation")}>
              {nav([
                "dashboard",
                "students",
                "classes",
                "staff",
                "education",
                "schedule",
                "attendance",
                "homework",
                "familyFees",
                "finance",
                "documents",
                "news",
                "messages",
                "accounts",
                "settings",
                "audit",
              ])}
            </nav>
            <div className="railFoot">
              <i />
              {demo
                ? t("Espace de démonstration", "Demo workspace")
                : d.org.name}
            </div>
          </aside>
          <div className="workspace">
            <div className="campusHeader" data-section={section}>
              <div className="campusPhoto" aria-hidden="true" />
              <header>
                <div className="headerLeft">
                  <button
                    type="button"
                    className="iconBtn menuDesk"
                    title={menuLabel}
                    aria-label={menuLabel}
                    aria-controls="main-sidebar"
                    aria-expanded={!collapsed}
                    onClick={() => setCollapsed(!collapsed)}
                  >
                    {collapsed ? (
                      <PanelLeftOpen size={18} aria-hidden="true" />
                    ) : (
                      <PanelLeftClose size={18} aria-hidden="true" />
                    )}
                  </button>
                  <button
                    className="iconBtn menuMobile"
                    aria-label="Menu"
                    onClick={() => openOverlay("menu")}
                  >
                    <Menu size={20} />
                  </button>
                  {(hasPrevious || section !== "dashboard") && (
                    <button className="textBtn sectionBack" onClick={back}>
                      <ArrowLeft size={17} aria-hidden="true" />
                      {t("Retour", "Back")}
                    </button>
                  )}
                  <span className="mobileWordmark">Aimée</span>
                </div>
                <div className="headerRight">
                  <button
                    className="iconBtn bell"
                    aria-label={t("Annonces non lues", "Unread announcements")}
                    onClick={() => go("news")}
                  >
                    <Bell size={19} />
                    {unread > 0 && <i />}
                  </button>
                  <div className="profileWrap">
                    <button
                      className="profile"
                      aria-expanded={profile}
                      onClick={() =>
                        profile ? closeOverlay() : openOverlay("profile")
                      }
                    >
                      <Avatar name={d.user.name} />
                      <span>
                        <b>{d.user.name}</b>
                        <small>{roleNames[user.role][en ? 1 : 0]}</small>
                      </span>
                      <ChevronDown size={13} />
                    </button>
                    {profile && (
                      <div className="profileMenu">
                        <button onClick={goLang}>
                          <Languages size={16} />
                          {en ? "Français" : "English"}
                        </button>
                        <button onClick={changePassword}>
                          <KeyRound size={16} />
                          {t("Changer le mot de passe", "Change password")}
                        </button>
                        <button onClick={theme}>
                          {dark ? <Sun size={16} /> : <Moon size={16} />}{" "}
                          {dark
                            ? t("Mode clair", "Light mode")
                            : t("Mode sombre", "Dark mode")}
                        </button>
                        <button
                          onClick={() =>
                            logout().catch((e) => notify(e.message))
                          }
                        >
                          <LogOut size={16} />
                          {t("Changer de compte", "Switch account")}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </header>
              <div className="pageHeading">
                <div className="pageTitle">
                  <div className="sectionEmblem">
                    <SectionIcon
                      size={27}
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                  </div>
                  <div>
                    <h1>
                      {section === "students"
                        ? t("Gestion des élèves", "Student management")
                        : title}
                    </h1>
                    <p>{d.org.name}</p>
                  </div>
                </div>
                <div className="actions">
                  <label className="yearSelect">
                    <CalendarDays size={15} />
                    <select
                      aria-label={t("Année scolaire", "Academic year")}
                      value={d.year.id}
                      onChange={(e) => {
                        setYear(e.target.value);
                        setPeriod("");
                      }}
                    >
                      {d.years.map((y) => (
                        <option key={y.id} value={y.id}>
                          {y.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={13} />
                  </label>
                  {["dashboard", "finance", "education", "documents"].includes(
                    section,
                  ) && (
                    <label className="periodFilter">
                      <ListFilter size={14} />
                      <select
                        aria-label={t("Période", "Period")}
                        value={period}
                        onChange={(e) => setPeriod(e.target.value)}
                      >
                        <option value="">
                          {t("Toutes les périodes", "All periods")}
                        </option>
                        {d.year.periods.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {section === "dashboard" &&
                    ["admin", "director", "secretary"].includes(user.role) && (
                      <button className="primary" onClick={enroll}>
                        <Plus size={16} />
                        {t("Inscrire un élève", "Enrol student")}
                      </button>
                    )}
                </div>
              </div>
            </div>
            <main className="content" data-section={section} key={section}>
              {user.showPasswordReminder && !reminderDismissed && (
                <div className="passwordReminder">
                  <ShieldCheck size={21} aria-hidden="true" />
                  <p role="status">
                    {t(
                      "Vous utilisez votre mot de passe initial.",
                      "You’re using your initial password.",
                    )}
                  </p>
                  <button className="textBtn" onClick={changePassword}>
                    {t("Le modifier", "Change it")}
                  </button>
                  <button
                    className="iconBtn"
                    aria-label={t("Masquer le rappel", "Dismiss reminder")}
                    onClick={() => {
                      sessionStorage.setItem(
                        "aimee-password-reminder",
                        user.id,
                      );
                      dismissReminder(true);
                    }}
                  >
                    <X size={17} />
                  </button>
                </div>
              )}
              {user.role === "parent" && (
                <label className="filterGroup">
                  {t("Enfant", "Child")}
                  <select
                    value={child}
                    onChange={(e) => setChild(e.target.value)}
                  >
                    <option value="">
                      {t("Tous mes enfants", "All my children")}
                    </option>
                    {d.children.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.firstName} {e.lastName}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {section === "dashboard" ? (
                <Dashboard />
              ) : (
                <div className="moduleBoard" key={section + year + child}>
                  <Modules section={section} />
                  {!["students", "finance", "settings"].includes(section) && (
                    <ExtraPanels section={section} />
                  )}
                </div>
              )}
            </main>
          </div>
        </div>
        {form && (
          <Editor spec={form} close={closeOverlay} save={save} en={en} />
        )}
        {notice && (
          <div className="toast" role="status">
            {notice}
            <button onClick={() => notify("")} aria-label="Fermer">
              <X size={14} />
            </button>
          </div>
        )}
      </AppContext.Provider>
    </NextIntlClientProvider>
  );
}
function normalizeChoice(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function Editor({
  spec,
  close,
  save,
  en,
}: {
  spec: FormSpec;
  close: () => void;
  save: (p: string, d: unknown) => Promise<unknown>;
  en: boolean;
}) {
  const {
    register,
    setValue,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<Record<string, string>>();
  const [err, setErr] = useState("");
  const [optionSearch, setOptionSearch] = useState<Record<string, string>>({});
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const [removing, setRemoving] = useState(false);
  async function removeRecord() {
    if (!spec.remove || removing || isSubmitting) return;
    if (!confirmRemoval) {
      setConfirmRemoval(true);
      return;
    }
    setRemoving(true);
    setErr("");
    try {
      await save(spec.remove.path, spec.remove.data);
      close();
    } catch (e) {
      setErr((e as Error).message);
      setRemoving(false);
    }
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(o) => {
        if (!o && !isSubmitting && !removing) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className="modal" aria-describedby={undefined}>
          <DialogHeader
            title={spec.title}
            closeLabel={en ? "Close" : "Fermer"}
          />
          <form
            onSubmit={handleSubmit(async (values) => {
              if (removing || confirmRemoval) return;
              const data: Record<string, unknown> = { ...spec.defaults };
              for (const f of spec.fields) {
                const v = values[f.name];
                if (v === "") continue;
                data[f.name] =
                  f.type === "time"
                    ? Number(v.slice(0, 2)) * 60 + Number(v.slice(3))
                    : v;
              }
              try {
                setErr("");
                const route = spec.path.replace(/\{(\w+)\}/g, (_, k) =>
                  encodeURIComponent(String(data[k])),
                );
                const result = await save(route, data);
                close();
                spec.onSave?.(result);
              } catch (e) {
                setErr((e as Error).message);
              }
            })}
          >
            {spec.description && <p>{spec.description}</p>}
            {!spec.fields.length && !spec.description && (
              <p>{en ? "Confirm this action?" : "Confirmer cette action ?"}</p>
            )}
            {spec.fields.map((f) => (
              <label key={f.name}>
                {f.label}
                {f.optional && (
                  <small> ({en ? "optional" : "facultatif"})</small>
                )}
                {f.options ? (
                  <>
                    {f.searchable && (
                      <input
                        type="search"
                        aria-label={en ? "Search for a student" : "Rechercher un élève"}
                        placeholder={en ? "Name or student number…" : "Nom, prénom ou matricule…"}
                        autoComplete="off"
                        value={optionSearch[f.name] ?? ""}
                        onChange={(event) => {
                          const value = event.target.value;
                          setOptionSearch((current) => ({ ...current, [f.name]: value }));
                          setValue(f.name, "");
                        }}
                      />
                    )}
                    <select
                      aria-label={f.label}
                      {...register(f.name)}
                      required={!f.optional}
                      defaultValue={f.initial || ""}
                    >
                      <option value="">{en ? "Select…" : "Sélectionner…"}</option>
                      {f.options
                        .filter(([, label]) =>
                          !f.searchable ||
                          normalizeChoice(optionSearch[f.name] ?? "")
                            .trim().split(/\s+/)
                            .every((part) => normalizeChoice(label).includes(part)),
                        )
                        .map(([id, l]) => (
                          <option key={id} value={id}>
                            {l}
                          </option>
                        ))}
                    </select>
                  </>
                ) : f.type === "textarea" ? (
                  <textarea
                    {...register(f.name)}
                    required={!f.optional}
                    defaultValue={f.initial}
                    rows={4}
                  />
                ) : (
                  <input
                    {...register(f.name)}
                    type={f.type || "text"}
                    required={!f.optional}
                    defaultValue={f.initial}
                    autoComplete={f.autoComplete}
                    minLength={f.minLength}
                    maxLength={f.maxLength}
                    min={f.min}
                    max={f.max}
                    step={f.step}
                  />
                )}
              </label>
            ))}
            {err && (
              <p className="error" role="alert">
                {err}
              </p>
            )}
            {confirmRemoval && spec.remove && (
              <p className="error" role="alert">{spec.remove.description}</p>
            )}
            <div className="modalFoot">
              {spec.remove && (
                <button
                  type="button"
                  className="lessonDelete"
                  onClick={removeRecord}
                  disabled={isSubmitting || removing}
                >
                  {removing ? "…" : confirmRemoval
                    ? (en ? "Confirm deletion" : "Confirmer la suppression")
                    : (en ? "Delete" : "Supprimer")}
                </button>
              )}
              <button
                type="button"
                className="softBtn"
                disabled={removing || isSubmitting}
                onClick={() => confirmRemoval ? setConfirmRemoval(false) : close()}
              >
                {en ? "Cancel" : "Annuler"}
              </button>
              <button className="primary" disabled={isSubmitting || removing || confirmRemoval}>
                {isSubmitting ? "…" : en ? "Confirm" : "Confirmer"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export default function Page() {
  return (
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>
  );
}
