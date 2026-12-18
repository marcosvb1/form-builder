import { AtSign } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/client/components/ui/dropdown-menu";
import type { FormDefinition, Question } from "@/lib/form";

/** Inserts a placeholder that shows an earlier answer, a hidden field or the score. */
export function RecallMenu({
  definition,
  before,
  onPick,
}: {
  definition: FormDefinition;
  before: Question[];
  onPick: (token: string) => void;
}) {
  const answers = before.filter((q) => q.type !== "statement");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="xs" />}>
        <AtSign /> Recall
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-48">
        {answers.map((q) => (
          <DropdownMenuItem key={q.id} onClick={() => onPick(`{{answer:${q.id}}}`)}>
            {q.title}
          </DropdownMenuItem>
        ))}
        {definition.hiddenFields.map((name) => (
          <DropdownMenuItem key={name} onClick={() => onPick(`{{hidden:${name}}}`)}>
            Hidden: {name}
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem onClick={() => onPick("{{score}}")}>Score</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
