import { t } from "@/i18n/t";
import { useMediaQuery } from "@/ui/hooks/useMediaQuery";
import { PlaygroundPage } from "@/ui/playground/PlaygroundPage";
import { ProgramPage } from "@/ui/playground/ProgramPage";
import { ProblemPage } from "@/ui/problem/ProblemPage";
import { ProblemsPage } from "@/ui/problems/ProblemsPage";
import { useRoute, type Route } from "./route";

// Viewports 1024 px wide or more, by mouse or by touch; narrower ones show app.tooNarrow and no editor.
export function App() {
  const wide = useMediaQuery("(min-width: 1024px)");
  const route = useRoute();
  if (!wide) {
    return (
      <div
        data-testid="too-narrow"
        className="flex h-screen items-center justify-center p-8 text-center text-muted-foreground"
      >
        {t("app.tooNarrow")}
      </div>
    );
  }
  // The shell fills the window and each page scrolls inside it, so the shell clips what reaches
  // past the window, such as a press area at its edge (`pages.md`, Buttons), and the window never
  // scrolls.
  return (
    <div
      data-testid="shell"
      className="h-screen w-screen overflow-clip bg-background text-foreground"
    >
      <Page route={route} />
    </div>
  );
}

/** One page per route. */
function Page({ route }: { route: Route }) {
  switch (route.page) {
    case "problems":
      return <ProblemsPage />;
    case "problem":
      return <ProblemPage key={route.id} id={route.id} />;
    case "playground":
      return <PlaygroundPage />;
    case "program":
      return <ProgramPage key={route.id} />;
  }
}
