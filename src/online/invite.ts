/** Getting friends to the table: the link, and handing it to them. */

/** Opens the game with this table's code filled in. Only makes sense on the
 *  /online screen, whose own address it is. */
export function inviteLink(code: string): string {
  const { origin, pathname } = window.location;
  return `${origin}${pathname}?code=${code}`;
}

/** Phones and tablets have a share sheet to send it from. */
export function canShare(): boolean {
  return !!globalThis.navigator?.share && window.matchMedia('(pointer: coarse)').matches;
}

/** Hand over the link: the share sheet if there is one, else the clipboard.
 *  False if neither would take it. */
export async function sendInvite(code: string): Promise<boolean> {
  const url = inviteLink(code);
  if (canShare()) {
    try {
      await navigator.share({ title: 'SHED', text: `Join my table. The code is ${code}.`, url });
      return true;
    } catch (e) {
      // They changed their mind, which isn't a failure.
      if ((e as Error).name === 'AbortError') return true;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    return false;
  }
}
