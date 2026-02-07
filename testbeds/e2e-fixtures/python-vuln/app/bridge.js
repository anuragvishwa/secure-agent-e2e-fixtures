import { exec } from 'child_process';

export function unsafeFromPythonGateway(input) {
  exec(input);
}
