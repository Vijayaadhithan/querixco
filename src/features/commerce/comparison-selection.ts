export const comparisonLimit = 5;
export function comparisonChoice(
  productId: string,
  chosen: string[],
  update: (change: (current: string[]) => string[]) => void,
) {
  const selected = chosen.includes(productId);
  return {
    selected,
    disabled: !selected && chosen.length >= comparisonLimit,
    toggle: () =>
      update((current) => {
        if (current.includes(productId)) return current.filter((id) => id !== productId);
        return current.length < comparisonLimit ? [...current, productId] : current;
      }),
  };
}
