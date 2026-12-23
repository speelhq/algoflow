// The block editor: a popover beside the selected block's chart node holding its caption line
// with `Duplicate` and `Delete`, the block's lines, each its notation with its slots editable in
// place (values, targets, and lists of values as value lines) and the messages of its diagnostics
// below them, the value list of the focused slot, and the explanation line. Reads slot roles, never
// a type. The editing state is a session (`session.ts`) that only its transitions change.
import { Copy, Trash2, TriangleAlertIcon } from "lucide-react";
import {
  Fragment,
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
import type { NodeId, Program, Stmt } from "@/lang/types";
import { labeledBlock } from "@/lang/walk";
import { cn } from "@/lib/utils";
import { registryKey } from "@/blocks/registry";
import { useEditor } from "@/store/editor";
import { useProgram } from "@/store/program";
import { isTouchDrag } from "@/ui/chart/scroll";
import { slotSpans } from "@/ui/chart/text";
import { Tip } from "@/ui/app/touch";
import { Button } from "@/ui/primitives/button";
import { Popover } from "@/ui/primitives/popover";
import { editorDiagnostics, lineMessages } from "./diagnostics";
import { apply, applyTyped } from "./edits";
import { EditorList, rowId } from "./EditorList";
import {
  explainEditor,
  explainLine,
  helpSpans,
  type Explanation,
  type ExplanationSpan,
} from "./explain";
import {
  editedLines,
  fieldBeside,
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
  type EditedLine,
  type Field,
  type FieldValue,
} from "./fields";
import { caretMatches, emptyListKey, wordAt } from "./caret";
import { callableFunctions, type LineContext } from "./choices";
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

function Body(props: {
  stmt: Stmt;
  program: Program;
  initial: Initial;
  /** The editor itself: the popup, outside every field and control (`editor.md`, Block editor). */
  editor: HTMLElement | null;
}) {
  const { stmt, program, initial, editor } = props;
  const ledDiagnostic = useEditor((s) => s.ledDiagnostic);
  const filling = useEditor((s) => s.filling);
  const setFilling = useEditor((s) => s.setFilling);
  const select = useEditor((s) => s.select);
  const closeEditor = useEditor((s) => s.closeEditor);
  const fields = stmtFields(stmt);
  const captionId = useId();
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
    setFilling(false);
    editor.focus();
  }, [editor, focus, setFilling]);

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
  const ctx: LineContext = useMemo(() => {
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
  const lines = editedLines(stmt);
  const diagnostics = editorDiagnostics(program, stmt.id, ledDiagnostic, filling ? focus : null);
  const messagesId = useId();
  const messages = lineMessages(lines, diagnostics).map((below, l) =>
    below.map((message, i) => ({ ...message, id: `${messagesId}-${l}-${i}` })),
  );

  // ------------------------------------------------------------ transitions

  /** The statement as the program holds it now, after the edits applied so far. */
  const findCurrentStmt = () =>
    blocksById(useProgram.getState().program).get(stmt.id) as Stmt | undefined;

  /**
   * Writes a transition's values into the program and keeps the session it leaves. From the first
   * change to the text of the field that keeps the keyboard, the learner is filling the field
   * (`editor.md`, Block editor, Diagnostics).
   */
  const applyTransition = (transition: Transition): Session => {
    const { focus: next, line: changed } = transition.session;
    if (isSameField(next, focus) && changed?.text !== line?.text) setFilling(true);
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
    const from = diagnostics.find((d) => isSameField(d.field, field))?.underlineFrom ?? null;
    const ids = messages
      .flat()
      .filter((message) => message.fields.some((each) => isSameField(each, field)))
      .map((message) => message.id);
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
        error={from === null ? null : { start: from, end: text.length }}
        messages={ids.length > 0 ? ids.join(" ") : undefined}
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

  // ------------------------------------------------------------ the lines

  const widget = (name: string): ReactNode => {
    const field = fields.find((each) => each.name === name);
    return field ? lineWidget(field, findFieldValue(stmt, field) ?? null) : null;
  };

  // Each line is its notation with no label, a slot that is no field drawn as its value
  // (`blocks.md`, Editor lines).
  const drawLine = ({ tokens }: EditedLine) => (
    <div className="flex min-w-0 flex-wrap items-center gap-2 font-mono">
      {tokens.map(({ token, drawn }, i) => {
        if ("text" in token) {
          const text = token.text.trim();
          // oxlint-disable-next-line react/no-array-index-key -- a notation's tokens keep their order
          return text === "" ? null : <span key={`t${i}`}>{text}</span>;
        }
        if (!drawn) return widget(token.placeholder);
        // oxlint-disable-next-line react/no-array-index-key -- a notation's tokens keep their order
        return <Spans key={`v${i}`} spans={slotSpans(stmt, token.placeholder, program)} />;
      })}
    </div>
  );

  // ------------------------------------------------------------ the list and its explanation

  let list: ReactNode = null;
  let explanation: Explanation | undefined;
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
    explanation = explainLine(
      line,
      ctx,
      highlighted === null ? undefined : rows[highlighted],
      program,
      stmt.id,
    );
  }
  if (onEditor) explanation ??= explainEditor();
  // The label and the help that the statement shows (`blocks.md`, Methods).
  const labeled = registryKey(labeledBlock(stmt));
  explanation ??= {
    name: [{ text: blockText(labeled, "label") }],
    spans: helpSpans(blockText(labeled, "help")),
  };

  return (
    <div
      // While a list is shown the editor keeps one height, so neither the list nor the explanation
      // line moves it; the positioner gives the height of the canvas's part in sight as
      // `--available-height`. In a canvas lower than its fixed parts and a few rows, the editor
      // scrolls within that height.
      className={cn("flex flex-col", list && "overflow-y-auto")}
      style={list ? { height: `min(${EDITOR_HEIGHT}px, var(--available-height))` } : undefined}
      data-testid="block-editor"
      data-block={stmt.id}
    >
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
      {(lines.length > 0 || diagnostics.length > 0) && (
        <div
          className="flex flex-col gap-2 border-b p-2.5"
          data-testid="editor-lines"
          // The learner has filled a field once the keyboard leaves it. A window left behind keeps
          // its field's keyboard.
          onBlur={() => {
            if (document.hasFocus()) setFilling(false);
          }}
        >
          {messages.map((below, l) => {
            const edited = lines[l];
            return (
              // oxlint-disable-next-line react/no-array-index-key -- the lines keep their order
              <Fragment key={l}>
                {edited && drawLine(edited)}
                {below.map(({ id, text }) => (
                  <p key={id} id={id} role="alert" className="flex gap-1.5 text-destructive">
                    <TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
                    <span className="min-w-0">{text}</span>
                  </p>
                ))}
              </Fragment>
            );
          })}
        </div>
      )}
      {list && <div className="flex h-0 min-h-24 flex-1 flex-col border-b">{list}</div>}
      {/* The popup's description, which a screen reader reads when the editor itself takes the
          keyboard (`editor.md`, Block editor). */}
      <PopoverPrimitive.Description
        render={<div />}
        className={cn(
          "flex flex-col gap-0.5 rounded-b-lg bg-muted/40 px-2.5 py-2 text-[0.85rem]",
          // Four lines, the name's and the longest help's three, with the gap between them, so the
          // highlight does not change the list's height.
          list && "min-h-[calc(4lh+1.125rem)]",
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
    </div>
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
        if (open || isTouchDrag(details)) return;
        if (details.reason === "escape-key") select(null);
        else closeEditor();
      }}
    >
      <div ref={setAnchor} className="pointer-events-none size-full" aria-hidden />
      {/* On the chart node's right, where the chart makes room, and inside the part of the chart's
          area in sight, below the run bar and above the bar below the chart, so the panel's
          statement stays readable; it moves down or up to fit, and left over the chart node's right
          part where the canvas is narrower than both. It stays inside that part while the chart
          scrolls under it, also once the chart node has left it (`sticky`), so it covers neither
          the run bar nor the top bar (`editor.md`, Block editor). On a canvas narrower than the
          editor, the positioner gives the canvas's width less its margins as `--available-width`,
          because the editor shifts along the canvas. */}
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Positioner
          anchor={anchor}
          side="right"
          align="start"
          sideOffset={EDITOR_GAP}
          collisionBoundary={
            anchor?.closest("[data-chart-area]")?.querySelector("[data-chart-sight]") ??
            "clipping-ancestors"
          }
          collisionPadding={EDITOR_GAP}
          collisionAvoidance={{ side: "shift", align: "shift", fallbackAxisSide: "none" }}
          sticky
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
