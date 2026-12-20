import { ArrowLeft, ArrowRight, Check, Star } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "cn";
import { Button } from "@/client/components/ui/button";
import { Card, CardContent } from "@/client/components/ui/card";
import { Input } from "@/client/components/ui/input";
import { Progress } from "@/client/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import { Textarea } from "@/client/components/ui/textarea";
import type { AnswerValue, Answers, FormDefinition, Question } from "@/lib/form";
import { answerError, chooseEnding, nextStep, recall, walk } from "@/lib/logic";

type Screen =
  | { kind: "welcome" }
  | { kind: "question"; index: number }
  | { kind: "ending"; endingId: string | null; score: number }
  | { kind: "closed"; message: string };

export function Runner({
  definition,
  slug,
  hidden = {},
  onePerBrowser = false,
  onEvent,
}: {
  definition: FormDefinition;
  /** Absent in the builder's preview, which saves nothing. */
  slug?: string;
  hidden?: Record<string, string>;
  onePerBrowser?: boolean;
  /** form_start when the first question shows, form_submit once saved. */
  onEvent?: (name: "form_start" | "form_submit", props: Record<string, string | number>) => void;
}) {
  const live = slug !== undefined;
  // On one page the welcome is the page's heading, not a screen of its own.
  const pageMode = definition.layout === "page";
  const first: Screen = definition.welcome.enabled && !(pageMode && definition.questions.length)
    ? { kind: "welcome" }
    : definition.questions.length
      ? { kind: "question", index: 0 }
      : { kind: "ending", endingId: null, score: 0 };
  const [screen, setScreen] = useState<Screen>(first);
  const [history, setHistory] = useState<number[]>([]);
  const [answers, setAnswers] = useState<Answers>({});
  const [error, setError] = useState<string | null>(null);
  const [pageErrors, setPageErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const startedAt = useRef(Date.now());

  useEffect(() => {
    if (!live) return;
    if (onePerBrowser && localStorage.getItem(doneKey(slug))) {
      setScreen({ kind: "closed", message: "You already responded to this form." });
    }
    // Visits are OpenAnalytics' to count (the page loads its script).
  }, [live, slug, onePerBrowser]);

  const score = useMemo(() => walk(definition, answers).score, [definition, answers]);
  const fill = (text: string, at = score) => recall(text, { answers, hidden, score: at });

  const finish = useCallback(
    async (jumpEnding: string | null) => {
      if (!live) {
        const local = walk(definition, answers);
        const ending = chooseEnding(definition, local.score, jumpEnding);
        setScreen({ kind: "ending", endingId: ending?.id ?? null, score: local.score });
        return;
      }
      setSubmitting(true);
      try {
        const answer = await fetch(`/f/${slug}/submit`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            answers,
            hidden,
            durationMs: Date.now() - startedAt.current,
            browserKey: onePerBrowser ? browserKey() : undefined,
          }),
        });
        const body = (await answer.json().catch(() => ({}))) as {
          id?: string;
          endingId?: string | null;
          score?: number;
          error?: string;
          errors?: Record<string, string>;
        };
        if (answer.status === 201) {
          if (onePerBrowser) localStorage.setItem(doneKey(slug), "1");
          const ending = definition.endings.find((e) => e.id === body.endingId);
          onEvent?.("form_submit", {
            response_id: body.id ?? "",
            score: body.score ?? 0,
            ...(ending ? { ending: ending.title.slice(0, 120) } : {}),
          });
          if (ending?.redirectUrl) {
            // A moment for the event to leave before the page does.
            const target = ending.redirectUrl;
            window.setTimeout(() => window.location.assign(target), onEvent ? 400 : 0);
            return;
          }
          setScreen({ kind: "ending", endingId: body.endingId ?? null, score: body.score ?? 0 });
        } else if (answer.status === 422 && body.errors && pageMode) {
          setPageErrors(body.errors);
          scrollToQuestion(Object.keys(body.errors)[0]);
        } else if (answer.status === 422 && body.errors) {
          const index = definition.questions.findIndex((q) => body.errors![q.id]);
          if (index >= 0) {
            setScreen({ kind: "question", index });
            setError(body.errors[definition.questions[index]!.id]!);
          }
        } else if (answer.status === 409) {
          setScreen({ kind: "closed", message: "You already responded to this form." });
        } else if (answer.status === 410 || answer.status === 404) {
          setScreen({ kind: "closed", message: "This form is closed." });
        } else {
          setError(body.error ?? "Your answers weren't sent. Try again.");
        }
      } catch {
        setError("Your answers weren't sent. Try again.");
      } finally {
        setSubmitting(false);
      }
    },
    [live, slug, definition, answers, hidden, onePerBrowser, onEvent, pageMode],
  );

  const started = useRef(false);
  useEffect(() => {
    if (!live || started.current || screen.kind !== "question") return;
    // On one page the form starts with the first answer, not on arrival.
    if (pageMode && !Object.keys(answers).length) return;
    started.current = true;
    onEvent?.("form_start", {});
  }, [live, screen.kind, onEvent, pageMode, answers]);

  const next = useCallback(() => {
    if (submitting) return;
    if (screen.kind === "welcome") {
      setScreen(
        definition.questions.length ? { kind: "question", index: 0 } : { kind: "ending", endingId: null, score: 0 },
      );
      if (!definition.questions.length) void finish(null);
      return;
    }
    if (screen.kind !== "question") return;
    const question = definition.questions[screen.index]!;
    const problem = answerError(question, answers[question.id]);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    const step = nextStep(definition, screen.index, answers);
    if (step.kind === "question") {
      setHistory((h) => [...h, screen.index]);
      setScreen({ kind: "question", index: step.index });
    } else {
      void finish(step.endingId);
    }
  }, [screen, definition, answers, finish, submitting]);

  const back = () => {
    setError(null);
    const previous = history.at(-1);
    if (previous === undefined) {
      if (definition.welcome.enabled) setScreen({ kind: "welcome" });
      return;
    }
    setHistory((h) => h.slice(0, -1));
    setScreen({ kind: "question", index: previous });
  };

  useEffect(() => {
    // A page form sends only from its button.
    if (pageMode) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("[role=option], [role=listbox], [role=combobox], a")) return;
      const button = target?.closest("button");
      if (button && !button.hasAttribute("data-choice")) return;
      if (target?.tagName === "TEXTAREA" && !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, pageMode]);

  const visible = pageMode ? walk(definition, answers).path : [];
  const setAnswer = (id: string, value: AnswerValue | undefined) =>
    setAnswers((a) => {
      const copy = { ...a };
      if (value === undefined) delete copy[id];
      else copy[id] = value;
      return copy;
    });
  const submitPage = () => {
    if (submitting) return;
    const shown = definition.questions.filter((q) => visible.includes(q.id));
    const problems: Record<string, string> = {};
    for (const question of shown) {
      const problem = answerError(question, answers[question.id]);
      if (problem) problems[question.id] = problem;
    }
    setPageErrors(problems);
    setError(null);
    const firstProblem = shown.find((q) => problems[q.id]);
    if (firstProblem) return scrollToQuestion(firstProblem.id);
    void finish(walk(definition, answers).endingId);
  };

  const total = definition.questions.length;
  const progress =
    screen.kind === "question" ? Math.round((screen.index / Math.max(total, 1)) * 100) : screen.kind === "ending" ? 100 : 0;

  return (
    <div className="space-y-6" data-testid="runner">
      {!pageMode && (screen.kind === "question" || screen.kind === "ending") ? (
        <Progress value={progress} aria-label="Progress" />
      ) : null}
      <Card>
        <CardContent className="space-y-6 py-6">
          {screen.kind === "welcome" ? (
            <div className="space-y-4" data-testid="welcome-screen">
              <h2 className="text-2xl font-semibold tracking-tight">{fill(definition.welcome.title)}</h2>
              {definition.welcome.body ? (
                <p className="whitespace-pre-line text-muted-foreground">{fill(definition.welcome.body)}</p>
              ) : null}
              <Button onClick={next} data-testid="start" data-fb="submit">
                {definition.welcome.buttonLabel || "Start"}
              </Button>
            </div>
          ) : null}

          {pageMode && screen.kind === "question" ? (
            <div className="space-y-8" data-testid="page-form">
              {definition.welcome.enabled && (definition.welcome.title || definition.welcome.body) ? (
                <div className="space-y-2">
                  {definition.welcome.title ? (
                    <h2 className="text-2xl font-semibold tracking-tight">{fill(definition.welcome.title)}</h2>
                  ) : null}
                  {definition.welcome.body ? (
                    <p className="whitespace-pre-line text-muted-foreground">{fill(definition.welcome.body)}</p>
                  ) : null}
                </div>
              ) : null}
              {definition.questions
                .filter((q) => visible.includes(q.id))
                .map((question, i) => (
                  <QuestionScreen
                    key={question.id}
                    autoFocus={false}
                    number={i + 1}
                    question={question}
                    title={fill(question.title)}
                    description={fill(question.description)}
                    value={answers[question.id]}
                    error={pageErrors[question.id] ?? null}
                    onChange={(value) => {
                      setPageErrors(({ [question.id]: _, ...rest }) => rest);
                      setAnswer(question.id, value);
                    }}
                  />
                ))}
              <div className="space-y-2">
                <Button className="w-full sm:w-auto" onClick={submitPage} pending={submitting} data-testid="submit-page" data-fb="submit">
                  {submitLabel(definition)}
                </Button>
                {error ? (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          {!pageMode && screen.kind === "question" ? (
            <QuestionScreen
              key={definition.questions[screen.index]!.id}
              number={screen.index + 1}
              question={definition.questions[screen.index]!}
              title={fill(definition.questions[screen.index]!.title)}
              description={fill(definition.questions[screen.index]!.description)}
              value={answers[definition.questions[screen.index]!.id]}
              error={error}
              onChange={(value) => {
                setError(null);
                const id = definition.questions[screen.index]!.id;
                setAnswers((a) => {
                  const copy = { ...a };
                  if (value === undefined) delete copy[id];
                  else copy[id] = value;
                  return copy;
                });
              }}
            />
          ) : null}

          {screen.kind === "ending"
            ? (() => {
                const ending = definition.endings.find((e) => e.id === screen.endingId) ?? definition.endings[0];
                return (
                  <div className="space-y-3" data-testid="ending-screen">
                    <h2 className="text-2xl font-semibold tracking-tight">
                      {ending ? fill(ending.title, screen.score) : "Thanks!"}
                    </h2>
                    {ending?.body ? (
                      <p className="whitespace-pre-line text-muted-foreground">{fill(ending.body, screen.score)}</p>
                    ) : null}
                    {!live && ending?.redirectUrl ? (
                      <p className="text-sm text-muted-foreground">Then goes to {ending.redirectUrl}</p>
                    ) : null}
                  </div>
                );
              })()
            : null}

          {screen.kind === "closed" ? (
            <p className="text-lg font-medium" data-testid="closed-message">
              {screen.message}
            </p>
          ) : null}

          {!pageMode && screen.kind === "question" ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={back} aria-label="Back" disabled={!history.length && !definition.welcome.enabled}>
                <ArrowLeft />
              </Button>
              <Button onClick={next} pending={submitting} data-testid="next" data-fb="submit">
                {nextStep(definition, screen.index, answers).kind === "ending" ? "Submit" : "Next"}
                <ArrowRight />
              </Button>
              <span className="text-xs text-muted-foreground">or press Enter</span>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

/** "Enviar" for a form whose ending speaks Portuguese, else "Submit". */
function submitLabel(definition: FormDefinition) {
  return /obrigad|enviar|resposta/i.test(definition.endings[0]?.title ?? "") ? "Enviar" : "Submit";
}

function scrollToQuestion(id: string | undefined) {
  if (!id) return;
  document.querySelector(`[data-question-id="${CSS.escape(id)}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
}

function doneKey(slug: string) {
  return `responded:${slug}`;
}

function browserKey(): string {
  let key = localStorage.getItem("respondent-key");
  if (!key) {
    key = crypto.randomUUID();
    localStorage.setItem("respondent-key", key);
  }
  return key;
}

function QuestionScreen({
  number,
  question,
  title,
  description,
  value,
  error,
  onChange,
  autoFocus = true,
}: {
  autoFocus?: boolean;
  number: number;
  question: Question;
  title: string;
  description: string;
  value: AnswerValue | undefined;
  error: string | null;
  onChange: (value: AnswerValue | undefined) => void;
}) {
  const inputId = `answer-${question.id}`;
  return (
    <div className="space-y-4" data-testid="question-screen" data-question-id={question.id}>
      <div className="space-y-1">
        <label htmlFor={inputId} className="block text-xl font-medium" data-fb="label">
          <span className="mr-2 text-muted-foreground">{number}.</span>
          {title}
          {question.required ? <span className="text-destructive"> *</span> : null}
        </label>
        {description ? <p className="whitespace-pre-line text-muted-foreground">{description}</p> : null}
      </div>
      <AnswerInput id={inputId} question={question} value={value} onChange={onChange} autoFocus={autoFocus} />
      {error ? (
        <p role="alert" className="text-sm text-destructive" data-testid="answer-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function AnswerInput({
  id,
  question,
  value,
  onChange,
  autoFocus,
}: {
  id: string;
  question: Question;
  value: AnswerValue | undefined;
  onChange: (value: AnswerValue | undefined) => void;
  autoFocus: boolean;
}) {
  const text = typeof value === "string" ? value : typeof value === "number" ? String(value) : "";
  const setText = (next: string) => onChange(next === "" ? undefined : next);
  switch (question.type) {
    case "statement":
      return null;
    case "short_text":
      return <Input id={id} autoFocus={autoFocus} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} />;
    case "email":
      return <Input id={id} autoFocus={autoFocus} type="email" value={text} onChange={(e) => setText(e.target.value)} />;
    case "phone":
      return (
        <Input
          id={id}
          autoFocus={autoFocus}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="(79) 99999-9999"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={30}
        />
      );
    case "date":
      return <Input id={id} autoFocus={autoFocus} type="date" value={text} onChange={(e) => setText(e.target.value)} />;
    case "long_text":
      return <Textarea id={id} autoFocus={autoFocus} rows={4} value={text} onChange={(e) => setText(e.target.value)} />;
    case "number":
      return (
        <Input
          id={id}
          autoFocus={autoFocus}
          type="number"
          inputMode="decimal"
          min={question.min ?? undefined}
          max={question.max ?? undefined}
          value={text}
          onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
        />
      );
    case "yes_no":
      return (
        <div className="flex gap-2" role="group" aria-label={question.title}>
          {[true, false].map((option) => (
            <ChoiceButton key={String(option)} selected={value === option} onClick={() => onChange(option)}>
              {option ? "Yes" : "No"}
            </ChoiceButton>
          ))}
        </div>
      );
    case "dropdown":
      return (
        <Select
          items={question.choices.map((c) => ({ value: c.label, label: c.label }))}
          value={typeof value === "string" ? value : null}
          onValueChange={(next) => onChange(next ?? undefined)}
        >
          <SelectTrigger id={id} className="w-full sm:w-80" aria-label={question.title}>
            <SelectValue placeholder="Choose…" />
          </SelectTrigger>
          <SelectContent>
            {question.choices.map((c) => (
              <SelectItem key={c.id} value={c.label}>
                {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    case "rating":
      return (
        <div className="flex flex-wrap gap-1" role="group" aria-label={question.title}>
          {Array.from({ length: question.steps }, (_, i) => i + 1).map((n) => (
            <Button
              key={n}
              variant="ghost"
              size="icon"
              aria-label={`${n} of ${question.steps}`}
              aria-pressed={value === n}
              data-choice=""
              onClick={() => onChange(n)}
            >
              <Star className={cn("size-6", typeof value === "number" && n <= value ? "fill-primary text-primary" : "text-muted-foreground")} />
            </Button>
          ))}
        </div>
      );
    case "opinion_scale": {
      const points = Array.from(
        { length: question.scaleEnd - question.scaleStart + 1 },
        (_, i) => question.scaleStart + i,
      );
      return (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1" role="group" aria-label={question.title}>
            {points.map((n) => (
              <ChoiceButton key={n} selected={value === n} onClick={() => onChange(n)} className="w-10 justify-center">
                {n}
              </ChoiceButton>
            ))}
          </div>
          {question.leftLabel || question.rightLabel ? (
            <div className="flex justify-between text-sm text-muted-foreground">
              <span>{question.leftLabel}</span>
              <span>{question.rightLabel}</span>
            </div>
          ) : null}
        </div>
      );
    }
    case "multiple_choice":
      return <ChoiceList question={question} value={Array.isArray(value) ? value : []} onChange={onChange} />;
  }
}

function ChoiceList({
  question,
  value,
  onChange,
}: {
  question: Question;
  value: string[];
  onChange: (value: AnswerValue | undefined) => void;
}) {
  const labels = new Set(question.choices.map((c) => c.label));
  const other = value.find((v) => !labels.has(v));
  const [otherOpen, setOtherOpen] = useState(other !== undefined);
  const set = (next: string[]) => onChange(next.length ? next : undefined);
  const toggle = (label: string) => {
    if (!question.multiple) {
      setOtherOpen(false);
      return set(value.includes(label) ? [] : [label]);
    }
    set(value.includes(label) ? value.filter((v) => v !== label) : [...value, label]);
  };
  return (
    <div className="flex max-w-md flex-col gap-2" role="group" aria-label={question.title}>
      {question.multiple ? <p className="text-sm text-muted-foreground">Choose as many as you like</p> : null}
      {question.choices.map((choice, i) => (
        <ChoiceButton key={choice.id} selected={value.includes(choice.label)} onClick={() => toggle(choice.label)}>
          <span className="mr-2 inline-flex size-5 items-center justify-center rounded border border-border text-xs">
            {String.fromCharCode(65 + (i % 26))}
          </span>
          {choice.label}
        </ChoiceButton>
      ))}
      {question.allowOther ? (
        otherOpen ? (
          <Input
            autoFocus
            aria-label="Other"
            placeholder="Other"
            value={other ?? ""}
            onChange={(e) => {
              const rest = question.multiple ? value.filter((v) => labels.has(v)) : [];
              set(e.target.value ? [...rest, e.target.value] : rest);
            }}
          />
        ) : (
          <ChoiceButton
            selected={false}
            onClick={() => {
              setOtherOpen(true);
              if (!question.multiple) set([]);
            }}
          >
            Other
          </ChoiceButton>
        )
      ) : null}
    </div>
  );
}

function ChoiceButton({
  selected,
  onClick,
  className,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      variant={selected ? "default" : "outline"}
      aria-pressed={selected}
      data-choice=""
      data-fb="choice"
      onClick={onClick}
      className={cn("justify-start", className)}
    >
      {children}
      {selected ? <Check className="ml-auto" /> : null}
    </Button>
  );
}
