import { Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { SimpleSelect } from "@/client/components/SimpleSelect";
import { Button } from "@/client/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { Separator } from "@/client/components/ui/separator";
import { Switch } from "@/client/components/ui/switch";
import { Textarea } from "@/client/components/ui/textarea";
import {
  OPERATORS,
  OPERATOR_LABELS,
  QUESTION_TYPES,
  QUESTION_TYPE_LABELS,
  newId,
  type FormDefinition,
  type Question,
  type Rule,
} from "@/lib/form";
import { RecallMenu } from "./RecallMenu";

const intOrNull = (value: string) => (value.trim() === "" ? null : Number(value));

export function QuestionEditor({
  definition,
  question: initial,
  isNew,
  onSave,
  onClose,
}: {
  definition: FormDefinition;
  question: Question;
  isNew: boolean;
  /** Returns a problem to show, or null once saved. */
  onSave: (question: Question, rules: Rule[]) => string | null;
  onClose: () => void;
}) {
  const [q, setQ] = useState<Question>(initial);
  const [rules, setRules] = useState<Rule[]>(definition.rules[initial.id] ?? []);
  const [problem, setProblem] = useState<string | null>(null);
  const set = (change: Partial<Question>) => setQ((current) => ({ ...current, ...change }));

  const position = isNew ? definition.questions.length : definition.questions.findIndex((x) => x.id === q.id);
  const earlier = definition.questions.slice(0, position);
  const later = definition.questions.slice(position + 1);
  const hasChoices = q.type === "multiple_choice" || q.type === "dropdown";

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isNew ? "Add question" : "Edit question"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4" data-testid="question-editor">
          <div className="grid gap-2">
            <Label>Type</Label>
            <SimpleSelect
              label="Question type"
              testId="question-type"
              value={q.type}
              items={QUESTION_TYPES.map((t) => ({ value: t, label: QUESTION_TYPE_LABELS[t] }))}
              onChange={(type) =>
                set({
                  type,
                  choices:
                    (type === "multiple_choice" || type === "dropdown") && q.choices.length === 0
                      ? [
                          { id: newId(), label: "Option 1", points: 0 },
                          { id: newId(), label: "Option 2", points: 0 },
                        ]
                      : q.choices,
                })
              }
            />
          </div>
          <div className="grid gap-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="q-title">Question</Label>
              <RecallMenu
                definition={definition}
                before={earlier}
                onPick={(token) => set({ title: `${q.title} ${token}`.trim() })}
              />
            </div>
            <Input id="q-title" value={q.title} maxLength={500} onChange={(e) => set({ title: e.target.value })} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="q-description">Description</Label>
            <Textarea
              id="q-description"
              rows={2}
              value={q.description}
              maxLength={1000}
              onChange={(e) => set({ description: e.target.value })}
            />
          </div>
          {q.type !== "statement" ? (
            <div className="flex items-center gap-2">
              <Switch id="q-required" checked={q.required} onCheckedChange={(required) => set({ required })} />
              <Label htmlFor="q-required">Required</Label>
            </div>
          ) : null}

          {hasChoices ? (
            <div className="space-y-2">
              <div className="grid grid-cols-[1fr_6rem_auto] items-center gap-2 text-sm text-muted-foreground">
                <span>Options</span>
                <span>Points</span>
                <span className="w-8" />
              </div>
              {q.choices.map((choice, i) => (
                <div key={choice.id} className="grid grid-cols-[1fr_6rem_auto] items-center gap-2">
                  <Input
                    aria-label={`Option ${i + 1}`}
                    value={choice.label}
                    maxLength={200}
                    onChange={(e) =>
                      set({ choices: q.choices.map((c) => (c.id === choice.id ? { ...c, label: e.target.value } : c)) })
                    }
                  />
                  <Input
                    aria-label={`Points for option ${i + 1}`}
                    type="number"
                    value={String(choice.points)}
                    onChange={(e) =>
                      set({
                        choices: q.choices.map((c) =>
                          c.id === choice.id ? { ...c, points: Math.trunc(Number(e.target.value) || 0) } : c,
                        ),
                      })
                    }
                  />
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove option ${i + 1}`}
                    disabled={q.choices.length <= 1}
                    onClick={() => set({ choices: q.choices.filter((c) => c.id !== choice.id) })}
                  >
                    <X />
                  </Button>
                </div>
              ))}
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  set({ choices: [...q.choices, { id: newId(), label: `Option ${q.choices.length + 1}`, points: 0 }] })
                }
              >
                <Plus /> Add option
              </Button>
              {q.type === "multiple_choice" ? (
                <div className="flex flex-wrap gap-6 pt-2">
                  <div className="flex items-center gap-2">
                    <Switch id="q-multiple" checked={q.multiple} onCheckedChange={(multiple) => set({ multiple })} />
                    <Label htmlFor="q-multiple">Allow more than one</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch id="q-other" checked={q.allowOther} onCheckedChange={(allowOther) => set({ allowOther })} />
                    <Label htmlFor="q-other">“Other” option</Label>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {q.type === "number" ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="q-min">Minimum</Label>
                <Input id="q-min" type="number" value={q.min ?? ""} onChange={(e) => set({ min: intOrNull(e.target.value) })} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="q-max">Maximum</Label>
                <Input id="q-max" type="number" value={q.max ?? ""} onChange={(e) => set({ max: intOrNull(e.target.value) })} />
              </div>
            </div>
          ) : null}

          {q.type === "rating" ? (
            <div className="grid gap-2">
              <Label>Stars</Label>
              <SimpleSelect
                label="Stars"
                className="w-32"
                value={String(q.steps)}
                items={[3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ value: String(n), label: String(n) }))}
                onChange={(v) => set({ steps: Number(v) })}
              />
            </div>
          ) : null}

          {q.type === "opinion_scale" ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label>From</Label>
                <SimpleSelect
                  label="Scale starts at"
                  value={String(q.scaleStart)}
                  items={["0", "1"].map((n) => ({ value: n, label: n }))}
                  onChange={(v) => set({ scaleStart: Number(v) })}
                />
              </div>
              <div className="grid gap-2">
                <Label>To</Label>
                <SimpleSelect
                  label="Scale ends at"
                  value={String(q.scaleEnd)}
                  items={["5", "6", "7", "8", "9", "10"].map((n) => ({ value: n, label: n }))}
                  onChange={(v) => set({ scaleEnd: Number(v) })}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="q-left">Low end label</Label>
                <Input id="q-left" value={q.leftLabel} maxLength={60} onChange={(e) => set({ leftLabel: e.target.value })} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="q-right">High end label</Label>
                <Input id="q-right" value={q.rightLabel} maxLength={60} onChange={(e) => set({ rightLabel: e.target.value })} />
              </div>
            </div>
          ) : null}

          {q.type === "yes_no" ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="q-yes">Points for yes</Label>
                <Input id="q-yes" type="number" value={q.yesPoints} onChange={(e) => set({ yesPoints: Math.trunc(Number(e.target.value) || 0) })} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="q-no">Points for no</Label>
                <Input id="q-no" type="number" value={q.noPoints} onChange={(e) => set({ noPoints: Math.trunc(Number(e.target.value) || 0) })} />
              </div>
            </div>
          ) : null}

          <Separator />
          <LogicEditor
            definition={definition}
            question={q}
            earlier={earlier}
            later={later}
            rules={rules}
            onChange={setRules}
          />
          {problem ? (
            <p role="alert" className="text-sm text-destructive">
              {problem}
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            data-testid="save-question"
            onClick={() => {
              const result = onSave(q, rules);
              if (result) setProblem(result);
            }}
          >
            {isNew ? "Add" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LogicEditor({
  definition,
  question,
  earlier,
  later,
  rules,
  onChange,
}: {
  definition: FormDefinition;
  question: Question;
  earlier: Question[];
  later: Question[];
  rules: Rule[];
  onChange: (rules: Rule[]) => void;
}) {
  const sources = [...earlier, question].filter((x) => x.type !== "statement");
  const sourceItems = sources.map((x) => ({
    value: x.id,
    label: x.id === question.id ? "This question" : x.title,
  }));
  const targets = [
    { value: "", label: "Next question" },
    ...later.map((x) => ({ value: `q:${x.id}`, label: `Question: ${x.title}` })),
    ...definition.endings.map((e) => ({ value: `e:${e.id}`, label: `Ending: ${e.title}` })),
  ];
  const update = (id: string, change: Partial<Rule>) =>
    onChange(rules.map((r) => (r.id === id ? { ...r, ...change } : r)));

  return (
    <div className="space-y-3" data-testid="logic-editor">
      <div className="flex items-center justify-between">
        <h3 className="font-medium">Logic</h3>
        <Button
          variant="outline"
          size="sm"
          disabled={sources.length === 0}
          data-testid="add-rule"
          onClick={() =>
            onChange([
              ...rules,
              {
                id: newId(),
                join: "all",
                conditions: [{ questionId: sources.at(-1)!.id, operator: "equals", value: "" }],
                jumpTo: "",
                addPoints: 0,
              },
            ])
          }
        >
          <Plus /> Add rule
        </Button>
      </div>
      {rules.map((rule, ruleIndex) => (
        <div key={rule.id} className="space-y-3 rounded-lg border border-border p-3" data-testid="logic-rule">
          <div className="flex items-center justify-between gap-2 text-sm">
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">Rule {ruleIndex + 1}: if</span>
              <SimpleSelect
                label="Match"
                className="w-24"
                value={rule.join}
                items={[
                  { value: "all", label: "all" },
                  { value: "any", label: "any" },
                ]}
                onChange={(join) => update(rule.id, { join })}
              />
              <span className="text-muted-foreground">of these are true</span>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Remove rule ${ruleIndex + 1}`}
              onClick={() => onChange(rules.filter((r) => r.id !== rule.id))}
            >
              <Trash2 />
            </Button>
          </div>
          {rule.conditions.map((condition, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[1fr_10rem_1fr_auto]">
              <SimpleSelect
                label="Question"
                value={condition.questionId}
                items={sourceItems}
                onChange={(questionId) =>
                  update(rule.id, {
                    conditions: rule.conditions.map((c, j) => (j === i ? { ...c, questionId } : c)),
                  })
                }
              />
              <SimpleSelect
                label="Comparison"
                testId="rule-operator"
                value={condition.operator}
                items={OPERATORS.map((o) => ({ value: o, label: OPERATOR_LABELS[o] }))}
                onChange={(operator) =>
                  update(rule.id, {
                    conditions: rule.conditions.map((c, j) => (j === i ? { ...c, operator } : c)),
                  })
                }
              />
              {condition.operator === "is_answered" ? (
                <span />
              ) : (
                <Input
                  aria-label="Value"
                  value={condition.value}
                  maxLength={500}
                  onChange={(e) =>
                    update(rule.id, {
                      conditions: rule.conditions.map((c, j) => (j === i ? { ...c, value: e.target.value } : c)),
                    })
                  }
                />
              )}
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Remove condition"
                disabled={rule.conditions.length <= 1}
                onClick={() => update(rule.id, { conditions: rule.conditions.filter((_, j) => j !== i) })}
              >
                <X />
              </Button>
            </div>
          ))}
          <Button
            variant="ghost"
            size="sm"
            disabled={rule.conditions.length >= 10}
            onClick={() =>
              update(rule.id, {
                conditions: [...rule.conditions, { questionId: sources.at(-1)!.id, operator: "equals", value: "" }],
              })
            }
          >
            <Plus /> Condition
          </Button>
          <div className="grid gap-2 sm:grid-cols-[1fr_8rem]">
            <div className="grid gap-1">
              <Label className="text-xs text-muted-foreground">Then go to</Label>
              <SimpleSelect
                label="Then go to"
                testId="rule-target"
                value={rule.jumpTo}
                items={targets}
                onChange={(jumpTo) => update(rule.id, { jumpTo })}
              />
            </div>
            <div className="grid gap-1">
              <Label className="text-xs text-muted-foreground" htmlFor={`points-${rule.id}`}>
                Add points
              </Label>
              <Input
                id={`points-${rule.id}`}
                type="number"
                value={rule.addPoints}
                onChange={(e) => update(rule.id, { addPoints: Math.trunc(Number(e.target.value) || 0) })}
              />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
