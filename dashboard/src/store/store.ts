import { configureStore } from "@reduxjs/toolkit";
import orchestratorReducer from "./orchestratorSlice";

export function makeStore() {
  return configureStore({
    reducer: {
      orchestrator: orchestratorReducer,
    },
  });
}

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];
