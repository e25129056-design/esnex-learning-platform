const TOKEN_REGEX = /(<\/?(?:u|b|strong|i|em)\s*>|<br\s*\/?>|\r?\n)/gi;

const normalizeTagName = (token) => {
  const lower = token.toLowerCase();
  if (lower === "\n" || lower === "\r\n" || lower.startsWith("<br")) {
    return { kind: "br" };
  }
  const isClosing = lower.startsWith("</");
  const rawName = lower.replace(/[<>/\s]/g, "");
  const name = rawName === "strong" ? "b" : rawName === "em" ? "i" : rawName;
  return { kind: isClosing ? "close" : "open", name };
};

/**
 * Safely tokenizes exam strings containing limited inline formatting tags
 * (<u>...</u>, <b>...</b>, <strong>...</strong>, <i>...</i>, <em>...</em>, <br/>, and newlines)
 * into a tree of plain nodes with no raw HTML injection.
 */
export function parseFormattedExamText(input) {
  if (input === null || input === undefined) return [];
  const text = String(input);
  if (!text) return [];

  const root = { type: "root", children: [] };
  const stack = [root];
  let lastIndex = 0;

  const pushText = (value) => {
    if (!value) return;
    const parent = stack[stack.length - 1];
    const prev = parent.children[parent.children.length - 1];
    if (prev && prev.type === "text") {
      prev.value += value;
    } else {
      parent.children.push({ type: "text", value });
    }
  };

  TOKEN_REGEX.lastIndex = 0;
  let match;
  while ((match = TOKEN_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      pushText(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const parsed = normalizeTagName(token);

    if (parsed.kind === "br") {
      stack[stack.length - 1].children.push({ type: "br" });
    } else if (parsed.kind === "open") {
      const node = { type: parsed.name, children: [] };
      stack[stack.length - 1].children.push(node);
      stack.push(node);
    } else if (parsed.kind === "close") {
      // Find matching open tag on the stack (ignore unmatched closing tags as plain text)
      let matchIdx = -1;
      for (let i = stack.length - 1; i >= 1; i -= 1) {
        if (stack[i].type === parsed.name) {
          matchIdx = i;
          break;
        }
      }
      if (matchIdx === -1) {
        pushText(token);
      } else {
        while (stack.length > matchIdx) {
          stack.pop();
        }
      }
    }

    lastIndex = TOKEN_REGEX.lastIndex;
  }

  if (lastIndex < text.length) {
    pushText(text.slice(lastIndex));
  }

  return root.children;
}
