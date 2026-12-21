// The block editor: a popover beside the selected block's chart node holding its caption line
// with `Duplicate` and `Delete`, the block's lines, each its notation with its slots editable in
// place (values, targets, and lists of values as value lines), the value list of the
// focused slot, and the explanation line. Reads slot roles, never a type. The editing state is a
// session (`session.ts`) that only its transitions change.
import { Copy, Trash2 } from "lucide-react";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { findChallenge } from "@/challenges";
import { blockText, t } from "@/i18n/t";
import { duplicateStmt, removeStmt } from "@/lang/edit";
import { kindsAt } from "@/lang/kinds";
import { blocksById, findVisibleNames, getHoldingRoutine } from "@/lang/scope";
import type { Diagnostic, NodeId, Program, Stmt } from "@/lang/types";
import { labeledBlock } from "@/lang/walk";
import { cn } from "@/lib/utils";
import { registryKey } from "@/blocks/registry";
import { useEditor } from "@/store/editor";
import { useProgram } from "@/store/program";
import { slotSpans } from "@/ui/chart/text";
import { Tip } from "@/ui/app/touch";
import { Button } from "@/ui/primitives/button";
import { Popover } from "@/ui/primitives/popover";
import { DiagnosticMessage, editorDiagnostics, ledDraft } from "./diagnostics";
import { apply, applyTyped } from "./edits";
import { EditorList, rowId } from "./EditorList";
import {
  explainDraft,
  explainEditor,
  explainLine,
  helpSpans,
  type Explanation,
  type ExplanationSpan,
} from "./explain";
import {
  editedLines,
  fieldBeside,
  fieldDraft,
  fieldHint,
  fieldLabel,
  fieldText,
  stmtFields,
  isSameField,
  startField,
  targetSlot,
  receiverKind,
  findFieldValue,
  writeField,
  type Field,
  type FieldValue,
} from "./fields";
import { caretMatches, emptyListKey, wordAt, type TextLine } from "./caret";
import { callableFunctions, type LineContext, type Row } from "./choices";
import { CaptionField } from "./CaptionField";
import { isCompositionKey } from "./composition";
import { tabTarget } from "./focus";
import { routineNames } from "./names";
import { valueList } from "./valueList";
import {
  changeText,
  enterField,
  followStatement,
  highlightRow,
  openSession,
  pickRow,
  selectText,
  sessionWord,
  shownHighlight,
  showAll,
  listCount,
  valueKey,
  NO_FIELD,
  type After,
  type Entry,
  type Session,
  type Transition,
} from "./session";
import { Spans } from "./Spans";
import { Code } from "@/ui/text/Code";
import { ValueLine } from "./ValueLine";
import { EDITOR_GAP, EDITOR_HEIGHT, EDITOR_WIDTH_REM } from "./size";

type Initial = { slot: string | null; insertedCaret: number | null };

/** Whether a key is pressed with Ctrl, Cmd, Alt, or Shift. */
const hasModifier = (event: KeyboardEvent) =>
  event.ctrlKey || event.metaKey || event.altKey || event.shiftKey;

/**
 * What the value line of `focus` reads, at `stmt` of `program`: the variables visible there and
 * their kinds, the program's functions, and, for a target slot or a receiver, what its line offers.
 */
function useLineContext(program: Program, stmt: Stmt, focus: Field | null): LineContext {
  const routine = getHoldingRoutine(program, stmt.id);
  const kinds = useMemo(() => kindsAt(program, stmt.id), [program, stmt.id]);
  // The names the problem expects, which a binding target's list offers first (`editor.md`, Name
  // list).
  const asked = useMemo(
    () => Object.keys(findChallenge(program.challengeId)?.tests[0]?.expect.variables ?? {}),
    [program.challengeId],
  );
  const named = useMemo(
    () => routineNames(program, routine, asked, stmt.id),
    [program, routine, asked, stmt.id],
  );
  // The focused target slot's line keeps a target and offers names (`editor.md`, Targets), and a
  // receiver's offers the variables of its kind (`editor.md`, Receivers).
  const target = focus ? targetSlot(stmt, focus) : undefined;
  const binds = target ? target.binds === true : undefined;
  const receiver = (focus && receiverKind(stmt, focus)) ?? null;
  return useMemo(() => {
    const variables = findVisibleNames(program, stmt.id) ?? [];
    return {
      variables,
      kinds,
      functions: callableFunctions(program),
      target:
        binds === undefined
          ? null
          : binds
            ? { ...named, binds }
            : { asked: [], names: variables, binds },
      receiver,
    };
  }, [program, stmt.id, kinds, binds, named, receiver]);
}

function Body(props: {
  stmt: Stmt;
  program: Program;
  initial: Initial;
  /** The editor itself: the popup, outside every field and control (`editor.md`, Block editor). */
  editor: HTMLElement | null;
}) {
  const { stmt, program, initial, editor } = props;
  const ledDiagnostic = useEditor((s) => s.ledDiagnostic);
  const typing = useEditor((s) => s.typing);
  const setTyping = useEditor((s) => s.setTyping);
  const closeEditor = useEditor((s) => s.closeEditor);
  const fields = stmtFields(stmt);
  const elements = useRef(new Map<string, HTMLElement | null>());
  const [kept, setSession] = useState(() => {
    const inserted = initial.insertedCaret !== null;
    const start = startField(stmt, fields, initial.slot, inserted);
    return openSession(stmt, start, initial.insertedCaret);
  });
  // A value changed elsewhere (an undo) reopens the line on it.
  const session = followStatement(kept, stmt);
  if (session !== kept) setSession(session);
  const { focus, line } = session;
  const [focused, setFocused] = useState<Field | null>(null);

  // The focused field takes the keyboard once it is drawn.
  useEffect(() => {
    if (focus && !isSameField(focus, focused)) elements.current.get(focus.name)?.focus();
  }, [focus, focused]);

  // Where the keyboard goes in the editor. Anywhere but a field, no field has it, so the value list
  // closes, and Tab back into a field opens it as Tab does (`editor.md`, Value line, Selected
  // text). On the editor itself, the explanation line names the ways out. The listener comes before
  // the effect below, which can give the editor itself the keyboard as the editor opens; a body
  // drawn again while the editor itself has it starts there.
  const [onEditor, setOnEditor] = useState(
    () => editor !== null && document.activeElement === editor,
  );
  useEffect(() => {
    if (!editor) return;
    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      setOnEditor(target === editor);
      if (!target?.closest("[data-value-line]")) setSession(NO_FIELD);
    };
    const handleFocusOut = (event: FocusEvent) => {
      if (event.target === editor) setOnEditor(false);
    };
    editor.addEventListener("focusin", handleFocusIn);
    editor.addEventListener("focusout", handleFocusOut);
    return () => {
      editor.removeEventListener("focusin", handleFocusIn);
      editor.removeEventListener("focusout", handleFocusOut);
    };
  }, [editor]);

  // While no field has it, the keyboard stays in the editor: the editor itself takes it when the
  // editor opens on no field, and when an edit, an undo, or a redo takes the field that had it away
  // (`editor.md`, Block editor). Then no field has the keyboard, which a field that goes doesn't
  // report as it leaves.
  useEffect(() => {
    if (!editor || focus !== null || editor.contains(document.activeElement)) return;
    setTyping(null);
    editor.focus();
  }, [editor, focus, setTyping]);

  const ctx = useLineContext(program, stmt, focus);
  const diagnostics = editorDiagnostics(program, stmt.id, ledDiagnostic, typing);
  const draftError = ledDraft(program, stmt, ledDiagnostic);
  // A field of this editor no longer has the keyboard once the editor closes.
  useEffect(() => () => setTyping(null), [setTyping]);

  // ------------------------------------------------------------ transitions

  /** The statement as the program holds it now, after the edits applied so far. */
  const findCurrentStmt = () =>
    blocksById(useProgram.getState().program).get(stmt.id) as Stmt | undefined;

  /** Writes a transition's values into the program and keeps the session it leaves. */
  const applyTransition = (transition: Transition): Session => {
    for (const { field, value } of transition.edits) {
      applyTyped((p) => writeField(p, stmt.id, field, value), `${stmt.id}:${field.name}`);
    }
    setSession(transition.session);
    return transition.session;
  };

  /** Moves the keyboard to `field`, its line opened as `how` says (`Entry`). */
  const enter = (field: Field | null, how: Entry): void => {
    setSession(enterField(findCurrentStmt() ?? stmt, field, how));
  };

  /**
   * Leaves `field` for the next or previous field of the lines, entered as `entry` says; past the
   * last field, for the editor itself (`editor.md`, Targets). A transition writes a value into its
   * own field, which keeps the lines' fields as they are.
   */
  const go = (step: 1 | -1, field: Field | null, entry: Entry): void => {
    const next = field && fieldBeside(fields, field, step);
    if (next) enter(next, entry);
    else editor?.focus();
  };

  // ------------------------------------------------------------ the value line

  const values = focus ? valueList(session, ctx) : { rows: [], sections: [], offersAll: false };
  // The focused line shows its value list, which it names as a combobox names its listbox.
  const listId = useId();
  const highlighted = focus && line ? shownHighlight(session, listCount(values)) : null;
  const word = line ? wordAt(line) : undefined;
  const unmatched =
    line && word && word.text !== "" && caretMatches(line, ctx).length === 0
      ? { start: word.start, end: line.start }
      : null;

  /** Runs what a key or a choice leaves to the editor, once the session it left is kept. */
  const runAfter = (left: Session, then: After | undefined) => {
    if (then === "close") closeEditor();
    else if (then) go(then.go, left.focus, then.entry);
  };

  /** Whether the lines have a field `step` on from the focused one, which ← and → move to. */
  const canMove = (step: 1 | -1) =>
    focus !== null && fieldBeside(fields, focus, step) !== undefined;

  const onValueKey = (event: KeyboardEvent<HTMLInputElement>) => {
    const result = valueKey(session, event, values, ctx, canMove);
    if (!result.taken) return;
    event.preventDefault();
    runAfter(applyTransition(result), result.after);
  };

  const register = (field: Field) => (element: HTMLElement | null) => {
    elements.current.set(field.name, element);
  };

  const lineWidget = (field: Field, value: FieldValue | null): ReactNode => {
    const shown = isSameField(focus, field) ? line : null;
    const text = shown ? shown.text : fieldText(value);
    const led = draftError !== undefined && fieldDraft(value)?.id === draftError.draft;
    return (
      <ValueLine
        key={field.name}
        ref={register(field)}
        text={text}
        selection={shown}
        hint={fieldHint(stmt, field)}
        label={fieldLabel(stmt, field)}
        listbox={
          shown
            ? { id: listId, active: highlighted === null ? undefined : rowId(listId, highlighted) }
            : null
        }
        unmatched={shown ? unmatched : null}
        error={led ? { start: draftError.from, end: text.length } : null}
        invalid={led}
        onKey={onValueKey}
        onChange={(typed, composing) => applyTransition(changeText(session, typed, composing))}
        onSelect={(start, end) => setSession((s) => selectText(s, start, end))}
        onFocus={(clicked) => {
          setFocused(field);
          if (!isSameField(focus, field)) enter(field, clicked ?? "tab");
        }}
      />
    );
  };

  /** The value line of the field named `name`, which the block's lines draw in its place. */
  const fieldWidget = (name: string): ReactNode => {
    const field = fields.find((each) => each.name === name);
    return field ? lineWidget(field, findFieldValue(stmt, field) ?? null) : null;
  };

  // ------------------------------------------------------------ the list

  let list: ReactNode = null;
  if (focus && line) {
    const { rows, sections, offersAll } = values;
    const typed = sessionWord(session) !== "";
    list = (
      <EditorList
        id={listId}
        label={fieldLabel(stmt, focus)}
        sections={sections}
        highlight={highlighted}
        enter={typed}
        empty={t(emptyListKey(line, ctx))}
        onHighlight={(index) => setSession((s) => highlightRow(s, index))}
        onChoose={(index) => {
          const row = rows[index];
          if (!row) return;
          const picked = pickRow(session, row, ctx);
          runAfter(applyTransition(picked), picked.after);
        }}
        {...(offersAll ? { onShowAll: () => setSession((s) => showAll(s)) } : {})}
      />
    );
  }

  return (
    <div
      // While a list is shown the editor keeps one height, so neither the list nor the explanation
      // line moves it; the positioner gives the canvas's height as `--available-height`. In a
      // canvas lower than its fixed parts and a few rows, the editor scrolls within that height.
      className={cn("flex flex-col", list && "overflow-y-auto")}
      style={list ? { height: `min(${EDITOR_HEIGHT}px, var(--available-height))` } : undefined}
      data-testid="block-editor"
      data-block={stmt.id}
    >
      {diagnostics.length > 0 && (
        <div className="flex flex-col gap-2 p-2.5 pb-0">
          {diagnostics.map((d, i) => (
            // oxlint-disable-next-line react/no-array-index-key -- diagnostics have no id of their own
            <DiagnosticMessage key={i} diagnostic={d} />
          ))}
        </div>
      )}
      <CaptionLine stmt={stmt} />
      <EditorLines stmt={stmt} program={program} fieldWidget={fieldWidget} />
      {list && <div className="flex h-0 min-h-24 flex-1 flex-col border-b">{list}</div>}
      <ExplanationLine
        explanation={chooseExplanation({
          stmt,
          program,
          draft: draftError?.diagnostic,
          focused:
            focus && line
              ? {
                  line,
                  ctx,
                  highlighted: highlighted === null ? undefined : values.rows[highlighted],
                }
              : null,
          onEditor,
        })}
        listShown={list !== null}
      />
    </div>
  );
}

/** The caption line: the block's caption, with `Duplicate` and `Delete` (`editor.md`, Block editor). */
function CaptionLine({ stmt }: { stmt: Stmt }) {
  const select = useEditor((s) => s.select);
  const captionId = useId();
  return (
    <div className="flex items-center gap-2 border-b p-2.5">
      <label htmlFor={captionId} className="w-16 shrink-0 text-xs text-muted-foreground">
        {t("editor.caption.label")}
      </label>
      <CaptionField id={captionId} stmt={stmt} />
      <Tip
        content={t("editor.duplicate")}
        side="bottom"
        sideOffset={4}
        longPress
        trigger={
          <Button
            variant="outline"
            size="icon"
            aria-label={t("editor.duplicate")}
            onClick={() => apply((p) => duplicateStmt(p, stmt.id))}
          />
        }
      >
        <Copy />
      </Tip>
      <Tip
        content={t("editor.delete")}
        side="bottom"
        sideOffset={4}
        longPress
        trigger={
          <Button
            variant="outline"
            size="icon"
            aria-label={t("editor.delete")}
            onClick={() => {
              if (apply((p) => removeStmt(p, stmt.id))) select(null);
            }}
          />
        }
      >
        <Trash2 />
      </Tip>
    </div>
  );
}

/**
 * The block's lines, each its notation with no label, a field drawn by `fieldWidget`, and a slot
 * that is no field drawn as its value (`blocks.md`, Editor lines).
 */
function EditorLines(props: {
  stmt: Stmt;
  program: Program;
  fieldWidget: (name: string) => ReactNode;
}) {
  const { stmt, program, fieldWidget } = props;
  const setTyping = useEditor((s) => s.setTyping);
  const lines = editedLines(stmt);
  if (lines.length === 0) return null;
  return (
    <div
      className="flex flex-col gap-2 border-b p-2.5"
      data-testid="editor-lines"
      // While a field has the keyboard, the learner hasn't finished the block (`chart.md`,
      // Editing on the chart, Diagnostics).
      onFocus={() => setTyping(stmt.id)}
      onBlur={(event) => {
        // A window left behind keeps its field's keyboard.
        const leaving = !event.currentTarget.contains(event.relatedTarget) && document.hasFocus();
        if (leaving) setTyping(null);
      }}
    >
      {lines.map(({ tokens }, l) => (
        // oxlint-disable-next-line react/no-array-index-key -- the lines keep their order
        <div key={l} className="flex min-w-0 flex-wrap items-center gap-2 font-mono">
          {tokens.map(({ token, drawn }, i) => {
            if ("text" in token) {
              const text = token.text.trim();
              // oxlint-disable-next-line react/no-array-index-key -- a notation's tokens keep their order
              return text === "" ? null : <span key={`t${i}`}>{text}</span>;
            }
            if (!drawn) return fieldWidget(token.placeholder);
            // oxlint-disable-next-line react/no-array-index-key -- a notation's tokens keep their order
            return <Spans key={`v${i}`} spans={slotSpans(stmt, token.placeholder, program)} />;
          })}
        </div>
      ))}
    </div>
  );
}

/**
 * What the explanation line explains (`editor.md`, Explanation line): the draft that Run or Submit
 * led to, which comes first because the learner was sent to it to fix it; else the focused line,
 * with the row highlighted in its list; else, on the editor itself, the ways out; else the label and
 * the help of the block that the statement shows (`blocks.md`, Methods).
 */
function chooseExplanation(at: {
  stmt: Stmt;
  program: Program;
  draft: Diagnostic | undefined;
  focused: { line: TextLine; ctx: LineContext; highlighted: Row | undefined } | null;
  onEditor: boolean;
}): Explanation {
  const { stmt, program, draft, focused } = at;
  let explanation: Explanation | undefined = draft && explainDraft(draft);
  if (focused) {
    explanation ??= explainLine(focused.line, focused.ctx, focused.highlighted, program, stmt.id);
  }
  if (at.onEditor) explanation ??= explainEditor();
  const labeled = registryKey(labeledBlock(stmt));
  return (
    explanation ?? {
      name: [{ text: blockText(labeled, "label") }],
      spans: helpSpans(blockText(labeled, "help")),
    }
  );
}

/**
 * The explanation line: the popup's description, which a screen reader reads when the editor itself
 * takes the keyboard (`editor.md`, Block editor).
 */
function ExplanationLine(props: { explanation: Explanation; listShown: boolean }) {
  const { explanation, listShown } = props;
  return (
    <PopoverPrimitive.Description
      render={<div />}
      className={cn(
        "flex flex-col gap-0.5 rounded-b-lg bg-muted/40 px-2.5 py-2 text-[0.85rem]",
        // Four lines, the name's and the longest help's three, with the gap between them, so the
        // highlight does not change the list's height.
        listShown && "min-h-[calc(4lh+1.125rem)]",
      )}
      data-testid="explanation"
    >
      {explanation.name.length > 0 && (
        <span className="font-semibold">
          <ExplanationSpans spans={explanation.name} />
        </span>
      )}
      <span>
        <ExplanationSpans spans={explanation.spans} />
      </span>
    </PopoverPrimitive.Description>
  );
}

/**
 * The explanation line's spans: its words in Geist, and its code in JetBrains Mono, each run of
 * code spans drawn as one piece of code.
 */
function ExplanationSpans({ spans }: { spans: readonly ExplanationSpan[] }) {
  const runs: { code: boolean; spans: ExplanationSpan[] }[] = [];
  for (const span of spans) {
    const code = span.code === true;
    const last = runs.at(-1);
    if (last?.code === code) last.spans.push(span);
    else runs.push({ code, spans: [span] });
  }
  return runs.map((run, i) =>
    run.code ? (
      // oxlint-disable-next-line react/no-array-index-key -- runs are positional
      <Code key={i}>
        <Spans spans={run.spans} />
      </Code>
    ) : (
      // oxlint-disable-next-line react/no-array-index-key -- runs are positional
      <Spans key={i} spans={run.spans} />
    ),
  );
}

/** The editor of statement `id`, anchored to the element it is rendered in. */
export function BlockEditor({ id }: { id: NodeId }) {
  const program = useProgram((s) => s.program);
  const slot = useEditor((s) => s.slot);
  const insertedCaret = useEditor((s) => s.insertedCaret);
  const select = useEditor((s) => s.select);
  const closeEditor = useEditor((s) => s.closeEditor);
  const [popup, setPopup] = useState<HTMLDivElement | null>(null);

  /**
   * A key that no field or control took (`editor.md`, Block editor): Tab and Shift+Tab, which never
   * move the keyboard out of an open editor, and on the editor itself Enter, which closes it.
   * Ctrl/Cmd+Enter stays the page's play button, and a key of a composition is the composition's.
   */
  const editorKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || isCompositionKey(event) || !popup) return;
    if (event.key === "Tab") {
      event.preventDefault();
      tabTarget(popup, document.activeElement, event.shiftKey ? -1 : 1).focus();
    } else if (event.key === "Enter" && event.target === popup && !hasModifier(event)) {
      event.preventDefault();
      closeEditor();
    }
  };
  // The chart node's box, which the editor is placed beside; it is no control of its own.
  const [anchor, setAnchor] = useState<Element | null>(null);
  // The selection holds a statement of the open program (`useEditor`).
  const stmt = blocksById(program).get(id) as Stmt;
  return (
    <Popover
      open
      onOpenChange={(open, details) => {
        if (open) return;
        if (details.reason === "escape-key") select(null);
        else closeEditor();
      }}
    >
      <div ref={setAnchor} className="pointer-events-none size-full" aria-hidden />
      {/* On the chart node's right, where the chart makes room, and inside the chart's area, above
          the bar below the chart, so the panel's statement stays readable; it moves down or up to
          fit, and left over the chart node's right part where the canvas is narrower than both. On a
          canvas narrower than the editor, the positioner gives the canvas's width less its margins
          as `--available-width`, because the editor shifts along the canvas. */}
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Positioner
          anchor={anchor}
          side="right"
          align="start"
          sideOffset={EDITOR_GAP}
          collisionBoundary={anchor?.closest("[data-chart-area]") ?? "clipping-ancestors"}
          collisionPadding={EDITOR_GAP}
          collisionAvoidance={{ side: "shift", align: "shift", fallbackAxisSide: "none" }}
          className="isolate z-50"
        >
          <PopoverPrimitive.Popup
            style={{ width: `min(${EDITOR_WIDTH_REM}rem, var(--available-width))` }}
            ref={setPopup}
            className="z-50 flex flex-col rounded-lg bg-popover text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-hidden"
            aria-label={t("editor.label")}
            // A field, or else the editor itself, takes the keyboard once the editor is drawn.
            initialFocus={false}
            finalFocus={false}
            onKeyDown={editorKey}
          >
            <Body
              key={`${id}:${slot ?? ""}:${insertedCaret ?? ""}`}
              stmt={stmt}
              program={program}
              initial={{ slot, insertedCaret }}
              editor={popup}
            />
          </PopoverPrimitive.Popup>
        </PopoverPrimitive.Positioner>
      </PopoverPrimitive.Portal>
    </Popover>
  );
}
