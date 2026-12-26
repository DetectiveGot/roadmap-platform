/** What the user types in the form for a roadmap or a topic. */
export type TitleText = { title: string; description: string };

export const NO_TEXT: TitleText = { title: "", description: "" };

/** The text as the backend stores it. */
export function toBody({ title, description }: TitleText) {
  return { title: title.trim(), description: description.trim() || null };
}

export type TextChanges = Partial<ReturnType<typeof toBody>>;

/**
 * Only the fields that changed, so an edit from another tab is not overwritten.
 * A failed try may still have been saved, so its fields are sent again even if
 * the user changed them back.
 */
export function changedFields(
  opened: TitleText,
  text: TitleText,
  tried: TextChanges = {},
): TextChanges {
  const before = toBody(opened);
  const { title, description } = toBody(text);
  return {
    ...((title !== before.title || "title" in tried) && { title }),
    ...((description !== before.description || "description" in tried) && {
      description,
    }),
  };
}
