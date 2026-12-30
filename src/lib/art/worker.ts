import { paint, type PaintJob } from './paint';

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<{ id: number; job: PaintJob }>) => void) | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
};

scope.onmessage = ({ data }) => {
  try {
    const pixels = paint(data.job);
    scope.postMessage({ id: data.id, pixels }, [pixels.buffer]);
  } catch {
    scope.postMessage({ id: data.id });
  }
};
