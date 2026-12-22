export type SubAgentStatus = 'running' | 'done' | 'failed' | 'stopped'

/** Token counts the API reported, summed over an agent's turns. */
export type Usage = {
  /** Input read fresh: neither from nor into the prompt cache. */
  input: number
  output: number
  /** Input the prompt cache served. */
  cacheRead: number
  /** Input written to the prompt cache. */
  cacheWrite: number
  /** The part of `cacheWrite` kept for one hour, which costs twice the input price. Absent when none. */
  cacheWrite1h?: number
  /**
   * The part of the tokens above that came in requests billed on a model's
   * long-prompt rate card (Haiku: a prompt over 100K tokens). Absent when none.
   */
  long?: Omit<Usage, 'long'>
}

/** One tool call an agent made: the tool and a short label for what it did. */
export type Step = {
  /** The call's tool_use_id, to mark its outcome when it returns. */
  id?: string
  tool: string
  label: string
  at: number
  outcome?: 'denied' | 'error'
}

export type SubAgent = {
  id: string
  /** The agent that started this one; absent when the main agent did. */
  parentId?: string
  type: string
  description: string
  model: string
  /** The model it asked for, when Muka's model guard ran it on another. */
  guardedFrom?: string
  status: SubAgentStatus
  startedAt: number
  endedAt?: number
  /** The last few steps, oldest first; the last one is the current step. */
  steps: Step[]
  /** Steps that ran (denied ones are not counted). */
  stepCount: number
  usage?: Usage
  /** The effort it was started with (low, medium, high, xhigh, max), when the spawn said. */
  effort?: string
  /** While the models rule is on: whether its starter named a model (false: it runs on its default). */
  picked?: boolean
  /** When it last handed its report back (the hand-back tool); cleared when a message from its starter wakes it. */
  reportedAt?: number
  /** Times it was resumed after resting (a message, or its own background work ending). */
  wakes?: number
  /** Wakes the wake guard skipped: its own leftover background work, after its report. */
  wakesSkipped?: number
}

export type MainInfo = {
  model?: string
  ctxPercent?: number
  ctxTokens?: number
  ctxWindow?: number
  /** The main agent's step in progress, or its last one this prompt. */
  current?: Step
  /** Whether the main agent is working on a prompt now. */
  isWorking?: boolean
  /** Steps the main agent took since your last prompt. */
  stepCount?: number
  /** The main agent's last turn's token counts. */
  usage?: Usage
  /** The usage-limit windows the last response reported. */
  limits?: LimitReading[]
  /** What the session has cost so far, exact, in US dollars (API prices). */
  costUsd?: number
  /** Estimated spend so far this session by model family (fable, opus, sonnet, haiku). */
  spendByModel?: Record<string, number>
  /** When the main agent started and finished the current prompt. */
  turnStartedAt?: number
  turnEndedAt?: number
  /** The first words of the current prompt, for the recap log. */
  prompt?: string
  /** The main agent's task list (its checklist), as it last stood. */
  plan?: PlanItem[]
  /** The session cost when the current prompt started, to measure its spend. */
  promptCostStart?: number
  /** This prompt's budget in dollars, read from a PLAN.md "Budget: $N" line. */
  promptBudget?: number
  /** How far into the budget the warnings have gone: 0, 70 or 100. */
  budgetStage?: number
  /** This prompt's verification: 'unverified' after a file edit, 'verified' once tests, a build or a look at the app ran after it. Unset: no edit yet. */
  verify?: 'unverified' | 'verified'
  /** When the main agent's last request ended (a turn or a step): the prompt cache's clock starts there. */
  cacheEndAt?: number
  /** The last cache drop: the hit rate before and after, its cause, and whether the engine named it or Muka guessed. */
  cacheDrop?: { at: number; from: number; to: number; cause: string; source: 'engine' | 'guess' }
  /** Set once Main's conversation is long (4 hours of turns or 300 steps): the pulse line suggests /muka handoff. */
  handoffHint?: boolean
}

/** One item of the main agent's task list. */
export type PlanItem = {
  content: string
  status: 'pending' | 'in_progress' | 'completed'
}

/** One usage-limit window: `five_hour`, `seven_day` or `spend_limit`. */
export type LimitReading = {
  kind: string
  percent: number
  resetsAt?: string
}

/** One change to a file, as hunks a diff view can draw. */
export type FileEdit = {
  at: number
  agent: string
  tool: string
  /** Unified-diff hunks (with `@@` headers), capped. */
  diff: string
  isCut?: boolean
}

/** One finished prompt, kept for the daily recap. */
export type LogEntry = {
  at: number
  project: string
  prompt: string
  durationMs: number
  mainSteps: number
  agents: number
  failed: number
  files: string[]
  tokens: number
  costUsd?: number
  /** Steps the helpers took. */
  agentSteps?: number
  /** Estimated spend by model family, in US dollars. */
  byModel?: Record<string, number>
  /** Estimated spend by who spent it: 'Main' or a helper type, in US dollars. */
  byHelper?: Record<string, number>
  /** How many helpers of each type ran. */
  helperCount?: Record<string, number>
  /** Share of Main's input the cache served, 0-100. */
  cacheRate?: number
  /** Waste Muka pointed out: how many times, and about how many tokens. */
  wasteCount?: number
  wasteTokens?: number
  /** Helpers the model guard moved to the rules' model. */
  guarded?: number
  /** The size Claude gave the task ("Size: M"), if it gave one. */
  size?: 'S' | 'M' | 'L'
  /** Tokens (characters / 4) that output trimming kept out of the context. */
  trimSavedTokens?: number
}

export type NoticeKind =
  | 'failed'
  | 'denied'
  | 'error'
  | 'risky'
  | 'outside'
  | 'delete-confirmed'
  | 'delete-blocked'
  | 'delete-unasked'
  | 'cost'
  | 'waste'

/** One thing you should know about: a failure, a risky command, a delete. */
export type Notice = {
  id: string
  kind: NoticeKind
  /** Which agent: "Main" or the subagent's type. */
  agent: string
  text: string
  at: number
}

/** A file an agent changed since your last prompt. */
export type FileChange = {
  path: string
  agents: string[]
  count: number
  at: number
  /** The last few changes, newest last. */
  edits?: FileEdit[]
}

/** One step in the activity feed: which agent took it. */
export type ActivityItem = Step & {
  agentId?: string
  agent: string
}

/** A note you send an agent from the Steer tab, read at its next step. */
export type SteerNote = {
  id: string
  text: string
  /** 'main', or a subagent's id. */
  to: string
  /** Who it was for, as shown. */
  toLabel: string
  at: number
  deliveredAt?: number
  /** 'muka' for a rule check's own note, passed on as written (not framed as the user's). */
  from?: 'muka'
}

export type SavvyView = 'flow' | 'menu' | 'steer' | 'activity' | 'cost' | 'context' | 'radius' | 'notes' | 'reflect' | 'report' | 'rules' | 'clips'

/** The stats recap of the main agent's last finished turn. */
export type Recap = {
  at: number
  durationMs: number
  mainSteps: number
  agents: number
  agentSteps: number
  failed: number
  tokens: number
  /** Share of the last turn's input the cache served, 0-100. */
  cacheRate?: number
  filesChanged: number
  notices: number
}

export type Reflection = {
  recap?: Recap
  review?: string
  reviewAt?: number
  isBusy?: boolean
  error?: string
}

declare module 'claude-code' {
  interface PluginState {
    muka: {
      agents: Shaped<SubAgent[]>
      main: Shaped<MainInfo>
      notices: Shaped<Notice[]>
      changes: Shaped<FileChange[]>
      view: Shaped<SavvyView>
      reflection: Shaped<Reflection>
      /** The file whose changes the Blast radius tab shows; '' for none. */
      selected: Shaped<string>
      /** Every agent's steps this prompt, oldest first. */
      activity: Shaped<ActivityItem[]>
      /** The agent whose detail view is open; '' for none. */
      focus: Shaped<string>
      /** Bumped every 30 seconds while agents work, so times and alerts stay current. */
      tick: Shaped<number>
      /** The Activity tab's filter: an agent or tool name; '' for all. */
      feedFilter: Shaped<string>
      /** Notes sent from the Steer tab, newest last. */
      steer: Shaped<SteerNote[]>
      /** Who the next steer note goes to: 'main' or a subagent's id. */
      steerTo: Shaped<string>
      /** The Menu's result area: the text an info button printed, as Markdown; '' for none. */
      menuResult: Shaped<string>
      /** The Menu button waiting for its second press (Setup undo, REA setup), and when it was first pressed. */
      menuConfirm: Shaped<{ key: string; at: number }>
      /** The version the Menu's "Update to" button offers; '' when no check found one. */
      menuUpdate: Shaped<string>
      /** The Approved clip's panel: the frame shown (-1 when nothing plays), and whether its sound is off. */
      approvedPlay: Shaped<{ frame: number; muted: boolean }>
    }
  }
}
