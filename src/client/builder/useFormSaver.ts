import { useRef, useState } from "react";
import { toast } from "sonner";
import { errorMessage } from "@/client/forms/shared";
import { definitionSchema, type FormDefinition } from "@/lib/form";
import { saveDefinition } from "@/serverFunctions/forms";

/** The builder's copy of the form; each change is saved as it is made. */
export function useFormSaver(formId: string, initial: FormDefinition) {
  const [definition, setDefinition] = useState(initial);
  const [state, setState] = useState<"saved" | "saving" | "error">("saved");
  const queue = useRef(Promise.resolve());

  /** Applies the change; returns the first problem instead when it isn't valid. */
  function commit(next: FormDefinition): string | null {
    const checked = definitionSchema.safeParse(next);
    if (!checked.success) return checked.error.issues[0]?.message ?? "Check the form";
    setDefinition(checked.data);
    setState("saving");
    queue.current = queue.current.then(async () => {
      try {
        await saveDefinition({ data: { formId, definition: checked.data } });
        setState("saved");
      } catch (cause) {
        setState("error");
        toast.error(errorMessage(cause));
      }
    });
    return null;
  }

  return { definition, commit, state };
}
