/// <reference path="./css.d.ts" />
import { Grill } from "./Grill";
import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Columns3,
  Play,
  Files,
  Plus,
  Search,
  CheckCircle2,
  Layers,
  ArrowUpRight,
  Clock3,
  SquareTerminal,
  FileText,
  ChevronRight,
  X,
  GitBranch,
  Box,
  ShieldCheck,
  ArrowLeft,
  ChartNoAxesColumn,
  Check,
  Archive,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "./style.css";
function Pet({ name }: { name: string }) {
  const star = name === "Astra";
  const rows = star
    ? [
        "      aa",
        "     abba",
        "     abba",
        "    abbbba",
        "aaaabbbbbbaaaa",
        " abbbbbbbbbba",
        "  abbxbbxbba",
        "   abxbbxba",
        "   apbbbbpa",
        "   abbxxbba",
        "  abbbbbbbba",
        "  abbbaabbba",
        "  abaa  aaba",
        "  aa      aa",
      ]
    : [
        "  a        a",
        " aba      aba",
        " abbaaaaabbba",
        " abbbbbbbbbba",
        "abbbbbbbbbbbba",
        "abbxxbbbbxxbba",
        "abbxxbbbbxxbba",
        "apbbbbxxbbbbpa",
        "aabbbxbbxbbbaa",
        "  abbbbbbbba",
        "   abbbbbba",
        "  aaabbbbaaa",
      ];
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 14 14"
      shapeRendering="crispEdges"
      aria-hidden
    >
      {rows.map((r, y) =>
        [...r].map(
          (c, x) =>
            c != " " && (
              <rect
                key={x}
                x={x}
                y={y}
                width="1"
                height="1"
                fill={
                  c == "x"
                    ? "#191627"
                    : c == "p"
                      ? "#ffadc7"
                      : star
                        ? c == "a"
                          ? "#a582ed"
                          : "#ccadff"
                        : c == "a"
                          ? "#4bcca7"
                          : "#86f3ce"
                }
              />
            ),
        ),
      )}
    </svg>
  );
}
const cols = ["Очередь", "В работе", "Проверка", "Готово", "Архив", "Отменено"],
  pages = ["Доска", "Запуски", "Отчёты"],
  agents = ["Astra", "Luna"],
  tabs = ["План", "Запуски", "Изменения", "Результат", "История"];
const effortLabels: Record<string, string> = {
  low: "Низкое",
  medium: "Среднее",
  high: "Высокое",
  xhigh: "Максимальное",
};
const demoModels = ["gpt-5.4", "gpt-5.3-codex", "gpt-5.4-mini"];
function Settings({ task }: { task: Task }) {
  return task.model && task.effort ? (
    <div className="chosen">
      {task.model} · Усилие — {effortLabels[task.effort]}
    </div>
  ) : null;
}
const live = document.documentElement.dataset.server === "1";
type LiveRow = {
  id: number;
  spec: Task & { criteria: string };
  created: string;
  sha: string;
  source?: string;
  external_id?: string;
  branch?: string;
  draft?: string;
  status: "review" | "ready" | "running" | "needs_input" | "cancelled";
  version: number;
  history: string[];
  progress?: { step: string; completed: number; total: number };
  question?: { question: string; reason: string; options: string[] };
};
function mapRow(r: LiveRow): Task {
  return {
    ...r.spec,
    id: r.id,
    s: { review: 2, ready: 0, running: 1, needs_input: 2, cancelled: 5 }[
      r.status
    ],
    steps: r.spec.criteria.split("\n").filter(Boolean),
    history: r.history,
    external: r.source
      ? { source: r.source, external_id: r.external_id!, branch: r.branch! }
      : undefined,
    server: r,
    n: r.progress?.completed,
  };
}
type Task = {
  external?: { source: string; external_id: string; branch: string };
  server?: LiveRow;
  model?: string;
  effort?: string;
  id: number;
  title: string;
  a: string;
  s: number;
  g: string;
  p?: string;
  steps?: string[];
  n?: number;
  history?: string[];
  limit?: string;
  path?: string;
  mode?: string;
  type?: string;
};
const seed: Task[] = [
  {
    id: 48,
    title: "Проверить повторные покупки",
    a: "Luna",
    s: 0,
    p: "Высокий",
    g: "Проверить защиту CS2DT от дублей на mock API.",
  },
  {
    id: 49,
    title: "Найти лишние абстракции",
    a: "Cursor",
    external: {
      source: "Cursor",
      external_id: "issue-12",
      branch: "task/KS-49",
    },
    s: 0,
    g: "Проследить путь события в buyer-core до создания заявки.",
  },
  {
    id: 45,
    title: "Адаптер сайта N",
    a: "Luna",
    s: 1,
    g: "Интеграционные тесты",
    n: 3,
    steps: [
      "Изучить API",
      "Создать адаптер",
      "Проверить повторы",
      "Интеграционные тесты",
      "Собрать отчёт",
    ],
  },
  {
    id: 46,
    title: "Профиль нагрузки",
    a: "Astra",
    s: 1,
    g: "Анализ запросов к PostgreSQL",
    n: 1,
    steps: ["Собрать выборку", "Сравнить запросы", "Подготовить выводы"],
  },
  {
    id: 41,
    title: "Упростить цепочку вызовов",
    a: "Astra",
    s: 2,
    g: "Включить в план разбор повторных попыток CS2DT?",
    steps: [
      "Составить карту вызовов",
      "Уточнить границы",
      "Подготовить рекомендации",
    ],
  },
  {
    id: 39,
    title: "Аудит закупок",
    a: "Astra",
    s: 3,
    g: "Составлена карта обработки заявок.",
  },
  {
    id: 40,
    title: "Тестовый стенд",
    a: "Luna",
    s: 3,
    g: "Три сценария прошли на mock API.",
  },
  {
    id: 32,
    title: "Проверка maintenance",
    a: "Astra",
    s: 4,
    g: "Разобран цикл переподключения к БД.",
  },
];
function download(t: Task) {
  const el = document.createElement("a"),
    esc = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
  el.href = URL.createObjectURL(
    new Blob(
      [
        "<!doctype html><meta charset=utf-8><style>body{background:#101113;color:white;font:18px system-ui;margin:10%}small{color:#aca2ff}</style><small>agent-digiboard / KS-" +
          t.id +
          " · Демонстрация · Стенд</small><h1>" +
          esc(t.title) +
          "</h1>" +
          esc(t.g) +
          "<h2>Метод</h2>Моделирование обработки события на тестовых данных.<h2>Ограничения</h2>Эффект в эксплуатации неизвестен.",
      ],
      { type: "text/html" },
    ),
  );
  el.download = "KS-" + t.id + ".html";
  el.click();
  setTimeout(() => URL.revokeObjectURL(el.href), 5000);
}
const started = Date.now();
function App() {
  const [tasks, set] = useState<Task[]>(() =>
      live ? [] : JSON.parse(localStorage.board || "null") || seed,
    ),
    [page, P] = useState(0),
    [q, Q] = useState(""),
    [agent, A] = useState(""),
    [filter, F] = useState(-1),
    [mobile, M] = useState(1),
    [id, I] = useState(0),
    [tab, T] = useState(0),
    [assign, B] = useState("Astra"),
    [now, N] = useState(Date.now());
  useEffect(() => {
    if (!live) localStorage.board = JSON.stringify(tasks);
  }, [tasks]);
  useEffect(() => {
    const timer = setInterval(() => N(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const [sha, setSha] = useState(""),
    [paths, setPaths] = useState<string[]>([]),
    [err, setErr] = useState(""),
    [connected, connect] = useState(false),
    [kind, kindSet] = useState("Исследование");
  const seq = React.useRef(0),
    busy = React.useRef(false),
    key = React.useRef("");
  async function refresh() {
    const n = ++seq.current;
    const res = await fetch("/api/tasks");
    if (!res.ok) throw Error("Не удалось загрузить доску");
    const data = await res.json();
    if (n === seq.current) {
      set(data.tasks.map(mapRow));
      setSha(data.sha);
      setPaths(data.paths);
    }
  }
  useEffect(() => {
    if (!live) return;
    const reload = () => refresh().catch(() => connect(false));
    const stream = new EventSource("/api/events");
    stream.onopen = () => {
      connect(true);
      reload();
    };
    stream.onerror = () => connect(false);
    let timer: number | undefined;
    stream.onmessage = () => {
      clearTimeout(timer);
      timer = window.setTimeout(reload, 80);
    };
    reload();
    return () => {
      stream.close();
      clearTimeout(timer);
    };
  }, []);
  async function write(url: string, data: object) {
    if (busy.current) return false;
    busy.current = true;
    setErr("");
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Board": "1" },
        body: JSON.stringify({
          ...data,
          request_id: (key.current ||= crypto.randomUUID()),
        }),
      });
      if (!res.ok) {
        key.current = "";
        if (res.status === 409) await refresh();
        throw Error(
          res.status === 409
            ? "Задача изменилась. Проверьте данные."
            : "Проверьте поля и разрешённые пути",
        );
      }
      await refresh();
      key.current = "";
      return true;
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Ошибка связи");
      return false;
    } finally {
      busy.current = false;
    }
  }
  const t = tasks.find((x) => x.id === id),
    open = (i: number, b = 0) => {
      key.current = "";
      setErr("");
      I(i);
      T(b);
      window.scrollTo(0, 0);
    },
    nav = (p: number, f = -1) => {
      P(p);
      F(f);
      Q("");
      A("");
      open(0);
    };
  const matches = tasks.filter(
    (x) =>
      (!agent || x.a === agent) &&
      (filter < 0 ? x.s < 4 : x.s === filter) &&
      ("KS-" + x.id + " " + x.title).toLowerCase().includes(q.toLowerCase()) &&
      (page === 0 ||
        (page === 1 && x.s > 0) ||
        (page === 2 && (x.s === 3 || x.s === 4))),
  );
  async function change(s: number, msg: string) {
    if (!t || !msg.trim()) return;
    if (live) {
      if (
        await write("/api/tasks/" + id + "/actions", {
          action: s === 5 ? "cancel" : "answer",
          version: t.server?.version,
          reply: msg.replace(/^Ответ · /, ""),
        })
      ) {
        nav(0);
        M(0);
      }
      return;
    }
    set(
      tasks.map((x) =>
        x.id === id ? { ...x, s, history: [...(x.history || []), msg] } : x,
      ),
    );
    open(0);
  }
  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.currentTarget)) as Record<
      string,
      string
    >;
    if (live) {
      const { assignee, ...spec } = v;
      if (await write("/api/tasks", { sha, spec: { ...spec, a: assignee } })) {
        nav(0);
        M(0);
      }
      return;
    }
    const next = {
      ...v,
      id: Math.max(...tasks.map((x) => x.id)) + 1,
      s: 0,
      a: assign,
      title: v.title,
      g: v.g,
      steps: v.criteria.split("\n").filter(Boolean),
      history: ["Задача создана в деморежиме"],
    };
    set([next, ...tasks]);
    nav(0);
    M(0);
  }
  const elapsed = Math.floor((now - started) / 1000) % 60;
  const roster = [...new Set([...agents, ...tasks.map((t) => t.a)])];
  const pet = (a: string) => (
    <span className="pet">
      {agents.includes(a) ? <Pet name={a} /> : <SquareTerminal />}
      {a}
    </span>
  );
  function card(x: Task) {
    return (
      <button
        key={x.id}
        className={"card s" + x.s}
        onClick={() =>
          open(
            x.id,
            x.server?.draft || page === 2 || x.s === 3 || x.s === 4
              ? 3
              : page === 1 || x.s === 1
                ? 1
                : 0,
          )
        }
      >
        <div className="row meta">
          KS-{x.id}
          <span>
            {x.s === 3 ? (
              <CheckCircle2 color="#78eab5" />
            ) : x.s === 0 ? (
              <>
                <ChartNoAxesColumn size={15} />
                {x.p || "Обычный"}
              </>
            ) : x.s === 2 ? (
              x.server?.draft ? (
                "Черновик"
              ) : (
                "Нужно решение"
              )
            ) : (
              cols[x.s]
            )}
          </span>
        </div>
        <h3>{x.title}</h3>
        {!live && x.id === 39 && (
          <div className="map">
            <small>Закупки</small>
            <div className="links" />
            <div className="row">
              {["События", "Заявки", "Контракты"].map((z) => (
                <small key={z}>{z}</small>
              ))}
            </div>
          </div>
        )}
        {x.s === 1 && x.n != null && (
          <div className="row">
            <progress
              value={x.n}
              max={x.server?.progress?.total ?? x.steps?.length}
            />
            {x.n}/{x.server?.progress?.total ?? x.steps?.length}
          </div>
        )}
        <p>
          {x.server?.draft ||
            x.server?.question?.question ||
            x.server?.progress?.step ||
            x.g}
        </p>
        {x.external && (
          <div className="origin">
            <GitBranch />
            {x.external.branch}
          </div>
        )}
        <Settings task={x} />
        <div className="row">
          {pet(x.a)}
          <span className="time">
            {live ? (
              cols[x.s]
            ) : x.s === 0 ? (
              <>
                <Clock3 />
                {x.id === 48 ? "18 мин" : x.id === 49 ? "6 мин" : "< 1 мин"}
              </>
            ) : x.s === 1 ? (
              <>
                <SquareTerminal />
                {x.id === 45 ? "08" : "03"}:{String(elapsed).padStart(2, "0")}
              </>
            ) : x.s === 3 || x.s === 4 ? (
              "Стенд"
            ) : (
              ""
            )}
          </span>
        </div>
        {x.s === 2 && (
          <strong className="primary">
            Рассмотреть <ChevronRight />
          </strong>
        )}
        {(x.s === 3 || x.s === 4) && (
          <strong className="link">
            <FileText /> Отчёт <ArrowUpRight />
          </strong>
        )}
      </button>
    );
  }
  return (
    <>
      <aside>
        <b className="brand">
          <i />
          agent-digiboard
        </b>
        <nav>
          {[Columns3, Play, Files].map((Icon, i) => (
            <button
              key={i}
              className={page === i ? "active" : ""}
              onClick={() => nav(i)}
            >
              <Icon />
              {pages[i]}
            </button>
          ))}
        </nav>
        <section>
          <label>Агенты</label>
          {agents.map((a) => (
            <button
              key={a}
              className="row"
              onClick={() => {
                nav(0);
                A(a);
              }}
            >
              {pet(a)}
              <i className={live ? "" : "dot"} />
            </button>
          ))}
          {roster.filter((a) => !agents.includes(a)).length > 0 && (
            <>
              <label>Внешние агенты</label>
              {roster
                .filter((a) => !agents.includes(a))
                .map((a) => (
                  <button
                    key={a}
                    onClick={() => {
                      nav(0);
                      A(a);
                    }}
                  >
                    {pet(a)}
                  </button>
                ))}
            </>
          )}
        </section>
        <details className="roadmap">
          <summary>Coming soon</summary>
          <ul>
            {[
              "Диалоги с агентами",
              "Звонки и голос",
              "Галерея отчётов",
              "Память агентов",
              "Предложения задач",
              "Редактирование доски агентами",
            ].map((feature) => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
        </details>
        <footer>
          <b>МФ</b> Марат
        </footer>
      </aside>
      <main>
        <header className="row">
          <h1>
            {t || id === -1 ? (
              <button onClick={() => open(0)}>
                <ArrowLeft />
                {pages[page]} / {t ? "KS-" + id : "Новая задача"}
              </button>
            ) : page ? (
              pages[page]
            ) : (
              "Доска задач"
            )}
          </h1>
          <span className={live ? "link" : "demo"}>
            {live ? (connected ? "SSE · подключено" : "Подключение…") : "Демо"}
          </span>
          {!id && (
            <button
              className="primary"
              onClick={() => {
                B("Astra");
                kindSet("Исследование");
                open(-1);
              }}
            >
              <Plus />
              Задача
            </button>
          )}
        </header>
        {err && <p role="alert">{err}</p>}
        {id === -1 ? (
          <form onSubmit={create}>
            <h2>Новая задача</h2>
            <Grill live={live} avatar={<Pet name="Astra" />} />
            <label>
              Заголовок
              <input name="title" required pattern=".*\S.*" maxLength={100} />
            </label>
            <label>
              Цель
              <textarea name="g" required />
            </label>
            <div className="fields">
              <label>
                Исполнитель
                <select
                  name="assignee"
                  value={assign}
                  onChange={(e) => {
                    B(e.target.value);
                    kindSet(
                      e.target.value === "Luna" ? "Реализация" : "Исследование",
                    );
                  }}
                >
                  {agents.map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
              </label>
              <label>
                Тип
                <select
                  name="type"
                  value={kind}
                  onChange={(e) => kindSet(e.target.value)}
                >
                  {assign === "Astra" && <option>Исследование</option>}
                  <option>Реализация</option>
                </select>
              </label>
              <label>
                Приоритет
                <select name="p">
                  <option>Обычный</option>
                  <option>Высокий</option>
                </select>
              </label>
              <label>
                Проверка
                <select name="mode">
                  <option>Стенд</option>
                  <option disabled={live}>После внедрения</option>
                </select>
              </label>
            </div>
            <fieldset className="config">
              <legend>Настройки {assign}</legend>
              <div className="fields">
                <label>
                  Модель
                  <select name="model">
                    {demoModels.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Усилие рассуждения
                  <select name="effort" defaultValue="medium">
                    {Object.entries(effortLabels).map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <small>
                Выбор сохранится только для этой задачи. Модели показаны для
                примера.
              </small>
            </fieldset>
            {(assign === "Luna" || (live && kind === "Реализация")) && (
              <label>
                Разрешённый каталог
                <select required name="path">
                  <option value="">Выберите путь</option>
                  {(live
                    ? paths
                    : ["cs2dt-buyer/tests/", "buyer-core/tests/"]
                  ).map((z) => (
                    <option key={z}>{z}</option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Ограничения
              <input
                name="limit"
                defaultValue="Без реальных заказов, изменений прибыли и лимитов"
              />
            </label>
            <label>
              Критерии приёмки, по одному на строку
              <textarea name="criteria" required={kind === "Реализация"} />
            </label>
            <div className="row">
              <span>
                <GitBranch />
                {live ? sha.slice(0, 7) : "6ffb42f"}
              </span>
              <button className="manual">Создать задачу</button>
            </div>
          </form>
        ) : t ? (
          <>
            <h2>{t.title}</h2>
            <div className="pet">
              {pet(t.a)} · {cols[t.s]} ·{" "}
              {t.server?.sha.slice(0, 7) || "6ffb42f"}
            </div>
            {t.external && (
              <div className="origin">
                <GitBranch />
                {t.external.branch} · {t.external.source} /{" "}
                {t.external.external_id} ·{" "}
                {t.s === 1
                  ? "Работа начата"
                  : t.s === 0
                    ? "Ожидает аренды"
                    : "Работа остановлена"}
              </div>
            )}
            <Settings task={t} />
            <div className="tabs">
              {tabs.map((z, i) => (
                <button
                  className={tab === i ? "on" : ""}
                  key={z}
                  onClick={() => T(i)}
                >
                  {z}
                </button>
              ))}
            </div>
            <div className="detail">
              <article>
                {tab === 0 ? (
                  <>
                    <h3>Цель</h3>
                    <p>{t.g}</p>
                    <p>
                      {[t.type, t.path, t.limit, t.mode]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {!live && t.id === 45 && (
                      <p>Astra → Luna → Проверка Astra</p>
                    )}
                  </>
                ) : tab === 1 && live ? (
                  <pre>{t.history?.join("\n")}</pre>
                ) : tab === 1 ? (
                  <>
                    <span>
                      <SquareTerminal />
                      Попытка 1 · sandbox-{id}
                    </span>
                    <pre>
                      {t.s === 0
                        ? "Ожидает запуска"
                        : t.id === 45
                          ? "08:42:06  $ git branch --show-current\ntask/KS-45\n\n08:42:14  $ pytest -q tests/test_adapter.py\ntest_parse_offer       PASSED\ntest_retry             PASSED\ntest_duplicate_event   PASSED\n\n3 passed in 0.84s\n\n08:42:58  $ pytest -q tests/integration\nRunning mock marketplace… ▉"
                          : t.s === 1
                            ? "08:47:03  EXPLAIN · mock database\nСбор статистики…"
                            : t.g}
                    </pre>
                  </>
                ) : tab === 2 ? (
                  <pre>
                    {!live && id === 45
                      ? "+++ tests/test_adapter.py\n+ def test_duplicate_event():\n+     assert replay_twice(event).count == 1"
                      : "Нет опубликованных изменений"}
                  </pre>
                ) : tab === 3 ? (
                  <>
                    {t.server?.draft ? (
                      <>
                        <h3>Черновик · не проверен</h3>
                        <p>{t.server.draft}</p>
                      </>
                    ) : t.s === 3 || t.s === 4 ? (
                      <>
                        <h3>{t.g}</h3>
                        <button className="primary" onClick={() => download(t)}>
                          Скачать report.html
                        </button>
                      </>
                    ) : (
                      "Отчёт ещё не опубликован"
                    )}
                  </>
                ) : (
                  [
                    "Создано на " + (t.server?.sha || "6ffb42f"),
                    ...(t.history || []),
                    cols[t.s],
                  ].map((z, i) => <p key={i}>{z}</p>)
                )}
                {t.s === 2 && !t.server?.draft && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      change(
                        0,
                        "Ответ · " + new FormData(e.currentTarget).get("reply"),
                      );
                    }}
                  >
                    <label>
                      {t.server?.question
                        ? [
                            t.server.question.question,
                            t.server.question.reason,
                            ...t.server.question.options,
                          ].join(" · ")
                        : t.g}
                      <input required name="reply" />
                    </label>
                    <button className="primary">Ответить и продолжить</button>
                  </form>
                )}
                {t.s < 3 && (
                  <button
                    onClick={() => {
                      if (confirm("Отменить задачу?")) change(5, "Отменено");
                    }}
                  >
                    Отменить задачу
                  </button>
                )}
              </article>
              <div>
                <article>
                  <h3>
                    {live ? "Критерии" : "План"}{" "}
                    {!live &&
                      t.n != null &&
                      "· " + t.n + " из " + t.steps?.length}
                  </h3>
                  {t.steps?.length
                    ? t.steps.map((z, i) => (
                        <p key={i}>
                          {!live && i < (t.n || 0) ? "✓ " : i + 1 + ". "}
                          {z}
                        </p>
                      ))
                    : "Нет отдельных шагов"}
                </article>
                <article>
                  <span>
                    <ShieldCheck />
                    Песочница
                  </span>
                  <p>
                    {live
                      ? "Runner не подключён"
                      : "Mock API · Закупки отключены"}
                  </p>
                </article>
              </div>
            </div>
          </>
        ) : (
          <>
            {!live && !page && (
              <div className="summary">
                <b>С последнего визита</b>
                <button onClick={() => nav(0, 3)}>
                  <CheckCircle2 color="#78eab5" />2 закрыто
                </button>
                <button onClick={() => nav(2)}>
                  <Files color="#aca2ff" />2 отчёта
                </button>
                <button onClick={() => nav(0, 2)}>
                  <Layers color="#ffc169" />
                  {tasks.some((x) => x.s === 2) ? "1 решение" : "0 решений"}
                </button>
              </div>
            )}
            <div className="tools">
              <span>
                <Search />
                <input
                  placeholder="Поиск по ID или названию"
                  value={q}
                  onChange={(e) => Q(e.target.value)}
                />
              </span>
              <select
                aria-label="Исполнитель"
                value={agent}
                onChange={(e) => A(e.target.value)}
              >
                <option value="">Все агенты</option>
                {roster.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
              <select
                aria-label="Статус"
                value={filter}
                onChange={(e) => F(+e.target.value)}
              >
                <option value="-1">Все статусы</option>
                {[...cols].map(
                  (z, i) =>
                    (page === 2 ? i === 3 || i === 4 : page ? i > 0 : true) && (
                      <option key={i} value={i}>
                        {z}
                      </option>
                    ),
                )}
              </select>
            </div>
            {page || filter >= 0 ? (
              <div className="list">
                {matches.map(card)}
                {!matches.length && "Нет задач"}
              </div>
            ) : (
              <>
                <div className="switch">
                  {cols.slice(0, 4).map((z, i) => (
                    <button
                      key={i}
                      className={mobile === i ? "active" : ""}
                      onClick={() => M(i)}
                    >
                      {z} {matches.filter((x) => x.s === i).length}
                    </button>
                  ))}
                </div>
                <div className="grid">
                  {cols.slice(0, 4).map((z, i) => {
                    const items = matches.filter((x) => x.s === i);
                    return (
                      <div
                        key={i}
                        className={"col " + (mobile === i ? "show" : "")}
                      >
                        <h4>
                          <i />
                          {z}
                          <small>{items.length}</small>
                        </h4>
                        {items.map(card)}
                        {!items.length && <p>Нет задач</p>}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
            {!live && tasks.find((x) => x.id === 45)?.s === 1 && (
              <button className="bar" onClick={() => open(45, 1)}>
                <i className={live ? "" : "dot"} />
                Luna запустила тесты{" "}
                <span>
                  Терминал <ArrowUpRight />
                </span>
              </button>
            )}
          </>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
