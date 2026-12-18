import { useState } from "react";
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
import { Textarea } from "@/client/components/ui/textarea";
import type { Ending, FormDefinition } from "@/lib/form";
import { RecallMenu } from "./RecallMenu";

const intOrNull = (value: string) => (value.trim() === "" ? null : Math.trunc(Number(value)));

export function EndingEditor({
  definition,
  ending: initial,
  isNew,
  onSave,
  onClose,
}: {
  definition: FormDefinition;
  ending: Ending;
  isNew: boolean;
  onSave: (ending: Ending) => string | null;
  onClose: () => void;
}) {
  const [e, setE] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const set = (change: Partial<Ending>) => setE((c) => ({ ...c, ...change }));
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isNew ? "Add ending" : "Edit ending"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4" data-testid="ending-editor">
          <div className="grid gap-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="e-title">Title</Label>
              <RecallMenu
                definition={definition}
                before={definition.questions}
                onPick={(token) => set({ title: `${e.title} ${token}`.trim() })}
              />
            </div>
            <Input id="e-title" value={e.title} maxLength={500} onChange={(ev) => set({ title: ev.target.value })} />
          </div>
          <div className="grid gap-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="e-body">Text</Label>
              <RecallMenu
                definition={definition}
                before={definition.questions}
                onPick={(token) => set({ body: `${e.body} ${token}`.trim() })}
              />
            </div>
            <Textarea id="e-body" rows={3} value={e.body} maxLength={2000} onChange={(ev) => set({ body: ev.target.value })} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="e-redirect">Redirect to</Label>
            <Input
              id="e-redirect"
              type="url"
              placeholder="https://"
              value={e.redirectUrl}
              onChange={(ev) => set({ redirectUrl: ev.target.value.trim() })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="e-min">Score from</Label>
              <Input id="e-min" type="number" value={e.minScore ?? ""} onChange={(ev) => set({ minScore: intOrNull(ev.target.value) })} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="e-max">Score to</Label>
              <Input id="e-max" type="number" value={e.maxScore ?? ""} onChange={(ev) => set({ maxScore: intOrNull(ev.target.value) })} />
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            Leave both empty for the default ending.
          </p>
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
            data-testid="save-ending"
            onClick={() => {
              const result = onSave(e);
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
