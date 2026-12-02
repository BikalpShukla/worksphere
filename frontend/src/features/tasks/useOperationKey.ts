import { useRef } from "react";
export function useOperationKey() {
  const operation = useRef<{
    payload: string;
    key: string;
  } | null>(null);
  function getKey(input: unknown) {
    const payload = JSON.stringify(input);
    if (!operation.current || operation.current.payload !== payload) {
      operation.current = {
        payload,
        key: crypto.randomUUID(),
      };
    }
    return operation.current.key;
  }
  function reset() {
    operation.current = null;
  }
  return { getKey, reset };
}
