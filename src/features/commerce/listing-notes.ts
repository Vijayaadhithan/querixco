export function listingNotes(notes: string[]) {
  const seen = new Set<string>();
  return notes.flatMap((line) => {
    const text = line.trim();
    // Older chats sometimes quote an entire follow-up alongside its shorter concern.
    const unknown = text.match(/^For your concern ‘(.+?)’: .*no matching evidence was found\.$/i);
    const caution =
      Boolean(unknown) ||
      /cannot|not (?:verified|confirmed)|unverified|conflict|negat|clarif|caution|does not|do not|no matching|warns against|do[n’']t confirm/i.test(
        text,
      );
    const label =
      unknown && /fragranc|no smell/i.test(unknown[1])
        ? "The listing doesn’t confirm a fragrance-free formula."
        : text;
    const key = label.toLocaleLowerCase().replace(/\s+/g, " ");
    if (!key || seen.has(key)) return [];
    seen.add(key);
    return [{ label, caution }];
  });
}
