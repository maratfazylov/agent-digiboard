import { useEffect, useRef, useState } from "react";
import { Sparkles, ArrowRight, X, Undo2 } from "lucide-react";
type Turn = { question: string; answer: string };
type Brief = {
  title: string;
  goal: string;
  constraints: string;
  criteria: string;
  agent: string;
  kind: string;
};
type Reply = {
  ready: boolean;
  question: string;
  why: string;
  recommendation: string;
  title: string;
  goal: string;
  constraints: string;
  criteria: string[];
};
function guided(b: Brief, idea: string, turns: Turn[], finish: boolean): Reply {
  const research = b.kind === "Исследование";
  const prompts = [
    [
      "Какой результат нужен в первую очередь?",
      research
        ? "Карта текущего процесса и список проблем с доказательствами."
        : "Один рабочий сценарий на локальном стенде.",
      "Так можно проверить пользу до расширения задачи.",
    ],
    [
      "Какой крайний случай обязательно разобрать?",
      /повтор|дубл|заказ|заяв/i.test(idea)
        ? "Повтор одного события не должен создавать вторую заявку."
        : "Если источник недоступен, причина ошибки видна пользователю.",
      "Это уточнит поведение за пределами успешного сценария.",
    ],
    [
      "Что оставить за рамками?",
      b.constraints || "Только тестовые данные, без внедрения.",
      "Зафиксируем границы полномочий исполнителя.",
    ],
    [
      "Что приложить для приёмки?",
      research
        ? "Указаны источники, шаги воспроизведения и ограничения выводов."
        : "Приложен лог тестов основного и ошибочного сценариев.",
      "Другой человек сможет повторить проверку.",
    ],
  ];
  const [question, recommendation, why] = prompts[turns.length] || ["", "", ""];
  const a = turns.map((t) => t.answer);
  return {
    ready: finish || !question,
    question,
    recommendation,
    why,
    title: b.title || idea.slice(0, 100),
    goal: [b.goal, idea, a[0]]
      .filter(Boolean)
      .filter((v, i, x) => x.indexOf(v) === i)
      .join("\n"),
    constraints: [...new Set([b.constraints, a[2]].filter(Boolean))].join("\n"),
    criteria: [b.criteria, a[1], a[3]].filter(Boolean),
  };
}
export function Grill({
  live,
  avatar,
}: {
  live: boolean;
  avatar: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement | null>(null);
  const [ai, setAi] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [base, setBase] = useState<Brief>(),
    [idea, setIdea] = useState(""),
    [reply, setReply] = useState<Reply>(),
    [answer, setAnswer] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]),
    [past, setPast] = useState<Reply[]>([]);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => {
    if (live)
      fetch("/api/grill")
        .then((r) => r.json())
        .then((x) => setAi(x.enabled === true))
        .catch(() => setError("Нет связи с сервером"));
    return () => pending.current?.abort();
  }, [live]);
  function start(f: HTMLFormElement) {
    form.current = f;
    const v = Object.fromEntries(new FormData(f)) as Record<string, string>;
    setBase({
      title: v.title,
      goal: v.g,
      constraints: v.limit,
      criteria: v.criteria,
      kind: v.type,
      agent: v.assignee,
    });
    setIdea(v.g || v.title);
    setTurns([]);
    setReply(undefined);
    setPast([]);
    setAnswer("");
    setError("");
    ref.current?.showModal();
  }
  async function next(value = "", finish = false) {
    if (!base || busy || !idea.trim()) return;
    const history =
      reply && value.trim()
        ? [...turns, { question: reply.question, answer: value.trim() }]
        : turns;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError("");
    try {
      const input = { ...base, idea: idea.trim(), turns: history, finish };
      let result: Reply;
      if (ai) {
        const res = await fetch("/api/grill", {
          method: "POST",
          headers: { "X-Board": "1", "Content-Type": "application/json" },
          body: JSON.stringify(input),
          signal: controller.signal,
        });
        if (!res.ok) throw Error();
        result = await res.json();
      } else result = guided(base, input.idea, history, finish);
      if (controller.signal.aborted) return;
      if (reply) setPast([...past, reply]);
      setTurns(history);
      setAnswer("");
      setReply({
        ...result,
        ready: result.ready || finish || history.length === 8,
      });
      ref.current?.scrollTo(0, 0);
    } catch {
      if (!controller.signal.aborted)
        setError(
          "Astra не получила ответ. Проверьте подключение и повторите шаг.",
        );
    } finally {
      if (pending.current === controller) setBusy(false);
    }
  }
  function back() {
    setError("");
    setReply(past.at(-1));
    setPast(past.slice(0, -1));
    if (turns.length === past.length) {
      setAnswer(turns.at(-1)?.answer || "");
      setTurns(turns.slice(0, -1));
    }
  }
  function apply() {
    if (!form.current || !reply) return;
    const fields = {
      title: reply.title,
      g: reply.goal,
      criteria: reply.criteria.join("\n"),
      limit: reply.constraints,
    };
    for (const [name, value] of Object.entries(fields)) {
      const field = form.current.elements.namedItem(name) as HTMLInputElement;
      field.value = value;
    }
    ref.current?.close();
    form.current.querySelector("input")?.focus();
  }
  return (
    <>
      <div className="grill-entry">
        <div>
          {avatar}
          <div>
            <b>Разобрать задачу с Astra</b>
            <small>От идеи до критериев приёмки</small>
          </div>
        </div>
        <button
          type="button"
          className="primary"
          onClick={(e) => start(e.currentTarget.form!)}
        >
          <Sparkles />
          Tackle the task
        </button>
      </div>
      <dialog
        aria-label="Интервью с Astra"
        ref={ref}
        onClose={() => {
          pending.current?.abort();
          setBusy(false);
        }}
        className="grill"
        onKeyDown={(e) => {
          if (e.key === "Enter" && e.target instanceof HTMLInputElement)
            e.preventDefault();
        }}
      >
        <div className="row">
          <span>{avatar} Astra · Grill me</span>
          <button
            type="button"
            aria-label="Закрыть"
            onClick={() => ref.current?.close()}
          >
            <X />
          </button>
        </div>
        <small>
          {ai
            ? "OpenAI · Идея, поля задачи и ответы отправятся модели. Не вводите секреты."
            : "Демо · Вопросы по шаблону, без вызова модели"}
        </small>
        <fieldset disabled={busy}>
          {!reply ? (
            <>
              <h2>Что хочешь сделать?</h2>
              <textarea
                aria-label="Идея"
                maxLength={500}
                placeholder="Например, разобраться, почему заявки дублируются…"
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
              />
              <button
                type="button"
                className="primary"
                disabled={!idea.trim()}
                onClick={() => next()}
              >
                Начать интервью <ArrowRight />
              </button>
            </>
          ) : reply.ready ? (
            <>
              <h2>Черновик задачи</h2>
              {(["title", "goal", "constraints", "criteria"] as const).map(
                (field, i) => (
                  <label key={field}>
                    {
                      ["Заголовок", "Цель", "Ограничения", "Критерии приёмки"][
                        i
                      ]
                    }
                    <textarea
                      value={
                        field === "criteria"
                          ? reply.criteria.join("\n")
                          : reply[field]
                      }
                      onChange={(e) =>
                        setReply({
                          ...reply,
                          [field]:
                            field === "criteria"
                              ? e.target.value.split("\n")
                              : e.target.value,
                        })
                      }
                    />
                  </label>
                ),
              )}
              {reply.goal.length > 500 && <p>Сократи цель до 500 символов.</p>}
              <button
                type="button"
                className="primary"
                disabled={
                  !reply.title.trim() ||
                  reply.title.length > 100 ||
                  !reply.goal.trim() ||
                  reply.goal.length > 500
                }
                onClick={apply}
              >
                Перенести в форму <ArrowRight />
              </button>
            </>
          ) : (
            <>
              <p>
                Вопрос {turns.length + 1} · {base?.agent}
              </p>
              <h2>{reply.question}</h2>
              <p>{reply.why}</p>
              <button
                type="button"
                className="suggest"
                onClick={() => setAnswer(reply.recommendation)}
              >
                <b>Подставить ответ Astra</b>
                {reply.recommendation}
              </button>
              <textarea
                aria-label="Свой ответ"
                maxLength={500}
                placeholder="Ответь своими словами или уточни рекомендацию…"
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
              />
              <div className="row">
                <button type="button" onClick={() => next(answer, true)}>
                  Собрать черновик
                </button>
                <button
                  type="button"
                  className="primary"
                  disabled={!answer.trim()}
                  onClick={() => next(answer)}
                >
                  Дальше <ArrowRight />
                </button>
              </div>
            </>
          )}
          {reply && (
            <button type="button" onClick={back}>
              <Undo2 />
              Назад
            </button>
          )}
        </fieldset>
        {busy && <p role="status">Astra обдумывает ответ…</p>}
        {error && <p role="alert">{error}</p>}
        {turns.length > 0 && (
          <details>
            <summary>Ответы · {turns.length}</summary>
            {turns.map((t, i) => (
              <p key={i}>
                <b>{t.question}</b>
                <br />
                {t.answer}
              </p>
            ))}
          </details>
        )}
      </dialog>
    </>
  );
}
