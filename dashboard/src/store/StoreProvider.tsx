"use client";

import React, { Suspense, useState } from "react";
import { Provider } from "react-redux";
import { makeStore, type AppStore } from "./store";

function ReduxInnerProvider({ children }: { children: React.ReactNode }) {
  const [store] = useState<AppStore>(() => makeStore());
  return <Provider store={store}>{children}</Provider>;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<>{children}</>}>
      <ReduxInnerProvider>{children}</ReduxInnerProvider>
    </Suspense>
  );
}
