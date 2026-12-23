const isApple = /^(Mac|iP)/.test(navigator.platform);

export const SEARCH_SHORTCUT = isApple ? '⌘K' : 'Strg K';

/** ⌘K on Apple devices, where Ctrl+K deletes the rest of a line; Ctrl+K everywhere else. */
export const isSearchShortcut = (event: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>) =>
  event.key.toLowerCase() === 'k' && !event.altKey && !event.shiftKey && (isApple ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey);
