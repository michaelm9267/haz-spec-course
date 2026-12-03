import { useEffect, useRef, useState } from "react";
import { queryDodaacs, remoteDodaacs } from "../utils/dodaacSource";

/**
 * Run a DoDAAC query (utils/dodaacSource.js) when `enabled`, again whenever its arguments change.
 * { data, loading, error, previous }: `previous` is the last answer, to keep showing while the
 * next one loads. Typing is debounced when the queries go over the network.
 */
export function useDodaacQuery(op, args, enabled = true) {
  const key = enabled ? JSON.stringify([op, args]) : null;
  const [state, setState] = useState({ key: null, data: undefined, error: null });
  const previous = useRef(undefined);
  useEffect(() => {
    if (!key) return undefined;
    let live = true;
    const run = () =>
      queryDodaacs(op, args)
        .then((data) => {
          if (!live) return;
          previous.current = data;
          setState({ key, data, error: null });
        })
        .catch((error) => live && setState({ key, data: undefined, error }));
    const timer = remoteDodaacs ? setTimeout(run, 200) : null;
    if (!timer) run();
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const current = state.key === key;
  return {
    data: current ? state.data : undefined,
    loading: Boolean(key) && !current,
    error: current ? state.error : null,
    previous: previous.current,
  };
}
