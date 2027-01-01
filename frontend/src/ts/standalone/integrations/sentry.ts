// no error reports to other sites

export async function activateSentry(): Promise<void> {
  return;
}

export async function setSentryUser(
  _uid: string,
  _name: string,
): Promise<void> {
  return;
}

export async function clearSentryUser(): Promise<void> {
  return;
}

export async function captureSentryException(_error: Error): Promise<void> {
  return;
}

export function toggleSentryDebug(): void {
  return;
}
