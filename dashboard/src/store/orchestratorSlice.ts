import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

export interface UserInfo {
  email: string;
  name?: string;
  role?: string;
}

export interface TerminalLogEntry {
  id: number;
  text: string;
}

export interface OrchestratorState {
  user: UserInfo | null;
  authError?: string;
  forceLoginFirst: boolean;
  healthStatus: string;
  latencyMs: number;
  prompt: string;
  model: string;
  running: boolean;
  nextLogId: number;
  terminalLogs: TerminalLogEntry[];
}

const initialState: OrchestratorState = {
  user: null,
  authError: undefined,
  forceLoginFirst: true,
  healthStatus: "LOCKED",
  latencyMs: 0,
  prompt: "Say pong in one word",
  model: "fast-llm",
  running: false,
  nextLogId: 3,
  terminalLogs: [
    { id: 1, text: "[BOOT] agent-orchestrator terminal UI initialized" },
    { id: 2, text: "[SEC]  all backend traffic is routed through /api/* proxy" },
  ],
};

const orchestratorSlice = createSlice({
  name: "orchestrator",
  initialState,
  reducers: {
    hydrateSession(
      state,
      action: PayloadAction<{
        user: UserInfo | null;
        authError?: string;
        forceLoginFirst?: boolean;
      }>
    ) {
      state.user = action.payload.user;
      state.authError = action.payload.authError;
      if (typeof action.payload.forceLoginFirst === "boolean") {
        state.forceLoginFirst = action.payload.forceLoginFirst;
      }
      if (!action.payload.user) {
        state.healthStatus = "LOCKED";
      }
    },
    setUser(state, action: PayloadAction<UserInfo | null>) {
      state.user = action.payload;
      if (!action.payload) {
        state.healthStatus = "LOCKED";
      }
    },
    setHealthResult(
      state,
      action: PayloadAction<{ healthStatus: string; latencyMs: number }>
    ) {
      state.healthStatus = action.payload.healthStatus;
      state.latencyMs = action.payload.latencyMs;
    },
    setLatencyMs(state, action: PayloadAction<number>) {
      state.latencyMs = action.payload;
    },
    setPrompt(state, action: PayloadAction<string>) {
      state.prompt = action.payload;
    },
    setModel(state, action: PayloadAction<string>) {
      state.model = action.payload;
    },
    setRunning(state, action: PayloadAction<boolean>) {
      state.running = action.payload;
    },
    appendLog(state, action: PayloadAction<string>) {
      const id = state.nextLogId;
      state.nextLogId += 1;
      state.terminalLogs = [
        ...state.terminalLogs.slice(-60),
        { id, text: action.payload },
      ];
    },
    clearSessionState(state) {
      state.user = null;
      state.healthStatus = "LOCKED";
    },
  },
});

export const {
  hydrateSession,
  setUser,
  setHealthResult,
  setLatencyMs,
  setPrompt,
  setModel,
  setRunning,
  appendLog,
  clearSessionState,
} = orchestratorSlice.actions;

export default orchestratorSlice.reducer;
