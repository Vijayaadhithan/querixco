export function comparisonChoice(
  productId: string,
  chosen: string[],
  update: (change: (current: string[]) => string[]) => void,
) {
  const selected = chosen.includes(productId);
  return {
    selected,
    disabled: !selected && chosen.length >= 2,
    toggle: () =>
      update((current) => {
        if (current.includes(productId)) return current.filter((id) => id !== productId);
        return current.length < 2 ? [...current, productId] : current;
      }),
  };
}
