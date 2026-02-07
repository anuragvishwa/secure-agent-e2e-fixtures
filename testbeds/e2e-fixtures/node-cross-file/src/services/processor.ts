import { dangerousEval } from './danger';

export function processPayload(payload: string): void {
  dangerousEval(payload);
}
