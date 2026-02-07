import { exec } from 'child_process';

export function runCommand(value: string): void {
  exec(value, () => {
    // fixture only
  });
}
