// The run bar over the chart's top right (`run.md`, Run bar). Its first row holds, in both
// modes, the play button (`Run`, or while running `Pause`, `Play`, or `Replay` at the last step),
// Back, Step, Skip, and Stop as outlined icons 12 px apart, and the speed's menu; in build mode
// all but the play button and the speed are disabled, so no button moves when a run starts. While
// running, a second row holds the position bar `step k of N`, which seeks to any step, and a
// pre-run that hit the event limit is reported under it, with the error's own hint. In a narrow
// canvas, the speed shows its icon alone.
import type { ReactNode } from "react";
import {
  ChevronDownIcon,
  GaugeIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  SkipBackIcon,
  SkipForwardIcon,
  FastForwardIcon,
  SquareIcon,
  type LucideIcon,
} from "lucide-react";
import { errorText, t, type MessageKey } from "@/i18n/t";
import { SPEED_NAMES, SPEEDS, useLayout, type SpeedName } from "@/store/layout";
import { isRunMode, useMode } from "@/store/mode";
import { BUTTON_TIP_OFFSET, Tip } from "@/ui/app/touch";
import { useRun, type RunState } from "@/store/run";
import { Button } from "@/ui/primitives/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/ui/primitives/dropdown-menu";
import { Slider } from "@/ui/primitives/slider";
import { togglePlay } from "./actions";
import { BACK_KEY, ESCAPE_KEY, PLAY_KEY, SKIP_KEY, STEP_KEY, toKeysText, type Combo } from "./keys";

/**
 * The run bar's heights in px, which decide the room the chart keeps above it. A 32 px button's
 * press area reaches 4 px below its row of 36 px (`pages.md`, Buttons), so the rows stand 4 px
 * apart, and the position bar's thumb, which takes presses across its whole row, covers none of it.
 */
const RUN_BAR = { padding: 4, row: 36, gap: 4, positionRow: 28, border: 1 } as const;

/**
 * The run bar's height in run mode, which the chart keeps free above it, so on open the run bar
 * covers no part of the chart and the chart stays in place when a run starts (`run.md`, Run bar).
 */
export const RUN_BAR_ROOM =
  2 * (RUN_BAR.border + RUN_BAR.padding) + RUN_BAR.row + RUN_BAR.gap + RUN_BAR.positionRow;

function firstValue(value: number | readonly number[]): number {
  return typeof value === "number" ? value : (value[0] ?? 0);
}

const PLAY: Record<RunState["status"], { key: MessageKey; icon: LucideIcon }> = {
  idle: { key: "run.run", icon: PlayIcon },
  playing: { key: "run.pause", icon: PauseIcon },
  paused: { key: "run.play", icon: PlayIcon },
  done: { key: "run.replay", icon: RotateCcwIcon },
  error: { key: "run.replay", icon: RotateCcwIcon },
};

/**
 * A button of the run bar. Its tip says why it can't act while it is disabled, and otherwise, on a
 * button that shows its icon alone, gives its name and the keys that press it (`pages.md`,
 * Keyboard). The tip is on a wrapper, because a disabled button takes no pointer.
 */
function Control(props: {
  /** Its name, which shows beside its icon or in its tip, and which a screen reader reads. */
  name: string;
  /** Why it can't act, which disables it, or null while it can act. */
  why: string | null;
  keys: readonly Combo[];
  /** `default` for a button that shows its name beside its icon, `icon` for its icon alone. */
  size: "default" | "icon";
  variant: "default" | "outline";
  icon: ReactNode;
  className?: string;
  onClick: () => void;
}) {
  const { name, why, keys, size, variant, icon, className, onClick } = props;
  const tip = why ?? (size === "icon" ? t("run.tip", { name, keys: toKeysText(keys) }) : undefined);
  return (
    <Tip
      content={tip}
      side="bottom"
      sideOffset={BUTTON_TIP_OFFSET}
      longPress={why === null}
      trigger={<span className="inline-flex" />}
    >
      <Button
        variant={variant}
        size={size}
        className={className}
        disabled={why !== null}
        aria-label={name}
        onClick={onClick}
      >
        {icon}
        {size === "default" && name}
      </Button>
    </Tip>
  );
}

/** `Run`, or while running the button that makes the run go on or stop. */
function PlayButton() {
  const status = useRun((s) => s.status);
  const busy = useRun((s) => s.busy);
  // While the pre-run or a Seek works, the run cannot start or go on yet.
  const waiting = busy && (status === "idle" || status === "paused");
  const { key, icon: Icon } = PLAY[status];
  return (
    <Control
      name={t(key)}
      why={waiting ? t("run.disabled.preparing") : null}
      keys={PLAY_KEY.combos}
      size="default"
      variant="default"
      icon={<Icon className="fill-current" />}
      className="w-24"
      onClick={togglePlay}
    />
  );
}

/** Back, Step, and Skip: each one's icon, and the action of the keyboard table that it presses. */
const STEP_CONTROLS = {
  back: { icon: SkipBackIcon, pageKey: BACK_KEY },
  step: { icon: SkipForwardIcon, pageKey: STEP_KEY },
  skip: { icon: FastForwardIcon, pageKey: SKIP_KEY },
} as const;

/** Back, Step, or Skip, an icon whose press acts as its keys do. */
function StepControl(props: { name: keyof typeof STEP_CONTROLS; why: string | null }) {
  const { name, why } = props;
  const { icon: Icon, pageKey } = STEP_CONTROLS[name];
  return (
    <Control
      name={t(`run.${name}`)}
      why={why}
      keys={pageKey.combos}
      size="icon"
      variant="outline"
      icon={<Icon />}
      onClick={() => void pageKey.act()}
    />
  );
}

/** The speed's menu: the current speed, and `Slow`, `Normal`, and `Fast` to choose from. */
function Speed() {
  const speed = useLayout((s) => s.speed);
  const setSpeed = useLayout((s) => s.setSpeed);
  const current = SPEED_NAMES.find((name) => SPEEDS[name] === speed) ?? "normal";
  return (
    <DropdownMenu>
      <Tip
        content={t("run.speed")}
        side="bottom"
        sideOffset={BUTTON_TIP_OFFSET}
        longPress
        trigger={<DropdownMenuTrigger render={<Button variant="ghost" data-testid="speed" />} />}
      >
        <GaugeIcon />
        <span className="sr-only">{t("run.speed")}</span>
        <span className="@max-canvas-narrow:sr-only">{t(`run.speeds.${current}`)}</span>
        <ChevronDownIcon />
      </Tip>
      <DropdownMenuContent align="end" className="w-auto">
        <DropdownMenuRadioGroup
          value={current}
          onValueChange={(value: SpeedName) => setSpeed(SPEEDS[value])}
        >
          {SPEED_NAMES.map((name) => (
            <DropdownMenuRadioItem key={name} value={name}>
              {t(`run.speeds.${name}`)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function RunBar() {
  const step = useRun((s) => s.step);
  const total = useRun((s) => s.total);
  const outcome = useRun((s) => s.outcome);
  const seek = useRun((s) => s.seek);
  const stop = useRun((s) => s.stop);
  const mode = useMode();
  const runMode = isRunMode(mode);
  const notRunning = runMode ? null : t("run.disabled.notRunning");
  const ended = notRunning ?? (mode === "ended" ? t("run.disabled.ended") : null);
  const limitError =
    outcome?.type === "error" && outcome.error.code === "E_EVENT_LIMIT" ? outcome.error : null;

  return (
    <div
      className="flex flex-col rounded-lg border bg-background shadow-sm"
      style={{ padding: RUN_BAR.padding, gap: RUN_BAR.gap }}
      data-testid="run-bar"
    >
      {/* 12 px apart, so two 32 px buttons' press areas don't overlap (`pages.md`, Buttons). */}
      <div className="flex items-center gap-3" style={{ height: RUN_BAR.row }}>
        <PlayButton />
        <StepControl
          name="back"
          why={notRunning ?? (step === 0 ? t("run.disabled.firstStep") : null)}
        />
        <StepControl name="step" why={ended} />
        <StepControl name="skip" why={ended} />
        <Control
          name={t("run.stop")}
          why={notRunning}
          keys={ESCAPE_KEY.combos}
          size="icon"
          variant="outline"
          icon={<SquareIcon />}
          onClick={stop}
        />
        <div className="h-5 w-px bg-border" />
        <Speed />
      </div>
      {runMode && (
        // As wide as the first row and no wider, so the first row stays in place.
        <div
          className="flex w-0 min-w-full items-center gap-3 px-2"
          style={{ height: RUN_BAR.positionRow }}
        >
          <Slider
            className="min-w-16 flex-1"
            min={0}
            max={total}
            value={[step]}
            onValueChange={(value) => void seek(firstValue(value))}
            aria-label={t("run.position.label")}
            data-testid="position"
          />
          <span
            className="text-xs whitespace-nowrap text-muted-foreground tabular-nums"
            data-testid="position-text"
          >
            {t("run.position.text", { k: step, n: total })}
          </span>
        </div>
      )}
      {runMode && limitError && (
        <p
          role="alert"
          className="w-0 min-w-full rounded-md bg-destructive/10 px-2 py-1.5 text-sm text-destructive"
          data-testid="endless"
        >
          {errorText(limitError)}
        </p>
      )}
    </div>
  );
}
