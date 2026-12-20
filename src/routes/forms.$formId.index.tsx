import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Eye, FileText, GitBranch, ListOrdered, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";
import { SegmentedToggle } from "@/client/components/SegmentedToggle";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/client/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/client/components/ui/dropdown-menu";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { Switch } from "@/client/components/ui/switch";
import { Textarea } from "@/client/components/ui/textarea";
import { EndingEditor } from "@/client/builder/EndingEditor";
import { QuestionEditor } from "@/client/builder/QuestionEditor";
import { useFormSaver } from "@/client/builder/useFormSaver";
import { Runner } from "@/client/respond/Runner";
import { ThemeScope } from "@/client/respond/Theme";
import {
  QUESTION_TYPES,
  QUESTION_TYPE_LABELS,
  blankEnding,
  blankQuestion,
  type Ending,
  type FormDefinition,
  type Question,
} from "@/lib/form";

export const Route = createFileRoute("/forms/$formId/")({
  component: BuilderPage,
});

const parent = getRouteApi("/forms/$formId");

type Editing =
  | { kind: "question"; question: Question; isNew: boolean }
  | { kind: "ending"; ending: Ending; isNew: boolean }
  | { kind: "delete-question"; question: Question }
  | { kind: "preview" };

/** `{{answer:id}}` as the question's title, so placeholders read in the list. */
function readable(text: string, definition: FormDefinition) {
  return text.replace(/\{\{\s*answer:([a-z0-9]+)\s*\}\}/g, (_, id: string) => {
    const q = definition.questions.find((x) => x.id === id);
    return q ? `[${q.title}]` : "[deleted question]";
  });
}

function BuilderPage() {
  const form = parent.useLoaderData()!;
  const { definition, commit, state } = useFormSaver(form.id, form.definition);
  const [editing, setEditing] = useState<Editing | null>(null);
  const readOnly = !form.canEdit;

  function move(index: number, by: number) {
    const questions = [...definition.questions];
    const [item] = questions.splice(index, 1);
    questions.splice(index + by, 0, item!);
    // Jumps must point forward and conditions backward; drop rules a move breaks.
    const order = new Map(questions.map((q, i) => [q.id, i]));
    const rules = Object.fromEntries(
      Object.entries(definition.rules).map(([id, list]) => [
        id,
        list.filter(
          (r) =>
            r.conditions.every((c) => order.get(c.questionId)! <= order.get(id)!) &&
            (!r.jumpTo.startsWith("q:") || order.get(r.jumpTo.slice(2))! > order.get(id)!),
        ),
      ]),
    );
    commit({ ...definition, questions, rules });
  }

  function removeQuestion(id: string) {
    const rules: FormDefinition["rules"] = {};
    for (const [qid, list] of Object.entries(definition.rules)) {
      if (qid === id) continue;
      rules[qid] = list.filter((r) => r.jumpTo !== `q:${id}` && r.conditions.every((c) => c.questionId !== id));
    }
    commit({ ...definition, questions: definition.questions.filter((q) => q.id !== id), rules });
  }

  function removeEnding(id: string) {
    const rules = Object.fromEntries(
      Object.entries(definition.rules).map(([qid, list]) => [qid, list.filter((r) => r.jumpTo !== `e:${id}`)]),
    );
    commit({ ...definition, endings: definition.endings.filter((e) => e.id !== id), rules });
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-muted-foreground" data-testid="save-state">
          {state === "saving" ? "Saving…" : state === "error" ? "Not saved" : "Saved"}
        </span>
        <div className="flex items-center gap-2">
          <fieldset disabled={readOnly} data-testid="layout">
            <SegmentedToggle
              showLabels
              value={definition.layout}
              onChange={(layout) => commit({ ...definition, layout })}
              items={[
                { value: "steps", label: "Steps", icon: <ListOrdered /> },
                { value: "page", label: "Single page", icon: <FileText /> },
              ]}
            />
          </fieldset>
          <Button variant="outline" onClick={() => setEditing({ kind: "preview" })} data-testid="preview">
            <Eye /> Preview
          </Button>
        </div>
      </div>
      {readOnly ? (
        <Alert>
          <AlertDescription>This form belongs to another member. You can look but not change it.</AlertDescription>
        </Alert>
      ) : null}

      <fieldset disabled={readOnly} className="min-w-0 space-y-8">
        <WelcomeCard definition={definition} commit={commit} />

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Questions</h2>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button size="sm" disabled={readOnly} data-testid="add-question" />}>
                <Plus /> Add question
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-auto min-w-44">
                {QUESTION_TYPES.map((type) => (
                  <DropdownMenuItem
                    key={type}
                    onClick={() => setEditing({ kind: "question", question: blankQuestion(type), isNew: true })}
                  >
                    {QUESTION_TYPE_LABELS[type]}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          {definition.questions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No questions yet. Add one to start.</p>
          ) : (
            <ol className="space-y-2" data-testid="question-list">
              {definition.questions.map((q, i) => {
                const ruleCount = definition.rules[q.id]?.length ?? 0;
                return (
                  <li key={q.id} data-testid="question-item">
                    <Card size="sm">
                      <CardContent className="flex items-start gap-3">
                        <span className="pt-0.5 text-sm text-muted-foreground tabular-nums">{i + 1}</span>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="font-medium break-words" data-testid="question-title">
                            {readable(q.title, definition)}
                          </p>
                          <div className="flex flex-wrap gap-1">
                            <Badge variant="secondary">{QUESTION_TYPE_LABELS[q.type]}</Badge>
                            {q.required ? <Badge variant="outline">Required</Badge> : null}
                            {ruleCount ? (
                              <Badge variant="info">
                                <GitBranch /> {ruleCount} {ruleCount === 1 ? "rule" : "rules"}
                              </Badge>
                            ) : null}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center">
                          <Button variant="ghost" size="icon-sm" aria-label={`Move ${q.title} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                            <ArrowUp />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Move ${q.title} down`}
                            disabled={i === definition.questions.length - 1}
                            onClick={() => move(i, 1)}
                          >
                            <ArrowDown />
                          </Button>
                          <Button variant="ghost" size="icon-sm" aria-label={`Edit ${q.title}`} onClick={() => setEditing({ kind: "question", question: q, isNew: false })}>
                            <Pencil />
                          </Button>
                          <Button variant="ghost" size="icon-sm" aria-label={`Delete ${q.title}`} onClick={() => setEditing({ kind: "delete-question", question: q })}>
                            <Trash2 />
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Endings</h2>
            <Button
              size="sm"
              variant="outline"
              data-testid="add-ending"
              onClick={() => setEditing({ kind: "ending", ending: blankEnding("Thanks!"), isNew: true })}
            >
              <Plus /> Add ending
            </Button>
          </div>
          <ul className="space-y-2">
            {definition.endings.map((e) => (
              <li key={e.id} data-testid="ending-item">
                <Card size="sm">
                  <CardContent className="flex items-start gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="font-medium break-words">{readable(e.title, definition)}</p>
                      <div className="flex flex-wrap gap-1 text-xs text-muted-foreground">
                        {e.minScore !== null || e.maxScore !== null ? (
                          <Badge variant="outline">
                            Score {e.minScore ?? "…"} to {e.maxScore ?? "…"}
                          </Badge>
                        ) : null}
                        {e.redirectUrl ? <Badge variant="outline">Redirects</Badge> : null}
                      </div>
                    </div>
                    <Button variant="ghost" size="icon-sm" aria-label={`Edit ending ${e.title}`} onClick={() => setEditing({ kind: "ending", ending: e, isNew: false })}>
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete ending ${e.title}`}
                      disabled={definition.endings.length <= 1}
                      onClick={() => removeEnding(e.id)}
                    >
                      <Trash2 />
                    </Button>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      </fieldset>

      {editing?.kind === "question" ? (
        <QuestionEditor
          definition={definition}
          question={editing.question}
          isNew={editing.isNew}
          onClose={() => setEditing(null)}
          onSave={(question, rules) => {
            const questions = editing.isNew
              ? [...definition.questions, question]
              : definition.questions.map((q) => (q.id === question.id ? question : q));
            const problem = commit({ ...definition, questions, rules: { ...definition.rules, [question.id]: rules } });
            if (!problem) setEditing(null);
            return problem;
          }}
        />
      ) : null}
      {editing?.kind === "ending" ? (
        <EndingEditor
          definition={definition}
          ending={editing.ending}
          isNew={editing.isNew}
          onClose={() => setEditing(null)}
          onSave={(ending) => {
            const endings = editing.isNew
              ? [...definition.endings, ending]
              : definition.endings.map((e) => (e.id === ending.id ? ending : e));
            const problem = commit({ ...definition, endings });
            if (!problem) setEditing(null);
            return problem;
          }}
        />
      ) : null}
      {editing?.kind === "delete-question" ? (
        <ConfirmDialog
          title={`Delete “${editing.question.title}”?`}
          confirmLabel="Delete"
          destructive
          onClose={() => setEditing(null)}
          onConfirm={() => {
            removeQuestion(editing.question.id);
            setEditing(null);
          }}
        >
          Rules that use it are removed too.
        </ConfirmDialog>
      ) : null}
      {editing?.kind === "preview" ? (
        <Dialog open onOpenChange={(open) => !open && setEditing(null)}>
          <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Preview</DialogTitle>
            </DialogHeader>
            <ThemeScope theme={definition.theme}>
              <Runner definition={definition} />
            </ThemeScope>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}

function WelcomeCard({
  definition,
  commit,
}: {
  definition: FormDefinition;
  commit: (next: FormDefinition) => string | null;
}) {
  const [welcome, setWelcome] = useState(definition.welcome);
  const save = (next = welcome) => {
    if (JSON.stringify(next) !== JSON.stringify(definition.welcome)) commit({ ...definition, welcome: next });
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>Welcome screen</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-2">
          <Switch
            id="welcome-enabled"
            checked={welcome.enabled}
            onCheckedChange={(enabled) => {
              const next = { ...welcome, enabled };
              setWelcome(next);
              save(next);
            }}
          />
          <Label htmlFor="welcome-enabled">Show before the first question</Label>
        </div>
        {welcome.enabled ? (
          <>
            <div className="grid gap-2">
              <Label htmlFor="welcome-title">Title</Label>
              <Input
                id="welcome-title"
                value={welcome.title}
                maxLength={500}
                onChange={(e) => setWelcome({ ...welcome, title: e.target.value })}
                onBlur={() => save()}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="welcome-body">Text</Label>
              <Textarea
                id="welcome-body"
                rows={2}
                value={welcome.body}
                maxLength={2000}
                onChange={(e) => setWelcome({ ...welcome, body: e.target.value })}
                onBlur={() => save()}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="welcome-button">Button</Label>
              <Input
                id="welcome-button"
                className="max-w-48"
                value={welcome.buttonLabel}
                maxLength={40}
                onChange={(e) => setWelcome({ ...welcome, buttonLabel: e.target.value })}
                onBlur={() => save()}
              />
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
