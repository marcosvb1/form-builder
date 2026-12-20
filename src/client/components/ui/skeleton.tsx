import { cn } from "cn";

// O brilho vem de styles/motion.css (.ds-skeleton): uma faixa de luz que
// atravessa devagar, na cor do texto, então aparece no fundo da página e
// dentro de um card, nos dois temas.
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden
      className={cn("ds-skeleton rounded-md", className)}
      {...props}
    />
  );
}

export { Skeleton };
