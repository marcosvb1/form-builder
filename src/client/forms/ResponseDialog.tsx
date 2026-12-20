import { useRouter } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";
import { Button } from "@/client/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import { Spinner } from "@/client/components/ui/spinner";
import { errorMessage, formatDate } from "@/client/forms/shared";
import { deleteResponses, getResponse } from "@/serverFunctions/results";

export function seconds(ms: number) {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

type Detail = Awaited<ReturnType<typeof getResponse>>;

/** One response, read in full, with Delete for whoever may delete it. */
export function ResponseDialog({
  formId,
  responseId,
  canDelete,
  onClose,
}: {
  formId: string;
  responseId: string;
  canDelete: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [detail, setDetail] = useState<Detail | undefined>(undefined);
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    getResponse({ data: { formId, responseId } }).then(setDetail, () => setDetail(null));
  }, [formId, responseId]);

  if (confirming)
    return (
      <ConfirmDialog
        title="Delete this response?"
        confirmLabel="Delete"
        destructive
        pending={pending}
        onClose={() => setConfirming(false)}
        onConfirm={async () => {
          setPending(true);
          try {
            await deleteResponses({ data: { formId, responseIds: [responseId] } });
            toast.success("Response deleted");
            onClose();
            await router.invalidate();
          } catch (cause) {
            toast.error(errorMessage(cause));
            setPending(false);
          }
        }}
      >
        It can't be recovered.
      </ConfirmDialog>
    );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Response</DialogTitle>
        </DialogHeader>
        {detail === undefined ? (
          <Spinner />
        ) : detail === null ? (
          <p className="text-sm text-muted-foreground">This response was deleted.</p>
        ) : (
          <dl className="space-y-3 text-sm" data-testid="response-detail">
            <div>
              <dt className="text-muted-foreground">Submitted</dt>
              <dd>{formatDate(detail.submittedAt)}</dd>
            </div>
            <div className="flex gap-8">
              <div>
                <dt className="text-muted-foreground">Score</dt>
                <dd>{detail.score}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Ending</dt>
                <dd>{detail.ending || "–"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Time</dt>
                <dd>{seconds(detail.durationMs)}</dd>
              </div>
            </div>
            {detail.answers.map((a) => (
              <div key={a.id}>
                <dt className="text-muted-foreground">{a.title}</dt>
                <dd className="break-words whitespace-pre-line">{a.value || "–"}</dd>
              </div>
            ))}
            {detail.hidden.map(([name, value]) => (
              <div key={name}>
                <dt className="text-muted-foreground">{name}</dt>
                <dd className="break-words">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {canDelete && detail ? (
          <DialogFooter>
            <Button variant="destructive" onClick={() => setConfirming(true)} data-testid="delete-response">
              <Trash2 /> Delete
            </Button>
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
